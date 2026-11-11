import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { canManageFees } from '../../shared/schoolAdminAccess.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { payment_id, action, rejection_reason } = await req.json().catch(() => ({}));

    if (!payment_id || !action) {
      return Response.json({ error: 'payment_id and action are required' }, { status: 400 });
    }

    if (action !== 'approve' && action !== 'reject') {
      return Response.json({ error: 'action must be approve or reject' }, { status: 400 });
    }

    // Fetch the pending payment
    const payments = await base44.entities.FeePayment.filter({ id: payment_id });
    const payment = payments[0];
    if (!payment) {
      return Response.json({ error: 'Payment not found' }, { status: 404 });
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

    if (action === 'approve') {
      // Fetch the fee record to apply the payment
      const records = await base44.entities.FeeRecord.filter({ id: payment.fee_record_id });
      const record = records[0];
      if (!record) {
        return Response.json({ error: 'Fee record not found' }, { status: 404 });
      }

      // Recalculate balance and status from the record's current amount_paid
      const newPaid = (record.amount_paid || 0) + (payment.amount || 0);
      const balance = (record.amount_due || 0) - newPaid;
      const newStatus = balance <= 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';

      // Update the payment to approved
      await base44.entities.FeePayment.update(payment.id, {
        verification_status: 'approved',
        verified_by: user.email,
        verified_at: now,
      });

      // Apply the amount to the fee record
      await base44.entities.FeeRecord.update(record.id, {
        amount_paid: newPaid,
        status: newStatus,
      });

      return Response.json({ success: true, status: 'approved', new_paid: newPaid, new_status: newStatus });
    }

    // action === 'reject'
    await base44.entities.FeePayment.update(payment.id, {
      verification_status: 'rejected',
      verified_by: user.email,
      verified_at: now,
      rejection_reason: rejection_reason || '',
    });

    // Notify the parent via in-app notification
    if (payment.submitted_by_email) {
      try {
        await base44.entities.Notification.create({
          school_id: payment.school_id,
          recipient_email: payment.submitted_by_email,
          recipient_role: 'parent',
          type: 'fee',
          title: 'Payment declaration rejected',
          message: `Your payment of ₦${(payment.amount || 0).toLocaleString()} for ${rejection_reason ? rejection_reason : 'a fee'} was not approved. Please check with the school admin or declare again.`,
          ref_id: payment.id,
        });
      } catch (e) {
        // Notification failure should not block the rejection
      }
    }

    return Response.json({ success: true, status: 'rejected' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}