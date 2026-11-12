import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { PLAN_CATALOG, ROLE_LABELS, isPlatformAdmin, recordPlatformAudit, requestMeta } from '../../shared/platform.ts';

const asList = (result) =>
  Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];

/**
 * Read-only troubleshooting snapshot of one school. Platform staff cannot open
 * another school's dashboard with the school's own permissions, so this is the
 * audited inspection view instead.
 */
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isPlatformAdmin(user)) {
      return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const schoolId = String(body.school_id || '').trim();
    if (!schoolId) return Response.json({ error: 'school_id is required' }, { status: 400 });

    const svc = base44.asServiceRole;
    const school = await svc.entities.School.get(schoolId).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!school) return Response.json({ error: 'School not found' }, { status: 404 });

    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const [
      subscriptionRaw,
      adminsRaw,
      students,
      teachers,
      classes,
      attendance7d,
      clockIns7d,
      paymentsRaw,
      auditRaw,
    ] = await Promise.all([
      svc.entities.Subscription.filter({ school_id: schoolId }, '-created_date', 1).catch(() => []),
      svc.entities.SchoolAdmin.filter({ school_id: schoolId }, '-created_date', 100).catch(() => []),
      svc.entities.Student.count({ school_id: schoolId }).catch(() => null),
      svc.entities.Teacher.count({ school_id: schoolId }).catch(() => null),
      svc.entities.Class.count({ school_id: schoolId }).catch(() => null),
      svc.entities.Attendance.count({ school_id: schoolId, date: { $gte: since } }).catch(() => null),
      svc.entities.TeacherAttendance.count({ school_id: schoolId, date: { $gte: since } }).catch(() => null),
      svc.entities.SubscriptionPayment.filter({ school_id: schoolId }, '-created_date', 5).catch(() => []),
      svc.entities.PlatformAuditLog.filter({ school_id: schoolId }, '-created_date', 8).catch(() => []),
    ]);

    const subscription = asList(subscriptionRaw)[0] || null;
    const admins = asList(adminsRaw).map((record) => ({
      id: record.id,
      full_name: record.full_name,
      email: record.email,
      status: record.status,
      is_owner: !!record.is_owner,
      role_label: ROLE_LABELS[record.school_role] || record.title || 'Administrator',
    }));

    if (body.log_view === true) {
      await recordPlatformAudit(base44, {
        user,
        req,
        action: 'SCHOOL_INSPECTED',
        category: 'inspection',
        school,
        targetType: 'School',
        targetId: school.id,
        targetName: school.name,
        details: 'Read-only troubleshooting view opened',
      }).catch(() => null);
    }

    return Response.json({
      generated_at: new Date().toISOString(),
      school,
      subscription,
      plan_price: subscription ? PLAN_CATALOG[subscription.current_plan] || null : null,
      stats: {
        students: students ?? 0,
        teachers: teachers ?? 0,
        admins: admins.filter((record) => record.status !== 'suspended').length,
        classes: classes ?? 0,
      },
      engagement: {
        attendance_7d: attendance7d ?? 0,
        teacher_attendance_7d: clockIns7d ?? 0,
      },
      admins,
      payments: asList(paymentsRaw).map((payment) => ({
        id: payment.id,
        amount_kobo: payment.amount_kobo,
        status: payment.status,
        reference: payment.reference,
        created_date: payment.created_date,
        paid_at: payment.paid_at,
      })),
      audit: asList(auditRaw),
      request_meta: requestMeta(req),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}