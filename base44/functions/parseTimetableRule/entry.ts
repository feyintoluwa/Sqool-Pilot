import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { requireSchoolFeature } from '../../shared/subscriptionGates.ts';
import { logWorkspaceIntegration } from '../../shared/base44Usage.ts';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

// Deterministic parser fallback so plain-English rules always parse cleanly
// even if LLM credits are unavailable or slow on weak networks.
function deterministicParseRule({
  text,
  teachers,
  classes,
  maxPeriods = 8,
}: {
  text: string;
  teachers: Array<{ id: string; full_name: string }>;
  classes: Array<{ id: string; name: string }>;
  maxPeriods: number;
}) {
  const lower = text.toLowerCase();
  const actions: any[] = [];

  // Match teacher by full name or surname/first name tokens (>= 3 chars)
  let matchedTeacher: { id: string; full_name: string } | null = null;
  for (const t of teachers || []) {
    const full = String(t.full_name || '').toLowerCase();
    if (full && lower.includes(full)) {
      matchedTeacher = t;
      break;
    }
    const tokens = full
      .replace(/^(mr|mrs|ms|miss|dr|prof|chief)\.?\s+/i, '')
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    if (tokens.some((tok) => new RegExp(`\\b${tok}\\b`, 'i').test(lower))) {
      matchedTeacher = t;
      break;
    }
  }

  // Match class
  let matchedClass: { id: string; name: string } | null = null;
  for (const c of classes || []) {
    const cname = String(c.name || '').toLowerCase();
    if (cname && lower.includes(cname)) {
      matchedClass = c;
      break;
    }
  }

  const mentionedDays = DAYS.filter((d) =>
    new RegExp(`\\b${d.slice(0, 3)}\\w*\\b`, 'i').test(lower)
  );

  if (matchedTeacher) {
    // Max weekly periods: "max 24 periods per week"
    const weekMatch = lower.match(/max(?:imum)?\s+(\d+)\s+periods?\s*(?:per|a|\/)?\s*week/);
    if (weekMatch) {
      actions.push({
        type: 'teacher_max_week',
        teacher_id: matchedTeacher.id,
        teacher_name: matchedTeacher.full_name,
        value: Number(weekMatch[1]),
        summary: `Set ${matchedTeacher.full_name}'s weekly maximum to ${weekMatch[1]} periods`,
      });
    }

    // Max daily periods: "max 5 periods per day"
    const dayMaxMatch = lower.match(/max(?:imum)?\s+(\d+)\s+periods?\s*(?:per|a|\/)?\s*day/);
    if (dayMaxMatch) {
      actions.push({
        type: 'teacher_max_day',
        teacher_id: matchedTeacher.id,
        teacher_name: matchedTeacher.full_name,
        value: Number(dayMaxMatch[1]),
        summary: `Set ${matchedTeacher.full_name}'s daily maximum to ${dayMaxMatch[1]} periods`,
      });
    }

    // No first period
    if (/no\s+first\s+period|avoid\s+first\s+period|can'?t\s+teach\s+first\s+period/.test(lower)) {
      actions.push({
        type: 'teacher_no_first_period',
        teacher_id: matchedTeacher.id,
        teacher_name: matchedTeacher.full_name,
        value: true,
        summary: `Prefer no 1st period for ${matchedTeacher.full_name}`,
      });
    }

    // Morning / afternoon / full-day unavailability on specific days
    const isUnavailable =
      /can'?t|cannot|unavailable|not\s+available|off|busy|free/.test(lower);
    if (isUnavailable && mentionedDays.length > 0) {
      const isMorning = /morning|am|first\s+half/.test(lower);
      const isAfternoon = /afternoon|pm|after\s+lunch|last/.test(lower);

      if (!isMorning && !isAfternoon) {
        actions.push({
          type: 'teacher_off_days',
          teacher_id: matchedTeacher.id,
          teacher_name: matchedTeacher.full_name,
          days: mentionedDays,
          summary: `Mark ${matchedTeacher.full_name} unavailable all day on ${mentionedDays.join(', ')}`,
        });
      } else {
        const halfPoint = Math.max(2, Math.floor(maxPeriods / 2));
        const periods = isMorning
          ? Array.from({ length: halfPoint }, (_, i) => i + 1)
          : Array.from({ length: maxPeriods - halfPoint }, (_, i) => halfPoint + 1 + i);
        const slots: string[] = [];
        for (const d of mentionedDays) {
          for (const p of periods) slots.push(`${d}:${p}`);
        }
        actions.push({
          type: 'teacher_unavailable_slots',
          teacher_id: matchedTeacher.id,
          teacher_name: matchedTeacher.full_name,
          slots,
          summary: `Mark ${matchedTeacher.full_name} unavailable on ${mentionedDays.join(', ')} ${
            isMorning ? `mornings (Periods 1–${halfPoint})` : `afternoons (Periods ${halfPoint + 1}–${maxPeriods})`
          }`,
        });
      }
    }
  }

  // Whole-school or class pinned/blocked event e.g. "Assembly is Monday first period" or "Games is Friday last period"
  if (actions.length === 0 && mentionedDays.length > 0) {
    let period = 1;
    if (/last\s+period/.test(lower)) period = maxPeriods;
    else {
      const pMatch = lower.match(/period\s*(\d+)/);
      if (pMatch) period = Math.min(maxPeriods, Math.max(1, Number(pMatch[1])));
    }
    const labelMatch = text.split(/\s+is\s+|\s+on\s+/i)[0]?.trim() || 'Blocked Event';
    actions.push({
      type: 'blocked_slot',
      day: mentionedDays[0],
      period,
      label: labelMatch.slice(0, 60),
      class_ids: matchedClass ? [matchedClass.id] : [],
      summary: `Block ${mentionedDays[0]} Period ${period} for "${labelMatch.slice(0, 60)}"${
        matchedClass ? ` (${matchedClass.name})` : ' (All classes)'
      }`,
    });
  }

  return actions;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const schoolId = String(body.school_id || user.school_id || user.data?.school_id || '').trim();
    if (schoolId && user.role !== 'admin') {
      const blocked = await requireSchoolFeature(base44.asServiceRole, schoolId, 'autoTimetable', 'Automatic timetable solver');
      if (blocked) return blocked;
    }
    const text = String(body.text || '').trim();
    const teachers = Array.isArray(body.teachers) ? body.teachers : [];
    const classes = Array.isArray(body.classes) ? body.classes : [];
    const maxPeriods = Math.min(Math.max(Number(body.maxPeriods) || 8, 1), 14);

    if (!text) {
      return Response.json({ error: 'Please enter a rule in plain English.' }, { status: 400 });
    }

    // First try deterministic fast parser
    let actions = deterministicParseRule({ text, teachers, classes, maxPeriods });

    // If deterministic parser couldn't extract a structured rule, use InvokeLLM
    if (actions.length === 0) {
      try {
        const llmRes = await base44.asServiceRole.integrations.Core.InvokeLLM({
          prompt: `Convert this Nigerian school timetable rule into structured JSON actions.
Rule: "${text}"
Teachers: ${JSON.stringify(teachers.map((t: any) => ({ id: t.id, full_name: t.full_name })))}
Classes: ${JSON.stringify(classes.map((c: any) => ({ id: c.id, name: c.name })))}
Valid days: Monday, Tuesday, Wednesday, Thursday, Friday. Periods per day: 1..${maxPeriods}.

Supported action objects in "actions" array:
1. { "type": "teacher_unavailable_slots", "teacher_id": "...", "teacher_name": "...", "slots": ["Monday:1", "Monday:2"], "summary": "..." }
2. { "type": "teacher_off_days", "teacher_id": "...", "teacher_name": "...", "days": ["Friday"], "summary": "..." }
3. { "type": "teacher_max_week", "teacher_id": "...", "teacher_name": "...", "value": 24, "summary": "..." }
4. { "type": "teacher_max_day", "teacher_id": "...", "teacher_name": "...", "value": 5, "summary": "..." }
5. { "type": "teacher_no_first_period", "teacher_id": "...", "teacher_name": "...", "value": true, "summary": "..." }
6. { "type": "blocked_slot", "day": "Monday", "period": 1, "label": "Assembly", "class_ids": [], "summary": "..." }`,
          response_json_schema: {
            type: 'object',
            properties: {
              actions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string' },
                    teacher_id: { type: 'string' },
                    teacher_name: { type: 'string' },
                    slots: { type: 'array', items: { type: 'string' } },
                    days: { type: 'array', items: { type: 'string' } },
                    value: { type: 'number' },
                    day: { type: 'string' },
                    period: { type: 'number' },
                    label: { type: 'string' },
                    class_ids: { type: 'array', items: { type: 'string' } },
                    summary: { type: 'string' },
                  },
                },
              },
            },
          },
        });
        await logWorkspaceIntegration(base44.asServiceRole, {
          schoolId,
          integrationType: 'invoke_llm',
          feature: 'timetable_rule',
          model: 'base44-invoke-llm',
          creditsUsed: 1,
          actorEmail: user?.email,
        });
        if (Array.isArray(llmRes?.actions) && llmRes.actions.length > 0) {
          actions = llmRes.actions;
        }
      } catch {
        // Ignore LLM error if credits or integration unavailable
      }
    }

    if (actions.length === 0) {
      return Response.json(
        {
          actions: [],
          message:
            'Could not match a teacher, day, or period in that sentence. Try e.g. "Mr Okafor cannot teach Monday mornings" or "Assembly is Monday period 1".',
        },
        { status: 200 }
      );
    }

    return Response.json({ actions }, { status: 200 });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not parse rule.' },
      { status: 500 }
    );
  }
}
