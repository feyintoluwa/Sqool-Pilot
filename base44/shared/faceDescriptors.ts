// Shared helpers for the teacher face-descriptor store.
//
// Descriptors live in their own entity (TeacherFaceDescriptor) instead of fields
// on the Teacher record: the Teacher record is readable by everyone in a school,
// while the descriptor entity only lets an admin of that school, or the teacher
// the descriptor belongs to, read it. All writes go through the service role
// inside backend functions, so a client can never plant or alter a descriptor.

export async function getTeacherDescriptor(base44, teacherId) {
  const records = await base44.asServiceRole.entities.TeacherFaceDescriptor.filter({ teacher_id: teacherId });
  return records?.[0] || null;
}

// `certified` marks a template derived from a photo a school admin approved.
// Only the approval flow (reviewTeacherPhoto) and the admin descriptor generator
// pass it; nothing a teacher's browser sends can produce a certified template.
export async function saveTeacherDescriptor(base44, { school_id, teacher_id, embedding, source = 'enrollment', certified = false }) {
  if (!Array.isArray(embedding) || embedding.length !== 128) {
    throw new Error('Invalid face descriptor');
  }

  const now = new Date().toISOString();
  const payload = {
    school_id,
    teacher_id,
    embedding,
    model: 'facenet-v1',
    source,
    captured_at: now,
    ...(certified ? { certified_at: now } : {}),
  };

  const existing = await getTeacherDescriptor(base44, teacher_id);
  if (existing) {
    return await base44.asServiceRole.entities.TeacherFaceDescriptor.update(existing.id, payload);
  }
  return await base44.asServiceRole.entities.TeacherFaceDescriptor.create(payload);
}

export async function deleteTeacherDescriptor(base44, teacherId) {
  await base44.asServiceRole.entities.TeacherFaceDescriptor.deleteMany({ teacher_id: teacherId });
}