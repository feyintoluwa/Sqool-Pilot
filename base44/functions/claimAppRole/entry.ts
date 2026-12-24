import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { syncParentStudentIds } from '../../shared/parentStudentIds.ts';

// app_role, school_id and a parent's student_ids are trusted by access rules, so
// they can no longer be written by the account holder. This function derives them
// from records the user cannot forge (school ownership, admin grants, teacher
// records, verified parent links) and writes them with the service role.

const findSchool = async (svc, schoolId) => {
  try {
    const rows = await svc.entities.School.filter({ id: schoolId });
    return (rows || [])[0] || null;
  } catch (_) {
    return null;
  }
};

const canManageParents = async (svc, school, user) => {
  if (school.created_by_id === user.id) return true;
  const adminRecords = await svc.entities.SchoolAdmin.filter({ school_id: school.id, status: 'active' });
  // Only a grant stamped by the school's creator carries permissions.
  return (adminRecords || []).some(
    (record) =>
      record.user_id === user.id &&
      record.can_manage_parents === true &&
      (record.created_by_id === school.created_by_id || record.created_by === school.created_by_id)
  );
};

// A SchoolAdmin record proves authority only when the school's recorded creator
// stamped it. Creating a SchoolAdmin row is allowed for any admin-level account
// in the school, so an unstamped record (one a sub-admin minted for someone
// else) must never promote anyone — the same owner-stamp rule enforced in
// shared/authorization.ts and shared/schoolAdminAccess.ts.
const schoolFromGrant = async (svc, record, user) => {
  if (!record?.school_id) return null;
  const rows = await svc.entities.School.filter({ id: record.school_id });
  const school = rows[0] || null;
  if (!school) return null;
  const ownerStamp = school.created_by_id;
  const trusted = ownerStamp
    ? ownerStamp === record.created_by_id || ownerStamp === record.created_by || ownerStamp === user.id
    : record.is_owner === true &&
      String(record.email || '').toLowerCase() === String(user.email || '').toLowerCase();
  return trusted ? school : null;
};

const firstStampedSchool = async (svc, records, user) => {
  for (const record of records || []) {
    const school = await schoolFromGrant(svc, record, user);
    if (school) return school;
  }
  return null;
};

const withValues = (fields) => {
  const out = {};
  Object.keys(fields).forEach((key) => {
    const value = fields[key];
    if (value !== undefined && value !== null && value !== '') out[key] = value;
  });
  return out;
};

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const role = String(body.role || '').trim();

    // A school administrator linking a parent account to their school
    if (role === 'assign_parent') {
      const email = String(body.email || '').toLowerCase().trim();
      const schoolId = String(body.school_id || '').trim();
      if (!email || !schoolId) {
        return Response.json({ error: 'email and school_id are required' }, { status: 400 });
      }

      const school = await findSchool(svc, schoolId);
      if (!school) return Response.json({ error: 'School not found' }, { status: 404 });

      if (!(await canManageParents(svc, school, user))) {
        return Response.json({ error: 'You are not allowed to manage parents for this school' }, { status: 403 });
      }

      const targets = await svc.entities.User.filter({ email });
      const target = targets[0] || null;
      if (!target) {
        return Response.json({ success: true, updated: false });
      }
      // Keep staff roles/school_id untouched, while still syncing their linked children
      if (target.app_role === 'admin' || target.app_role === 'teacher') {
        const studentIds = await syncParentStudentIds(base44, { id: target.id, email });
        return Response.json({ success: true, updated: false, student_ids: studentIds });
      }

      await svc.entities.User.update(target.id, withValues({ app_role: 'parent', school_id: schoolId }));
      // The parent's linked children are derived from the verified link records
      const studentIds = await syncParentStudentIds(base44, { id: target.id, email });
      return Response.json({ success: true, updated: true, student_ids: studentIds });
    }

    // A school administrator added or removed one of a parent's child links
    if (role === 'sync_parent_links') {
      const email = String(body.email || '').toLowerCase().trim();
      const schoolId = String(body.school_id || '').trim();
      if (!email || !schoolId) {
        return Response.json({ error: 'email and school_id are required' }, { status: 400 });
      }

      const school = await findSchool(svc, schoolId);
      if (!school) return Response.json({ error: 'School not found' }, { status: 404 });
      if (!(await canManageParents(svc, school, user))) {
        return Response.json({ error: 'You are not allowed to manage parents for this school' }, { status: 403 });
      }

      const studentIds = await syncParentStudentIds(base44, { email });
      return Response.json({ success: true, student_ids: studentIds });
    }

    // School administrator: ownership or an owner-issued admin record
    if (role === 'admin') {
      // Ownership is proven only by the server-set creator of the school record —
      // the mutable admin_email / admin_user_id fields are never trusted here.
      const [owned, ownerRecords, adminRecords, adminByEmail] = await Promise.all([
        svc.entities.School.filter({ created_by_id: user.id }),
        svc.entities.SchoolAdmin.filter({ user_id: user.id, is_owner: true, status: 'active' }),
        svc.entities.SchoolAdmin.filter({ user_id: user.id, status: 'active' }),
        svc.entities.SchoolAdmin.filter({ email: user.email, status: 'active' }),
      ]);

      // Only the creator's own school, or a grant the creator stamped, counts.
      const school =
        (owned || [])[0] ||
        (await firstStampedSchool(svc, ownerRecords, user)) ||
        (await firstStampedSchool(svc, adminRecords, user)) ||
        (await firstStampedSchool(svc, adminByEmail, user));

      if (!school) {
        return Response.json({ error: 'No school is assigned to your account' }, { status: 403 });
      }

      await svc.entities.User.update(user.id, withValues({ app_role: 'admin', school_id: school.id }));
      return Response.json({ app_role: 'admin', school_id: school.id });
    }

    // Teacher: a teacher record must exist, and staff are never downgraded here
    if (role === 'teacher') {
      const [owned, adminRecords] = await Promise.all([
        svc.entities.School.filter({ created_by_id: user.id }),
        svc.entities.SchoolAdmin.filter({ user_id: user.id, status: 'active' }),
      ]);

      const ownedSchool = (owned || [])[0] || null;
      const grantedSchool = await firstStampedSchool(svc, adminRecords, user);
      if (ownedSchool || grantedSchool) {
        const schoolId = ownedSchool ? ownedSchool.id : grantedSchool.id;
        await svc.entities.User.update(user.id, withValues({ app_role: 'admin', school_id: schoolId }));
        return Response.json({ app_role: 'admin', school_id: schoolId });
      }

      const teachers = (await svc.entities.Teacher.filter({ user_id: user.id }) || []).filter(
        (t) => t.is_archived !== true && t.status !== 'inactive'
      );
      let teacher = teachers[0] || null;
      if (!teacher) {
        const byEmail = (await svc.entities.Teacher.filter({ email: user.email }) || []).filter(
          (t) => t.is_archived !== true && t.status !== 'inactive'
        );
        teacher = byEmail[0] || null;
      }
      if (!teacher) {
        return Response.json({ error: 'No active teacher record is linked to your account' }, { status: 403 });
      }

      await svc.entities.User.update(
        user.id,
        withValues({ app_role: 'teacher', school_id: teacher.school_id, teacher_id: teacher.id })
      );
      return Response.json({ app_role: 'teacher', school_id: teacher.school_id, teacher_id: teacher.id });
    }

    // Parent: self signup, plus a school only once a verified child link exists
    if (role === 'parent') {
      if (user.app_role === 'admin' || user.app_role === 'teacher') {
        return Response.json({ error: 'This account already belongs to a school as staff' }, { status: 403 });
      }

      const links = await svc.entities.ParentStudentLink.filter({
        parent_email: String(user.email || '').toLowerCase().trim(),
      });
      // Only a school-approved link attaches the parent to a school; a pending
      // request is attached by the school when it approves.
      const approvedSchoolId = (links || []).find(
        (link) => !link.status || link.status === 'approved'
      )?.school_id;
      const schoolId = user.school_id || approvedSchoolId || null;

      await svc.entities.User.update(user.id, withValues({ app_role: 'parent', school_id: schoolId }));
      const studentIds = await syncParentStudentIds(base44, { id: user.id, email: user.email });
      return Response.json({ app_role: 'parent', school_id: schoolId || null, student_ids: studentIds });
    }

    return Response.json({ error: 'Unknown role' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}