// Shared parent-student claim logic used by claimStudent, connectParentStudent
// and verifyStudentForParent: identical school lookup, student matching,
// duplicate-link checks and the guessing throttle.

export async function findSchoolByUsername(base44, schoolUsername) {
  const schools = await base44.asServiceRole.entities.School.filter({ username: schoolUsername });
  if (schools.length === 0) {
    return { error: { error: 'No school found with this username', field: 'schoolUsername', status: 400 }, school: null };
  }
  return { error: null, school: schools[0] };
}

export async function findStudentByCredentials(base44, schoolId, admissionNumber, dateOfBirth) {
  const students = await base44.asServiceRole.entities.Student.filter({
    school_id: schoolId,
    admission_number: admissionNumber,
    date_of_birth: dateOfBirth,
  });
  if (students.length === 0) {
    return {
      error: {
        error: 'No student found matching these details. Check the admission number and date of birth.',
        field: 'admissionNumber',
        status: 400,
      },
      student: null,
    };
  }
  return { error: null, student: students[0] };
}

/** The parent's existing link to this student, if there is one (pending or approved). */
export async function findExistingLink(base44, parentEmail, studentId) {
  const existingLinks = await base44.asServiceRole.entities.ParentStudentLink.filter({
    parent_email: parentEmail.toLowerCase().trim(),
    student_id: studentId,
  });
  return existingLinks[0] || null;
}

export async function getClassName(base44, classId) {
  if (!classId) return '';
  const classes = await base44.asServiceRole.entities.Class.filter({ id: classId });
  return classes[0]?.name || '';
}

// A claim can only be proved by details a school prints on its own records
// (username, admission number, date of birth), so an unthrottled endpoint lets
// anyone guess their way towards a child. Attempts are counted per account on
// the user's own record and written with the service role; a matched claim
// clears the counter.
export const CLAIM_MAX_ATTEMPTS = 5;
export const CLAIM_WINDOW_MINUTES = 15;
export const CLAIM_LOCK_MINUTES = 30;
const MINUTE_MS = 60 * 1000;

export async function consumeClaimAttempt(base44, user) {
  const svc = base44.asServiceRole;
  const rows = await svc.entities.User.filter({ id: user.id });
  const record = rows[0];
  if (!record) return { blocked: false };

  const now = Date.now();
  const lockedUntil = record.claim_locked_until ? Date.parse(record.claim_locked_until) : 0;
  if (lockedUntil && lockedUntil > now) {
    return {
      blocked: true,
      retryAfterMinutes: Math.max(1, Math.ceil((lockedUntil - now) / MINUTE_MS)),
    };
  }

  const windowStart = record.claim_window_started_at ? Date.parse(record.claim_window_started_at) : 0;
  const inWindow = !!windowStart && now - windowStart < CLAIM_WINDOW_MINUTES * MINUTE_MS;
  const attempts = (inWindow ? Number(record.claim_attempts) || 0 : 0) + 1;

  const update: any = {
    claim_attempts: attempts,
    claim_window_started_at: new Date(inWindow ? windowStart : now).toISOString(),
  };

  if (attempts >= CLAIM_MAX_ATTEMPTS) {
    update.claim_locked_until = new Date(now + CLAIM_LOCK_MINUTES * MINUTE_MS).toISOString();
    await svc.entities.User.update(record.id, update);
    return { blocked: true, retryAfterMinutes: CLAIM_LOCK_MINUTES };
  }

  await svc.entities.User.update(record.id, update);
  return { blocked: false, remaining: CLAIM_MAX_ATTEMPTS - attempts };
}

export async function clearClaimAttempts(base44, userId) {
  if (!userId) return;
  await base44.asServiceRole.entities.User.update(userId, {
    claim_attempts: 0,
    claim_window_started_at: null,
    claim_locked_until: null,
  });
}

export function rateLimitResponse(limit) {
  const minutes = limit?.retryAfterMinutes || CLAIM_LOCK_MINUTES;
  return {
    error: `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    status: 429,
  };
}