import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isApprovedLink } from '../../shared/parentStudentIds.ts';
import { isR2Key, presignObject } from '../../shared/r2Storage.ts';
import { sendPushToRecipients } from '../../shared/webPush.ts';
import { requireSchoolFeature } from '../../shared/subscriptionGates.ts';
import { logWorkspaceIntegration } from '../../shared/base44Usage.ts';

const toArray = (r: any) => (Array.isArray(r) ? r : r?.items || []);
const lower = (v: any) => String(v || '').trim().toLowerCase();

function todayLagosIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function nowLagosTime(): string {
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: 'Africa/Lagos',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());
}

function generateSixDigitCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const val = ((bytes[0] << 16) | (bytes[1] << 8) | bytes[2]) % 900000;
  return String(100000 + val);
}

async function getApprovedParentLinks(svc: any, email: string) {
  if (!email) return [];
  const links = toArray(
    await svc.entities.ParentStudentLink.filter({ parent_email: email }).catch(() => [])
  );
  return links.filter(isApprovedLink);
}

async function isSchoolStaffOrAdmin(svc: any, user: any, schoolId: string): Promise<boolean> {
  if (!user || !schoolId) return false;
  if (user.role === 'admin') return true;
  const email = lower(user.email);
  const [schools, admins, teachers] = await Promise.all([
    svc.entities.School.filter({ id: schoolId }).catch(() => []),
    svc.entities.SchoolAdmin.filter({ school_id: schoolId }).catch(() => []),
    svc.entities.Teacher.filter({ school_id: schoolId }).catch(() => []),
  ]);
  const school = toArray(schools)[0];
  if (school?.created_by_id && school.created_by_id === user.id) return true;
  if (school?.admin_email && lower(school.admin_email) === email) return true;

  if (
    toArray(admins).some(
      (a: any) =>
        a.is_active !== false &&
        a.status !== 'revoked' &&
        (a.user_id === user.id || (email && lower(a.email) === email))
    )
  ) {
    return true;
  }

  return toArray(teachers).some(
    (t: any) =>
      !t.is_archived &&
      t.status !== 'inactive' &&
      (t.user_id === user.id || (email && lower(t.email) === email))
  );
}

async function ensureStudentDailyCode(svc: any, schoolId: string, studentId: string, parentEmail: string, forceNew = false) {
  const today = todayLagosIso();
  const rows = toArray(
    await svc.entities.AuthorizedPickup.filter({
      school_id: schoolId,
      student_id: studentId,
    }).catch(() => [])
  );
  const activeRows = rows.filter((r: any) => r.is_active !== false);

  // Use existing today's code if available and not forcing regeneration
  const currentWithCode = activeRows.find((r: any) => r.daily_code && r.daily_code_date === today);
  if (currentWithCode && !forceNew) {
    return { code: currentWithCode.daily_code, date: today, list: activeRows };
  }

  const newCode = generateSixDigitCode();

  if (activeRows.length > 0) {
    await Promise.all(
      activeRows.map((r: any) =>
        svc.entities.AuthorizedPickup.update(r.id, {
          daily_code: newCode,
          daily_code_date: today,
        }).catch(() => {})
      )
    );
    const updatedList = activeRows.map((r: any) => ({
      ...r,
      daily_code: newCode,
      daily_code_date: today,
    }));
    return { code: newCode, date: today, list: updatedList };
  }

  // Create default parent record as the primary authorized pickup holder so code is persisted
  const defaultHolder = await svc.entities.AuthorizedPickup.create({
    school_id: schoolId,
    student_id: studentId,
    parent_email: parentEmail,
    full_name: 'Primary Parent / Guardian',
    relationship: 'Parent',
    phone: '',
    daily_code: newCode,
    daily_code_date: today,
    is_active: true,
    notes: 'Default primary guardian pass',
  });
  return { code: newCode, date: today, list: [defaultHolder] };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').trim();
    const userEmail = lower(user.email);

    // ── PARENT: List authorized pickups, daily code & pickup logs for a child ─
    if (action === 'list_parent') {
      const studentId = String(body.student_id || '').trim();
      const links = await getApprovedParentLinks(svc, userEmail);
      const link = links.find((l: any) => l.student_id === studentId);
      if (!link) return Response.json({ error: 'Forbidden: student not linked to your account' }, { status: 403 });

      const schoolId = link.school_id;
      const gateErr = await requireSchoolFeature(
        svc,
        schoolId,
        'safePickupPass',
        'School Gate Safe Pickup Pass'
      );
      if (gateErr) return gateErr;

      const [{ code, date, list }, logs] = await Promise.all([
        ensureStudentDailyCode(svc, schoolId, studentId, userEmail, false),
        svc.entities.PickupLog.filter({ school_id: schoolId, student_id: studentId }, '-created_date', 25).catch(() => []),
      ]);

      return Response.json({
        daily_code: code,
        daily_code_date: date,
        authorized_pickups: list,
        logs: toArray(logs),
      });
    }

    // ── PARENT: Regenerate today's 6-digit pickup code ───────────────────────
    if (action === 'regenerate_code') {
      const studentId = String(body.student_id || '').trim();
      const links = await getApprovedParentLinks(svc, userEmail);
      const link = links.find((l: any) => l.student_id === studentId);
      if (!link) return Response.json({ error: 'Forbidden' }, { status: 403 });

      const gateErr = await requireSchoolFeature(
        svc,
        link.school_id,
        'safePickupPass',
        'School Gate Safe Pickup Pass'
      );
      if (gateErr) return gateErr;

      const res = await ensureStudentDailyCode(svc, link.school_id, studentId, userEmail, true);
      return Response.json({ success: true, daily_code: res.code, daily_code_date: res.date });
    }

    // ── PARENT: Add an authorized pickup person ──────────────────────────────
    if (action === 'add_authorized') {
      const studentId = String(body.student_id || '').trim();
      const fullName = String(body.full_name || '').trim().slice(0, 120);
      const relationship = String(body.relationship || 'Guardian').trim().slice(0, 40);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const notes = String(body.notes || '').trim().slice(0, 200);

      if (fullName.length < 2) {
        return Response.json({ error: 'Enter the pickup person full name.' }, { status: 400 });
      }
      const links = await getApprovedParentLinks(svc, userEmail);
      const link = links.find((l: any) => l.student_id === studentId);
      if (!link) return Response.json({ error: 'Forbidden' }, { status: 403 });

      const { code, date } = await ensureStudentDailyCode(svc, link.school_id, studentId, userEmail, false);
      const created = await svc.entities.AuthorizedPickup.create({
        school_id: link.school_id,
        student_id: studentId,
        parent_email: userEmail,
        full_name: fullName,
        relationship,
        phone,
        daily_code: code,
        daily_code_date: date,
        is_active: true,
        notes: notes || undefined,
      });

      return Response.json({ success: true, pickup: created });
    }

    // ── PARENT: Remove an authorized pickup person ───────────────────────────
    if (action === 'remove_authorized') {
      const pickupId = String(body.pickup_id || '').trim();
      const rows = toArray(await svc.entities.AuthorizedPickup.filter({ id: pickupId }).catch(() => []));
      const row = rows[0];
      if (!row) return Response.json({ error: 'Record not found' }, { status: 404 });

      const links = await getApprovedParentLinks(svc, userEmail);
      if (!links.some((l: any) => l.student_id === row.student_id)) {
        return Response.json({ error: 'Forbidden' }, { status: 403 });
      }

      await svc.entities.AuthorizedPickup.update(pickupId, { is_active: false });
      return Response.json({ success: true });
    }

    // ── STAFF / ADMIN GATE ACTIONS ───────────────────────────────────────────
    const schoolId = String(body.school_id || user.data?.school_id || user.school_id || '').trim();
    const staffOk = await isSchoolStaffOrAdmin(svc, user, schoolId);
    if (!staffOk) {
      return Response.json({ error: 'Forbidden: school staff or admin access required' }, { status: 403 });
    }

    if (user.role !== 'admin') {
      const gateErr = await requireSchoolFeature(
        svc,
        schoolId,
        'safePickupPass',
        'School Gate Safe Pickup Pass'
      );
      if (gateErr) return gateErr;
    }

    // ── GATE: Lookup student by 6-digit daily code or student_id ─────────────
    if (action === 'lookup_gate') {
      const code = String(body.code || '').replace(/\D+/g, '').trim();
      const studentIdInput = String(body.student_id || '').trim();
      const today = todayLagosIso();

      let targetStudentId = studentIdInput;
      let matchedByCode = false;

      if (code) {
        const matches = toArray(
          await svc.entities.AuthorizedPickup.filter({
            school_id: schoolId,
            daily_code: code,
            daily_code_date: today,
          }).catch(() => [])
        ).filter((r: any) => r.is_active !== false);

        if (matches.length === 0) {
          return Response.json(
            { error: 'Invalid or expired pickup code for today. Ask the parent for today’s 6-digit code.' },
            { status: 404 }
          );
        }
        targetStudentId = matches[0].student_id;
        matchedByCode = true;
      }

      if (!targetStudentId) {
        return Response.json({ error: 'Enter a 6-digit pickup code or select a student.' }, { status: 400 });
      }

      const [studentRows, pickupRows, todayLogs] = await Promise.all([
        svc.entities.Student.filter({ id: targetStudentId }).catch(() => []),
        svc.entities.AuthorizedPickup.filter({ school_id: schoolId, student_id: targetStudentId }).catch(() => []),
        svc.entities.PickupLog.filter({ school_id: schoolId, student_id: targetStudentId, date: today }).catch(() => []),
      ]);

      const student = toArray(studentRows)[0];
      if (!student || student.school_id !== schoolId) {
        return Response.json({ error: 'Student not found in your school.' }, { status: 404 });
      }

      const clsRows = student.class_id
        ? toArray(await svc.entities.Class.filter({ id: student.class_id }).catch(() => []))
        : [];
      const className = clsRows[0]?.name || 'Unassigned';

      const signedPhoto =
        student.photo_url && isR2Key(student.photo_url)
          ? await presignObject({ method: 'GET', key: student.photo_url, expiresSeconds: 900 }).catch(() => '')
          : student.photo_url || '';

      return Response.json({
        matched_by_code: matchedByCode,
        student: {
          id: student.id,
          full_name: student.full_name,
          admission_number: student.admission_number || '—',
          class_name: className,
          photo_url: signedPhoto,
          parent_name: student.parent_name || '',
          parent_phone: student.parent_phone || '',
        },
        authorized_pickups: toArray(pickupRows).filter((r: any) => r.is_active !== false),
        today_logs: toArray(todayLogs),
      });
    }

    // ── GATE: Confirm & Log Safe Pickup + Instant Parent Alert ───────────────
    if (action === 'log_pickup') {
      const studentId = String(body.student_id || '').trim();
      const pickupPersonName = String(body.pickup_person_name || '').trim().slice(0, 120);
      const pickupRelationship = String(body.pickup_relationship || 'Guardian').trim().slice(0, 40);
      const pickupPhone = String(body.pickup_phone || '').trim().slice(0, 40);
      const authorizedPickupId = String(body.authorized_pickup_id || '').trim();
      const verificationMethod = ['daily_code', 'authorized_list', 'emergency_override'].includes(
        String(body.verification_method || '')
      )
        ? String(body.verification_method)
        : 'daily_code';
      const notes = String(body.notes || '').trim().slice(0, 300);

      if (!studentId || pickupPersonName.length < 2) {
        return Response.json({ error: 'Student and pickup person name are required.' }, { status: 400 });
      }

      const [studentRows, linksRaw, schoolRows] = await Promise.all([
        svc.entities.Student.filter({ id: studentId }).catch(() => []),
        svc.entities.ParentStudentLink.filter({ school_id: schoolId, student_id: studentId }).catch(() => []),
        svc.entities.School.filter({ id: schoolId }).catch(() => []),
      ]);

      const student = toArray(studentRows)[0];
      if (!student || student.school_id !== schoolId) {
        return Response.json({ error: 'Student not found.' }, { status: 404 });
      }
      const clsRows = student.class_id
        ? toArray(await svc.entities.Class.filter({ id: student.class_id }).catch(() => []))
        : [];
      const className = clsRows[0]?.name || 'Unassigned';
      const schoolName = toArray(schoolRows)[0]?.name || 'School';

      const today = todayLagosIso();
      const timeStr = nowLagosTime();
      const nowIso = new Date().toISOString();
      const verifierName =
        user.full_name || `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email || 'Staff';

      const log = await svc.entities.PickupLog.create({
        school_id: schoolId,
        student_id: student.id,
        student_name: student.full_name,
        class_name: className,
        pickup_person_name: pickupPersonName,
        pickup_relationship: pickupRelationship,
        pickup_phone: pickupPhone || undefined,
        authorized_pickup_id: authorizedPickupId || undefined,
        verification_method: verificationMethod,
        verified_by_email: userEmail,
        verified_by_name: verifierName,
        picked_up_at: nowIso,
        date: today,
        notes: notes || undefined,
      });

      // Notify linked parents immediately via in-app Notification, Web Push & Email
      try {
        const parentEmails = new Set<string>();
        for (const l of toArray(linksRaw).filter(isApprovedLink)) {
          if (l.parent_email) parentEmails.add(lower(l.parent_email));
        }
        if (student.parent_email) parentEmails.add(lower(student.parent_email));
        const recipients = [...parentEmails].filter(Boolean);

        const title = `Safe Pickup Confirmed · ${student.full_name}`;
        const message = `${student.full_name} was picked up by ${pickupPersonName} (${pickupRelationship}) at ${timeStr}. Verified by ${verifierName}.`;

        if (recipients.length > 0) {
          await Promise.all([
            svc.entities.Notification.bulkCreate(
              recipients.map((email) => ({
                school_id: schoolId,
                recipient_email: email,
                recipient_role: 'parent',
                type: 'system',
                title,
                message,
                ref_id: log.id,
                link: '/parent/pickup',
                is_read: false,
              }))
            ).catch(() => {}),
            sendPushToRecipients(svc, {
              emails: recipients,
              title,
              body: message,
              url: '/parent/pickup',
              tag: `pickup-${log.id}`,
            }).catch(() => {}),
            ...recipients.slice(0, 3).map((to) =>
              svc.integrations.Core.SendEmail({
                to,
                subject: `[${schoolName}] ${title}`,
                body: `Hello,\n\n${message}\n\nIf you did not authorize this pickup, please contact ${schoolName} immediately.\n\n— ${schoolName}`,
              })
                .then(() =>
                  logWorkspaceIntegration(svc, {
                    schoolId: log.school_id,
                    integrationType: 'send_email',
                    feature: 'safe_pickup_email',
                    creditsUsed: 1,
                    actorEmail: user?.email,
                  })
                )
                .catch(() => {})
            ),
          ]);
        }
      } catch {
        // non-fatal
      }

      return Response.json({ success: true, log, time: timeStr });
    }

    // ── GATE: List today's / selected date's pickup logs ─────────────────────
    if (action === 'list_logs') {
      const date = String(body.date || todayLagosIso()).slice(0, 10);
      const logs = toArray(
        await svc.entities.PickupLog.filter({ school_id: schoolId, date }, '-created_date', 200).catch(() => [])
      );
      return Response.json({ logs, date });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Safe pickup error' }, { status: 500 });
  }
}
