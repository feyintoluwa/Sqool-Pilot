import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import {
  findSchoolByUsername,
  findStudentByCredentials,
  findExistingLink,
  getClassName,
  consumeClaimAttempt,
  clearClaimAttempts,
  rateLimitResponse,
} from '../../shared/parentStudentClaim.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const schoolUsername = (body.schoolUsername || '').toString().trim().toLowerCase();
    const admissionNumber = (body.admissionNumber || '').toString().trim();
    const dateOfBirth = (body.dateOfBirth || '').toString().trim();

    if (!schoolUsername) return Response.json({ error: 'School username is required', field: 'schoolUsername' }, { status: 400 });
    if (!admissionNumber) return Response.json({ error: 'Admission number is required', field: 'admissionNumber' }, { status: 400 });
    if (!dateOfBirth) return Response.json({ error: 'Date of birth is required', field: 'dateOfBirth' }, { status: 400 });

    // Throttle before any lookup: this endpoint answers "does this admission
    // number + date of birth exist", so unlimited guesses are not allowed.
    const limit = await consumeClaimAttempt(base44, user);
    if (limit.blocked) return Response.json(rateLimitResponse(limit), { status: 429 });

    // 1. Find the school by username
    const { error: schoolError, school } = await findSchoolByUsername(base44, schoolUsername);
    if (schoolError) return Response.json(schoolError, { status: schoolError.status });

    // 2. Match student by admission_number + DOB within this school
    const { error: studentError, student } = await findStudentByCredentials(base44, school.id, admissionNumber, dateOfBirth);
    if (studentError) return Response.json(studentError, { status: studentError.status });

    // 3. A link that is awaiting the school's decision is not a new match
    const existing = await findExistingLink(base44, user.email, student.id);
    if (existing && (existing.status || 'approved') !== 'rejected') {
      return Response.json({
        error: existing.status === 'pending'
          ? 'Your request to link this child is already waiting for the school to approve it.'
          : 'You are already linked to this child',
        field: 'admissionNumber',
        status: 400,
      }, { status: 400 });
    }

    // 4. Look up class name for display
    const className = await getClassName(base44, student.class_id);
    await clearClaimAttempts(base44, user.id);

    // Return the matched details — the link itself needs school approval, so
    // nothing is created here.
    return Response.json({
      success: true,
      requires_approval: true,
      school: { id: school.id, name: school.name },
      student: { id: student.id, full_name: student.full_name, class_id: student.class_id, class_name: className },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}