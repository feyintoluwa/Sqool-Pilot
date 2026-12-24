import { createClientFromRequest } from 'npm:@base44/sdk@0.8.71';
import { canManageFees, isSchoolOwner } from '../../shared/schoolAdminAccess.ts';
import { sendPushToRecipients } from '../../shared/webPush.ts';
import { logWorkspaceIntegration } from '../../shared/base44Usage.ts';
import {
  toArray,
  fetchAllRows,
  deleteRecordsInBatches,
  computeRecordStatus,
  filterValidFeeRecords,
  matchesFeeTargeting,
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

    // ── 0. Update School Bank Details (Owner Only) ──────────────────────────
    if (action === 'update_bank_details') {
      const ownerOk = user.role === 'admin' || (await isSchoolOwner(base44, user, schoolId));
      if (!ownerOk) {
        return Response.json(
          { error: 'Only the school owner can update school bank details.', code: 'owner_only' },
          { status: 403 }
        );
      }

      const bankName = String(body.bank_name || '').trim().slice(0, 120);
      const bankAccountNumber = String(body.bank_account_number || '').trim().slice(0, 40);
      const bankAccountName = String(body.bank_account_name || '').trim().slice(0, 160);
      const bankPaymentNote = String(body.bank_payment_note || '').trim().slice(0, 300);

      if (!bankName || !bankAccountNumber) {
        return Response.json(
          { error: 'Bank name and account number are required.' },
          { status: 400 }
        );
      }

      const cleaned = {
        bank_name: bankName,
        bank_account_number: bankAccountNumber,
        bank_account_name: bankAccountName,
        bank_payment_note: bankPaymentNote,
      };

      const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
      const school = schools[0];
      if (!school) return Response.json({ error: 'School not found' }, { status: 404 });

      await svc.entities.School.update(schoolId, cleaned);

      await svc.entities.AuditLog.create({
        school_id: schoolId,
        actor_id: user.id || '',
        actor_name: user.full_name || user.email || 'Owner',
        actor_email: user.email || '',
        action: 'UPDATE_BANK_DETAILS',
        target_type: 'School',
        target_id: schoolId,
        target_name: school.name || 'School',
        details: JSON.stringify({
          bank_name: cleaned.bank_name,
          bank_account_number: cleaned.bank_account_number,
        }),
      }).catch(() => {});

      return Response.json({ success: true, bank: cleaned });
    }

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
            })
              .then(() =>
                logWorkspaceIntegration(svc, {
                  schoolId,
                  integrationType: 'send_email',
                  feature: 'fee_reminder_email',
                  creditsUsed: 1,
                  actorEmail: user?.email,
                })
              )
              .catch(() => {})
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

      let keptPaid = 0;
      const toDelete = recordList.filter((r: any) => {
        const hasPaid = Number(r.amount_paid || 0) > 0 || activePaymentRecordIds.has(r.id);
        if (hasPaid) {
          keptPaid += 1;
          return false;
        }
        return true;
      });

      const removedUnpaid = await deleteRecordsInBatches(
        svc.entities.FeeRecord,
        schoolId,
        toDelete.map((r: any) => r.id)
      );

      const unreadNotifs = toArray(notifs).filter((n: any) => !n.is_read);
      await deleteRecordsInBatches(
        svc.entities.Notification,
        schoolId,
        unreadNotifs.map((n: any) => n.id)
      );

      return Response.json({
        success: true,
        removed_unpaid: removedUnpaid,
        kept_paid: keptPaid,
      });
    }

    // ── 2D. Clean Up All Old Unpaid Bills From Deleted/Unpublished Fees ─────
    if (action === 'cleanup_orphan_records') {
      const [allFees, allRecords, allPayments] = await Promise.all([
        fetchAllRows(svc.entities.Fee, { school_id: schoolId }, 10000),
        fetchAllRows(svc.entities.FeeRecord, { school_id: schoolId }, 10000),
        fetchAllRows(svc.entities.FeePayment, { school_id: schoolId }, 10000),
      ]);

      const validRecords = filterValidFeeRecords(allRecords, allFees, allPayments);
      const validIds = new Set(validRecords.map((r: any) => r.id));

      const orphans = allRecords.filter(
        (r: any) => !validIds.has(r.id) && Number(r.amount_paid || 0) <= 0
      );

      const removedOrphans = await deleteRecordsInBatches(
        svc.entities.FeeRecord,
        schoolId,
        orphans.map((r: any) => r.id)
      );

      if (orphans.length > 0 && removedOrphans === 0) {
        return Response.json(
          { error: 'Could not delete old fee records. Please try again.' },
          { status: 500 }
        );
      }

      if (removedOrphans > 0) {
        await svc.entities.AuditLog.create({
          school_id: schoolId,
          actor_email: user.email,
          action: 'fee_orphans_cleaned',
          entity_type: 'FeeRecord',
          entity_id: schoolId,
          details: `Removed ${removedOrphans} old unpaid bill(s) from deleted or unpublished fees`,
        }).catch(() => {});
      }

      return Response.json({
        success: true,
        removed_orphans: removedOrphans,
        found_orphans: orphans.length,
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

    // ── Helper: Resolve Active Year & Term Key ──────────────────────────────
    const resolveActiveYearAndTerm = (years: any[], preferredYearId?: string, preferredTerm?: string) => {
      const nonArchived = years.filter((y: any) => !y.is_archived);
      const yr =
        (preferredYearId && preferredYearId !== 'all'
          ? nonArchived.find((y: any) => y.id === preferredYearId)
          : null) ||
        nonArchived.find((y: any) => y.is_current) ||
        nonArchived[0] ||
        null;
      if (preferredTerm && ['term_1', 'term_2', 'term_3'].includes(preferredTerm)) {
        return { yearId: yr?.id || preferredYearId || '', term: preferredTerm };
      }
      const todayIso = new Date().toISOString().slice(0, 10);
      let term = 'term_1';
      if (Array.isArray(yr?.terms)) {
        const idx = yr.terms.findIndex(
          (t: any) => t?.is_active || (t?.start_date && t?.end_date && t.start_date <= todayIso && t.end_date >= todayIso)
        );
        if (idx >= 0 && idx <= 2) term = `term_${idx + 1}`;
      }
      return { yearId: yr?.id || '', term };
    };

    const TERM_LABELS: Record<string, string> = {
      term_1: '1st Term',
      term_2: '2nd Term',
      term_3: '3rd Term',
    };

    // ── 4. Sync Records for a Single Fee (Publish / Edit / Unpublish) ───────
    if (action === 'sync_fee_records') {
      const feeId = String(body.fee_id || '').trim();
      const notifyParents = body.notify_parents === true;
      if (!feeId) {
        return Response.json({ error: 'fee_id is required' }, { status: 400 });
      }

      const [feeRows, mappingRows, students, existingRecords, payments] = await Promise.all([
        fetchAllRows(svc.entities.Fee, { id: feeId }, 1),
        fetchAllRows(svc.entities.FeeClassMapping, { school_id: schoolId, fee_id: feeId }, 1000),
        fetchAllRows(svc.entities.Student, { school_id: schoolId }, 5000),
        fetchAllRows(svc.entities.FeeRecord, { school_id: schoolId, fee_id: feeId }, 5000),
        fetchAllRows(svc.entities.FeePayment, { school_id: schoolId }, 5000),
      ]);

      const fee = feeRows[0];
      if (!fee || fee.school_id !== schoolId) {
        return Response.json({ error: 'Fee not found' }, { status: 404 });
      }

      const activePaymentRecordIds = new Set(
        payments
          .filter((p: any) => !p.is_voided && p.verification_status !== 'rejected')
          .map((p: any) => p.fee_record_id)
          .filter(Boolean)
      );

      const termRecords = existingRecords.filter((r: any) => !fee.term || r.term === fee.term);

      if (!fee.is_published) {
        const toDelete = termRecords.filter(
          (r: any) => Number(r.amount_paid || 0) <= 0 && !activePaymentRecordIds.has(r.id)
        );
        const removed = await deleteRecordsInBatches(
          svc.entities.FeeRecord,
          schoolId,
          toDelete.map((r: any) => r.id)
        );
        return Response.json({ success: true, created: 0, updated: 0, removed, notified: 0 });
      }

      const mappedClassIds = new Set<string>(mappingRows.map((m: any) => m.class_id).filter(Boolean));
      const affectedStudents = students.filter((s: any) => matchesFeeTargeting(s, fee, mappedClassIds));
      const affectedSet = new Set<string>(affectedStudents.map((s: any) => s.id));
      const dueDate = fee.due_date || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

      // Deduplicate existing records per student (preferring paid/active-payment record)
      const byStudent = new Map<string, any>();
      const duplicatesToDelete: any[] = [];
      for (const r of termRecords) {
        const sid = r.student_id;
        if (!sid) continue;
        const prev = byStudent.get(sid);
        if (!prev) {
          byStudent.set(sid, r);
          continue;
        }
        const prevHasPay = Number(prev.amount_paid || 0) > 0 || activePaymentRecordIds.has(prev.id);
        const curHasPay = Number(r.amount_paid || 0) > 0 || activePaymentRecordIds.has(r.id);
        if (!prevHasPay && curHasPay) {
          duplicatesToDelete.push(prev);
          byStudent.set(sid, r);
        } else if (!curHasPay) {
          duplicatesToDelete.push(r);
        }
      }

      const recordsToCreate = affectedStudents
        .filter((s: any) => !byStudent.has(s.id))
        .map((s: any) => ({
          student_id: s.id,
          class_id: s.class_id || '',
          school_id: schoolId,
          fee_id: feeId,
          fee_name: fee.name,
          term: fee.term,
          academic_year_id: fee.academic_year_id || '',
          original_amount_due: Number(fee.amount || 0),
          amount_due: Number(fee.amount || 0),
          discount_amount: 0,
          extra_charge_amount: 0,
          amount_paid: 0,
          status: computeRecordStatus(Number(fee.amount || 0), 0, dueDate),
          due_date: dueDate,
          parent_email: s.parent_email || '',
          parent_name: s.parent_name || '',
        }));

      for (let i = 0; i < recordsToCreate.length; i += 50) {
        await svc.entities.FeeRecord.bulkCreate(recordsToCreate.slice(i, i + 50));
      }

      const studentById = new Map<string, any>(affectedStudents.map((s: any) => [s.id, s]));
      const unpaidToUpdate = [...byStudent.values()].filter(
        (r: any) =>
          affectedSet.has(r.student_id) &&
          Number(r.amount_paid || 0) <= 0 &&
          !activePaymentRecordIds.has(r.id)
      );

      let updatedCount = 0;
      for (let i = 0; i < unpaidToUpdate.length; i += 20) {
        const batch = unpaidToUpdate.slice(i, i + 20);
        await Promise.all(
          batch.map((r: any) => {
            const st = studentById.get(r.student_id);
            const disc = Math.max(0, Number(r.discount_amount || 0));
            const extra = Math.max(0, Number(r.extra_charge_amount || 0));
            const base = Number(fee.amount || 0);
            const nextDue = Math.max(0, base - disc + extra);
            const nextStatus = computeRecordStatus(nextDue, 0, dueDate);
            return svc.entities.FeeRecord.update(r.id, {
              fee_name: fee.name,
              class_id: st?.class_id || r.class_id || '',
              original_amount_due: base,
              amount_due: nextDue,
              due_date: dueDate,
              status: nextStatus,
              academic_year_id: fee.academic_year_id || r.academic_year_id || '',
            }).catch(() => {});
          })
        );
        updatedCount += batch.length;
      }

      // IMPORTANT: runs even when affectedStudents.length === 0
      const removedUnpaid = [
        ...duplicatesToDelete,
        ...[...byStudent.values()].filter(
          (r: any) =>
            !affectedSet.has(r.student_id) &&
            Number(r.amount_paid || 0) <= 0 &&
            !activePaymentRecordIds.has(r.id)
        ),
      ];
      const removedCount = await deleteRecordsInBatches(
        svc.entities.FeeRecord,
        schoolId,
        removedUnpaid.map((r: any) => r.id)
      );

      let notifiedCount = 0;
      if (notifyParents && affectedStudents.length > 0) {
        try {
          const affectedIds = affectedStudents.map((s: any) => s.id);
          const links = await fetchAllRows(
            svc.entities.ParentStudentLink,
            { school_id: schoolId, student_id: { $in: affectedIds } },
            2000
          );
          const emailSet = new Set<string>();
          for (const l of links) {
            if (l.status && l.status !== 'approved' && l.status !== 'active') continue;
            if (l.parent_email) emailSet.add(String(l.parent_email).trim().toLowerCase());
          }
          for (const s of affectedStudents) {
            if (s.parent_email) emailSet.add(String(s.parent_email).trim().toLowerCase());
          }
          const recipients = [...emailSet].filter(Boolean);
          if (recipients.length > 0) {
            const tLabel = TERM_LABELS[fee.term] || fee.term;
            const desc = String(fee.description || '').trim();
            const feeTitle = desc ? `${fee.name} (${desc})` : fee.name;
            const title = `New fee published: ${feeTitle}`;
            const message = `A fee of ₦${Number(fee.amount || 0).toLocaleString('en-NG')} for ${feeTitle} (${tLabel}) has been published for your child. Tap to view.`;
            for (let i = 0; i < recipients.length; i += 50) {
              await svc.entities.Notification.bulkCreate(
                recipients.slice(i, i + 50).map((email) => ({
                  school_id: schoolId,
                  recipient_email: email,
                  recipient_role: 'parent',
                  type: 'fee',
                  title,
                  message,
                  ref_id: feeId,
                  link: '/parent/fees',
                  is_read: false,
                }))
              ).catch(() => {});
            }
            notifiedCount = recipients.length;
          }
        } catch {
          // Non-fatal
        }
      }

      return Response.json({
        success: true,
        created: recordsToCreate.length,
        updated: updatedCount,
        removed: removedCount,
        notified: notifiedCount,
      });
    }

    // ── 5. Full Term Reconciliation & Sync ──────────────────────────────────
    if (action === 'sync_term_records') {
      const requestedYearId = String(body.academic_year_id || 'all').trim();
      const requestedTerm = String(body.term || 'term_1').trim();

      const [allFees, allMappings, allStudents, allRecords, allPayments] = await Promise.all([
        fetchAllRows(svc.entities.Fee, { school_id: schoolId }, 1000),
        fetchAllRows(svc.entities.FeeClassMapping, { school_id: schoolId }, 5000),
        fetchAllRows(svc.entities.Student, { school_id: schoolId }, 5000),
        fetchAllRows(svc.entities.FeeRecord, { school_id: schoolId }, 5000),
        fetchAllRows(svc.entities.FeePayment, { school_id: schoolId }, 5000),
      ]);

      const activePaymentRecordIds = new Set(
        allPayments
          .filter((p: any) => !p.is_voided && p.verification_status !== 'rejected')
          .map((p: any) => p.fee_record_id)
          .filter(Boolean)
      );

      // Step A: Delete all old unpaid bills from deleted/unpublished fees
      const validRecords = filterValidFeeRecords(allRecords, allFees, allPayments);
      const validIds = new Set(validRecords.map((r: any) => r.id));
      const orphans = allRecords.filter(
        (r: any) =>
          !validIds.has(r.id) &&
          Number(r.amount_paid || 0) <= 0 &&
          !activePaymentRecordIds.has(r.id)
      );
      const removedOrphansCount = await deleteRecordsInBatches(
        svc.entities.FeeRecord,
        schoolId,
        orphans.map((r: any) => r.id)
      );

      // Step B: Sync every published fee matching the requested term & session
      const publishedFees = allFees.filter(
        (f: any) =>
          f.is_published &&
          f.term === requestedTerm &&
          (requestedYearId === 'all' || !requestedYearId || !f.academic_year_id || f.academic_year_id === requestedYearId)
      );

      const mappingsByFee = new Map<string, Set<string>>();
      for (const m of allMappings) {
        if (!m.fee_id || !m.class_id) continue;
        if (!mappingsByFee.has(m.fee_id)) mappingsByFee.set(m.fee_id, new Set());
        mappingsByFee.get(m.fee_id)!.add(m.class_id);
      }

      const recordsByFee = new Map<string, any[]>();
      for (const r of validRecords) {
        if (r.term !== requestedTerm || !r.fee_id) continue;
        if (!recordsByFee.has(r.fee_id)) recordsByFee.set(r.fee_id, []);
        recordsByFee.get(r.fee_id)!.push(r);
      }

      let createdTotal = 0;
      let updatedTotal = 0;
      let removedMismatched = 0;
      let markedOverdue = 0;
      const toCreateAll: any[] = [];
      const toDeleteMismatched: any[] = [];
      const toUpdateAll: { id: string; patch: any }[] = [];
      const todayIso = new Date().toISOString().slice(0, 10);

      for (const fee of publishedFees) {
        const mappedClassIds = mappingsByFee.get(fee.id) || new Set<string>();
        const targetedStudents = allStudents.filter((s: any) => matchesFeeTargeting(s, fee, mappedClassIds));
        const targetedMap = new Map<string, any>(targetedStudents.map((s: any) => [s.id, s]));
        const dueDate = fee.due_date || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
        const existingForFee = recordsByFee.get(fee.id) || [];

        const seenStudent = new Map<string, any>();
        for (const r of existingForFee) {
          if (!r.student_id) continue;
          const prev = seenStudent.get(r.student_id);
          if (!prev) {
            seenStudent.set(r.student_id, r);
            continue;
          }
          const prevHasPay = Number(prev.amount_paid || 0) > 0 || activePaymentRecordIds.has(prev.id);
          const curHasPay = Number(r.amount_paid || 0) > 0 || activePaymentRecordIds.has(r.id);
          if (!prevHasPay && curHasPay) {
            toDeleteMismatched.push(prev);
            seenStudent.set(r.student_id, r);
          } else if (!curHasPay) {
            toDeleteMismatched.push(r);
          }
        }

        for (const s of targetedStudents) {
          if (!seenStudent.has(s.id)) {
            toCreateAll.push({
              student_id: s.id,
              class_id: s.class_id || '',
              school_id: schoolId,
              fee_id: fee.id,
              fee_name: fee.name,
              term: fee.term,
              academic_year_id: fee.academic_year_id || (requestedYearId !== 'all' ? requestedYearId : ''),
              original_amount_due: Number(fee.amount || 0),
              amount_due: Number(fee.amount || 0),
              discount_amount: 0,
              extra_charge_amount: 0,
              amount_paid: 0,
              status: computeRecordStatus(Number(fee.amount || 0), 0, dueDate),
              due_date: dueDate,
              parent_email: s.parent_email || '',
              parent_name: s.parent_name || '',
            });
          }
        }

        for (const [sid, r] of seenStudent.entries()) {
          const hasPay = Number(r.amount_paid || 0) > 0 || activePaymentRecordIds.has(r.id);
          const targetStudent = targetedMap.get(sid);
          if (!targetStudent) {
            if (!hasPay) toDeleteMismatched.push(r);
            continue;
          }
          if (hasPay) continue;
          const disc = Math.max(0, Number(r.discount_amount || 0));
          const extra = Math.max(0, Number(r.extra_charge_amount || 0));
          const base = Number(fee.amount || 0);
          const nextDue = Math.max(0, base - disc + extra);
          const nextStatus = computeRecordStatus(nextDue, 0, dueDate);
          const needsUpdate =
            r.class_id !== (targetStudent.class_id || '') ||
            r.fee_name !== fee.name ||
            Number(r.original_amount_due || 0) !== base ||
            Number(r.amount_due || 0) !== nextDue ||
            String(r.due_date || '').slice(0, 10) !== String(dueDate).slice(0, 10) ||
            r.status !== nextStatus;
          if (needsUpdate) {
            if (r.status !== 'overdue' && nextStatus === 'overdue') markedOverdue += 1;
            toUpdateAll.push({
              id: r.id,
              patch: {
                fee_name: fee.name,
                class_id: targetStudent.class_id || '',
                original_amount_due: base,
                amount_due: nextDue,
                due_date: dueDate,
                status: nextStatus,
              },
            });
          }
        }
      }

      // Also mark any remaining past-due unpaid valid records in this term as overdue
      for (const r of validRecords) {
        if (
          r.status === 'unpaid' &&
          Number(r.amount_paid || 0) <= 0 &&
          r.due_date &&
          String(r.due_date).slice(0, 10) < todayIso &&
          !toUpdateAll.some((u) => u.id === r.id) &&
          !toDeleteMismatched.some((d) => d.id === r.id)
        ) {
          markedOverdue += 1;
          toUpdateAll.push({ id: r.id, patch: { status: 'overdue' } });
        }
      }

      for (let i = 0; i < toCreateAll.length; i += 50) {
        await svc.entities.FeeRecord.bulkCreate(toCreateAll.slice(i, i + 50));
        createdTotal += toCreateAll.slice(i, i + 50).length;
      }
      for (let i = 0; i < toUpdateAll.length; i += 20) {
        const batch = toUpdateAll.slice(i, i + 20);
        await Promise.all(
          batch.map((u) => svc.entities.FeeRecord.update(u.id, u.patch).catch(() => {}))
        );
        updatedTotal += batch.length;
      }
      removedMismatched = await deleteRecordsInBatches(
        svc.entities.FeeRecord,
        schoolId,
        toDeleteMismatched.map((d: any) => d.id)
      );

      return Response.json({
        success: true,
        created: createdTotal,
        updated: updatedTotal,
        removed_orphans: removedOrphansCount,
        removed_mismatched: removedMismatched,
        marked_overdue: markedOverdue,
      });
    }

    // ── 6. Auto-Sync Fees for a Single Student (Enroll / Transfer / Edit) ───
    if (action === 'sync_student_fees') {
      const studentId = String(body.student_id || '').trim();
      if (!studentId) {
        return Response.json({ error: 'student_id is required' }, { status: 400 });
      }

      const [studentRows, years, allFees, allMappings, studentRecords, studentPayments] = await Promise.all([
        fetchAllRows(svc.entities.Student, { id: studentId }, 1),
        fetchAllRows(svc.entities.AcademicYear, { school_id: schoolId }, 100),
        fetchAllRows(svc.entities.Fee, { school_id: schoolId }, 1000),
        fetchAllRows(svc.entities.FeeClassMapping, { school_id: schoolId }, 5000),
        fetchAllRows(svc.entities.FeeRecord, { school_id: schoolId, student_id: studentId }, 500),
        fetchAllRows(svc.entities.FeePayment, { school_id: schoolId, student_id: studentId }, 500),
      ]);

      const student = studentRows[0];
      if (!student || student.school_id !== schoolId) {
        return Response.json({ error: 'Student not found' }, { status: 404 });
      }

      const { yearId, term } = resolveActiveYearAndTerm(
        years,
        body.academic_year_id ? String(body.academic_year_id) : undefined,
        body.term ? String(body.term) : undefined
      );

      const activePaymentRecordIds = new Set(
        studentPayments
          .filter((p: any) => !p.is_voided && p.verification_status !== 'rejected')
          .map((p: any) => p.fee_record_id)
          .filter(Boolean)
      );

      const feeById = new Map<string, any>(allFees.map((f: any) => [f.id, f]));
      const mappingsByFee = new Map<string, Set<string>>();
      for (const m of allMappings) {
        if (!m.fee_id || !m.class_id) continue;
        if (!mappingsByFee.has(m.fee_id)) mappingsByFee.set(m.fee_id, new Set());
        mappingsByFee.get(m.fee_id)!.add(m.class_id);
      }

      const termRecords = studentRecords.filter(
        (r: any) => r.term === term && (!yearId || !r.academic_year_id || r.academic_year_id === yearId)
      );
      const publishedTermFees = allFees.filter(
        (f: any) =>
          f.is_published &&
          f.term === term &&
          (!yearId || !f.academic_year_id || f.academic_year_id === yearId)
      );

      let created = 0;
      let updated = 0;
      let removed = 0;

      // Remove unpaid records whose fee is deleted, unpublished, or no longer matches student
      const existingByFeeId = new Map<string, any>();
      for (const r of termRecords) {
        const fee = feeById.get(r.fee_id);
        const mappedSet = fee ? mappingsByFee.get(fee.id) || new Set<string>() : new Set<string>();
        const hasPay = Number(r.amount_paid || 0) > 0 || activePaymentRecordIds.has(r.id);
        const stillValid = fee && fee.is_published && matchesFeeTargeting(student, fee, mappedSet);

        if (!stillValid) {
          if (!hasPay && r.fee_id) {
            await svc.entities.FeeRecord.delete(r.id).catch(() => {});
            removed += 1;
          }
          continue;
        }
        existingByFeeId.set(r.fee_id, r);
        if (!hasPay && r.class_id !== (student.class_id || '')) {
          await svc.entities.FeeRecord.update(r.id, { class_id: student.class_id || '' }).catch(() => {});
          updated += 1;
        }
      }

      // Create missing records for matching published term fees
      const toCreate: any[] = [];
      for (const fee of publishedTermFees) {
        if (existingByFeeId.has(fee.id)) continue;
        const mappedSet = mappingsByFee.get(fee.id) || new Set<string>();
        if (!matchesFeeTargeting(student, fee, mappedSet)) continue;
        const dueDate = fee.due_date || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
        toCreate.push({
          student_id: student.id,
          class_id: student.class_id || '',
          school_id: schoolId,
          fee_id: fee.id,
          fee_name: fee.name,
          term: fee.term,
          academic_year_id: fee.academic_year_id || yearId || '',
          original_amount_due: Number(fee.amount || 0),
          amount_due: Number(fee.amount || 0),
          discount_amount: 0,
          extra_charge_amount: 0,
          amount_paid: 0,
          status: computeRecordStatus(Number(fee.amount || 0), 0, dueDate),
          due_date: dueDate,
          parent_email: student.parent_email || '',
          parent_name: student.parent_name || '',
        });
      }

      if (toCreate.length > 0) {
        await svc.entities.FeeRecord.bulkCreate(toCreate);
        created = toCreate.length;
      }

      return Response.json({ success: true, created, updated, removed });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Fee operation failed' }, { status: 500 });
  }
}
