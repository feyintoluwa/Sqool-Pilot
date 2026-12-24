import { createClientFromRequest } from 'npm:@base44/sdk@0.8.71';
import { sendPushToRecipients } from '../../shared/webPush.ts';
import { requireSchoolFeature } from '../../shared/subscriptionGates.ts';
import { hasSchoolPermission } from '../../shared/schoolAdminAccess.ts';
import { toArray, fetchAllRows, filterValidFeeRecords } from '../../shared/feeHelpers.ts';
import { logWorkspaceIntegration } from '../../shared/base44Usage.ts';

function formatNaira(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return `₦${n.toLocaleString('en-NG')}`;
}

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function resolveActiveTermKey(year: any): string {
  const terms = Array.isArray(year?.terms) ? year.terms : [];
  const active = terms.find((t: any) => t?.is_active) || terms[0];
  const n = String(active?.name || '').toLowerCase();
  if (n.includes('3') || n.includes('third')) return 'term_3';
  if (n.includes('2') || n.includes('second')) return 'term_2';
  return 'term_1';
}

async function computeBrief(svc: any, schoolId: string, days: number) {
  const sinceDate = isoDateDaysAgo(days);
  const sinceIso = new Date(Date.now() - days * 86400 * 1000).toISOString();
  const todayDate = new Date().toISOString().slice(0, 10);

  const [
    school,
    academicYears,
    students,
    teachers,
    classes,
    attendance,
    staffAttendance,
    schoolFees,
    feeRecords,
    feePayments,
    parentLinks,
    admissions,
    clockApprovals,
    cbtSubmissions,
    aiWallets,
  ] = await Promise.all([
    svc.entities.School.get(schoolId).catch(() => null),
    svc.entities.AcademicYear.filter({ school_id: schoolId }).catch(() => []),
    fetchAllRows(svc.entities.Student, { school_id: schoolId }, 5000),
    fetchAllRows(svc.entities.Teacher, { school_id: schoolId }, 1000),
    fetchAllRows(svc.entities.Class, { school_id: schoolId }, 1000),
    fetchAllRows(svc.entities.Attendance, { school_id: schoolId }, 5000),
    fetchAllRows(svc.entities.TeacherAttendance, { school_id: schoolId }, 5000),
    fetchAllRows(svc.entities.Fee, { school_id: schoolId }, 1000),
    fetchAllRows(svc.entities.FeeRecord, { school_id: schoolId }, 5000),
    fetchAllRows(svc.entities.FeePayment, { school_id: schoolId }, 5000),
    svc.entities.ParentStudentLink.filter({ school_id: schoolId }).catch(() => []),
    svc.entities.StudentAdmission.filter({ school_id: schoolId }).catch(() => []),
    svc.entities.ClockInApproval.filter({ school_id: schoolId }).catch(() => []),
    svc.entities.CbtSubmission.filter({ school_id: schoolId }).catch(() => []),
    svc.entities.AiWallet.filter({ school_id: schoolId }).catch(() => []),
  ]);

  const activeStudents = toArray(students).filter((s: any) => !s.is_archived && s.status !== 'graduated');
  const activeTeachers = toArray(teachers).filter((t: any) => !t.is_archived);
  const activeClasses = toArray(classes).filter((c: any) => !c.is_archived);
  const classNameMap = new Map<string, string>(activeClasses.map((c: any) => [c.id, c.name || 'Class']));

  // 1. Student Attendance in window
  const recentAtt = toArray(attendance).filter((a: any) => {
    const d = String(a.date || a.attendance_date || '').slice(0, 10);
    return d >= sinceDate && d <= todayDate;
  });

  let stuPresent = 0;
  let stuLate = 0;
  let stuAbsent = 0;
  const classAttMap: Record<string, { present: number; total: number; name: string }> = {};

  for (const a of recentAtt) {
    const status = String(a.status || '').toLowerCase();
    const isPresent = status === 'present' || status === 'late';
    if (status === 'present') stuPresent += 1;
    else if (status === 'late') stuLate += 1;
    else if (status === 'absent') stuAbsent += 1;

    if (a.class_id && (status === 'present' || status === 'late' || status === 'absent')) {
      if (!classAttMap[a.class_id]) {
        classAttMap[a.class_id] = {
          present: 0,
          total: 0,
          name: classNameMap.get(a.class_id) || 'Class',
        };
      }
      classAttMap[a.class_id].total += 1;
      if (isPresent) classAttMap[a.class_id].present += 1;
    }
  }

  const stuAttTotal = stuPresent + stuLate + stuAbsent;
  const stuAttPct = stuAttTotal > 0 ? Math.round(((stuPresent + stuLate) / stuAttTotal) * 100) : null;

  const classLeaderboard = Object.entries(classAttMap)
    .map(([class_id, v]) => ({
      class_id,
      class_name: v.name,
      attendance_pct: v.total > 0 ? Math.round((v.present / v.total) * 100) : 0,
      records: v.total,
    }))
    .sort((a, b) => b.attendance_pct - a.attendance_pct);

  const topClasses = classLeaderboard.slice(0, 3);
  const bottomClasses = [...classLeaderboard].reverse().slice(0, 3);

  // 2. Staff Attendance in window
  const recentStaffAtt = toArray(staffAttendance).filter((a: any) => {
    const d = String(a.date || a.clock_in_time || '').slice(0, 10);
    return d >= sinceDate && d <= todayDate;
  });
  const staffOnTime = recentStaffAtt.filter((a: any) => String(a.status || '').toLowerCase() === 'present' || a.is_late === false).length;
  const staffLate = recentStaffAtt.filter((a: any) => String(a.status || '').toLowerCase() === 'late' || a.is_late === true).length;
  const staffTotal = recentStaffAtt.length;
  const staffPunctualityPct = staffTotal > 0 ? Math.round((staffOnTime / staffTotal) * 100) : null;

  // 3. Fees & Cashflow (scoped to current active academic year & active term)
  const nonArchivedYears = toArray(academicYears).filter((y: any) => !y.is_archived);
  const activeYear = nonArchivedYears.find((y: any) => y.is_current) || nonArchivedYears[0] || null;
  const activeTermKey = resolveActiveTermKey(activeYear);

  const allPayments = toArray(feePayments);
  const validFeeRecs = filterValidFeeRecords(toArray(feeRecords), toArray(schoolFees), allPayments);
  const allFeeRecs = validFeeRecs.filter((r: any) => {
    if (r.is_archived) return false;
    if (activeYear?.id && r.academic_year_id && r.academic_year_id !== activeYear.id) return false;
    if (r.term && r.term !== activeTermKey) return false;
    return true;
  });
  let termExpected = 0;
  let termCollected = 0;
  let overdueCount = 0;
  for (const r of allFeeRecs) {
    const due = Math.max(0, Number(r.amount_due) || 0);
    const paid = Number(r.amount_paid) || 0;
    termExpected += due;
    termCollected += Math.min(paid, due);
    if (r.status === 'overdue' && due - paid > 0) overdueCount += 1;
  }
  const termOutstanding = Math.max(0, termExpected - termCollected);
  const collectionRatePct = termExpected > 0 ? Math.round((termCollected / termExpected) * 100) : null;

  const periodVerifiedPayments = allPayments.filter((p: any) => {
    if (p.is_voided) return false;
    const st = String(p.verification_status || p.status || '').toLowerCase();
    const dt = String(p.verified_at || p.payment_date || p.created_date || '');
    return (st === 'verified' || st === 'approved') && dt >= sinceIso;
  });
  const periodCollected = periodVerifiedPayments.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);
  const pendingPaymentProofs = allPayments.filter((p: any) => {
    if (p.is_voided) return false;
    const st = String(p.verification_status || p.status || '').toLowerCase();
    return st === 'pending';
  }).length;

  // 4. Pending Action Queue
  const pendingParentLinks = toArray(parentLinks).filter((l: any) => l.status === 'pending').length;
  const pendingAdmissions = toArray(admissions).filter((a: any) => a.status === 'pending' || a.status === 'reviewing').length;
  const newAdmissionsInPeriod = toArray(admissions).filter((a: any) => String(a.created_date || '') >= sinceIso).length;
  const pendingClockApprovals = toArray(clockApprovals).filter((c: any) => c.status === 'pending').length;

  // 5. CBT Activity in window
  const recentCbt = toArray(cbtSubmissions).filter((s: any) => String(s.submitted_at || s.created_date || '') >= sinceIso);
  const cbtAvgPct =
    recentCbt.length > 0
      ? Math.round(recentCbt.reduce((s: number, r: any) => s + (Number(r.percentage) || 0), 0) / recentCbt.length)
      : null;

  // 6. AI Wallet
  const wallet = toArray(aiWallets)[0] || null;
  const aiAvailable = wallet
    ? Math.max(
        0,
        (Number(wallet.available_credits) || 0) +
          (Number(wallet.purchased_credits) || 0) -
          (Number(wallet.reserved_credits) || 0)
      )
    : null;

  // 7. Primary vs. Secondary Breakdown (multi-level schools — by school_type OR having both levels)
  let levelBreakdown: any = null;
  const hasPrimaryClasses = activeClasses.some((c: any) => c.level === 'primary');
  const hasSecondaryClasses = activeClasses.some((c: any) => c.level === 'secondary');
  if (school?.school_type === 'nursery_primary_secondary' || (hasPrimaryClasses && hasSecondaryClasses)) {
    const classLevelMap = new Map<string, string>(
      activeClasses.map((c: any) => [c.id, c.level === 'secondary' ? 'secondary' : 'primary'])
    );
    const buildLevelStats = (lv: 'primary' | 'secondary') => {
      const lvClassIds = new Set(
        activeClasses.filter((c: any) => (c.level === 'secondary' ? 'secondary' : 'primary') === lv).map((c: any) => c.id)
      );
      const lvStudents = activeStudents.filter((s: any) => lvClassIds.has(s.class_id)).length;
      const lvAtt = recentAtt.filter((a: any) => lvClassIds.has(a.class_id));
      const lvAttPresent = lvAtt.filter((a: any) => {
        const st = String(a.status || '').toLowerCase();
        return st === 'present' || st === 'late';
      }).length;
      const lvAttTotal = lvAtt.filter((a: any) => {
        const st = String(a.status || '').toLowerCase();
        return st === 'present' || st === 'late' || st === 'absent';
      }).length;
      const lvFees = allFeeRecs.filter((r: any) => classLevelMap.get(r.class_id) === lv);
      let lvExpected = 0;
      let lvCollected = 0;
      for (const r of lvFees) {
        const due = Math.max(0, Number(r.amount_due) || 0);
        const paid = Number(r.amount_paid) || 0;
        lvExpected += due;
        lvCollected += Math.min(paid, due);
      }
      return {
        classes: lvClassIds.size,
        students: lvStudents,
        attendance_pct: lvAttTotal > 0 ? Math.round((lvAttPresent / lvAttTotal) * 100) : null,
        term_expected: lvExpected,
        term_collected: lvCollected,
        collection_rate_pct: lvExpected > 0 ? Math.round((lvCollected / lvExpected) * 100) : null,
      };
    };
    levelBreakdown = {
      primary: buildLevelStats('primary'),
      secondary: buildLevelStats('secondary'),
    };
  }

  const schoolName = school?.name || 'Your School';
  const periodLabel = days === 7 ? 'Weekly' : days === 14 ? 'Bi-Weekly' : 'Monthly';

  const whatsappSummary = [
    `*${schoolName} — ${periodLabel} Executive Brief*`,
    `Period: ${sinceDate} to ${todayDate}`,
    ``,
    `📊 *Population*: ${activeStudents.length} Students · ${activeTeachers.length} Staff · ${activeClasses.length} Classes`,
    ...(levelBreakdown
      ? [
          `🏫 *Primary*: ${levelBreakdown.primary.students} students · Att ${levelBreakdown.primary.attendance_pct ?? '—'}% · Fees ${levelBreakdown.primary.collection_rate_pct ?? '—'}%`,
          `🎓 *Secondary*: ${levelBreakdown.secondary.students} students · Att ${levelBreakdown.secondary.attendance_pct ?? '—'}% · Fees ${levelBreakdown.secondary.collection_rate_pct ?? '—'}%`,
        ]
      : []),
    `✅ *Student Attendance*: ${stuAttPct != null ? `${stuAttPct}%` : 'No logs yet'} (${stuPresent + stuLate} present, ${stuAbsent} absent)`,
    `🕒 *Staff Punctuality*: ${staffPunctualityPct != null ? `${staffPunctualityPct}%` : 'No logs yet'} (${staffTotal} clock-ins, ${staffLate} late)`,
    `💰 *Fees Collected (${days}d)*: ${formatNaira(periodCollected)}`,
    `🏦 *Term Fee Progress*: ${formatNaira(termCollected)} / ${formatNaira(termExpected)}${collectionRatePct != null ? ` (${collectionRatePct}%)` : ''} · Outstanding: ${formatNaira(termOutstanding)}`,
    `📝 *CBT Submissions (${days}d)*: ${recentCbt.length}${cbtAvgPct != null ? ` (Avg ${cbtAvgPct}%)` : ''}`,
    `⚡ *Pending Approvals*: ${pendingPaymentProofs} fee proofs · ${pendingParentLinks} parent links · ${pendingAdmissions} admissions · ${pendingClockApprovals} staff clock-ins`,
    ``,
    `Powered by Sqool Pilot`,
  ].join('\n');

  return {
    school: {
      id: schoolId,
      name: schoolName,
      email: school?.email || '',
    },
    period: {
      days,
      label: periodLabel,
      since_date: sinceDate,
      to_date: todayDate,
    },
    population: {
      students: activeStudents.length,
      teachers: activeTeachers.length,
      classes: activeClasses.length,
      new_admissions: newAdmissionsInPeriod,
    },
    student_attendance: {
      rate_pct: stuAttPct,
      present: stuPresent,
      late: stuLate,
      absent: stuAbsent,
      total_marks: stuAttTotal,
      top_classes: topClasses,
      bottom_classes: bottomClasses,
    },
    staff_attendance: {
      punctuality_pct: staffPunctualityPct,
      clock_ins: staffTotal,
      on_time: staffOnTime,
      late: staffLate,
    },
    finance: {
      period_collected: periodCollected,
      period_payment_count: periodVerifiedPayments.length,
      term_expected: termExpected,
      term_collected: termCollected,
      term_outstanding: termOutstanding,
      collection_rate_pct: collectionRatePct,
      overdue_count: overdueCount,
    },
    action_queue: {
      pending_payment_proofs: pendingPaymentProofs,
      pending_parent_links: pendingParentLinks,
      pending_admissions: pendingAdmissions,
      pending_clock_approvals: pendingClockApprovals,
      total_pending:
        pendingPaymentProofs + pendingParentLinks + pendingAdmissions + pendingClockApprovals,
    },
    cbt: {
      submissions_count: recentCbt.length,
      avg_percentage: cbtAvgPct,
    },
    ai_wallet: {
      available_credits: aiAvailable,
    },
    level_breakdown: levelBreakdown,
    whatsapp_summary: whatsappSummary,
  };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'generate').trim();
    const schoolId = String(body.school_id || user.school_id || user.data?.school_id || '').trim();
    const days = [7, 14, 30].includes(Number(body.days)) ? Number(body.days) : 7;

    if (!schoolId) {
      return Response.json({ error: 'No school associated with your account.' }, { status: 400 });
    }

    const isPlatformAdmin = user.role === 'admin';
    const canViewExecutiveBrief =
      isPlatformAdmin || (await hasSchoolPermission(base44, user, schoolId, 'can_view_finance'));

    if (!canViewExecutiveBrief) {
      return Response.json(
        { error: 'You do not have permission to view the Executive Brief. Ask your school owner to enable View Finance.' },
        { status: 403 }
      );
    }

    const svc = base44.asServiceRole;

    if (!isPlatformAdmin) {
      const baseGate = await requireSchoolFeature(
        svc,
        schoolId,
        'ownerExecutiveBrief',
        "Owner's Weekly Executive Brief"
      );
      if (baseGate) return baseGate;

      const isMultiRecipient =
        action === 'send_brief' &&
        body.recipient_email &&
        String(body.recipient_email).trim().toLowerCase() !== String(user.email || '').trim().toLowerCase();
      if (days > 7 || isMultiRecipient) {
        const extGate = await requireSchoolFeature(
          svc,
          schoolId,
          'ownerExecutiveBriefExtended',
          '14/30-Day Executive Briefs & Multi-Director Delivery'
        );
        if (extGate) return extGate;
      }
    }

    const brief = await computeBrief(svc, schoolId, days);

    if (action === 'generate') {
      return Response.json({ brief });
    }

    if (action === 'send_brief') {
      const targetEmail = String(body.recipient_email || user.email || brief.school.email || '').trim();
      if (!targetEmail || !targetEmail.includes('@')) {
        return Response.json({ error: 'A valid recipient email address is required.' }, { status: 400 });
      }

      const subject = `${brief.school.name} — ${brief.period.label} Executive Brief (${brief.period.since_date} to ${brief.period.to_date})`;
      const plainBody = brief.whatsapp_summary.replace(/\*/g, '');

      await svc.integrations.Core.SendEmail({
        to: targetEmail,
        subject,
        body: plainBody,
      });
      await logWorkspaceIntegration(svc, {
        schoolId,
        integrationType: 'send_email',
        feature: 'owner_brief_email',
        creditsUsed: 1,
        actorEmail: user?.email,
      });

      // Also send in-app notification & push to caller
      const callerEmail = String(user.email || '').trim().toLowerCase();
      if (callerEmail) {
        await svc.entities.Notification.create({
          school_id: schoolId,
          recipient_email: callerEmail,
          recipient_role: 'admin',
          type: 'general',
          title: `${brief.period.label} Executive Brief Sent`,
          message: `Fees (${days}d): ${formatNaira(brief.finance.period_collected)} · Attendance: ${
            brief.student_attendance.rate_pct ?? '—'
          }% · ${brief.action_queue.total_pending} pending action(s).`,
          is_read: false,
        }).catch(() => {});

        await sendPushToRecipients(svc, {
          schoolId,
          recipientEmails: [callerEmail],
          title: `${brief.school.name} ${brief.period.label} Brief`,
          body: `Fees (${days}d): ${formatNaira(brief.finance.period_collected)} · Attendance: ${
            brief.student_attendance.rate_pct ?? '—'
          }%`,
          url: '/admin/executive-brief',
        }).catch(() => {});
      }

      return Response.json({
        ok: true,
        sent_to: targetEmail,
      });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err: any) {
    return Response.json(
      { error: err?.message || 'Failed to generate Executive Brief.' },
      { status: 500 }
    );
  }
}
