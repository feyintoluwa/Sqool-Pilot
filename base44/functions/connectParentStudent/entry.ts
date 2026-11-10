import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { syncParentStudentIds } from '../../shared/parentStudentIds.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const studentId = (body.studentId || '').toString().trim();
    if (!studentId) return Response.json({ error: 'Student ID is required' }, { status: 400 });

    // 1. Find the student (service role — parent may not have school_id yet)
    const students = await base44.asServiceRole.entities.Student.filter({ id: studentId });
    if (students.length === 0) {
      return Response.json({ error: 'Student not found' }, { status: 400 });
    }
    const student = students[0];

    // 2. Prevent duplicate links
    const existingLinks = await base44.asServiceRole.entities.ParentStudentLink.filter({
      parent_email: user.email.toLowerCase().trim(),
      student_id: student.id,
    });
    if (existingLinks.length > 0) {
      return Response.json({ error: 'You are already linked to this child' }, { status: 400 });
    }

    // 3. Create the link
    await base44.asServiceRole.entities.ParentStudentLink.create({
      school_id: student.school_id,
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
      school_id: student.school_id,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}