import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { canManageFees } from '../../shared/schoolAdminAccess.ts';
import { sendPushToRecipients } from '../../shared/webPush.ts';
import { toArray, fetchAllRows, computeRecordStatus } from '../../shared/feeHelpers.ts';

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { payment_id, action, rejection_reason } = await req.json().catch(() => ({}));

    if (!payment_id || !action) {
      return Response.json({ error: 'payment_id and action are required' }, { status: 400 });
    }

    if (action !== 'approve' && action !== 'reject' && action !== 'notify_submitted') {
      return Response.json(
        { error: 'action must be approve, reject, or notify_submitted' },
        { status: 400 }
      );
    }

    const svc = base44.asServiceRole;

    // Fetch the payment
    const payments = toArray(await svc.entities.FeePayment.filter({ id: payment_id }));
    const payment = payments[0];
    if (!payment) {
      return Response.json({ error: 'Payment not found' }, { status: 404 });
    }

    // ── Notify school admins/bursars when a parent declares a payment ─────────
    if (action === 'notify_submitted') {
      const callerEmail = String(user.email || '').trim().toLowerCase();
      const submitterEmail = String(payment.submitted_by_email || '').trim().toLowerCase();
      if (!callerEmail || callerEmail !== submitterEmail) {
        return Response.json({ error: 'Forbidden' }, { status: 403 });
      }
      if (payment.verification_status !== 'pending') {
        return Response.json({ success: true, skipped: 'not_pending' });
      }

      try {
        const [schools, schoolAdmins, students, feeRecords] = await Promise.all([
          svc.entities.School.filter({ id: payment.school_id }).catch(() => []),
          fetchAllRows(svc.entities.SchoolAdmin, { school_id: payment.school_id }, 500),
          payment.student_id
            ? svc.entities.Student.filter({ id: payment.student_id }).catch(() => [])
            : Promise.resolve([]),
          payment.fee_record_id
            ? svc.entities.FeeRecord.filter({ id: payment.fee_record_id }).catch(() => [])
            : Promise.resolve([]),
        ]);

        const school = toArray(schools)[0];
        const student = toArray(students)[0];
        const feeRecord = toArray(feeRecords)[0];

        let feeLabel = feeRecord?.fee_name || 'school fee';
        if (feeRecord?.fee_id) {
          const parentFeeRows = await fetchAllRows(svc.entities.Fee, { id: feeRecord.fee_id }, 1);
          const parentFee = parentFeeRows[0];
          const desc = String(parentFee?.description || '').trim();
          if (desc) feeLabel = `${feeLabel} (${desc})`;
        }

        const adminEmailSet = new Set<string>();
        if (school?.admin_email) adminEmailSet.add(String(school.admin_email).trim().toLowerCase());
        if (school?.owner_email) adminEmailSet.add(String(school.owner_email).trim().toLowerCase());
        if (school?.created_by) adminEmailSet.add(String(school.created_by).trim().toLowerCase());

        for (const a of toArray(schoolAdmins)) {
          if (a.is_active === false || a.status === 'revoked') continue;
          const perms = Array.isArray(a.permissions) ? a.permissions : [];
          const roleKey = String(a.school_role || a.role || '').trim().toLowerCase();
          const hasFeePerm =
            a.is_owner === true ||
            a.can_manage_fees === true ||
            ['owner', 'principal', 'bursar', 'accountant'].includes(roleKey) ||
            perms.includes('*') ||
            perms.includes('can_manage_fees');
          if (hasFeePerm && a.email) {
            adminEmailSet.add(String(a.email).trim().toLowerCase());
          }
        }

        const adminEmails = [...adminEmailSet].filter(Boolean);
        const amountStr = `₦${Number(payment.amount || 0).toLocaleString('en-NG')}`;
        const studentName = student?.full_name || 'a student';
        const feeName = feeLabel;
        const title = `Fee payment declared · ${amountStr}`;
        const message = `${studentName}'s parent declared a ${amountStr} payment for ${feeName}. Tap to review and approve.`;

        if (adminEmails.length > 0) {
          await Promise.all([
            svc.entities.Notification.bulkCreate(
              adminEmails.map((email) => ({
                school_id: payment.school_id,
                recipient_email: email,
                recipient_role: 'admin',
                type: 'fee',
                title,
                message,
                ref_id: payment.id,
                link: '/admin/fee-records',
                is_read: false,
              }))
            ).catch(() => {}),
            sendPushToRecipients(svc, {
              emails: adminEmails,
              title,
              body: message,
              url: '/admin/fee-records',
              tag: `fee-declared-${payment.id}`,
            }).catch(() => {}),
          ]);
        }
      } catch {
        // Notification failure should never fail the parent's submission
      }

      return Response.json({ success: true });
    }

    // Only a school admin who may manage fees can verify payments.
    const allowed = await canManageFees(base44, user, payment.school_id);
    if (!allowed) {
      return Response.json({ error: 'Only a school admin can verify fee payments' }, { status: 403 });
    }

    if (payment.verification_status !== 'pending') {
      return Response.json({ error: 'Payment already processed' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const records = toArray(await svc.entities.FeeRecord.filter({ id: payment.fee_record_id }));
    const record = records[0];
    const feeName = record?.fee_name || 'school fee';
    const amountStr = `₦${Number(payment.amount || 0).toLocaleString('en-NG')}`;

    if (action === 'approve') {
      if (!record) {
        return Response.json({ error: 'Fee record not found' }, { status: 404 });
      }

      // Recalculate from all non-voided approved sibling payments to prevent double-counting/overpayment
      const siblingPayments = await fetchAllRows(
        svc.entities.FeePayment,
        { school_id: payment.school_id, fee_record_id: record.id },
        500
      );
      const alreadyApproved = siblingPayments
        .filter((p: any) => p.id !== payment.id && p.verification_status === 'approved' && !p.is_voided)
        .reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);

      const amountDue = Number(record.amount_due || 0);
      const remaining = Math.max(0, amountDue - alreadyApproved);
      const paymentAmt = Number(payment.amount || 0);

      if (remaining <= 0) {
        return Response.json({ error: 'This fee record is already fully paid.' }, { status: 400 });
      }
      if (paymentAmt > remaining + 0.01) {
        return Response.json(
          {
            error: `Approving this payment would exceed the remaining balance of ₦${remaining.toLocaleString('en-NG')}.`,
          },
          { status: 400 }
        );
      }

      const newPaid = alreadyApproved + paymentAmt;
      const newStatus = computeRecordStatus(amountDue, newPaid, record.due_date);

      // Update the payment to approved
      await svc.entities.FeePayment.update(payment.id, {
        verification_status: 'approved',
        verified_by: user.email,
        verified_at: now,
      });

      // Apply the recalculated amount to the fee record
      await svc.entities.FeeRecord.update(record.id, {
        amount_paid: newPaid,
        status: newStatus,
      });

      await svc.entities.AuditLog.create({
        school_id: payment.school_id,
        actor_email: user.email,
        action: 'fee_payment_approved',
        entity_type: 'FeePayment',
        entity_id: payment.id,
        details: `Approved ${amountStr} for ${feeName} -> total paid ₦${newPaid.toLocaleString('en-NG')} (${newStatus})`,
      }).catch(() => {});

      // Notify the parent via in-app notification & Web Push
      if (payment.submitted_by_email) {
        const title = `Payment approved · ${amountStr}`;
        const message = `Your payment of ${amountStr} for ${feeName} has been approved and applied to your balance.`;
        await Promise.all([
          svc.entities.Notification.create({
            school_id: payment.school_id,
            recipient_email: payment.submitted_by_email,
            recipient_role: 'parent',
            type: 'fee',
            title,
            message,
            ref_id: payment.id,
            link: '/parent/fees',
            is_read: false,
          }).catch(() => {}),
          sendPushToRecipients(svc, {
            emails: [payment.submitted_by_email],
            title,
            body: message,
            url: '/parent/fees',
            tag: `fee-approved-${payment.id}`,
          }).catch(() => {}),
        ]);
      }

      return Response.json({ success: true, status: 'approved', new_paid: newPaid, new_status: newStatus });
    }

    // action === 'reject'
    const cleanReason = String(rejection_reason || '').trim();
    await svc.entities.FeePayment.update(payment.id, {
      verification_status: 'rejected',
      verified_by: user.email,
      verified_at: now,
      rejection_reason: cleanReason,
    });

    // Notify the parent via in-app notification & Web Push
    if (payment.submitted_by_email) {
      const title = 'Payment declaration rejected';
      const message = `Your payment of ${amountStr} for ${feeName} was not approved.${
        cleanReason ? ` Reason: ${cleanReason}.` : ''
      } Please check with the school admin or declare again.`;
      await Promise.all([
        svc.entities.Notification.create({
          school_id: payment.school_id,
          recipient_email: payment.submitted_by_email,
          recipient_role: 'parent',
          type: 'fee',
          title,
          message,
          ref_id: payment.id,
          link: '/parent/fees',
          is_read: false,
        }).catch(() => {}),
        sendPushToRecipients(svc, {
          emails: [payment.submitted_by_email],
          title,
          body: message,
          url: '/parent/fees',
          tag: `fee-rejected-${payment.id}`,
        }).catch(() => {}),
      ]);
    }

    return Response.json({ success: true, status: 'rejected' });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Verification failed' }, { status: 500 });
  }
}
