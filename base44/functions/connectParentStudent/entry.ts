import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { notifySchoolAdmins } from '../../shared/webPush.ts';
import {
  findSchoolByUsername,
  findStudentByCredentials,
  findExistingLink,
  consumeClaimAttempt,
  clearClaimAttempts,
  rateLimitResponse,
} from '../../shared/parentStudentClaim.ts';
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

    // Throttle before any lookup so the endpoint cannot be used to grind
    // through admission numbers and dates of birth.
    const limit = await consumeClaimAttempt(base44, user);
    if (limit.blocked) return Response.json(rateLimitResponse(limit), { status: 429 });

    // 1. Find the school by username (service role — parent may not have school_id yet)
    const { error: schoolError, school } = await findSchoolByUsername(base44, schoolUsername);
    if (schoolError) return Response.json(schoolError, { status: schoolError.status });

    // 2. Match the student by admission_number + DOB within this school
    const { error: studentError, student } = await findStudentByCredentials(base44, school.id, admissionNumber, dateOfBirth);
    if (studentError) return Response.json(studentError, { status: studentError.status });

    // 3. Prevent duplicate requests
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

    // 4. Record the request. It stays pending until the school approves it —
    // knowing the admission number and date of birth is not proof of guardianship.
    const createdLink = await base44.asServiceRole.entities.ParentStudentLink.create({
      school_id: school.id,
      parent_id: user.id,
      parent_email: user.email.toLowerCase().trim(),
      student_id: student.id,
      student_name: student.full_name,
      relationship: 'Guardian',
      status: 'pending',
      claimed_self: true,
    });

    await clearClaimAttempts(base44, user.id);

    // Access is rebuilt from approved links only, so this request grants nothing yet
    await syncParentStudentIds(base44, { id: user.id, email: user.email });

    // Alert all school admins immediately (in-app + high-urgency Web Push)
    const parentLabel = user.full_name || user.email;
    await notifySchoolAdmins(base44.asServiceRole, {
      schoolId: school.id,
      type: 'parent_link',
      title: 'Parent link approval needed',
      message: `${parentLabel} requested to link with ${student.full_name}. Tap to review and approve.`,
      link: '/admin/parent-links',
      refId: createdLink?.id || '',
      tag: `parent-link-${createdLink?.id || student.id}`,
    }).catch((e) => console.warn(`Parent link admin alert failed: ${e.message}`));

    return Response.json({
      success: true,
      pending_approval: true,
      message: `${school.name} must approve this link before you can see ${student.full_name}'s records.`,
      student_name: student.full_name,
      school_id: school.id,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}