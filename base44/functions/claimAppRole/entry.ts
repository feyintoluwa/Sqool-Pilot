import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// app_role and school_id are trusted by access rules, so they can no longer be
// written by the account holder. This function derives them from records the
// user cannot forge (school ownership, admin grants, teacher records, verified
// parent links) and writes them with the service role.

const sameEmail = (a, b) => String(a || '').toLowerCase().trim() === String(b || '').toLowerCase().trim();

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

      const schools = await svc.entities.School.filter({ id: schoolId });
      const school = schools[0] || null;
      if (!school) return Response.json({ error: 'School not found' }, { status: 404 });

      let allowed = school.admin_user_id === user.id || sameEmail(school.admin_email, user.email);
      if (!allowed) {
        const adminRecords = await svc.entities.SchoolAdmin.filter({ school_id: schoolId, status: 'active' });
        allowed = (adminRecords || []).some((record) => record.user_id === user.id && record.can_manage_parents === true);
      }
      if (!allowed) {
        return Response.json({ error: 'You are not allowed to manage parents for this school' }, { status: 403 });
      }

      const targets = await svc.entities.User.filter({ email });
      const target = targets[0] || null;
      if (!target || target.app_role === 'admin' || target.app_role === 'teacher') {
        return Response.json({ success: true, updated: false });
      }

      await svc.entities.User.update(target.id, withValues({ app_role: 'parent', school_id: schoolId }));
      return Response.json({ success: true, updated: true });
    }

    // School administrator: ownership or an owner-issued admin record
    if (role === 'admin') {
      const [owned, byEmail, adminRecords] = await Promise.all([
        svc.entities.School.filter({ admin_user_id: user.id }),
        svc.entities.School.filter({ admin_email: user.email }),
        svc.entities.SchoolAdmin.filter({ user_id: user.id, status: 'active' }),
      ]);

      let school = (owned || [])[0] || (byEmail || []).find((record) => sameEmail(record.admin_email, user.email)) || null;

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
        svc.entities.School.filter({ admin_user_id: user.id }),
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
      const schoolId = user.school_id || (links[0] ? links[0].school_id : null);

      await svc.entities.User.update(user.id, withValues({ app_role: 'parent', school_id: schoolId }));
      return Response.json({ app_role: 'parent', school_id: schoolId || null });
    }

    return Response.json({ error: 'Unknown role' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}