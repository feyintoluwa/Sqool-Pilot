import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  buildSchoolFileKey,
  isR2Key,
  presignObject,
} from '../../shared/r2Storage.ts';
import {
  recordSchoolStorageDelta,
  requireSchoolFeature,
  requireSchoolLimit,
  requireSchoolStorageQuota,
} from '../../shared/subscriptionGates.ts';
import { sendPushToRecipients } from '../../shared/webPush.ts';
import { logWorkspaceIntegration } from '../../shared/base44Usage.ts';

const toArray = (r: any) => (Array.isArray(r) ? r : r?.items || []);
const lower = (v: any) => String(v || '').trim().toLowerCase();

const MAX_PUBLIC_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_PUBLIC_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
]);

function generateAppNumber(): string {
  const bytes = new Uint8Array(2);
  crypto.getRandomValues(bytes);
  const num = 1000 + (((bytes[0] << 8) | bytes[1]) % 9000);
  return `ADM-${num}`;
}

function decodeBase64DataUrl(raw: string): { bytes: Uint8Array; contentType: string } {
  const str = String(raw || '').trim();
  const match = str.match(/^data:([^;]+);base64,(.+)$/);
  const contentType = match ? match[1].toLowerCase() : 'image/jpeg';
  const b64 = match ? match[2] : str;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, contentType };
}

async function resolveSchoolBySlugOrId(svc: any, rawSlug: string) {
  const slug = lower(rawSlug);
  if (!slug) return null;

  const byId = toArray(await svc.entities.School.filter({ id: rawSlug }).catch(() => []));
  if (byId[0]) return byId[0];

  const allSchools = toArray(await svc.entities.School.list('-created_date', 500).catch(() => []));
  return (
    allSchools.find((s: any) => {
      const candidates = [
        lower(s.slug),
        lower(s.careers_slug),
        lower(s.username),
        lower(s.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      ].filter(Boolean);
      return candidates.includes(slug);
    }) || null
  );
}

async function verifyStudentAdmin(svc: any, user: any, schoolId: string): Promise<boolean> {
  if (!user || !schoolId) return false;
  if (user.role === 'admin') return true;
  const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
  const school = schools[0];
  if (!school) return false;
  if (school.created_by_id && school.created_by_id === user.id) return true;
  const email = lower(user.email);
  if (school.admin_email && lower(school.admin_email) === email) return true;

  const admins = toArray(
    await svc.entities.SchoolAdmin.filter({ school_id: schoolId }).catch(() => [])
  );
  return admins.some((a: any) => {
    if (a.is_active === false || a.status === 'revoked' || a.status === 'suspended') return false;
    const match = a.user_id === user.id || (email && lower(a.email) === email);
    if (!match) return false;
    if (a.role === 'owner' || a.can_manage_students === true) return true;
    const perms = Array.isArray(a.permissions) ? a.permissions : [];
    return perms.includes('*') || perms.includes('can_manage_students');
  });
}

async function generateNextAdmissionNumber(svc: any, schoolId: string, schoolName: string): Promise<string> {
  const existing = toArray(
    await svc.entities.Student.filter({ school_id: schoolId }).catch(() => [])
  );
  const used = new Set(existing.map((s: any) => lower(s.admission_number)).filter(Boolean));

  const prefixCounts: Record<string, { count: number; maxNum: number; pad: number }> = {};
  for (const s of existing) {
    const raw = String(s.admission_number || '').trim();
    const m = raw.match(/^([A-Za-z0-9/_-]*?[-/_])(\d+)$/);
    if (!m) continue;
    const prefix = m[1];
    const num = parseInt(m[2], 10);
    const pad = m[2].length;
    if (!prefixCounts[prefix]) prefixCounts[prefix] = { count: 0, maxNum: 0, pad };
    prefixCounts[prefix].count += 1;
    if (num > prefixCounts[prefix].maxNum) {
      prefixCounts[prefix].maxNum = num;
      prefixCounts[prefix].pad = pad;
    }
  }

  let bestPrefix = '';
  let bestStats: { count: number; maxNum: number; pad: number } | null = null;
  for (const [p, st] of Object.entries(prefixCounts)) {
    if (!bestStats || st.count > bestStats.count) {
      bestPrefix = p;
      bestStats = st;
    }
  }

  if (!bestPrefix) {
    const initials = String(schoolName || 'SP')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w[0].toUpperCase())
      .join('');
    bestPrefix = `${initials || 'ADM'}-`;
    bestStats = { count: 0, maxNum: 0, pad: 3 };
  }

  let nextNum = (bestStats?.maxNum || 0) + 1;
  const pad = Math.max(3, bestStats?.pad || 3);
  for (let i = 0; i < 50; i++) {
    const candidate = `${bestPrefix}${String(nextNum + i).padStart(pad, '0')}`;
    if (!used.has(lower(candidate))) return candidate;
  }
  return `${bestPrefix}${Date.now().toString().slice(-4)}`;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').trim();

    // ── 1. PUBLIC: Load school admissions form metadata ──────────────────────
    if (action === 'get_public_form') {
      const slug = String(body.school_slug || '').trim();
      const school = await resolveSchoolBySlugOrId(svc, slug);
      if (!school || school.account_status === 'suspended') {
        return Response.json({ error: 'School admissions page not found.' }, { status: 404 });
      }

      const [classesRaw, yearsRaw, signedLogo] = await Promise.all([
        svc.entities.Class.filter({ school_id: school.id }).catch(() => []),
        svc.entities.AcademicYear.filter({ school_id: school.id }).catch(() => []),
        school.logo_url && isR2Key(school.logo_url)
          ? presignObject({ method: 'GET', key: school.logo_url, expiresSeconds: 1800 }).catch(() => '')
          : Promise.resolve(school.logo_url || ''),
      ]);

      const classes = toArray(classesRaw)
        .filter((c: any) => !c.is_archived)
        .map((c: any) => ({ id: c.id, name: c.name, level: c.level || '' }))
        .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));

      const years = toArray(yearsRaw).filter((y: any) => !y.is_archived);
      const currentYear = years.find((y: any) => y.is_current) || years[0] || null;

      return Response.json({
        school: {
          id: school.id,
          name: school.name,
          motto: school.motto || '',
          address: school.address || '',
          phone: school.phone || school.admin_phone || '',
          email: school.email || school.admin_email || '',
          logo_url: signedLogo || '',
          admissions_open: school.admissions_open !== false,
          admissions_intro: school.admissions_intro || '',
          admissions_fee: Number(school.admissions_fee || 0),
          bank_name: school.bank_name || '',
          bank_account_number: school.bank_account_number || '',
          bank_account_name: school.bank_account_name || '',
          bank_payment_note: school.bank_payment_note || '',
        },
        classes,
        academic_year: currentYear ? { id: currentYear.id, name: currentYear.name } : null,
      });
    }

    // ── 2. PUBLIC: Upload applicant photo / certificate / receipt to R2 ──────
    if (action === 'upload_public_file') {
      const schoolId = String(body.school_id || '').trim();
      const fileName = String(body.file_name || 'document.jpg').trim();
      const fileBase64 = String(body.file_base64 || '');
      if (!schoolId || !fileBase64) {
        return Response.json({ error: 'school_id and file_base64 are required' }, { status: 400 });
      }

      const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
      const school = schools[0];
      if (!school || school.admissions_open === false) {
        return Response.json({ error: 'Admissions are currently closed for this school.' }, { status: 403 });
      }

      const { bytes, contentType } = decodeBase64DataUrl(fileBase64);
      if (!ALLOWED_PUBLIC_MIME.has(contentType)) {
        return Response.json({ error: 'Please upload a JPG, PNG, WebP image, or PDF file.' }, { status: 400 });
      }
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_PUBLIC_UPLOAD_BYTES) {
        return Response.json({ error: 'File must be under 5 MB.' }, { status: 400 });
      }

      const quotaBlocked = await requireSchoolStorageQuota(svc, schoolId, bytes.byteLength);
      if (quotaBlocked) return quotaBlocked;

      const extMatch = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
      const ext = extMatch ? extMatch[1] : contentType === 'application/pdf' ? 'pdf' : 'jpg';
      const key = buildSchoolFileKey(schoolId, 'admissions', ext);
      const putUrl = await presignObject({
        method: 'PUT',
        key,
        contentType,
        expiresSeconds: 180,
      });
      const putRes = await fetch(putUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: bytes,
      });
      if (!putRes.ok) {
        return Response.json({ error: 'Could not upload file to storage.' }, { status: 502 });
      }
      const viewUrl = await presignObject({ method: 'GET', key, expiresSeconds: 900 }).catch(() => '');
      await recordSchoolStorageDelta(svc, schoolId, bytes.byteLength).catch(() => {});

      return Response.json({ key, file_url: key, view_url: viewUrl, size_bytes: bytes.byteLength });
    }

    // ── 3. PUBLIC: Submit new student admission application ──────────────────
    if (action === 'submit_application') {
      const schoolId = String(body.school_id || '').trim();
      const firstName = String(body.first_name || '').trim().slice(0, 80);
      const lastName = String(body.last_name || '').trim().slice(0, 80);
      const parentName = String(body.parent_name || '').trim().slice(0, 120);
      const parentPhone = String(body.parent_phone || '').trim().slice(0, 40);
      const parentEmail = String(body.parent_email || '').trim().toLowerCase().slice(0, 140);

      if (!schoolId || firstName.length < 2 || lastName.length < 2) {
        return Response.json({ error: 'Please enter the student first name and surname.' }, { status: 400 });
      }
      if (parentName.length < 2 || parentPhone.length < 6) {
        return Response.json({ error: 'Please enter parent/guardian full name and phone number.' }, { status: 400 });
      }

      const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
      const school = schools[0];
      if (!school || school.admissions_open === false) {
        return Response.json({ error: 'Admissions are currently closed for this school.' }, { status: 403 });
      }

      const fullName = `${firstName} ${lastName}`.trim();
      const appNumber = generateAppNumber();

      let className = String(body.applying_class_name || '').trim();
      if (body.applying_class_id && !className) {
        const clsRows = toArray(await svc.entities.Class.filter({ id: body.applying_class_id }).catch(() => []));
        if (clsRows[0]?.name) className = clsRows[0].name;
      }

      const created = await svc.entities.StudentAdmission.create({
        school_id: schoolId,
        application_number: appNumber,
        status: 'new',
        first_name: firstName,
        last_name: lastName,
        full_name: fullName,
        date_of_birth: body.date_of_birth || undefined,
        gender: body.gender === 'female' ? 'female' : body.gender === 'male' ? 'male' : undefined,
        religion: String(body.religion || '').trim().slice(0, 40) || undefined,
        blood_group: String(body.blood_group || '').trim().slice(0, 10) || undefined,
        home_address: String(body.home_address || '').trim().slice(0, 300) || undefined,
        previous_school: String(body.previous_school || '').trim().slice(0, 160) || undefined,
        applying_class_id: String(body.applying_class_id || '').trim() || undefined,
        applying_class_name: className || undefined,
        academic_year_id: String(body.academic_year_id || '').trim() || undefined,
        academic_year_name: String(body.academic_year_name || '').trim() || undefined,
        student_photo_url: String(body.student_photo_url || '').trim() || undefined,
        birth_certificate_url: String(body.birth_certificate_url || '').trim() || undefined,
        parent_name: parentName,
        parent_email: parentEmail || undefined,
        parent_phone: parentPhone,
        parent_relationship: String(body.parent_relationship || 'Parent').trim().slice(0, 40),
        application_fee_amount: Number(school.admissions_fee || 0),
        payment_reference: String(body.payment_reference || '').trim().slice(0, 100) || undefined,
        payment_proof_url: String(body.payment_proof_url || '').trim() || undefined,
      });

      // Notify school admins via in-app alert, email & Web Push
      try {
        const adminEmailSet = new Set<string>();
        if (school.admin_email) adminEmailSet.add(lower(school.admin_email));
        if (school.owner_email) adminEmailSet.add(lower(school.owner_email));
        const schoolAdmins = toArray(
          await svc.entities.SchoolAdmin.filter({ school_id: schoolId }).catch(() => [])
        );
        for (const a of schoolAdmins) {
          if (a.is_active === false || a.status === 'revoked') continue;
          const perms = Array.isArray(a.permissions) ? a.permissions : [];
          if (a.role === 'owner' || a.can_manage_students || perms.includes('*') || perms.includes('can_manage_students')) {
            if (a.email) adminEmailSet.add(lower(a.email));
          }
        }
        const adminEmails = [...adminEmailSet].filter(Boolean);
        const title = `New admission application · ${appNumber}`;
        const msg = `${fullName}${className ? ` (${className})` : ''} applied via your online admissions form. Guardian: ${parentName} (${parentPhone}).`;

        await Promise.all([
          adminEmails.length > 0
            ? svc.entities.Notification.bulkCreate(
                adminEmails.map((email) => ({
                  school_id: schoolId,
                  recipient_email: email,
                  recipient_role: 'admin',
                  type: 'system',
                  title,
                  message: msg,
                  ref_id: created.id,
                  link: '/admin/admissions',
                  is_read: false,
                }))
              ).catch(() => {})
            : Promise.resolve(),
          adminEmails.length > 0
            ? sendPushToRecipients(svc, {
                emails: adminEmails,
                title,
                body: msg,
                url: '/admin/admissions',
                tag: `admission-${appNumber}`,
              }).catch(() => {})
            : Promise.resolve(),
          ...adminEmails.slice(0, 3).map((to) =>
            svc.integrations.Core.SendEmail({
              to,
              subject: `[${school.name}] ${title}`,
              body: `A new student admission application has been submitted:\n\nReference: ${appNumber}\nStudent: ${fullName}\nApplying for: ${className || 'Not specified'}\nParent/Guardian: ${parentName}\nPhone: ${parentPhone}\nEmail: ${parentEmail || '—'}\n\nReview and enroll in 1 click inside your Sqool Pilot Admin Portal → Admissions.`,
            })
              .then(() =>
                logWorkspaceIntegration(svc, {
                  schoolId: school.id,
                  integrationType: 'send_email',
                  feature: 'admissions_email',
                  creditsUsed: 1,
                  actorEmail: parentEmail || '',
                })
              )
              .catch(() => {})
          ),
          parentEmail
            ? svc.integrations.Core.SendEmail({
                to: parentEmail,
                subject: `[${school.name}] Admission Application Received (${appNumber})`,
                body: `Dear ${parentName},\n\nThank you for applying to ${school.name} for ${fullName}.\n\nYour application reference number is: ${appNumber}\nClass applied for: ${className || 'To be confirmed'}\n\nThe admissions office will review your application and contact you shortly.\n\n— ${school.name}`,
              })
                .then(() =>
                  logWorkspaceIntegration(svc, {
                    schoolId: school.id,
                    integrationType: 'send_email',
                    feature: 'admissions_email',
                    creditsUsed: 1,
                    actorEmail: parentEmail,
                  })
                )
                .catch(() => {})
            : Promise.resolve(),
        ]);
      } catch {
        // non-fatal
      }

      return Response.json({
        success: true,
        application_number: appNumber,
        id: created.id,
      });
    }

    // ── Authenticated Admin Actions ─────────────────────────────────────────
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const schoolId = String(body.school_id || user.data?.school_id || user.school_id || '').trim();
    const isAllowed = await verifyStudentAdmin(svc, user, schoolId);
    if (!isAllowed) {
      return Response.json({ error: 'Forbidden: student management permission required' }, { status: 403 });
    }

    if (user.role !== 'admin') {
      const gateErr = await requireSchoolFeature(
        svc,
        schoolId,
        'publicAdmissions',
        'Public Online Student Admissions'
      );
      if (gateErr) return gateErr;
    }

    // ── 4. ADMIN: List all applications ─────────────────────────────────────
    if (action === 'list_admin') {
      const rows = toArray(
        await svc.entities.StudentAdmission.filter({ school_id: schoolId }, '-created_date', 250).catch(() => [])
      );
      return Response.json({ applications: rows });
    }

    // ── 5. ADMIN: Update application status / notes ─────────────────────────
    if (action === 'update_status') {
      const id = String(body.application_id || '').trim();
      const status = String(body.status || '').trim();
      const adminNotes = String(body.admin_notes ?? '').trim().slice(0, 1000);
      const valid = new Set(['new', 'reviewing', 'interview', 'approved', 'rejected']);
      if (!id || !valid.has(status)) {
        return Response.json({ error: 'Valid application_id and status are required' }, { status: 400 });
      }

      const rows = toArray(await svc.entities.StudentAdmission.filter({ id }).catch(() => []));
      const app = rows[0];
      if (!app || app.school_id !== schoolId) {
        return Response.json({ error: 'Application not found' }, { status: 404 });
      }
      if (app.status === 'enrolled') {
        return Response.json({ error: 'Enrolled applications cannot be changed.' }, { status: 400 });
      }

      const updated = await svc.entities.StudentAdmission.update(id, {
        status,
        admin_notes: adminNotes,
        reviewed_by: user.email,
        reviewed_at: new Date().toISOString(),
      });

      if (app.parent_email && ['interview', 'approved', 'rejected'].includes(status)) {
        const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
        const schoolName = schools[0]?.name || 'School Admissions';
        const statusMsg =
          status === 'interview'
            ? `Your child ${app.full_name} has been invited for an admission interview/assessment.`
            : status === 'approved'
              ? `Congratulations! ${app.full_name}'s admission application has been approved.`
              : `Thank you for applying to ${schoolName}. Unfortunately, we are unable to offer admission for ${app.full_name} at this time.`;
        svc.integrations.Core.SendEmail({
          to: app.parent_email,
          subject: `[${schoolName}] Application Update (${app.application_number})`,
          body: `Dear ${app.parent_name},\n\n${statusMsg}${
            adminNotes ? `\n\nNote from Admissions: ${adminNotes}` : ''
          }\n\n— ${schoolName}`,
        })
          .then(() =>
            logWorkspaceIntegration(svc, {
              schoolId,
              integrationType: 'send_email',
              feature: 'admissions_email',
              creditsUsed: 1,
              actorEmail: user?.email,
            })
          )
          .catch(() => {});
      }

      return Response.json({ success: true, application: updated });
    }

    // ── 6. ADMIN: 1-Click Enroll into Student Directory ─────────────────────
    if (action === 'enroll_student') {
      const id = String(body.application_id || '').trim();
      if (!id) return Response.json({ error: 'application_id is required' }, { status: 400 });

      const rows = toArray(await svc.entities.StudentAdmission.filter({ id }).catch(() => []));
      const app = rows[0];
      if (!app || app.school_id !== schoolId) {
        return Response.json({ error: 'Application not found' }, { status: 404 });
      }
      if (app.status === 'enrolled' && app.enrolled_student_id) {
        return Response.json({ error: 'This applicant is already enrolled.' }, { status: 400 });
      }

      // Enforce student subscription capacity
      const activeStudents = toArray(
        await svc.entities.Student.filter({ school_id: schoolId, status: 'active' }).catch(() => [])
      ).filter((s: any) => !s.is_archived);
      const limitBlocked = await requireSchoolLimit(
        svc,
        schoolId,
        'students',
        activeStudents.length,
        'Students'
      );
      if (limitBlocked) return limitBlocked;

      const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
      const school = schools[0];
      const targetClassId = String(body.class_id || app.applying_class_id || '').trim();
      const customAdmNo = String(body.admission_number || '').trim();
      const admNo = customAdmNo || (await generateNextAdmissionNumber(svc, schoolId, school?.name || 'SP'));

      const student = await svc.entities.Student.create({
        school_id: schoolId,
        full_name: app.full_name,
        admission_number: admNo,
        class_id: targetClassId || undefined,
        gender: app.gender || undefined,
        date_of_birth: app.date_of_birth || undefined,
        religion: app.religion || undefined,
        blood_group: app.blood_group || undefined,
        address: app.home_address || undefined,
        photo_url: app.student_photo_url || undefined,
        parent_name: app.parent_name,
        parent_email: app.parent_email || undefined,
        parent_phone: app.parent_phone,
        status: 'active',
        is_archived: false,
      });

      const updatedApp = await svc.entities.StudentAdmission.update(app.id, {
        status: 'enrolled',
        enrolled_student_id: student.id,
        enrolled_admission_number: admNo,
        applying_class_id: targetClassId || app.applying_class_id,
        reviewed_by: user.email,
        reviewed_at: new Date().toISOString(),
      });

      if (app.parent_email) {
        svc.integrations.Core.SendEmail({
          to: app.parent_email,
          subject: `[${school?.name || 'School'}] Welcome! ${app.full_name} is Enrolled (${admNo})`,
          body: `Dear ${app.parent_name},\n\nWe are pleased to welcome ${app.full_name} to ${
            school?.name || 'our school'
          }!\n\nAdmission Number: ${admNo}\n\nYou can create your Parent Portal account on Sqool Pilot using this email address to track attendance, grades, fees, and notices.\n\n— ${
            school?.name || 'School Administration'
          }`,
        })
          .then(() =>
            logWorkspaceIntegration(svc, {
              schoolId,
              integrationType: 'send_email',
              feature: 'admissions_email',
              creditsUsed: 1,
              actorEmail: user?.email,
            })
          )
          .catch(() => {});
      }

      return Response.json({
        success: true,
        student,
        admission_number: admNo,
        application: updatedApp,
      });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Admissions service error' }, { status: 500 });
  }
}
