import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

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

    // 1. Find the school by username (service role — parent may not have school_id yet)
    const schools = await base44.asServiceRole.entities.School.filter({ username: schoolUsername });
    if (schools.length === 0) {
      return Response.json({ error: 'No school found with this username', field: 'schoolUsername' }, { status: 400 });
    }
    const school = schools[0];

    // 2. Match student by admission_number + DOB within this school
    const students = await base44.asServiceRole.entities.Student.filter({
      school_id: school.id,
      admission_number: admissionNumber,
      date_of_birth: dateOfBirth,
    });
    if (students.length === 0) {
      return Response.json({
        error: 'No student found matching these details. Check the admission number and date of birth.',
        field: 'admissionNumber',
      }, { status: 400 });
    }
    const student = students[0];

    // 3. Prevent duplicate links
    const existingLinks = await base44.asServiceRole.entities.ParentStudentLink.filter({
      parent_email: user.email.toLowerCase().trim(),
      student_id: student.id,
    });
    if (existingLinks.length > 0) {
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

    return Response.json({
      success: true,
      school_id: school.id,
      school_name: school.name,
      student: { id: student.id, full_name: student.full_name, class_id: student.class_id },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}