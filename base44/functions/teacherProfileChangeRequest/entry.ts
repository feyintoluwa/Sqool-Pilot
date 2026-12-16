import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { sendPushToRecipients } from '../../shared/webPush.ts';

const toArray = (res: any) => (Array.isArray(res) ? res : res?.items || []);
const lower = (v: any) => String(v || '').trim().toLowerCase();

const ALLOWED_FIELDS = ['full_name', 'email', 'phone', 'address', 'emergency_contacts'] as const;

function sanitizeEmergencyContacts(raw: any) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c: any, idx: number) => ({
      id: String(c?.id || `ec-${idx + 1}`).trim(),
      name: String(c?.name || '').trim().slice(0, 120),
      relationship: String(c?.relationship || '').trim().slice(0, 60),
      phone: String(c?.phone || '').trim().slice(0, 40),
      is_primary: Boolean(c?.is_primary || idx === 0),
    }))
    .filter((c) => c.name || c.phone);
}

function normalizeProfileSnapshot(src: any) {
  return {
    full_name: String(src?.full_name || '').trim().slice(0, 160),
    email: lower(src?.email || '').slice(0, 160),
    phone: String(src?.phone || '').trim().slice(0, 40),
    address: String(src?.address || '').trim().slice(0, 300),
    emergency_contacts: sanitizeEmergencyContacts(src?.emergency_contacts),
  };
}

function contactsEqual(a: any[], b: any[]) {
  const norm = (arr: any[]) =>
    (arr || []).map((c) => ({
      name: String(c?.name || '').trim(),
      relationship: String(c?.relationship || '').trim(),
      phone: String(c?.phone || '').trim(),
      is_primary: Boolean(c?.is_primary),
    }));
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

async function verifyCanManageTeachers(svc: any, user: any, schoolId: string) {
  if (!user) return { ok: false, status: 401, error: 'Unauthorized' };
  if (!schoolId) return { ok: false, status: 400, error: 'school_id is required' };

  const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
  const school = schools[0] || null;
  if (!school) return { ok: false, status: 404, error: 'School not found' };

  if (user.role === 'admin') return { ok: true, school };
  if (school.created_by_id && school.created_by_id === user.id) return { ok: true, school };

  const email = lower(user.email);
  const grants = toArray(
    await svc.entities.SchoolAdmin.filter({ school_id: schoolId, status: 'active' }).catch(() => [])
  );
  const matched = grants.find(
    (g: any) =>
      (g.user_id === user.id || (email && lower(g.email) === email)) &&
      (!school.created_by_id || g.created_by_id === school.created_by_id)
  );
  if (matched && (matched.can_manage_teachers === true || matched.is_owner === true)) {
    return { ok: true, school };
  }

  return { ok: false, status: 403, error: 'Only authorized School Administrators can review staff profile changes.' };
}

async function resolveOwnTeacher(svc: any, user: any, requestedTeacherId?: string) {
  const email = lower(user?.email);
  const [byUserId, byEmail] = await Promise.all([
    svc.entities.Teacher.filter({ user_id: user.id }).then(toArray).catch(() => []),
    email ? svc.entities.Teacher.filter({ email }).then(toArray).catch(() => []) : Promise.resolve([]),
  ]);

  const candidates = [...byUserId, ...byEmail].filter(
    (t: any) => t && t.is_archived !== true && t.status !== 'inactive'
  );
  if (requestedTeacherId) {
    const matched = candidates.find((t: any) => t.id === requestedTeacherId);
    if (matched) return matched;
  }
  if (user.school_id) {
    const inSchool = candidates.find((t: any) => t.school_id === user.school_id);
    if (inSchool) return inSchool;
  }
  return candidates[0] || null;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 || e?.status === 403 ? null : Promise.reject(e)));
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'my_status').trim();

    if (action === 'my_status') {
      const teacher = await resolveOwnTeacher(svc, user, body.teacher_id);
      if (!teacher) {
        return Response.json({ teacher: null, requests: [] });
      }
      const requests = toArray(
        await svc.entities.TeacherProfileChangeRequest.filter({
          school_id: teacher.school_id,
          teacher_id: teacher.id,
        }).catch(() => [])
      ).sort((a: any, b: any) =>
        String(b.created_date || '').localeCompare(String(a.created_date || ''))
      );

      return Response.json({
        teacher: {
          id: teacher.id,
          school_id: teacher.school_id,
          full_name: teacher.full_name || '',
          email: teacher.email || '',
          phone: teacher.phone || '',
          address: teacher.address || '',
          emergency_contacts: sanitizeEmergencyContacts(teacher.emergency_contacts),
        },
        requests: requests.slice(0, 10),
      });
    }

    if (action === 'submit') {
      const teacher = await resolveOwnTeacher(svc, user, body.teacher_id);
      if (!teacher) {
        return Response.json({ error: 'Active staff profile not found.' }, { status: 404 });
      }

      const currentValues = normalizeProfileSnapshot(teacher);
      const requestedChanges = normalizeProfileSnapshot(body.changes || {});

      if (!requestedChanges.full_name) {
        return Response.json({ error: 'Full name is required.' }, { status: 400 });
      }
      if (!requestedChanges.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedChanges.email)) {
        return Response.json({ error: 'A valid email address is required.' }, { status: 400 });
      }

      const changedFields: string[] = [];
      for (const key of ALLOWED_FIELDS) {
        if (key === 'emergency_contacts') {
          if (!contactsEqual(currentValues.emergency_contacts, requestedChanges.emergency_contacts)) {
            changedFields.push(key);
          }
        } else if (currentValues[key] !== requestedChanges[key]) {
          changedFields.push(key);
        }
      }

      if (changedFields.length === 0) {
        return Response.json({ error: 'No changes detected in your profile.' }, { status: 400 });
      }

      // Check email uniqueness inside the school if email changed
      if (changedFields.includes('email')) {
        const allStaff = toArray(
          await svc.entities.Teacher.filter({ school_id: teacher.school_id }).catch(() => [])
        );
        const collision = allStaff.find(
          (t: any) =>
            t.id !== teacher.id &&
            t.is_archived !== true &&
            lower(t.email) === requestedChanges.email
        );
        if (collision) {
          return Response.json(
            { error: `Another staff member (${collision.full_name}) already uses ${requestedChanges.email}.` },
            { status: 409 }
          );
        }
      }

      // Supersede any existing pending request for this teacher so there is only 1 active pending request
      const existingPending = toArray(
        await svc.entities.TeacherProfileChangeRequest.filter({
          school_id: teacher.school_id,
          teacher_id: teacher.id,
          status: 'pending',
        }).catch(() => [])
      );
      for (const oldReq of existingPending) {
        await svc.entities.TeacherProfileChangeRequest.update(oldReq.id, {
          status: 'cancelled',
          review_note: 'Superseded by newer profile update request',
        }).catch(() => {});
      }

      const reason = String(body.reason || '').trim().slice(0, 300);
      const created = await svc.entities.TeacherProfileChangeRequest.create({
        school_id: teacher.school_id,
        teacher_id: teacher.id,
        user_id: user.id,
        teacher_name: teacher.full_name || user.full_name || user.email,
        current_values: currentValues,
        requested_changes: requestedChanges,
        changed_fields: changedFields,
        reason,
        status: 'pending',
      });

      // Notify school admins in-app + Web Push
      const [schools, admins] = await Promise.all([
        svc.entities.School.filter({ id: teacher.school_id }).then(toArray).catch(() => []),
        svc.entities.SchoolAdmin.filter({ school_id: teacher.school_id, status: 'active' })
          .then(toArray)
          .catch(() => []),
      ]);
      const school = schools[0] || null;
      const adminEmails = new Set<string>();
      if (school?.admin_email) adminEmails.add(lower(school.admin_email));
      for (const a of admins) {
        if (a?.email && (a.is_owner || a.can_manage_teachers)) {
          adminEmails.add(lower(a.email));
        }
      }

      const summaryFields = changedFields
        .map((f) =>
          f === 'full_name'
            ? 'name'
            : f === 'emergency_contacts'
              ? 'emergency contact'
              : f
        )
        .join(', ');

      for (const email of adminEmails) {
        await svc.entities.Notification.create({
          school_id: teacher.school_id,
          recipient_email: email,
          recipient_role: 'admin',
          type: 'staff_profile',
          title: `Staff Profile Edit Request · ${teacher.full_name}`,
          message: `${teacher.full_name} requested to update ${summaryFields}. Review and approve in Teachers.`,
          ref_id: created?.id || teacher.id,
          link: '/admin/teachers',
          is_read: false,
        }).catch(() => {});
      }

      if (adminEmails.size > 0) {
        await sendPushToRecipients(svc, {
          schoolId: teacher.school_id,
          emails: [...adminEmails],
          title: `Profile Approval Needed · ${teacher.full_name}`,
          body: `${teacher.full_name} requested changes to ${summaryFields}.`,
          url: '/admin/teachers',
          tag: `staff-profile-${teacher.id}`,
        }).catch(() => {});
      }

      await svc.entities.AuditLog.create({
        school_id: teacher.school_id,
        actor_email: user.email || '',
        action: 'request_teacher_profile_change',
        entity_type: 'TeacherProfileChangeRequest',
        entity_id: created?.id || '',
        details: `${teacher.full_name} requested profile update (${changedFields.join(', ')})`,
      }).catch(() => {});

      return Response.json({ success: true, request: created });
    }

    if (action === 'withdraw') {
      const requestId = String(body.request_id || '').trim();
      const teacher = await resolveOwnTeacher(svc, user, body.teacher_id);
      if (!teacher || !requestId) {
        return Response.json({ error: 'request_id is required' }, { status: 400 });
      }
      const rows = toArray(
        await svc.entities.TeacherProfileChangeRequest.filter({
          id: requestId,
          school_id: teacher.school_id,
          teacher_id: teacher.id,
        }).catch(() => [])
      );
      const reqRow = rows[0];
      if (!reqRow || reqRow.status !== 'pending') {
        return Response.json({ error: 'Pending request not found' }, { status: 404 });
      }
      await svc.entities.TeacherProfileChangeRequest.update(reqRow.id, {
        status: 'cancelled',
        review_note: 'Withdrawn by staff member',
      });
      return Response.json({ success: true });
    }

    if (action === 'list_pending') {
      const schoolId = String(body.school_id || user.school_id || '').trim();
      const auth = await verifyCanManageTeachers(svc, user, schoolId);
      if (!auth.ok) {
        return Response.json({ error: auth.error }, { status: auth.status });
      }
      const filter: Record<string, any> = { school_id: schoolId, status: 'pending' };
      if (body.teacher_id) filter.teacher_id = String(body.teacher_id).trim();
      const pending = toArray(
        await svc.entities.TeacherProfileChangeRequest.filter(filter).catch(() => [])
      ).sort((a: any, b: any) =>
        String(b.created_date || '').localeCompare(String(a.created_date || ''))
      );
      return Response.json({ requests: pending });
    }

    if (action === 'review') {
      const requestId = String(body.request_id || '').trim();
      const decision = String(body.decision || '').trim();
      const reviewNote = String(body.review_note || '').trim().slice(0, 300);
      if (!requestId || !['approve', 'reject'].includes(decision)) {
        return Response.json({ error: 'request_id and valid decision (approve/reject) are required' }, { status: 400 });
      }

      const rows = toArray(
        await svc.entities.TeacherProfileChangeRequest.filter({ id: requestId }).catch(() => [])
      );
      const reqRow = rows[0];
      if (!reqRow) {
        return Response.json({ error: 'Change request not found' }, { status: 404 });
      }
      if (reqRow.status !== 'pending') {
        return Response.json({ error: `This request has already been ${reqRow.status}.` }, { status: 409 });
      }

      const auth = await verifyCanManageTeachers(svc, user, reqRow.school_id);
      if (!auth.ok) {
        return Response.json({ error: auth.error }, { status: auth.status });
      }

      const teacherRows = toArray(
        await svc.entities.Teacher.filter({ id: reqRow.teacher_id, school_id: reqRow.school_id }).catch(() => [])
      );
      const teacher = teacherRows[0];
      if (!teacher) {
        return Response.json({ error: 'Staff record not found' }, { status: 404 });
      }

      const reviewerLabel = user.full_name ? `${user.full_name} (${user.email})` : user.email;
      const now = new Date().toISOString();

      if (decision === 'approve') {
        const next = normalizeProfileSnapshot(reqRow.requested_changes || {});
        const changedFields = Array.isArray(reqRow.changed_fields) ? reqRow.changed_fields : [...ALLOWED_FIELDS];

        if (changedFields.includes('email') && next.email) {
          const allStaff = toArray(
            await svc.entities.Teacher.filter({ school_id: reqRow.school_id }).catch(() => [])
          );
          const collision = allStaff.find(
            (t: any) =>
              t.id !== teacher.id &&
              t.is_archived !== true &&
              lower(t.email) === next.email
          );
          if (collision) {
            return Response.json(
              { error: `Cannot approve: ${collision.full_name} already uses email ${next.email}.` },
              { status: 409 }
            );
          }
        }

        const teacherPatch: Record<string, any> = {};
        if (changedFields.includes('full_name') && next.full_name) {
          teacherPatch.full_name = next.full_name.toUpperCase();
        }
        if (changedFields.includes('email') && next.email) {
          teacherPatch.email = next.email;
        }
        if (changedFields.includes('phone')) {
          teacherPatch.phone = next.phone;
        }
        if (changedFields.includes('address')) {
          teacherPatch.address = next.address;
        }
        if (changedFields.includes('emergency_contacts')) {
          teacherPatch.emergency_contacts = next.emergency_contacts;
        }

        await svc.entities.Teacher.update(teacher.id, teacherPatch);

        // Keep any matching SchoolAdmin record's email/name in sync if updated
        if (teacherPatch.email || teacherPatch.full_name) {
          const grants = toArray(
            await svc.entities.SchoolAdmin.filter({ school_id: reqRow.school_id }).catch(() => [])
          );
          const matchingGrant = grants.find(
            (g: any) =>
              (teacher.user_id && g.user_id === teacher.user_id) ||
              (teacher.email && lower(g.email) === lower(teacher.email))
          );
          if (matchingGrant) {
            await svc.entities.SchoolAdmin.update(matchingGrant.id, {
              ...(teacherPatch.email ? { email: teacherPatch.email } : {}),
              ...(teacherPatch.full_name ? { full_name: teacherPatch.full_name } : {}),
            }).catch(() => {});
          }
        }

        await svc.entities.TeacherProfileChangeRequest.update(reqRow.id, {
          status: 'approved',
          reviewed_by: reviewerLabel,
          reviewed_at: now,
          review_note: reviewNote,
        });

        const notifyEmails = [...new Set([lower(teacher.email), lower(teacherPatch.email)].filter(Boolean))];
        for (const em of notifyEmails) {
          await svc.entities.Notification.create({
            school_id: reqRow.school_id,
            recipient_email: em,
            recipient_role: 'teacher',
            type: 'staff_profile',
            title: 'Profile update approved',
            message: `Your profile changes have been approved by ${auth.school.name || 'your School Admin'}.`,
            ref_id: reqRow.id,
            link: '/teacher/settings',
            is_read: false,
          }).catch(() => {});
        }
        await sendPushToRecipients(svc, {
          schoolId: reqRow.school_id,
          userIds: teacher.user_id ? [teacher.user_id] : [],
          emails: notifyEmails,
          title: 'Profile Update Approved',
          body: `Your requested profile changes have been approved.`,
          url: '/teacher/settings',
          tag: `staff-profile-decision-${reqRow.id}`,
        }).catch(() => {});

        await svc.entities.AuditLog.create({
          school_id: reqRow.school_id,
          actor_email: user.email || '',
          action: 'approve_teacher_profile_change',
          entity_type: 'Teacher',
          entity_id: teacher.id,
          details: `Approved profile changes (${changedFields.join(', ')}) for ${teacher.full_name}`,
        }).catch(() => {});

        return Response.json({ success: true, status: 'approved' });
      } else {
        await svc.entities.TeacherProfileChangeRequest.update(reqRow.id, {
          status: 'rejected',
          reviewed_by: reviewerLabel,
          reviewed_at: now,
          review_note: reviewNote,
        });

        if (teacher.email) {
          await svc.entities.Notification.create({
            school_id: reqRow.school_id,
            recipient_email: lower(teacher.email),
            recipient_role: 'teacher',
            type: 'staff_profile',
            title: 'Profile update not approved',
            message: reviewNote
              ? `Your profile change request was declined: ${reviewNote}`
              : `Your profile change request was declined by ${auth.school.name || 'your School Admin'}.`,
            ref_id: reqRow.id,
            link: '/teacher/settings',
            is_read: false,
          }).catch(() => {});
        }
        await sendPushToRecipients(svc, {
          schoolId: reqRow.school_id,
          userIds: teacher.user_id ? [teacher.user_id] : [],
          emails: teacher.email ? [lower(teacher.email)] : [],
          title: 'Profile Update Declined',
          body: reviewNote || 'Your profile change request was declined by the School Admin.',
          url: '/teacher/settings',
          tag: `staff-profile-decision-${reqRow.id}`,
        }).catch(() => {});

        await svc.entities.AuditLog.create({
          school_id: reqRow.school_id,
          actor_email: user.email || '',
          action: 'reject_teacher_profile_change',
          entity_type: 'Teacher',
          entity_id: teacher.id,
          details: `Rejected profile change request for ${teacher.full_name}${reviewNote ? `: ${reviewNote}` : ''}`,
        }).catch(() => {});

        return Response.json({ success: true, status: 'rejected' });
      }
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not process profile change request.' },
      { status: 500 }
    );
  }
}
