export const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);

export function filterValidFeeRecords(records = [], fees = [], payments = []) {
  const feeById = new Map((fees || []).map((f) => [f.id, f]));
  const activePaymentRecordIds = new Set(
    (payments || [])
      .filter((p) => !p.is_voided && p.verification_status !== "rejected")
      .map((p) => p.fee_record_id)
      .filter(Boolean)
  );
  return (records || []).filter((r) => {
    if (!r) return false;
    if (Number(r.amount_paid || 0) > 0 || activePaymentRecordIds.has(r.id)) return true;
    if (!r.fee_id) return true;
    const parentFee = feeById.get(r.fee_id);
    return Boolean(parentFee && parentFee.is_published);
  });
}

function formatDepartmentLabel(depts = []) {
  const labels = depts
    .map((d) => String(d || "").trim())
    .filter(Boolean)
    .map((d) => d.charAt(0).toUpperCase() + d.slice(1).toLowerCase());
  if (labels.length === 0) return "";
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} & ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")} & ${labels[labels.length - 1]}`;
}

export function getFeeDisplayMeta(record, feeById) {
  const fee =
    feeById instanceof Map
      ? feeById.get(record?.fee_id)
      : feeById && record?.fee_id
        ? feeById[record.fee_id]
        : null;
  const name = record?.fee_name || fee?.name || "School Fee";
  const desc = String(fee?.description || "").trim();
  const deptSubtitle =
    !desc && Array.isArray(fee?.department_filter_values) && fee.department_filter_values.length > 0
      ? formatDepartmentLabel(fee.department_filter_values)
      : "";
  const subtitle = desc || deptSubtitle;
  const fullLabel = subtitle ? `${name} · ${subtitle}` : name;
  return { name, subtitle, fullLabel };
}

export function isStudentFeeCleared(studentRecords = [], fees = [], payments = []) {
  const valid = filterValidFeeRecords(studentRecords, fees, payments);
  if (valid.length === 0) return false;
  return valid.every(
    (r) => Math.max(0, (Number(r.amount_due) || 0) - (Number(r.amount_paid) || 0)) <= 0
  );
}
