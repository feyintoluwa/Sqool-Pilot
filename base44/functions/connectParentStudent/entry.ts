import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { findSchoolByUsername, findStudentByCredentials, checkExistingLink } from '../../shared/parentStudentClaim.ts';
import { syncParentStudentIds } from '../../shared/parentStudentIds.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const schoolUsername = (body.schoolUsername || '').toString().trim().toLowerCase();
    const admissionNumber = (body.admissionNumber || '').toString().trim();
    const dateOfBirth = (body.dateOfBirth || '').toString().trim();

    // A client-supplied student id is never trusted. The caller must prove knowledge of the
    // child's school username + admission number + date of birth, the same proof used to
    // search for the child, and the student is resolved server-side from those details.
    if (!schoolUsername) return Response.json({ error: 'School username is required', field: 'schoolUsername' }, { status: 400 });
    if (!admissionNumber) return Response.json({ error: 'Admission number is required', field: 'admissionNumber' }, { status: 400 });
    if (!dateOfBirth) return Response.json({ error: 'Date of birth is required', field: 'dateOfBirth' }, { status: 400 });

    // 1. Find the school by username (service role — parent may not have school_id yet)
    const { error: schoolError, school } = await findSchoolByUsername(base44, schoolUsername);
    if (schoolError) return Response.json(schoolError, { status: schoolError.status });

    // 2. Match the student by admission_number + DOB within this school
    const { error: studentError, student } = await findStudentByCredentials(base44, school.id, admissionNumber, dateOfBirth);
    if (studentError) return Response.json(studentError, { status: studentError.status });

    // 3. Prevent duplicate links
    const alreadyLinked = await checkExistingLink(base44, user.email, student.id);
    if (alreadyLinked) {
      return Response.json({ error: 'You are already linked to this child', field: 'admissionNumber' }, { status: 400 });
    }

    // 4. Create the link
    await base44.asServiceRole.entities.ParentStudentLink.create({
      school_id: school.id,
      parent_id: user.id,
      parent_email: user.email.toLowerCase().trim(),
      student_id: student.id,
      student_name: student.full_name,
      relationship: 'Guardian',
    });

    // The parent's linked children are derived from the verified link records
    await syncParentStudentIds(base44, { id: user.id, email: user.email });

    return Response.json({
      success: true,
      student_name: student.full_name,
      school_id: school.id,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}