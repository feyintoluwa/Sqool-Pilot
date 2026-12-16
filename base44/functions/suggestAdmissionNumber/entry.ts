import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const toArray = (res: any) => (Array.isArray(res) ? res : res?.items || []);
const lower = (v: any) => String(v || '').trim().toLowerCase();

async function verifyStaffAccess(svc: any, user: any, requestedSchoolId?: string) {
  if (!user) return { ok: false, status: 401, error: 'Unauthorized' };
  const schoolId = String(requestedSchoolId || user.school_id || '').trim();
  if (!schoolId) return { ok: false, status: 400, error: 'school_id is required' };

  const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
  const school = schools[0] || null;
  if (!school) return { ok: false, status: 404, error: 'School not found' };

  if (user.role === 'admin') return { ok: true, school };
  if (school.created_by_id && school.created_by_id === user.id) return { ok: true, school };

  const email = lower(user.email);
  const [admins, teachersByUser, teachersByEmail] = await Promise.all([
    svc.entities.SchoolAdmin.filter({ school_id: schoolId, status: 'active' }).then(toArray).catch(() => []),
    svc.entities.Teacher.filter({ school_id: schoolId, user_id: user.id }).then(toArray).catch(() => []),
    email ? svc.entities.Teacher.filter({ school_id: schoolId, email }).then(toArray).catch(() => []) : Promise.resolve([]),
  ]);

  const isAdmin = admins.some(
    (a: any) =>
      (a.user_id === user.id || (email && lower(a.email) === email)) &&
      (!school.created_by_id || a.created_by_id === school.created_by_id)
  );
  if (isAdmin) return { ok: true, school };

  const isActiveTeacher = [...teachersByUser, ...teachersByEmail].some(
    (t: any) => t && t.is_archived !== true && t.status !== 'inactive'
  );
  if (isActiveTeacher) return { ok: true, school };

  return { ok: false, status: 403, error: 'Forbidden' };
}

interface PrefixStats {
  prefix: string;
  count: number;
  maxNum: number;
  padLength: number;
  padCounts: Record<number, number>;
}

function parseAdmissionNumber(raw: string) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(.*?)(\d+)$/);
  if (!match) return null;
  const prefix = match[1];
  const digits = match[2];
  // Require a meaningful prefix containing at least one letter (e.g. "PTC-", "ADM-2026-", "STD/")
  if (!prefix || !/[a-zA-Z]/.test(prefix)) return null;
  const num = Number.parseInt(digits, 10);
  if (!Number.isFinite(num) || num < 0) return null;
  return {
    prefix,
    prefixKey: prefix.toUpperCase(),
    digits,
    num,
    padLength: digits.length,
  };
}

function formatCandidate(prefix: string, num: number, padLength: number): string {
  const padded = String(num).padStart(Math.max(1, padLength), '0');
  return `${prefix}${padded}`;
}

function nextUnusedForPrefix(
  prefix: string,
  startNum: number,
  padLength: number,
  existingSet: Set<string>
): string {
  let n = Math.max(1, startNum);
  for (let i = 0; i < 10000; i += 1) {
    const candidate = formatCandidate(prefix, n, padLength);
    if (!existingSet.has(candidate.toLowerCase())) {
      return candidate;
    }
    n += 1;
  }
  return formatCandidate(prefix, n, padLength);
}

function analyzeAdmissionNumbers(rawList: string[]) {
  const existingSet = new Set<string>();
  const groups = new Map<string, PrefixStats>();
  const prefixCasingCounts = new Map<string, Map<string, number>>();
  let totalWithAdm = 0;
  let totalPatterned = 0;

  for (const raw of rawList) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    totalWithAdm += 1;
    existingSet.add(trimmed.toLowerCase());

    const parsed = parseAdmissionNumber(trimmed);
    if (!parsed) continue;
    totalPatterned += 1;

    // Track most common casing for each prefix
    if (!prefixCasingCounts.has(parsed.prefixKey)) {
      prefixCasingCounts.set(parsed.prefixKey, new Map());
    }
    const casingMap = prefixCasingCounts.get(parsed.prefixKey)!;
    casingMap.set(parsed.prefix, (casingMap.get(parsed.prefix) || 0) + 1);

    const existing = groups.get(parsed.prefixKey);
    if (!existing) {
      groups.set(parsed.prefixKey, {
        prefix: parsed.prefix,
        count: 1,
        maxNum: parsed.num,
        padLength: parsed.padLength,
        padCounts: { [parsed.padLength]: 1 },
      });
    } else {
      existing.count += 1;
      if (parsed.num > existing.maxNum) {
        existing.maxNum = parsed.num;
      }
      existing.padCounts[parsed.padLength] = (existing.padCounts[parsed.padLength] || 0) + 1;
    }
  }

  // Pick canonical casing & dominant pad length (preserving leading zeros)
  const prefixes = [...groups.entries()]
    .map(([key, stat]) => {
      const casingMap = prefixCasingCounts.get(key)!;
      let canonicalPrefix = stat.prefix;
      let bestCasingCount = 0;
      for (const [p, c] of casingMap.entries()) {
        if (c > bestCasingCount) {
          bestCasingCount = c;
          canonicalPrefix = p;
        }
      }

      // Most common pad length (tie-break to larger pad length to preserve leading zeros)
      let bestPad = stat.padLength;
      let bestPadCount = 0;
      for (const [padStr, c] of Object.entries(stat.padCounts)) {
        const pad = Number(padStr);
        if (c > bestPadCount || (c === bestPadCount && pad > bestPad)) {
          bestPadCount = c;
          bestPad = pad;
        }
      }

      const next = nextUnusedForPrefix(canonicalPrefix, stat.maxNum + 1, bestPad, existingSet);
      return {
        prefix: canonicalPrefix,
        count: stat.count,
        highest: stat.maxNum,
        pad_length: bestPad,
        next,
      };
    })
    .sort((a, b) => b.count - a.count || b.highest - a.highest);

  // Clear winner: at least 1 patterned prefix, strictly more common than runner-up,
  // and patterned numbers represent at least half of existing admission numbers.
  const top = prefixes[0] || null;
  const runnerUp = prefixes[1] || null;
  const hasClearWinner = Boolean(
    top &&
      (!runnerUp || top.count > runnerUp.count) &&
      totalPatterned > 0 &&
      totalPatterned * 2 >= totalWithAdm
  );

  return {
    existingSet,
    totalWithAdm,
    totalPatterned,
    hasClearWinner,
    suggested: hasClearWinner && top ? top.next : '',
    suggestedPrefix: hasClearWinner && top ? top.prefix : '',
    prefixes: prefixes.slice(0, 6),
  };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 || e?.status === 403 ? null : Promise.reject(e)));
    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));

    const auth = await verifyStaffAccess(svc, user, body.school_id);
    if (!auth.ok) {
      return Response.json({ error: auth.error }, { status: auth.status });
    }

    const schoolId = auth.school.id;
    const action = String(body.action || 'suggest').trim();

    // Fetch admission numbers for ALL students in this school (including archived to prevent reuse collisions)
    const students = toArray(
      await svc.entities.Student.filter(
        { school_id: schoolId },
        { limit: 5000, fields: ['admission_number'] }
      ).catch(() => [])
    );
    const admList = students
      .map((s: any) => String(s?.admission_number || '').trim())
      .filter(Boolean);

    const analysis = analyzeAdmissionNumbers(admList);

    if (action === 'suggest') {
      return Response.json({
        has_clear_pattern: analysis.hasClearWinner,
        suggested: analysis.suggested,
        suggested_prefix: analysis.suggestedPrefix,
        prefixes: analysis.prefixes,
        total_analyzed: analysis.totalWithAdm,
      });
    }

    if (action === 'check_or_resolve') {
      const candidate = String(body.admission_number || '').trim();
      const autoSuggested = body.auto_suggested === true;
      const excludeStudentId = String(body.exclude_student_id || '').trim();

      if (!candidate) {
        return Response.json({ ok: true, admission_number: '', adjusted: false });
      }

      // If editing an existing student, allow keeping their own admission number
      let isDuplicate = analysis.existingSet.has(candidate.toLowerCase());
      if (isDuplicate && excludeStudentId) {
        const currentRows = toArray(
          await svc.entities.Student.filter({ id: excludeStudentId, school_id: schoolId }).catch(() => [])
        );
        const currentAdm = String(currentRows[0]?.admission_number || '').trim();
        if (currentAdm && currentAdm.toLowerCase() === candidate.toLowerCase()) {
          isDuplicate = false;
        }
      }

      if (!isDuplicate) {
        return Response.json({ ok: true, admission_number: candidate, adjusted: false });
      }

      // Collision detected! Compute the next available number for the same prefix if patterned
      const parsed = parseAdmissionNumber(candidate);
      let nextAvailable = '';
      if (parsed) {
        const matchedGroup = analysis.prefixes.find(
          (p) => p.prefix.toUpperCase() === parsed.prefixKey
        );
        const startFrom = matchedGroup ? matchedGroup.highest + 1 : parsed.num + 1;
        const padLen = matchedGroup ? matchedGroup.pad_length : parsed.padLength;
        nextAvailable = nextUnusedForPrefix(parsed.prefix, startFrom, padLen, analysis.existingSet);
      }

      // If the admission number was auto-suggested (concurrent enrollment race), auto-advance cleanly
      if (autoSuggested && nextAvailable) {
        return Response.json({
          ok: true,
          admission_number: nextAvailable,
          adjusted: true,
          previous: candidate,
        });
      }

      return Response.json(
        {
          ok: false,
          duplicate: true,
          error: `Admission number "${candidate}" is already in use.${nextAvailable ? ` Next available: ${nextAvailable}` : ''}`,
          next_available: nextAvailable,
        },
        { status: 409 }
      );
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not process admission number suggestion.' },
      { status: 500 }
    );
  }
}
