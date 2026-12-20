// Shared Gemini Flash REST client with exact token/cost reporting and safe
// fallback to Base44 Core.InvokeLLM when GEMINI_API_KEY is not configured yet.
//
// Secrets (in Base44 Dashboard -> Settings -> Environment Variables / Secrets):
//   GEMINI_API_KEY  (required to activate direct Gemini Flash calls)
//   GEMINI_MODEL    (optional, defaults to "gemini-3.5-flash-lite")

export interface AiUsageMeta {
  model: string;
  input_tokens: number;
  output_tokens: number;
  provider_cost_usd: number;
  exact: boolean;
}

export interface AiJsonResult {
  data: any;
  usage: AiUsageMeta;
}

// Per-1M token pricing (USD) for cost tracking estimates
const MODEL_RATES: Record<string, { inPer1M: number; outPer1M: number }> = {
  'gemini-3.5-flash-lite': { inPer1M: 0.10, outPer1M: 0.40 },
  'gemini-2.5-flash': { inPer1M: 0.30, outPer1M: 2.50 },
  'gemini-2.0-flash': { inPer1M: 0.10, outPer1M: 0.40 },
  'gemini-2.0-flash-lite': { inPer1M: 0.075, outPer1M: 0.30 },
  'gemini-1.5-flash': { inPer1M: 0.075, outPer1M: 0.30 },
};

function parseJsonResponse(raw: any): any {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    const cleaned = raw
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '');
    try {
      return JSON.parse(cleaned);
    } catch {
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          return JSON.parse(match[0]);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function estimateTokens(val: any): number {
  const s = typeof val === 'string' ? val : JSON.stringify(val || '');
  return Math.max(1, Math.ceil(s.length / 4));
}

function computeCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const rates = MODEL_RATES[model] || MODEL_RATES['gemini-3.5-flash-lite'];
  return Number(
    ((inputTokens / 1_000_000) * rates.inPer1M + (outputTokens / 1_000_000) * rates.outPer1M).toFixed(6)
  );
}

/**
 * Calls Google Gemini Flash directly when GEMINI_API_KEY is set.
 * Falls back transparently to Base44 Core.InvokeLLM if the key is missing.
 */
export async function callAiJson(
  svc: any,
  params: {
    prompt: string;
    response_json_schema?: Record<string, any>;
    temperature?: number;
  }
): Promise<AiJsonResult> {
  const apiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
  const model = (Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite').trim();

  if (apiKey) {
    const schemaInstruction = params.response_json_schema
      ? `\n\nReturn ONLY a valid JSON object matching this schema (no markdown fences, no extra text):\n${JSON.stringify(params.response_json_schema)}`
      : '\n\nReturn ONLY a valid JSON object.';

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${params.prompt}${schemaInstruction}` }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: params.temperature ?? 0.4,
        },
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      let msg = `Gemini API error (${res.status})`;
      try {
        const parsedErr = JSON.parse(errText);
        if (parsedErr?.error?.message) msg = `Gemini API error: ${parsedErr.error.message}`;
      } catch {
        // keep generic message
      }
      throw new Error(msg);
    }

    const payload = await res.json();
    const candidateText =
      payload?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p?.text || '')
        .join('') || '';
    const parsed = parseJsonResponse(candidateText);
    if (!parsed) {
      throw new Error('Gemini returned an unreadable response. Please try again.');
    }

    const meta = payload?.usageMetadata || {};
    const inputTokens =
      typeof meta.promptTokenCount === 'number'
        ? meta.promptTokenCount
        : estimateTokens(params.prompt);
    const outputTokens =
      typeof meta.candidatesTokenCount === 'number'
        ? meta.candidatesTokenCount
        : estimateTokens(candidateText);

    return {
      data: parsed,
      usage: {
        model,
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        provider_cost_usd: computeCostUsd(model, inputTokens, outputTokens),
        exact: typeof meta.promptTokenCount === 'number',
      },
    };
  }

  // Fallback to Base44 Core.InvokeLLM while GEMINI_API_KEY is not yet configured
  const raw = await svc.integrations.Core.InvokeLLM({
    prompt: params.prompt,
    response_json_schema: params.response_json_schema,
  });
  const parsed = parseJsonResponse(raw);
  const inTok = estimateTokens(params.prompt);
  const outTok = estimateTokens(parsed);

  return {
    data: parsed,
    usage: {
      model: 'base44-invoke-llm',
      input_tokens: inTok,
      output_tokens: outTok,
      provider_cost_usd: computeCostUsd('gemini-2.0-flash', inTok, outTok),
      exact: false,
    },
  };
}
