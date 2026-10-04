// Shared parent-student claim logic used by claimStudent and verifyStudentForParent.
// Extracted so both functions use identical school lookup, student matching, and duplicate-link checks.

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

export async function checkExistingLink(base44, parentEmail, studentId) {
  const existingLinks = await base44.asServiceRole.entities.ParentStudentLink.filter({
    parent_email: parentEmail.toLowerCase().trim(),
    student_id: studentId,
  });
  return existingLinks.length > 0;
}

export async function getClassName(base44, classId) {
  if (!classId) return '';
  const classes = await base44.asServiceRole.entities.Class.filter({ id: classId });
  return classes[0]?.name || '';
}