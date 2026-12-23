/**
 * Per-school Base44 Workspace Integration Credit tracking.
 *
 * Logs best-effort entries to `WorkspaceIntegrationLog` whenever a backend
 * function invokes a Base44 workspace integration (Core.InvokeLLM, Core.SendEmail,
 * Core.GenerateImage, etc.) so platform admins can monitor per-school usage,
 * fallback frequency, and estimated USD cost against their monthly workspace quota.
 *
 * Optional environment variables (Base44 App Secrets):
 * - BASE44_CREDIT_COST_USD: Estimated USD per Base44 integration credit (default 0.005)
 * - BASE44_MONTHLY_INTEGRATION_CREDITS: Workspace monthly integration credit quota (default 10000)
 */

export type WorkspaceIntegrationType =
  | "invoke_llm"
  | "send_email"
  | "generate_image"
  | "other";

export function getBase44CreditCostUsd(): number {
  const raw = Deno.env.get("BASE44_CREDIT_COST_USD");
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return 0.005;
}

export function getBase44MonthlyQuota(): number {
  const raw = Deno.env.get("BASE44_MONTHLY_INTEGRATION_CREDITS");
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed);
  return 10000;
}

export function currentMonthKey(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export interface LogWorkspaceIntegrationOptions {
  schoolId?: string | null;
  integrationType: WorkspaceIntegrationType;
  feature: string;
  model?: string;
  creditsUsed?: number;
  fallbackFromGemini?: boolean;
  actorEmail?: string | null;
}

export async function logWorkspaceIntegration(
  svc: any,
  opts: LogWorkspaceIntegrationOptions
): Promise<void> {
  try {
    const entity = svc?.entities?.WorkspaceIntegrationLog;
    if (!entity?.create) return;
    const creditsUsed =
      typeof opts.creditsUsed === "number" &&
      Number.isFinite(opts.creditsUsed) &&
      opts.creditsUsed > 0
        ? opts.creditsUsed
        : 1;
    const unitCost = getBase44CreditCostUsd();
    const estCostUsd = Math.round(creditsUsed * unitCost * 1_000_000) / 1_000_000;

    await entity.create({
      school_id: opts.schoolId ? String(opts.schoolId) : "platform",
      integration_type: opts.integrationType || "other",
      feature: String(opts.feature || "unknown").slice(0, 120),
      model: opts.model ? String(opts.model).slice(0, 120) : "",
      credits_used: creditsUsed,
      est_cost_usd: estCostUsd,
      fallback_from_gemini: Boolean(opts.fallbackFromGemini),
      actor_email: opts.actorEmail ? String(opts.actorEmail).slice(0, 160) : "",
      month_key: currentMonthKey(),
    });
  } catch (err) {
    console.warn(
      "[base44Usage] Failed to log WorkspaceIntegrationLog:",
      err instanceof Error ? err.message : String(err)
    );
  }
}
