import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { requireSchoolLimit } from '../../shared/subscriptionGates.ts';
import { hasSchoolPermission } from '../../shared/schoolAdminAccess.ts';

const DEFAULT_CHECKLIST = [
  'Signed contract',
  'Valid ID',
  'Guarantor form',
  'Passport photograph',
  'Academic certificates',
  'TRCN registration',
  'NYSC certificate (if applicable)',
  'Referee details',
];

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  let suffix = '';
  for (let i = 0; i < arr.length; i++) {
    suffix += alphabet[arr[i] % alphabet.length];
  }
  return `TCH-${suffix}`;
}

function addDaysIsoDate(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const isPlatformAdmin = user.role === 'admin';
    const isSchoolAdmin = user.app_role === 'admin' && Boolean(user.school_id);
    if (!isPlatformAdmin && !isSchoolAdmin) {
      return Response.json({ error: 'Forbidden: school administrators only.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const applicationId = String(body.applicationId || '').trim();
    const appOrigin = String(body.app_origin || '').trim().replace(/\/+$/, '');
    const dueDays = Math.min(Math.max(Number(body.dueDays) || 14, 1), 90);

    if (!applicationId) {
      return Response.json({ error: 'Application ID is required.' }, { status: 400 });
    }

    const svc = base44.asServiceRole;

    const foundApps = await svc.entities.Application.filter({ id: applicationId });
    const app = (foundApps || [])[0];
    if (!app) {
      return Response.json({ error: 'Application not found.' }, { status: 404 });
    }
    if (!isPlatformAdmin) {
      const allowed = await hasSchoolPermission(svc, user, app.school_id, 'can_manage_teachers');
      if (!allowed) {
        return Response.json(
          { error: 'You do not have permission to hire applicants. Ask your school owner to enable Manage Teachers.' },
          { status: 403 }
        );
      }
    }
    if (!isPlatformAdmin && app.school_id !== user.school_id) {
      return Response.json({ error: 'Forbidden: application belongs to another school.' }, { status: 403 });
    }

    const [schools, vacancies] = await Promise.all([
      svc.entities.School.filter({ id: app.school_id }),
      svc.entities.Vacancy.filter({ id: app.vacancy_id }).catch(() => []),
    ]);
    const school = (schools || [])[0];
    const vacancy = (vacancies || [])[0];
    if (!school) {
      return Response.json({ error: 'School not found.' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    const actor = user.full_name || user.email || user.id;

    // 1. Create or reuse Teacher record using application data (no retyping)
    let teacher: any = null;
    if (app.hired_teacher_id) {
      const byId = await svc.entities.Teacher.filter({ id: app.hired_teacher_id });
      teacher = (byId || [])[0] || null;
    }
    if (!teacher && app.email) {
      const existingByEmail = await svc.entities.Teacher.filter({
        email: app.email,
        school_id: school.id,
      });
      teacher = (existingByEmail || [])[0] || null;
    }

    const subjectsList = Array.isArray(app.subjects_can_teach)
      ? app.subjects_can_teach.filter(Boolean)
      : [];
    const primarySubject = subjectsList.join(', ') || vacancy?.subject || '';

    const staffDocs: any[] = [];
    if (app.cv_file_url) {
      staffDocs.push({
        id: `app-cv-${app.id}`,
        title: 'Applicant CV / Resume',
        category: 'Recruitment',
        file_url: app.cv_file_url,
        uploaded_at: app.created_at || nowIso,
      });
    }
    if (Array.isArray(app.document_entries)) {
      app.document_entries.forEach((doc: any, idx: number) => {
        if (doc?.file_url && doc.file_url !== app.cv_file_url) {
          staffDocs.push({
            id: `app-doc-${idx}-${app.id}`,
            title: doc.label || doc.file_name || `Application Document ${idx + 1}`,
            category: 'Recruitment',
            file_url: doc.file_url,
            uploaded_at: doc.uploaded_at || nowIso,
          });
        }
      });
    }

    const contractMap: Record<string, string> = {
      'full-time': 'Full-time',
      'part-time': 'Part-time',
      visiting: 'Contract',
      NYSC: 'NYSC',
      'teaching-practice': 'Teaching Practice',
    };

    const inviteCode = generateInviteCode();
    const inviteExpiry = addDaysIsoDate(30);

    if (!teacher) {
      if (!isPlatformAdmin) {
        const allSchoolTeachers = await svc.entities.Teacher.filter({ school_id: school.id }).catch(() => []);
        const activeStaffCount = (Array.isArray(allSchoolTeachers) ? allSchoolTeachers : (allSchoolTeachers as any)?.items || []).filter(
          (t: any) => !t.is_archived
        ).length;
        const staffBlocked = await requireSchoolLimit(svc, school.id, 'staff', activeStaffCount, 'Staff accounts');
        if (staffBlocked) return staffBlocked;
      }
      teacher = await svc.entities.Teacher.create({
        full_name: String(app.applicant_name || '').trim().toUpperCase(),
        email: app.email,
        phone: app.phone || '',
        subject: primarySubject,
        qualification: app.qualification || '',
        years_experience:
          app.years_experience !== undefined && app.years_experience !== null
            ? Number(app.years_experience)
            : undefined,
        employment_type: contractMap[vacancy?.contract_type] || 'Full-time',
        date_joined: todayStr,
        school_id: school.id,
        invitation_code: inviteCode,
        status: 'active',
        staff_documents: staffDocs,
      });
    }

    // 2. Create teacher portal InvitationCode & send invite email with password setup link
    await svc.entities.InvitationCode.create({
      code: inviteCode,
      school_id: school.id,
      school_username: school.username || school.slug || school.id,
      role: 'teacher',
      teacher_name: app.applicant_name || '',
      expiry_date: inviteExpiry,
      used: false,
      label: `New hire: ${app.applicant_name || app.email}`,
      description: `Auto-generated on hire for ${vacancy?.title || 'vacancy'}`,
    });

    const baseOrigin = appOrigin || 'https://app.sqoolpilot.com';
    const inviteLink = `${baseOrigin}/teacher-register?code=${encodeURIComponent(inviteCode)}`;

    let emailSent = false;
    if (app.email) {
      try {
        await svc.integrations.Core.SendEmail({
          to: app.email,
          subject: `Welcome to ${school.name} — Set Up Your Teacher Portal Account`,
          body: `Dear ${app.applicant_name},\n\nCongratulations on joining ${school.name}${vacancy?.title ? ` as ${vacancy.title}` : ''}!\n\nYour staff profile has been created on Sqool Pilot. Please use the link below to set your password and activate your Teacher Portal login:\n\n${inviteLink}\n\nInvitation Code: ${inviteCode}\n(Valid until ${inviteExpiry})\n\nOnce signed in, open "My Onboarding" in your Teacher Portal to upload and track your onboarding checklist documents.\n\nWelcome aboard!\n${school.name} Administration`,
        });
        emailSent = true;
      } catch {
        emailSent = false;
      }
    }

    // 3. Create OnboardingChecklistItem records from school's editable default template
    const templateItems =
      Array.isArray(school.onboarding_checklist_template) &&
      school.onboarding_checklist_template.length > 0
        ? school.onboarding_checklist_template.map((s: any) => String(s || '').trim()).filter(Boolean)
        : DEFAULT_CHECKLIST;

    const existingItems =
      (await svc.entities.OnboardingChecklistItem.filter({
        staff_id: teacher.id,
        school_id: school.id,
      })) || [];
    const existingNames = new Set(
      existingItems.map((i: any) => String(i.item_name || '').trim().toLowerCase())
    );

    const dueDate = addDaysIsoDate(dueDays);
    let createdChecklistCount = 0;

    for (const itemName of templateItems) {
      if (existingNames.has(itemName.toLowerCase())) continue;
      await svc.entities.OnboardingChecklistItem.create({
        staff_id: teacher.id,
        school_id: school.id,
        item_name: itemName,
        status: 'pending',
        due_date: dueDate,
      });
      createdChecklistCount++;
    }

    // 4. Mark Application as hired & record stage history
    const prevStage = app.stage || 'applied';
    await svc.entities.Application.update(app.id, {
      stage: 'hired',
      hired_teacher_id: teacher.id,
      hired_at: nowIso,
    });

    if (prevStage !== 'hired') {
      await svc.entities.ApplicationStageHistory.create({
        application_id: app.id,
        from_stage: prevStage,
        to_stage: 'hired',
        changed_by: actor,
        note: `Hired and created staff profile (${teacher.full_name}), sent portal invite (${inviteCode}), created ${createdChecklistCount} onboarding checklist items`,
        changed_at: nowIso,
      }).catch(() => {});
    }

    await svc.entities.ApplicationAuditLog.create({
      application_id: app.id,
      school_id: app.school_id,
      actor_user_id: user.id,
      actor_email: user.email || actor,
      actor_role: isSchoolAdmin && app.school_id === user.school_id ? 'school_admin' : 'super_admin_support',
      action: 'hired',
      details: `Marked applicant as Hired and created Teacher record (${teacher.id})`,
      created_at: nowIso,
    }).catch(() => {});

    return Response.json(
      {
        success: true,
        teacher_id: teacher.id,
        invite_code: inviteCode,
        invite_link: inviteLink,
        email_sent: emailSent,
        checklist_items_created: createdChecklistCount,
      },
      { status: 200 }
    );
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not complete hiring workflow.' },
      { status: 500 }
    );
  }
}
