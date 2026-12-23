export const toArray = (r: any): any[] => (Array.isArray(r) ? r : r?.items || []);

export async function fetchAllRows(
  entity: any,
  query: Record<string, any>,
  maxRows = 10000
): Promise<any[]> {
  if (!entity || typeof entity.filter !== 'function') return [];
  const cap = Math.max(1, Number(maxRows) || 10000);
  const pageSize = Math.min(200, cap);

  // Try Base44 v2 cursor-paginated list first so we never truncate at 100 records
  try {
    const all: any[] = [];
    let cursor: string | undefined;
    const maxPages = Math.max(1, Math.ceil(cap / pageSize));
    for (let page = 0; page < maxPages; page += 1) {
      const options = cursor ? { limit: pageSize, cursor } : { limit: pageSize };
      const res = await entity.filter(query, options);
      const items = toArray(res);
      all.push(...items);
      const nextCursor = res?.next_cursor || undefined;
      if (!res?.has_more || !nextCursor || items.length === 0 || all.length >= cap) {
        break;
      }
      cursor = nextCursor;
    }
    return all.slice(0, cap);
  } catch (v2Err) {
    // Fallback for older SDK versions that only support filter(query, sort, limit)
    const fallback = await entity.filter(query, '-created_date', Math.min(500, cap)).catch(() => {
      throw v2Err;
    });
    return toArray(fallback);
  }
}

export async function deleteRecordsInBatches(
  entity: any,
  schoolId: string,
  ids: string[]
): Promise<number> {
  const uniqueIds = [...new Set((ids || []).map((x) => String(x || '').trim()).filter(Boolean))];
  if (uniqueIds.length === 0) return 0;

  let deletedCount = 0;
  for (let i = 0; i < uniqueIds.length; i += 50) {
    const chunk = uniqueIds.slice(i, i + 50);
    let chunkDone = false;

    if (typeof entity.deleteMany === 'function') {
      try {
        const res = await entity.deleteMany({
          school_id: schoolId,
          id: { $in: chunk },
        });
        const reported = Number(res?.deleted);
        deletedCount += Number.isFinite(reported) ? reported : chunk.length;
        chunkDone = true;
      } catch {
        // Fall through to individual deletes
      }
    }

    if (!chunkDone) {
      for (let j = 0; j < chunk.length; j += 10) {
        const sub = chunk.slice(j, j + 10);
        const results = await Promise.allSettled(sub.map((id) => entity.delete(id)));
        for (const r of results) {
          if (r.status === 'fulfilled') deletedCount += 1;
        }
      }
    }
  }

  return deletedCount;
}

export function computeRecordStatus(
  amountDue: number,
  amountPaid: number,
  dueDate?: string
): string {
  const balance = (Number(amountDue) || 0) - (Number(amountPaid) || 0);
  if (balance <= 0) return 'paid';
  if ((Number(amountPaid) || 0) > 0) return 'partial';
  const todayIso = new Date().toISOString().slice(0, 10);
  if (dueDate && String(dueDate).slice(0, 10) < todayIso) return 'overdue';
  return 'unpaid';
}

export function filterValidFeeRecords(
  records: any[],
  fees: any[],
  payments: any[] = []
): any[] {
  const feeById = new Map((fees || []).map((f: any) => [f.id, f]));
  const activePaymentRecordIds = new Set(
    (payments || [])
      .filter((p: any) => !p.is_voided && p.verification_status !== 'rejected')
      .map((p: any) => p.fee_record_id)
      .filter(Boolean)
  );
  return (records || []).filter((r: any) => {
    if (!r) return false;
    if (Number(r.amount_paid || 0) > 0 || activePaymentRecordIds.has(r.id)) return true;
    if (!r.fee_id) return true;
    const parentFee = feeById.get(r.fee_id);
    return Boolean(parentFee && parentFee.is_published);
  });
}

export function matchesFeeTargeting(
  student: any,
  fee: any,
  mappedClassIds: Set<string>
): boolean {
  if (!student || student.is_archived || student.status !== 'active') return false;
  if (!fee) return false;

  if (fee.apply_to_all_classes === false && !mappedClassIds.has(student.class_id)) {
    return false;
  }

  const gVal = String(fee.gender_filter_value || 'all').trim().toLowerCase();
  const gMode = String(fee.gender_filter_mode || 'apply_to').trim().toLowerCase();
  if (gVal && gVal !== 'all') {
    const sGender = String(student.gender || '').trim().toLowerCase();
    const match = sGender === gVal;
    if (gMode === 'exclude' ? match : !match) return false;
  }

  const rVal = String(fee.religion_filter_value || 'all').trim().toLowerCase();
  const rMode = String(fee.religion_filter_mode || 'apply_to').trim().toLowerCase();
  if (rVal && rVal !== 'all') {
    const sReligion = String(student.religion || '').trim().toLowerCase();
    const match = sReligion === rVal;
    if (rMode === 'exclude' ? match : !match) return false;
  }

  const deptValues = Array.isArray(fee.department_filter_values)
    ? fee.department_filter_values.map((d: any) => String(d || '').trim().toLowerCase()).filter(Boolean)
    : [];
  if (deptValues.length > 0) {
    const sDept = String(student.department || '').trim().toLowerCase();
    if (!sDept || !deptValues.includes(sDept)) return false;
  }

  return true;
}

export async function recomputeFeeRecordPaid(
  svc: any,
  schoolId: string,
  record: any
): Promise<{ amount_paid: number; status: string }> {
  const siblingPayments = await fetchAllRows(
    svc.entities.FeePayment,
    { school_id: schoolId, fee_record_id: record.id },
    500
  );
  const totalPaid = siblingPayments
    .filter((p: any) => p.verification_status === 'approved' && !p.is_voided)
    .reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);
  const newStatus = computeRecordStatus(Number(record.amount_due || 0), totalPaid, record.due_date);

  await svc.entities.FeeRecord.update(record.id, {
    amount_paid: totalPaid,
    status: newStatus,
  });

  return { amount_paid: totalPaid, status: newStatus };
}
