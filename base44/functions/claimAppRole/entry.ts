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
  return (adminRecords || []).some((record) => record.user_id === user.id && record.can_manage_parents === true);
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
      if (!target || target.app_role === 'admin' || target.app_role === 'teacher') {
        return Response.json({ success: true, updated: false });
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
      const [owned, ownerRecords, adminRecords] = await Promise.all([
        svc.entities.School.filter({ created_by_id: user.id }),
        svc.entities.SchoolAdmin.filter({ user_id: user.id, is_owner: true, status: 'active' }),
        svc.entities.SchoolAdmin.filter({ user_id: user.id, status: 'active' }),
      ]);

      let school = (owned || [])[0] || null;

      if (!school) {
        const ownerRecord = (ownerRecords || []).find((record) => record.school_id);
        if (ownerRecord) {
          const schools = await svc.entities.School.filter({ id: ownerRecord.school_id });
          school = schools[0] || null;
        }
      }

      if (!school) {
        const invited = (adminRecords || []).find((record) => record.school_id);
        if (invited) {
          const schools = await svc.entities.School.filter({ id: invited.school_id });
          school = schools[0] || null;
        }
      }
      if (!school) {
        const invitedByEmail = await svc.entities.SchoolAdmin.filter({ email: user.email, status: 'active' });
        const record = (invitedByEmail || []).find((item) => item.school_id);
        if (record) {
          const schools = await svc.entities.School.filter({ id: record.school_id });
          school = schools[0] || null;
        }
      }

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
      const adminRecord = (adminRecords || []).find((record) => record.school_id);
      if (ownedSchool || adminRecord) {
        const schoolId = ownedSchool ? ownedSchool.id : adminRecord.school_id;
        await svc.entities.User.update(user.id, withValues({ app_role: 'admin', school_id: schoolId }));
        return Response.json({ app_role: 'admin', school_id: schoolId });
      }

      const teachers = await svc.entities.Teacher.filter({ user_id: user.id });
      let teacher = teachers[0] || null;
      if (!teacher) {
        const byEmail = await svc.entities.Teacher.filter({ email: user.email });
        teacher = byEmail[0] || null;
      }
      if (!teacher) {
        return Response.json({ error: 'No teacher record is linked to your account' }, { status: 403 });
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