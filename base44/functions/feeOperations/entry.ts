import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { canManageFees } from '../../shared/schoolAdminAccess.ts';
import { sendPushToRecipients } from '../../shared/webPush.ts';
import {
  toArray,
  fetchAllRows,
  computeRecordStatus,
  filterValidFeeRecords,
  recomputeFeeRecordPaid,
} from '../../shared/feeHelpers.ts';

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').trim();
    const schoolId = String(body.school_id || '').trim();

    if (!schoolId) {
      return Response.json({ error: 'school_id is required' }, { status: 400 });
    }

    const allowed = await canManageFees(base44, user, schoolId);
    if (!allowed) {
      return Response.json({ error: 'Forbidden: fee management permission required' }, { status: 403 });
    }

    const svc = base44.asServiceRole;

    // ── 1. Send Fee Reminders (Single or Bulk) ──────────────────────────────
    if (action === 'send_reminders') {
      const ids = Array.isArray(body.fee_record_ids)
        ? [...new Set(body.fee_record_ids.map((x: any) => String(x || '').trim()).filter(Boolean))].slice(0, 100)
        : [];
      if (ids.length === 0) {
        return Response.json({ error: 'Select at least one unpaid fee record.' }, { status: 400 });
      }

      const [schools, allRecords] = await Promise.all([
        svc.entities.School.filter({ id: schoolId }).catch(() => []),
        fetchAllRows(svc.entities.FeeRecord, { school_id: schoolId, id: { $in: ids } }, 500),
      ]);

      const school = toArray(schools)[0];
      const schoolName = school?.name || 'Your School';
      const records = toArray(allRecords).filter(
        (r: any) => r.school_id === schoolId && (Number(r.amount_due) || 0) - (Number(r.amount_paid) || 0) > 0
      );

      if (records.length === 0) {
        return Response.json({ success: true, sent_count: 0, skipped_count: ids.length });
      }

      const studentIds = [...new Set(records.map((r: any) => r.student_id).filter(Boolean))];
      const [students, links] = await Promise.all([
        fetchAllRows(svc.entities.Student, { school_id: schoolId, id: { $in: studentIds } }, 500),
        fetchAllRows(svc.entities.ParentStudentLink, { school_id: schoolId, student_id: { $in: studentIds } }, 1000),
      ]);

      const studentMap = new Map(toArray(students).map((s: any) => [s.id, s]));
      const linksByStudent = new Map<string, string[]>();
      for (const l of toArray(links)) {
        if (l.status && l.status !== 'approved' && l.status !== 'active') continue;
        const email = String(l.parent_email || '').trim().toLowerCase();
        if (!email || !l.student_id) continue;
        if (!linksByStudent.has(l.student_id)) linksByStudent.set(l.student_id, []);
        linksByStudent.get(l.student_id)!.push(email);
      }

      const bankBlock =
        school?.bank_name && school?.bank_account_number
          ? `\n\nSchool Bank Details:\nBank: ${school.bank_name}\nAccount Number: ${school.bank_account_number}${
              school.bank_account_name ? `\nAccount Name: ${school.bank_account_name}` : ''
            }${school.bank_payment_note ? `\nNote: ${school.bank_payment_note}` : ''}`
          : '';

      let sentCount = 0;
      let skippedCount = 0;

      for (const r of records) {
        const student: any = studentMap.get(r.student_id);
        const emails = new Set<string>(linksByStudent.get(r.student_id) || []);
        if (r.parent_email) emails.add(String(r.parent_email).trim().toLowerCase());
        if (student?.parent_email) emails.add(String(student.parent_email).trim().toLowerCase());

        const recipients = [...emails].filter(Boolean);
        if (recipients.length === 0) {
          skippedCount += 1;
          continue;
        }

        const balance = Math.max(0, (Number(r.amount_due) || 0) - (Number(r.amount_paid) || 0));
        const balStr = `₦${balance.toLocaleString('en-NG')}`;
        const studentName = student?.full_name || 'your child';
        const isOverdue = r.status === 'overdue';
        const title = isOverdue
          ? `Overdue fee reminder · ${r.fee_name}`
          : `Fee payment reminder · ${r.fee_name}`;
        const shortMsg = `Outstanding balance of ${balStr} for ${studentName}'s ${r.fee_name}${
          r.due_date ? ` (due ${String(r.due_date).slice(0, 10)})` : ''
        }. Tap to view or declare payment.`;

        await Promise.all([
          svc.entities.Notification.bulkCreate(
            recipients.map((email) => ({
              school_id: schoolId,
              recipient_email: email,
              recipient_role: 'parent',
              type: 'fee',
              title,
              message: shortMsg,
              ref_id: r.id,
              link: '/parent/fees',
              is_read: false,
            }))
          ).catch(() => {}),
          ...recipients.slice(0, 3).map((to) =>
            svc.integrations.Core.SendEmail({
              to,
              subject: `[${schoolName}] ${title}`,
              body: `Dear Parent/Guardian,\n\nThis is a friendly reminder regarding ${studentName}'s ${r.fee_name} at ${schoolName}.\n\nAmount Due: ₦${Number(
                r.amount_due || 0
              ).toLocaleString('en-NG')}\nAmount Paid: ₦${Number(r.amount_paid || 0).toLocaleString(
                'en-NG'
              )}\nOutstanding Balance: ${balStr}${
                r.due_date ? `\nDue Date: ${String(r.due_date).slice(0, 10)}` : ''
              }${bankBlock}\n\nYou can view your fee statement and upload proof of payment in your Sqool Pilot Parent Portal.\n\n— ${schoolName}`,
            }).catch(() => {})
          ),
          sendPushToRecipients(svc, {
            emails: recipients,
            title,
            body: shortMsg,
            url: '/parent/fees',
            tag: `fee-reminder-${r.id}`,
          }).catch(() => {}),
          svc.entities.FeeRecord.update(r.id, {
            reminder_sent: true,
            ...(isOverdue ? { overdue_notice_sent: true } : {}),
          }).catch(() => {}),
        ]);

        sentCount += 1;
      }

      return Response.json({ success: true, sent_count: sentCount, skipped_count: skippedCount });
    }

    // ── 2. Apply Discount / Scholarship / Waiver ────────────────────────────
    if (action === 'apply_discount') {
      const feeRecordId = String(body.fee_record_id || '').trim();
      const discountAmount = Number(body.discount_amount ?? 0);
      const discountReason = String(body.discount_reason || '').trim().slice(0, 200);

      if (!feeRecordId) {
        return Response.json({ error: 'fee_record_id is required' }, { status: 400 });
      }
      if (Number.isNaN(discountAmount) || discountAmount < 0) {
        return Response.json({ error: 'Discount amount must be 0 or greater' }, { status: 400 });
      }

      const rows = toArray(await svc.entities.FeeRecord.filter({ id: feeRecordId }));
      const record = rows[0];
      if (!record || record.school_id !== schoolId) {
        return Response.json({ error: 'Fee record not found' }, { status: 404 });
      }

      const baseAmount =
        record.original_amount_due != null && Number(record.original_amount_due) > 0
          ? Number(record.original_amount_due)
          : Number(record.amount_due || 0);

      if (discountAmount > baseAmount) {
        return Response.json(
          { error: `Discount cannot exceed the base fee of ₦${baseAmount.toLocaleString('en-NG')}.` },
          { status: 400 }
        );
      }

      const existingExtra = Math.max(0, Number(record.extra_charge_amount || 0));
      const newDue = Math.max(0, baseAmount - discountAmount + existingExtra);
      const paid = Number(record.amount_paid || 0);
      const newStatus = computeRecordStatus(newDue, paid, record.due_date);

      const updated = await svc.entities.FeeRecord.update(record.id, {
        original_amount_due: baseAmount,
        discount_amount: discountAmount,
        discount_reason: discountAmount > 0 ? discountReason || 'Discount / Waiver' : '',
        amount_due: newDue,
        status: newStatus,
      });

      await svc.entities.AuditLog.create({
        school_id: schoolId,
        actor_email: user.email,
        action: 'fee_discount_applied',
        entity_type: 'FeeRecord',
        entity_id: record.id,
        details: `Discount ₦${discountAmount.toLocaleString('en-NG')} (${discountReason || 'none'}) -> new due ₦${newDue.toLocaleString('en-NG')}`,
      }).catch(() => {});

      return Response.json({ success: true, record: updated });
    }

    // ── 2B. Add / Edit Extra Charge for a Specific Student ──────────────────
    if (action === 'apply_extra_charge') {
      const feeRecordId = String(body.fee_record_id || '').trim();
      const extraAmount = Number(body.extra_charge_amount ?? 0);
      const extraReason = String(body.extra_charge_reason || '').trim().slice(0, 200);

      if (!feeRecordId) {
        return Response.json({ error: 'fee_record_id is required' }, { status: 400 });
      }
      if (Number.isNaN(extraAmount) || extraAmount < 0) {
        return Response.json({ error: 'Extra charge amount must be 0 or greater' }, { status: 400 });
      }

      const rows = toArray(await svc.entities.FeeRecord.filter({ id: feeRecordId }));
      const record = rows[0];
      if (!record || record.school_id !== schoolId) {
        return Response.json({ error: 'Fee record not found' }, { status: 404 });
      }

      const baseAmount =
        record.original_amount_due != null && Number(record.original_amount_due) > 0
          ? Number(record.original_amount_due)
          : Math.max(
              0,
              Number(record.amount_due || 0) +
                Number(record.discount_amount || 0) -
                Number(record.extra_charge_amount || 0)
            );
      const existingDiscount = Math.max(0, Number(record.discount_amount || 0));
      const newDue = Math.max(0, baseAmount - existingDiscount + extraAmount);
      const paid = Number(record.amount_paid || 0);
      const newStatus = computeRecordStatus(newDue, paid, record.due_date);

      const updated = await svc.entities.FeeRecord.update(record.id, {
        original_amount_due: baseAmount,
        extra_charge_amount: extraAmount,
        extra_charge_reason: extraAmount > 0 ? extraReason || 'Additional charge' : '',
        amount_due: newDue,
        status: newStatus,
      });

      await svc.entities.AuditLog.create({
        school_id: schoolId,
        actor_email: user.email,
        action: 'fee_extra_charge_applied',
        entity_type: 'FeeRecord',
        entity_id: record.id,
        details: `Extra charge +₦${extraAmount.toLocaleString('en-NG')} (${extraReason || 'none'}) -> new due ₦${newDue.toLocaleString('en-NG')}`,
      }).catch(() => {});

      return Response.json({ success: true, record: updated });
    }

    // ── 2C. Clean Up Unpaid FeeRecords When a Fee Is Unpublished or Deleted ─
    if (action === 'cleanup_fee_records') {
      const feeId = String(body.fee_id || '').trim();
      if (!feeId) {
        return Response.json({ error: 'fee_id is required' }, { status: 400 });
      }

      const [records, payments, notifs] = await Promise.all([
        fetchAllRows(svc.entities.FeeRecord, { school_id: schoolId, fee_id: feeId }, 5000),
        fetchAllRows(svc.entities.FeePayment, { school_id: schoolId }, 5000),
        fetchAllRows(svc.entities.Notification, { school_id: schoolId, ref_id: feeId }, 2000),
      ]);

      const recordList = toArray(records);
      const activePaymentRecordIds = new Set(
        toArray(payments)
          .filter((p: any) => !p.is_voided && p.verification_status !== 'rejected')
          .map((p: any) => p.fee_record_id)
          .filter(Boolean)
      );

      let removedUnpaid = 0;
      let keptPaid = 0;
      const toDelete = recordList.filter((r: any) => {
        const hasPaid = Number(r.amount_paid || 0) > 0 || activePaymentRecordIds.has(r.id);
        if (hasPaid) {
          keptPaid += 1;
          return false;
        }
        return true;
      });

      for (let i = 0; i < toDelete.length; i += 20) {
        const batch = toDelete.slice(i, i + 20);
        await Promise.all(
          batch.map((r: any) => svc.entities.FeeRecord.delete(r.id).catch(() => {}))
        );
        removedUnpaid += batch.length;
      }

      const unreadNotifs = toArray(notifs).filter((n: any) => !n.is_read);
      for (let i = 0; i < unreadNotifs.length; i += 20) {
        await Promise.all(
          unreadNotifs.slice(i, i + 20).map((n: any) => svc.entities.Notification.delete(n.id).catch(() => {}))
        );
      }

      return Response.json({
        success: true,
        removed_unpaid: removedUnpaid,
        kept_paid: keptPaid,
      });
    }

    // ── 2D. Clean Up All Orphaned / Unpublished Unpaid FeeRecords ───────────
    if (action === 'cleanup_orphan_records') {
      const [allFees, allRecords, allPayments] = await Promise.all([
        fetchAllRows(svc.entities.Fee, { school_id: schoolId }, 1000),
        fetchAllRows(svc.entities.FeeRecord, { school_id: schoolId }, 5000),
        fetchAllRows(svc.entities.FeePayment, { school_id: schoolId }, 5000),
      ]);

      const validRecords = filterValidFeeRecords(allRecords, allFees, allPayments);
      const validIds = new Set(validRecords.map((r: any) => r.id));

      const orphans = allRecords.filter(
        (r: any) => !validIds.has(r.id) && Number(r.amount_paid || 0) <= 0
      );

      let removedOrphans = 0;
      for (let i = 0; i < orphans.length; i += 20) {
        const batch = orphans.slice(i, i + 20);
        await Promise.all(
          batch.map((r: any) => svc.entities.FeeRecord.delete(r.id).catch(() => {}))
        );
        removedOrphans += batch.length;
      }

      if (removedOrphans > 0) {
        await svc.entities.AuditLog.create({
          school_id: schoolId,
          actor_email: user.email,
          action: 'fee_orphans_cleaned',
          entity_type: 'FeeRecord',
          entity_id: schoolId,
          details: `Removed ${removedOrphans} orphaned/unpublished unpaid fee record(s)`,
        }).catch(() => {});
      }

      return Response.json({
        success: true,
        removed_orphans: removedOrphans,
        kept_valid: validIds.size,
      });
    }

    // ── 2E. Atomically Record Manual Payment (Server-Side) ──────────────────
    if (action === 'record_manual_payment') {
      const feeRecordId = String(body.fee_record_id || '').trim();
      const amountNum = Number(body.amount);
      const paymentDate = String(body.payment_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const paymentMethod = String(body.payment_method || 'cash').trim();
      const referenceNumber = String(body.reference_number || '').trim().slice(0, 120);
      const notes = String(body.notes || '').trim().slice(0, 500);
      const receiptUrl = String(body.receipt_url || '').trim();

      if (!feeRecordId) {
        return Response.json({ error: 'fee_record_id is required' }, { status: 400 });
      }
      if (Number.isNaN(amountNum) || amountNum <= 0) {
        return Response.json({ error: 'Enter a valid payment amount greater than 0.' }, { status: 400 });
      }

      const rRows = toArray(await svc.entities.FeeRecord.filter({ id: feeRecordId }));
      const record = rRows[0];
      if (!record || record.school_id !== schoolId) {
        return Response.json({ error: 'Fee record not found' }, { status: 404 });
      }

      const existingPayments = await fetchAllRows(
        svc.entities.FeePayment,
        { school_id: schoolId, fee_record_id: record.id },
        500
      );
      const currentApprovedPaid = existingPayments
        .filter((p: any) => p.verification_status === 'approved' && !p.is_voided)
        .reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);

      const amountDue = Number(record.amount_due || 0);
      const remaining = Math.max(0, amountDue - currentApprovedPaid);
      if (remaining <= 0) {
        return Response.json({ error: 'This fee record is already fully paid.' }, { status: 400 });
      }
      if (amountNum > remaining + 0.01) {
        return Response.json(
          { error: `Payment amount exceeds remaining balance of ₦${remaining.toLocaleString('en-NG')}.` },
          { status: 400 }
        );
      }

      const nowIso = new Date().toISOString();
      const createdPayment = await svc.entities.FeePayment.create({
        fee_record_id: record.id,
        student_id: record.student_id,
        school_id: schoolId,
        amount: amountNum,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        reference_number: referenceNumber,
        recorded_by: user.email,
        notes,
        verification_status: 'approved',
        verified_by: user.email,
        verified_at: nowIso,
        receipt_url: receiptUrl,
        is_voided: false,
      });

      const next = await recomputeFeeRecordPaid(svc, schoolId, record);

      await svc.entities.AuditLog.create({
        school_id: schoolId,
        actor_email: user.email,
        action: 'fee_payment_recorded',
        entity_type: 'FeePayment',
        entity_id: createdPayment?.id || record.id,
        details: `Recorded ₦${amountNum.toLocaleString('en-NG')} (${paymentMethod}) for ${record.fee_name || 'fee'} -> total paid ₦${next.amount_paid.toLocaleString('en-NG')} (${next.status})`,
      }).catch(() => {});

      // Best-effort parent receipt notification
      try {
        const [links, students] = await Promise.all([
          record.student_id
            ? fetchAllRows(svc.entities.ParentStudentLink, { school_id: schoolId, student_id: record.student_id }, 100)
            : Promise.resolve([]),
          record.student_id
            ? fetchAllRows(svc.entities.Student, { id: record.student_id }, 5)
            : Promise.resolve([]),
        ]);
        const student = students[0];
        const emailSet = new Set<string>();
        for (const l of links) {
          if (l.status && l.status !== 'approved' && l.status !== 'active') continue;
          if (l.parent_email) emailSet.add(String(l.parent_email).trim().toLowerCase());
        }
        if (record.parent_email) emailSet.add(String(record.parent_email).trim().toLowerCase());
        if (student?.parent_email) emailSet.add(String(student.parent_email).trim().toLowerCase());
        const recipients = [...emailSet].filter(Boolean);
        if (recipients.length > 0) {
          const amtStr = `₦${amountNum.toLocaleString('en-NG')}`;
          const feeName = record.fee_name || 'school fee';
          const title = `Payment recorded · ${amtStr}`;
          const message = `A payment of ${amtStr} for ${student?.full_name || 'your child'}'s ${feeName} has been recorded. Tap to view your receipt.`;
          await Promise.all([
            svc.entities.Notification.bulkCreate(
              recipients.map((email) => ({
                school_id: schoolId,
                recipient_email: email,
                recipient_role: 'parent',
                type: 'fee',
                title,
                message,
                ref_id: createdPayment?.id || record.id,
                link: '/parent/fees',
                is_read: false,
              }))
            ).catch(() => {}),
            sendPushToRecipients(svc, {
              emails: recipients,
              title,
              body: message,
              url: '/parent/fees',
              tag: `fee-recorded-${createdPayment?.id || record.id}`,
            }).catch(() => {}),
          ]);
        }
      } catch {
        // Non-fatal
      }

      return Response.json({
        success: true,
        payment: createdPayment,
        amount_paid: next.amount_paid,
        status: next.status,
      });
    }

    // ── 3. Void / Reverse a Recorded Payment ────────────────────────────────
    if (action === 'void_payment') {
      const paymentId = String(body.payment_id || '').trim();
      const voidReason = String(body.void_reason || '').trim().slice(0, 300);

      if (!paymentId) {
        return Response.json({ error: 'payment_id is required' }, { status: 400 });
      }
      if (voidReason.length < 3) {
        return Response.json({ error: 'Please provide a brief reason for voiding this payment.' }, { status: 400 });
      }

      const pRows = toArray(await svc.entities.FeePayment.filter({ id: paymentId }));
      const payment = pRows[0];
      if (!payment || payment.school_id !== schoolId) {
        return Response.json({ error: 'Payment not found' }, { status: 404 });
      }
      if (payment.is_voided) {
        return Response.json({ error: 'Payment is already voided' }, { status: 400 });
      }
      if (payment.verification_status !== 'approved') {
        return Response.json({ error: 'Only approved/recorded payments can be voided' }, { status: 400 });
      }

      const nowIso = new Date().toISOString();
      await svc.entities.FeePayment.update(payment.id, {
        is_voided: true,
        void_reason: voidReason,
        voided_by: user.email,
        voided_at: nowIso,
      });

      const [rRows, siblingPayments] = await Promise.all([
        svc.entities.FeeRecord.filter({ id: payment.fee_record_id }).catch(() => []),
        fetchAllRows(
          svc.entities.FeePayment,
          { school_id: schoolId, fee_record_id: payment.fee_record_id },
          500
        ),
      ]);

      const record = toArray(rRows)[0];
      let newPaid = 0;
      let newStatus = 'unpaid';

      if (record) {
        newPaid = toArray(siblingPayments)
          .filter((p: any) => p.id !== payment.id && p.verification_status === 'approved' && !p.is_voided)
          .reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);
        newStatus = computeRecordStatus(Number(record.amount_due || 0), newPaid, record.due_date);

        await svc.entities.FeeRecord.update(record.id, {
          amount_paid: newPaid,
          status: newStatus,
        });
      }

      await svc.entities.AuditLog.create({
        school_id: schoolId,
        actor_email: user.email,
        action: 'fee_payment_voided',
        entity_type: 'FeePayment',
        entity_id: payment.id,
        details: `Voided ₦${Number(payment.amount || 0).toLocaleString('en-NG')} payment. Reason: ${voidReason}`,
      }).catch(() => {});

      return Response.json({ success: true, new_paid: newPaid, new_status: newStatus });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Fee operation failed' }, { status: 500 });
  }
}
