import { useState, useEffect, useMemo } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { uploadSchoolFileToR2, useR2Url } from "@/lib/r2Client";
import { downloadPaymentReceiptPdf } from "@/lib/feeReceiptPdf";
import { buildFeeReminderWhatsAppText, openWhatsAppShare } from "@/lib/whatsappShare";
import {
  fetchAllEntities,
  filterValidFeeRecords,
  getFeeDisplayMeta,
  toArray,
} from "@/lib/feeUtils";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { getActiveTermValue } from "@/lib/academicTerm";
import { useSubscription } from "@/hooks/useSubscription";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import FeeReportPanel from "@/components/fees/FeeReportPanel";
import PaymentApprovalsQueue from "@/components/fees/PaymentApprovalsQueue";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";
const SELECT_LOW_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-2.5 py-2 text-[13px] leading-[18px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const TERMS = [
  { value: "term_1", label: "1st Term" },
  { value: "term_2", label: "2nd Term" },
  { value: "term_3", label: "3rd Term" },
];

const STATUS_BADGE = {
  paid: "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]",
  partial: "bg-[#FEF3C7] text-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]",
  unpaid: "bg-[#E7E7F2] text-[#434654] dark:bg-[#282A32] dark:text-[#C3C6D7]",
  overdue: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A]/40 dark:text-[#FFB4AB]",
  flagged: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A]/40 dark:text-[#FFB4AB]",
};

const PAGE_SIZE = 20;

export default function FeeRecords() {
  useStatusBarTint("#0A52D4");
  const outletCtx = useOutletContext() || {};
  const { school, adminLevel, isMultiLevel, loading: schoolLoading } = useSchoolContext();
  const isScopedAdmin = adminLevel === "primary" || adminLevel === "secondary";
  const { subscription, canUse } = useSubscription(school?.id);
  const [upgradeFeature, setUpgradeFeature] = useState(null);
  const canApprovals = canUse("parentPaymentApprovals");
  const canFeePdf = canUse("feePdfExport");
  const canInstallments = canUse("feeInstallmentTracking");
  const schoolId = school?.id;
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState("records"); // "records" | "approvals" | "report"
  const [academicYearFilter, setAcademicYearFilter] = useState("");
  const [termFilter, setTermFilter] = useState("term_1");
  const [termInitialized, setTermInitialized] = useState(false);
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const [payDialog, setPayDialog] = useState(null);
  const [payForm, setPayForm] = useState({
    amount: "",
    payment_date: format(new Date(), "yyyy-MM-dd"),
    payment_method: "cash",
    reference_number: "",
    notes: "",
  });
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptView, setReceiptView] = useState(null);
  const resolvedReceiptUrl = useR2Url(receiptView);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const [discountDialog, setDiscountDialog] = useState(null);
  const [discountAmount, setDiscountAmount] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [savingDiscount, setSavingDiscount] = useState(false);

  const [extraChargeDialog, setExtraChargeDialog] = useState(null);
  const [extraChargeAmount, setExtraChargeAmount] = useState("");
  const [extraChargeReason, setExtraChargeReason] = useState("");
  const [savingExtraCharge, setSavingExtraCharge] = useState(false);

  const [historyDialog, setHistoryDialog] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState("");
  const [voiding, setVoiding] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState(null);

  const [sendingReminderId, setSendingReminderId] = useState(null);
  const [sendingBulkReminders, setSendingBulkReminders] = useState(false);
  const [togglingOverrideId, setTogglingOverrideId] = useState(null);
  const [cleaningOrphans, setCleaningOrphans] = useState(false);
  const [viewMode, setViewMode] = useState("records"); // "records" | "ledger"

  const handleToggleFeeOverride = async (student) => {
    if (!student?.id) return;
    const nextVal = !student.fee_clearance_override;
    setTogglingOverrideId(student.id);
    try {
      await base44.entities.Student.update(student.id, { fee_clearance_override: nextVal });
      qc.invalidateQueries({ queryKey: ["students", schoolId] });
      toast.success(
        nextVal
          ? `Report card unlocked for ${student.full_name} (fee clearance overridden)`
          : `Fee clearance gate restored for ${student.full_name}`
      );
    } catch (e) {
      toast.error(e?.message || "Could not update report card override.");
    } finally {
      setTogglingOverrideId(null);
    }
  };

  const { data: fees = [], isFetched: feesFetched } = useQuery({
    queryKey: ["fees", schoolId],
    queryFn: () => fetchAllEntities(base44.entities.Fee, { school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: rawRecords = [], isLoading } = useQuery({
    queryKey: ["fee_records", schoolId, termFilter, academicYearFilter],
    queryFn: () =>
      fetchAllEntities(base44.entities.FeeRecord, {
        school_id: schoolId,
        term: termFilter,
        ...(academicYearFilter && academicYearFilter !== "all"
          ? { academic_year_id: academicYearFilter }
          : {}),
      }),
    enabled: !!schoolId,
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["fee_payments", schoolId],
    queryFn: () => fetchAllEntities(base44.entities.FeePayment, { school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: rawAllRecords = [] } = useQuery({
    queryKey: ["fee_records_all", schoolId],
    queryFn: () => fetchAllEntities(base44.entities.FeeRecord, { school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", schoolId],
    queryFn: () => fetchAllEntities(base44.entities.Student, { school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: rawClasses = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () => fetchAllEntities(base44.entities.Class, { school_id: schoolId }),
    enabled: !!schoolId,
  });

  const classes = useMemo(
    () => (isScopedAdmin ? rawClasses.filter((c) => c.level === adminLevel) : rawClasses),
    [rawClasses, isScopedAdmin, adminLevel]
  );

  const feeById = useMemo(() => new Map(fees.map((f) => [f.id, f])), [fees]);

  const records = useMemo(
    () => (feesFetched ? filterValidFeeRecords(rawRecords, fees, payments) : rawRecords),
    [rawRecords, fees, payments, feesFetched]
  );

  const allRecords = useMemo(
    () => (feesFetched ? filterValidFeeRecords(rawAllRecords, fees, payments) : rawAllRecords),
    [rawAllRecords, fees, payments, feesFetched]
  );

  const orphanCount = useMemo(
    () => (feesFetched ? Math.max(0, rawAllRecords.length - allRecords.length) : 0),
    [rawAllRecords, allRecords, feesFetched]
  );

  const handleCleanupOrphans = async () => {
    if (!schoolId || cleaningOrphans) return;
    setCleaningOrphans(true);
    try {
      const res = await base44.functions.invoke("feeOperations", {
        action: "cleanup_orphan_records",
        school_id: schoolId,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      const removed = Number(data?.removed_orphans || 0);
      toast.success(
        removed > 0
          ? `Removed ${removed} old unpaid bill${removed === 1 ? "" : "s"}`
          : "No old unpaid bills left to remove"
      );
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard"] });
      qc.invalidateQueries({ queryKey: ["fees-alerts"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      await Promise.all([
        qc.refetchQueries({ queryKey: ["fee_records"] }),
        qc.refetchQueries({ queryKey: ["fee_records_all"] }),
      ]);
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "Could not remove old unpaid bills.");
    } finally {
      setCleaningOrphans(false);
    }
  };

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", schoolId],
    queryFn: () =>
      base44.entities.AcademicYear.filter({ school_id: schoolId })
        .then(toArray)
        .then((arr) => arr.filter((y) => !y.is_archived)),
    enabled: !!schoolId,
  });

  const currentYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );

  const studentMap = useMemo(
    () => Object.fromEntries(students.map((s) => [s.id, s])),
    [students]
  );
  const classMap = useMemo(
    () => Object.fromEntries(classes.map((c) => [c.id, c])),
    [classes]
  );
  const yearMap = useMemo(
    () => Object.fromEntries(academicYears.map((y) => [y.id, y])),
    [academicYears]
  );

  const paymentsByRecordMap = useMemo(() => {
    const map = new Map();
    for (const p of payments) {
      if (!p.fee_record_id) continue;
      if (!map.has(p.fee_record_id)) map.set(p.fee_record_id, []);
      map.get(p.fee_record_id).push(p);
    }
    return map;
  }, [payments]);

  const pendingApprovalsCount = useMemo(
    () => payments.filter((p) => p.verification_status === "pending").length,
    [payments]
  );

  // Auto-select current academic year & active term on first load
  useEffect(() => {
    if (academicYears.length === 0) return;
    const yr = currentYear || academicYears[0];
    if (!academicYearFilter && yr?.id) {
      setAcademicYearFilter(yr.id);
    }
    if (!termInitialized && yr) {
      setTermFilter(getActiveTermValue(yr));
      setTermInitialized(true);
    }
  }, [academicYears, currentYear, academicYearFilter, termInitialized]);

  // Reset pagination when filters or view mode change
  useEffect(() => {
    setPage(1);
  }, [academicYearFilter, termFilter, classFilter, statusFilter, searchQuery, viewMode]);

  const todayIso = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);
  const getEffectiveStatus = (r) => {
    const due = Number(r?.amount_due) || 0;
    const paid = Number(r?.amount_paid) || 0;
    if (due - paid <= 0) return "paid";
    if (paid > 0) return "partial";
    if (r?.status === "overdue" || (r?.due_date && String(r.due_date).slice(0, 10) < todayIso)) {
      return "overdue";
    }
    return r?.status || "unpaid";
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await base44.functions.invoke("feeOperations", {
        action: "sync_term_records",
        school_id: schoolId,
        academic_year_id: academicYearFilter || "all",
        term: termFilter,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard"] });
      qc.invalidateQueries({ queryKey: ["fees-alerts"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      const parts = [];
      if (data?.created > 0) parts.push(`${data.created} created`);
      if (data?.updated > 0) parts.push(`${data.updated} updated`);
      if (data?.removed_orphans > 0) {
        parts.push(
          `${data.removed_orphans} old bill${data.removed_orphans === 1 ? "" : "s"} removed`
        );
      }
      if (data?.removed_mismatched > 0) parts.push(`${data.removed_mismatched} mismatched removed`);
      toast.success(
        parts.length > 0
          ? `Fee records synced: ${parts.join(", ")}`
          : "All fee records are already in sync for this term"
      );
    },
    onError: (e) => toast.error(e?.response?.data?.error || e?.message || "Could not sync fee records."),
  });

  const recordPaymentMutation = useMutation({
    mutationFn: async ({ record, payData, receipt }) => {
      const amountNum = parseFloat(String(payData.amount || "").replace(/,/g, ""));
      if (Number.isNaN(amountNum) || amountNum <= 0) {
        throw new Error("Enter a valid payment amount greater than 0.");
      }
      const remaining = Math.max(0, (Number(record.amount_due) || 0) - (Number(record.amount_paid) || 0));
      if (amountNum > remaining + 0.01) {
        throw new Error(`Amount cannot exceed remaining balance of ₦${remaining.toLocaleString("en-NG")}.`);
      }
      const newPaid = (Number(record.amount_paid) || 0) + amountNum;
      const balance = (Number(record.amount_due) || 0) - newPaid;
      if (!canInstallments && balance > 0 && newPaid > 0) {
        setUpgradeFeature("feeInstallmentTracking");
        throw new Error("Partial/installment payments require the Pro or Max plan. Record the full balance or upgrade your plan.");
      }

      let receiptUrl = "";
      if (receipt) {
        setUploadingReceipt(true);
        try {
          const { file_url } = await uploadSchoolFileToR2({
            file: receipt,
            schoolId: school?.id,
            category: "fee-receipts",
          });
          receiptUrl = file_url;
        } finally {
          setUploadingReceipt(false);
        }
      }

      const res = await base44.functions.invoke("feeOperations", {
        action: "record_manual_payment",
        school_id: schoolId,
        fee_record_id: record.id,
        amount: amountNum,
        payment_date: payData.payment_date,
        payment_method: payData.payment_method,
        reference_number: payData.reference_number,
        notes: payData.notes,
        receipt_url: receiptUrl,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee_payments"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard"] });
      qc.invalidateQueries({ queryKey: ["fees-alerts"] });
      setPayDialog(null);
      setReceiptFile(null);
      toast.success("Payment recorded and receipt sent to parent");
    },
    onError: (e) => {
      setUploadingReceipt(false);
      toast.error(e?.response?.data?.error || e?.message || "Could not record payment.");
    },
  });

  const openPayDialog = (record) => {
    setPayDialog(record);
    setReceiptFile(null);
    setPayForm({
      amount: Math.max(0, (record.amount_due || 0) - (record.amount_paid || 0)).toString(),
      payment_date: format(new Date(), "yyyy-MM-dd"),
      payment_method: "cash",
      reference_number: "",
      notes: "",
    });
  };

  // Filtered records
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (isScopedAdmin) {
        const cls = classMap[r.class_id];
        if (!cls || cls.level !== adminLevel) return false;
      }
      if (classFilter === "level:primary" || classFilter === "level:secondary") {
        const targetLv = classFilter.slice(6);
        const cls = classMap[r.class_id];
        if (cls?.level !== targetLv) return false;
      } else if (classFilter !== "all" && r.class_id !== classFilter) {
        return false;
      }
      const effStatus = getEffectiveStatus(r);
      if (statusFilter !== "all" && effStatus !== statusFilter) return false;
      if (q) {
        const s = studentMap[r.student_id];
        const clsName = classMap[r.class_id]?.name || "";
        const meta = getFeeDisplayMeta(r, feeById);
        const hay = [s?.full_name, s?.admission_number, s?.department, clsName, meta.fullLabel, effStatus]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, classFilter, statusFilter, searchQuery, studentMap, classMap, feeById, isScopedAdmin, adminLevel, todayIso]);

  const studentLedgers = useMemo(() => {
    const map = new Map();
    for (const r of filteredRecords) {
      const sid = r.student_id || `unknown-${r.id}`;
      if (!map.has(sid)) {
        map.set(sid, {
          studentId: r.student_id,
          student: studentMap[r.student_id] || null,
          className: classMap[r.class_id]?.name || "—",
          items: [],
          totalDue: 0,
          totalPaid: 0,
          balance: 0,
          hasOverdue: false,
          flagged: false,
        });
      }
      const entry = map.get(sid);
      const due = Number(r.amount_due) || 0;
      const paid = Number(r.amount_paid) || 0;
      const bal = Math.max(0, due - paid);
      const eff = getEffectiveStatus(r);
      entry.items.push({ ...r, _effectiveStatus: eff, _balance: bal });
      entry.totalDue += due;
      entry.totalPaid += paid;
      entry.balance += bal;
      if (eff === "overdue") entry.hasOverdue = true;
      if (r.flagged) entry.flagged = true;
    }
    return [...map.values()]
      .map((e) => ({
        ...e,
        status:
          e.balance <= 0
            ? "paid"
            : e.hasOverdue
              ? "overdue"
              : e.totalPaid > 0
                ? "partial"
                : "unpaid",
      }))
      .sort((a, b) =>
        (a.student?.full_name || "").localeCompare(b.student?.full_name || "")
      );
  }, [filteredRecords, studentMap, classMap, todayIso]);

  const totalPages = Math.max(
    1,
    Math.ceil((viewMode === "ledger" ? studentLedgers.length : filteredRecords.length) / PAGE_SIZE)
  );
  const pagedRecords = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, page]);
  const pagedLedgers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return studentLedgers.slice(start, start + PAGE_SIZE);
  }, [studentLedgers, page]);

  const unpaidFilteredIds = useMemo(
    () =>
      filteredRecords
        .filter((r) => (Number(r.amount_due) || 0) - (Number(r.amount_paid) || 0) > 0)
        .map((r) => r.id),
    [filteredRecords]
  );

  const handleSendReminders = async (recordIds, isBulk = false) => {
    if (!recordIds?.length || !schoolId) return;
    if (isBulk) setSendingBulkReminders(true);
    else setSendingReminderId(recordIds[0]);
    try {
      const res = await base44.functions.invoke("feeOperations", {
        action: "send_reminders",
        school_id: schoolId,
        fee_record_ids: recordIds,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      const sent = data?.sent_count || 0;
      const skipped = data?.skipped_count || 0;
      if (sent > 0) {
        toast.success(
          `Sent ${sent} fee reminder${sent === 1 ? "" : "s"}${
            skipped > 0 ? ` (${skipped} had no parent email)` : ""
          }`
        );
      } else {
        toast.error("No linked parent email found for the selected student(s).");
      }
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
    } catch (e) {
      toast.error(e?.message || "Could not send fee reminder.");
    } finally {
      if (isBulk) setSendingBulkReminders(false);
      else setSendingReminderId(null);
    }
  };

  const openDiscountDialog = (record) => {
    setDiscountDialog(record);
    setDiscountAmount(String(record.discount_amount || 0));
    setDiscountReason(record.discount_reason || "");
  };

  const handleSaveDiscount = async () => {
    if (!discountDialog || !schoolId) return;
    const amt = parseFloat(String(discountAmount || "0").replace(/,/g, ""));
    if (Number.isNaN(amt) || amt < 0) {
      toast.error("Enter a valid discount amount (0 or more).");
      return;
    }
    setSavingDiscount(true);
    try {
      const res = await base44.functions.invoke("feeOperations", {
        action: "apply_discount",
        school_id: schoolId,
        fee_record_id: discountDialog.id,
        discount_amount: amt,
        discount_reason: discountReason.trim(),
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      toast.success(amt > 0 ? `Discount of ₦${amt.toLocaleString("en-NG")} applied` : "Discount removed");
      setDiscountDialog(null);
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
    } catch (e) {
      toast.error(e?.message || "Could not apply discount.");
    } finally {
      setSavingDiscount(false);
    }
  };

  const openExtraChargeDialog = (record) => {
    setExtraChargeDialog(record);
    setExtraChargeAmount(String(record.extra_charge_amount || ""));
    setExtraChargeReason(record.extra_charge_reason || "");
  };

  const handleSaveExtraCharge = async () => {
    if (!extraChargeDialog || !schoolId) return;
    const amt = parseFloat(String(extraChargeAmount || "0").replace(/,/g, ""));
    if (Number.isNaN(amt) || amt < 0) {
      toast.error("Enter a valid extra charge amount (0 or more).");
      return;
    }
    setSavingExtraCharge(true);
    try {
      const res = await base44.functions.invoke("feeOperations", {
        action: "apply_extra_charge",
        school_id: schoolId,
        fee_record_id: extraChargeDialog.id,
        extra_charge_amount: amt,
        extra_charge_reason: extraChargeReason.trim(),
      });
      if (res?.data?.error) throw new Error(res.data.error);
      toast.success(
        amt > 0
          ? `Extra charge of +₦${amt.toLocaleString("en-NG")} added`
          : "Extra charge removed"
      );
      setExtraChargeDialog(null);
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
    } catch (e) {
      toast.error(e?.response?.data?.error || e?.message || "Could not apply extra charge.");
    } finally {
      setSavingExtraCharge(false);
    }
  };

  const handleVoidPayment = async () => {
    if (!voidTarget || !schoolId) return;
    if (voidReason.trim().length < 3) {
      toast.error("Enter a brief reason for voiding this payment.");
      return;
    }
    setVoiding(true);
    try {
      const res = await base44.functions.invoke("feeOperations", {
        action: "void_payment",
        school_id: schoolId,
        payment_id: voidTarget.id,
        void_reason: voidReason.trim(),
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      toast.success("Payment voided and balance recalculated");
      setVoidTarget(null);
      setVoidReason("");
      qc.invalidateQueries({ queryKey: ["fee_payments"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
    } catch (e) {
      toast.error(e?.message || "Could not void payment.");
    } finally {
      setVoiding(false);
    }
  };

  const handleDownloadReceiptPdf = async (payment, record) => {
    setDownloadingPdfId(payment.id);
    try {
      await downloadPaymentReceiptPdf({
        payment,
        record,
        student: studentMap[record.student_id],
        className: classMap[record.class_id]?.name || "—",
        sessionName: yearMap[record.academic_year_id]?.name || selectedSessionLabel,
        termLabel: TERMS.find((t) => t.value === record.term)?.label || selectedTermLabel,
        school,
      });
    } catch (e) {
      toast.error(e?.message || "Could not generate receipt PDF.");
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const totalDue = useMemo(
    () => filteredRecords.reduce((s, r) => s + (r.amount_due || 0), 0),
    [filteredRecords]
  );
  const totalPaid = useMemo(
    () => filteredRecords.reduce((s, r) => s + (r.amount_paid || 0), 0),
    [filteredRecords]
  );
  const totalOutstanding = Math.max(0, totalDue - totalPaid);
  const flaggedCount = useMemo(
    () => filteredRecords.filter((r) => r.flagged).length,
    [filteredRecords]
  );
  const publishedCount = useMemo(
    () =>
      fees.filter(
        (f) =>
          f.is_published &&
          f.term === termFilter &&
          (!academicYearFilter ||
            academicYearFilter === "all" ||
            !f.academic_year_id ||
            f.academic_year_id === academicYearFilter)
      ).length,
    [fees, termFilter, academicYearFilter]
  );
  const collectionRate = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;

  const selectedSessionLabel =
    academicYearFilter && academicYearFilter !== "all"
      ? yearMap[academicYearFilter]?.name || "Selected session"
      : currentYear?.name || "All sessions";
  const selectedTermLabel = TERMS.find((t) => t.value === termFilter)?.label || termFilter;

  const tabs = [
    { key: "records", label: "Fee Records" },
    { key: "approvals", label: "Payment Approvals", badge: pendingApprovalsCount },
    { key: "report", label: "Fee Reports & PDF" },
  ];

  if (schoolLoading) {
    return <PageSkeleton variant="band" rows={5} label="Loading fee records" />;
  }

  return (
    <div
      style={FONT_BODY}
      className="min-h-full w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
    >
      {/* Top Royal Blue Administrative Header */}
      <header
        className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-5"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white/95 truncate">
              {school?.name || "SQOOL PILOT"}
            </span>
            <span className="text-[14px] leading-[20px] text-white/90">Administration</span>
          </div>
          <button
            type="button"
            onClick={() => outletCtx.openSidebar?.()}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
          >
            <Icon name="menu" style={{ fontSize: "20px" }} />
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] text-white/90 tabular-nums">
            {selectedSessionLabel} · {selectedTermLabel}
          </span>
          <h1
            style={FONT_HEADLINE}
            className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white"
          >
            Fee records
          </h1>
        </div>
      </header>

      {/* Sticky Sharp-Edge Underline Navigation Strip */}
      <nav
        aria-label="Fee records views"
        className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] sticky top-0 z-10"
      >
        <div className="flex items-stretch overflow-x-auto no-scrollbar lg:px-4">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3.5 py-3 border-b-2 text-[14px] leading-[18px] whitespace-nowrap shrink-0 rounded-none inline-flex items-center gap-1.5 transition-colors duration-100 ${
                  active
                    ? "border-[#0A52D4] text-[#0A52D4] dark:text-[#B4C5FF] bg-[#F3F3FE] dark:bg-[#282A32] font-semibold"
                    : "border-transparent text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white font-normal"
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span
                    style={FONT_MONO}
                    className="px-1.5 py-0.5 bg-[#D97706] text-white text-[10px] leading-[12px] font-semibold rounded-none tabular-nums"
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* TAB 1: FEE RECORDS */}
      {activeTab === "records" && (
        <main className="flex-1 w-full max-w-5xl lg:px-6 lg:pt-4 flex flex-col gap-3">
          {orphanCount > 0 && (
            <div className="mx-4 lg:mx-0 mt-3 lg:mt-0 border border-[#BA1A1A]/50 bg-[#FFDAD6]/45 dark:bg-[#93000A]/25 px-3.5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <Icon
                  name="cleaning_services"
                  className="text-[#93000A] dark:text-[#FFB4AB] shrink-0 mt-0.5"
                  style={{ fontSize: "18px" }}
                />
                <p className="text-[12px] leading-[17px] text-[#93000A] dark:text-[#FFB4AB]">
                  <strong>
                    {orphanCount} old unpaid bill{orphanCount === 1 ? "" : "s"}
                  </strong>{" "}
                  from deleted or unpublished fees {orphanCount === 1 ? "is" : "are"} hidden from
                  your totals and reports. You can remove {orphanCount === 1 ? "it" : "them"}{" "}
                  permanently to clear old records.
                </p>
              </div>
              <button
                type="button"
                disabled={cleaningOrphans}
                onClick={handleCleanupOrphans}
                className="px-3 py-1.5 bg-[#93000A] text-white text-[11px] font-semibold whitespace-nowrap rounded-none shrink-0 hover:bg-[#730008] disabled:opacity-60"
              >
                {cleaningOrphans ? "Removing…" : "Remove old bills"}
              </button>
            </div>
          )}

          {publishedCount === 0 && (
            <div className="mx-4 lg:mx-0 mt-3 lg:mt-0 border border-[#D97706] bg-[#FEF3C7] px-3.5 py-3 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Icon
                  name="info"
                  className="text-[#B45309] shrink-0 mt-0.5"
                  style={{ fontSize: "18px" }}
                />
                <p className="text-[12px] leading-[17px] text-[#78350F]">
                  No published fees for <strong>{selectedTermLabel}</strong>. Publish fees in{" "}
                  <strong>Fee Structure</strong> first before creating student records.
                </p>
              </div>
              <Link
                to="/admin/fee-structure"
                className="px-2.5 py-1.5 border border-[#B45309] bg-white text-[#78350F] text-[11px] font-semibold whitespace-nowrap rounded-none shrink-0 hover:bg-[#FEF3C7]"
              >
                Fee Structure
              </Link>
            </div>
          )}

          {/* Section 1: Create Records + Filters + Search */}
          <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <button
              type="button"
              disabled={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60 transition-colors duration-100"
            >
              <Icon name="sync" style={{ fontSize: "18px" }} />
              <span>
                {generateMutation.isPending ? "Syncing records…" : "Sync & create records"}
              </span>
            </button>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="flex flex-col gap-1">
                <label htmlFor="fr-session" className={LABEL_CLS}>
                  SESSION
                </label>
                <select
                  id="fr-session"
                  value={academicYearFilter || "all"}
                  onChange={(e) => setAcademicYearFilter(e.target.value)}
                  style={FONT_MONO}
                  className={SELECT_LOW_CLS}
                >
                  <option value="all">All sessions</option>
                  {academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                      {y.is_current ? " (Current)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="fr-term" className={LABEL_CLS}>
                  TERM
                </label>
                <select
                  id="fr-term"
                  value={termFilter}
                  onChange={(e) => setTermFilter(e.target.value)}
                  className={SELECT_LOW_CLS}
                >
                  {TERMS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="fr-class" className={LABEL_CLS}>
                  CLASS
                </label>
                <select
                  id="fr-class"
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className={SELECT_LOW_CLS}
                >
                  <option value="all">All classes</option>
                  {isMultiLevel && (
                    <>
                      <option value="level:primary">All Primary classes</option>
                      <option value="level:secondary">All Secondary classes</option>
                    </>
                  )}
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="fr-status" className={LABEL_CLS}>
                  STATUS
                </label>
                <select
                  id="fr-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className={SELECT_LOW_CLS}
                >
                  <option value="all">All</option>
                  <option value="paid">Paid</option>
                  <option value="partial">Partial</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
            </div>

            <div className="relative">
              <Icon
                name="search"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737686] pointer-events-none"
                style={{ fontSize: "18px" }}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student name, admission no., or fee…"
                className={`${INPUT_CLS} pl-9 bg-[#F3F3FE] dark:bg-[#191B23]`}
              />
            </div>
          </section>

          {/* Section 2: Financial Summary KPIs & Collection Rate */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-3.5 flex flex-col gap-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-0.5">
                <span className={LABEL_CLS}>TOTAL RECORDS</span>
                <span
                  style={FONT_MONO}
                  className="text-[18px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums mt-0.5"
                >
                  {filteredRecords.length}
                </span>
              </div>

              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-0.5">
                <span className={LABEL_CLS}>TOTAL DUE</span>
                <span
                  style={FONT_MONO}
                  className="text-[18px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums mt-0.5 truncate"
                >
                  ₦{totalDue.toLocaleString("en-NG")}
                </span>
              </div>

              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-0.5">
                <span className={LABEL_CLS}>COLLECTED</span>
                <span
                  style={FONT_MONO}
                  className="text-[18px] leading-[22px] font-semibold text-[#15803D] dark:text-[#86EFAC] tabular-nums mt-0.5 truncate"
                >
                  ₦{totalPaid.toLocaleString("en-NG")}
                </span>
              </div>

              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-0.5">
                <span className={LABEL_CLS}>OUTSTANDING</span>
                <span
                  style={FONT_MONO}
                  className={`text-[18px] leading-[22px] font-semibold tabular-nums mt-0.5 truncate ${
                    totalOutstanding > 0
                      ? "text-[#D97706] dark:text-[#FCD34D]"
                      : "text-[#15803D] dark:text-[#86EFAC]"
                  }`}
                >
                  ₦{totalOutstanding.toLocaleString("en-NG")}
                </span>
              </div>
            </div>

            {filteredRecords.length > 0 && (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={LABEL_CLS}>COLLECTION RATE</span>
                  <span
                    style={FONT_MONO}
                    className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
                  >
                    {collectionRate}%
                  </span>
                </div>
                <div className="h-2 w-full bg-[#DFE1F3] dark:bg-[#282A32] overflow-hidden rounded-none">
                  <div
                    className={`h-full transition-all duration-300 ${
                      collectionRate >= 80
                        ? "bg-[#15803D]"
                        : collectionRate >= 50
                          ? "bg-[#D97706]"
                          : "bg-[#BA1A1A]"
                    }`}
                    style={{ width: `${Math.min(collectionRate, 100)}%` }}
                  />
                </div>
              </div>
            )}

            {flaggedCount > 0 && (
              <div className="border border-[#BA1A1A] bg-[#FFDAD6]/50 dark:bg-[#93000A]/25 px-3 py-2 flex items-center gap-2 text-[12px] font-semibold text-[#93000A] dark:text-[#FFB4AB]">
                <Icon name="flag" style={{ fontSize: "16px" }} className="shrink-0" />
                <span>
                  {flaggedCount} {flaggedCount === 1 ? "student" : "students"} flagged for overdue
                  fees.
                </span>
              </div>
            )}
          </section>

          {/* Section 3: Student Fee Records List */}
          <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className={LABEL_CLS}>STUDENT FEE RECORDS</span>
                <div className="inline-flex border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                  <button
                    type="button"
                    onClick={() => setViewMode("records")}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-none transition-colors ${
                      viewMode === "records"
                        ? "bg-[#0A52D4] text-white"
                        : "text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23]"
                    }`}
                  >
                    Per-fee
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("ledger")}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-none transition-colors border-l border-[#C3C6D7] dark:border-[#434654] ${
                      viewMode === "ledger"
                        ? "bg-[#0A52D4] text-white"
                        : "text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23]"
                    }`}
                  >
                    By student ({studentLedgers.length})
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {(classFilter !== "all" || statusFilter !== "all" || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setClassFilter("all");
                      setStatusFilter("all");
                      setSearchQuery("");
                    }}
                    className="text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:underline"
                  >
                    Reset filters
                  </button>
                )}
                {unpaidFilteredIds.length > 0 && (
                  <button
                    type="button"
                    disabled={sendingBulkReminders}
                    onClick={() => handleSendReminders(unpaidFilteredIds, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#0A52D4] bg-[#EEF3FF] dark:bg-[#0A52D4]/20 text-[#0A52D4] dark:text-[#93B4FF] text-[11px] font-semibold rounded-none hover:bg-[#DBE6FF] disabled:opacity-50"
                  >
                    <Icon name="notifications_active" style={{ fontSize: "14px" }} />
                    <span>
                      {sendingBulkReminders
                        ? "Sending…"
                        : `Remind debtors (${unpaidFilteredIds.length})`}
                    </span>
                  </button>
                )}
                <span
                  style={FONT_MONO}
                  className="text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7] tabular-nums"
                >
                  {viewMode === "ledger"
                    ? `${studentLedgers.length} ${studentLedgers.length === 1 ? "student" : "students"}`
                    : `${filteredRecords.length} ${filteredRecords.length === 1 ? "record" : "records"}`}
                </span>
              </div>
            </div>

            {isLoading ? (
              <div className="py-10 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                Loading fee records…
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-8 text-center flex flex-col items-center gap-2">
                <Icon
                  name="receipt_long"
                  className="text-[#434654] dark:text-[#C3C6D7]"
                  style={{ fontSize: "28px" }}
                />
                <p style={FONT_HEADLINE} className="text-[16px] font-semibold">
                  No fee records found
                </p>
                <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] max-w-xs">
                  {records.length > 0
                    ? "Try clearing your search or class/status filters."
                    : "Click Create records above to generate fee records from your published fees."}
                </p>
              </div>
            ) : (
              <>
                {viewMode === "ledger" ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {pagedLedgers.map((ledger) => {
                      const s = ledger.student;
                      const badgeCls = STATUS_BADGE[ledger.status] || STATUS_BADGE.unpaid;
                      const unpaidItems = ledger.items.filter((it) => it._balance > 0);
                      const unpaidIds = unpaidItems.map((it) => it.id);
                      const firstUnpaid = unpaidItems[0] || ledger.items[0];
                      return (
                        <div
                          key={ledger.studentId || s?.id || ledger.items[0]?.id}
                          className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-3.5 flex flex-col justify-between gap-2.5 rounded-none"
                        >
                          <div className="flex flex-col gap-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p
                                  style={FONT_HEADLINE}
                                  className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                                >
                                  {s?.full_name || "Unknown student"}
                                </p>
                                <div className="flex items-center flex-wrap gap-1 mt-1">
                                  <span
                                    style={FONT_MONO}
                                    className="px-1.5 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[10px] leading-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                                  >
                                    {ledger.className}
                                  </span>
                                  {s?.admission_number && (
                                    <span
                                      style={FONT_MONO}
                                      className="px-1.5 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[10px] leading-[14px] font-semibold text-[#434654] dark:text-[#C3C6D7]"
                                    >
                                      {s.admission_number}
                                    </span>
                                  )}
                                  {s?.department && (
                                    <span className="px-1.5 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#EEF3FF] dark:bg-[#0A52D4]/15 text-[10px] leading-[14px] font-semibold text-[#0A52D4] dark:text-[#93B4FF] capitalize">
                                      {s.department}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {ledger.flagged && (
                                  <Icon
                                    name="flag"
                                    className="text-[#BA1A1A]"
                                    style={{ fontSize: "16px" }}
                                  />
                                )}
                                <span
                                  className={`px-2 py-0.5 text-[10px] leading-[14px] tracking-[0.5px] uppercase font-semibold rounded-none ${badgeCls}`}
                                >
                                  {ledger.status}
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                              <div className="px-2.5 py-1.5">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                                  Total Due
                                </p>
                                <p
                                  style={FONT_MONO}
                                  className="text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
                                >
                                  ₦{ledger.totalDue.toLocaleString("en-NG")}
                                </p>
                              </div>
                              <div className="px-2.5 py-1.5">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                                  Total Paid
                                </p>
                                <p
                                  style={FONT_MONO}
                                  className="text-[12px] font-semibold text-[#15803D] dark:text-[#86EFAC] tabular-nums"
                                >
                                  ₦{ledger.totalPaid.toLocaleString("en-NG")}
                                </p>
                              </div>
                              <div className="px-2.5 py-1.5">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                                  Net Balance
                                </p>
                                <p
                                  style={FONT_MONO}
                                  className={`text-[12px] font-semibold tabular-nums ${
                                    ledger.balance > 0
                                      ? "text-[#D97706] dark:text-[#FCD34D]"
                                      : "text-[#15803D] dark:text-[#86EFAC]"
                                  }`}
                                >
                                  ₦{ledger.balance.toLocaleString("en-NG")}
                                </p>
                              </div>
                            </div>

                            <div className="border border-[#C3C6D7]/80 dark:border-[#434654]/80 divide-y divide-[#C3C6D7]/60 dark:divide-[#434654]/60">
                              {ledger.items.map((item) => {
                                const meta = getFeeDisplayMeta(item, feeById);
                                return (
                                  <div
                                    key={item.id}
                                    className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[12px]"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="font-medium text-[#191B23] dark:text-[#E1E2ED] truncate">
                                        {meta.fullLabel}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span
                                        style={FONT_MONO}
                                        className={`text-[11px] font-semibold tabular-nums ${
                                          item._balance > 0
                                            ? "text-[#D97706] dark:text-[#FCD34D]"
                                            : "text-[#15803D] dark:text-[#86EFAC]"
                                        }`}
                                      >
                                        {item._balance > 0
                                          ? `₦${item._balance.toLocaleString("en-NG")}`
                                          : "Paid"}
                                      </span>
                                      {item._balance > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => openPayDialog(item)}
                                          className="px-2 py-0.5 bg-[#0A52D4] text-white text-[10px] font-semibold rounded-none hover:bg-[#003CA4]"
                                        >
                                          Pay
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {unpaidIds.length > 0 && (
                            <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  disabled={sendingBulkReminders}
                                  onClick={() => handleSendReminders(unpaidIds, unpaidIds.length > 1)}
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-[#0A52D4]/40 bg-[#EEF3FF] dark:bg-[#0A52D4]/15 text-[11px] font-semibold text-[#0A52D4] dark:text-[#93B4FF] rounded-none hover:bg-[#DBE6FF] disabled:opacity-50"
                                >
                                  <Icon name="notifications_active" style={{ fontSize: "13px" }} />
                                  <span>Remind</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openWhatsAppShare({
                                      phone: s?.parent_phone,
                                      text: buildFeeReminderWhatsAppText({
                                        schoolName: school?.name,
                                        studentName: s?.full_name,
                                        feeName:
                                          unpaidItems.length === 1
                                            ? getFeeDisplayMeta(firstUnpaid, feeById).fullLabel
                                            : `${unpaidItems.length} outstanding fees`,
                                        balance: ledger.balance,
                                        dueDate: firstUnpaid?.due_date,
                                        termLabel: selectedTermLabel,
                                        appOrigin:
                                          typeof window !== "undefined"
                                            ? window.location.origin
                                            : "https://sqoolpilot.com",
                                      }),
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-[#15803D]/50 bg-[#ECFDF5] dark:bg-emerald-950/50 text-[11px] font-semibold text-[#14532D] dark:text-emerald-300 hover:bg-[#DCFCE7] rounded-none"
                                >
                                  <Icon name="chat" style={{ fontSize: "13px" }} />
                                  <span>WhatsApp</span>
                                </button>
                                {school?.require_fee_clearance_for_reports && s && (
                                  <button
                                    type="button"
                                    disabled={togglingOverrideId === s.id}
                                    onClick={() => handleToggleFeeOverride(s)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 border text-[11px] font-semibold rounded-none disabled:opacity-50 ${
                                      s.fee_clearance_override
                                        ? "border-[#0A52D4] bg-[#EEF3FF] text-[#0A52D4] dark:bg-[#0A52D4]/20 dark:text-[#93B4FF]"
                                        : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:border-[#0A52D4]"
                                    }`}
                                  >
                                    <Icon
                                      name={s.fee_clearance_override ? "lock_open" : "lock"}
                                      style={{ fontSize: "13px" }}
                                    />
                                    <span>
                                      {s.fee_clearance_override ? "Report Unlocked" : "Unlock Report"}
                                    </span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {pagedRecords.map((r) => {
                    const student = studentMap[r.student_id];
                    const clsName = classMap[r.class_id]?.name || "—";
                    const due = Number(r.amount_due) || 0;
                    const paid = Number(r.amount_paid) || 0;
                    const bal = Math.max(0, due - paid);
                    const feeMeta = getFeeDisplayMeta(r, feeById);
                    const effStatus = getEffectiveStatus(r);
                    const badgeCls = STATUS_BADGE[effStatus] || STATUS_BADGE.unpaid;

                    return (
                      <div
                        key={r.id}
                        className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-3.5 flex flex-col justify-between gap-2.5 rounded-none"
                      >
                        <div className="flex flex-col gap-2">
                          {/* Top row: Student name + status */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p
                                style={FONT_HEADLINE}
                                className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                              >
                                {student?.full_name || "Unknown student"}
                              </p>
                              <div className="flex items-center flex-wrap gap-1 mt-1">
                                <span
                                  style={FONT_MONO}
                                  className="px-1.5 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[10px] leading-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                                >
                                  {clsName}
                                </span>
                                {student?.admission_number && (
                                  <span
                                    style={FONT_MONO}
                                    className="px-1.5 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[10px] leading-[14px] font-semibold text-[#434654] dark:text-[#C3C6D7]"
                                  >
                                    {student.admission_number}
                                  </span>
                                )}
                                <span className="text-[12px] text-[#434654] dark:text-[#C3C6D7] ml-0.5 truncate">
                                  · {feeMeta.fullLabel}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {r.flagged && (
                                <Icon
                                  name="flag"
                                  className="text-[#BA1A1A]"
                                  style={{ fontSize: "16px" }}
                                />
                              )}
                              <span
                                className={`px-2 py-0.5 text-[10px] leading-[14px] tracking-[0.5px] uppercase font-semibold rounded-none ${badgeCls}`}
                              >
                                {effStatus}
                              </span>
                            </div>
                          </div>

                          {/* 3-Column Mono Financial Strip */}
                          <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                            <div className="px-2.5 py-1.5">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                                Due
                              </p>
                              <p
                                style={FONT_MONO}
                                className="text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
                              >
                                ₦{due.toLocaleString("en-NG")}
                              </p>
                            </div>
                            <div className="px-2.5 py-1.5">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                                Paid
                              </p>
                              <p
                                style={FONT_MONO}
                                className="text-[12px] font-semibold text-[#15803D] dark:text-[#86EFAC] tabular-nums"
                              >
                                ₦{paid.toLocaleString("en-NG")}
                              </p>
                            </div>
                            <div className="px-2.5 py-1.5">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">
                                Balance
                              </p>
                              <p
                                style={FONT_MONO}
                                className={`text-[12px] font-semibold tabular-nums ${
                                  bal > 0
                                    ? "text-[#D97706] dark:text-[#FCD34D]"
                                    : "text-[#15803D] dark:text-[#86EFAC]"
                                }`}
                              >
                                ₦{bal.toLocaleString("en-NG")}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Discount / Extra Charge / Reminder chips */}
                        {(Number(r.discount_amount) > 0 || Number(r.extra_charge_amount) > 0 || r.reminder_sent) && (
                          <div className="flex items-center flex-wrap gap-1.5">
                            {Number(r.discount_amount) > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#0A52D4]/30 bg-[#EEF3FF] dark:bg-[#0A52D4]/15 text-[10.5px] font-semibold text-[#0A52D4] dark:text-[#93B4FF]">
                                <Icon name="sell" style={{ fontSize: "12px" }} />
                                -₦{Number(r.discount_amount).toLocaleString("en-NG")}
                                {r.discount_reason ? ` · ${r.discount_reason}` : ""}
                              </span>
                            )}
                            {Number(r.extra_charge_amount) > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-[10.5px] font-semibold text-amber-800 dark:text-amber-300">
                                <Icon name="add_circle" style={{ fontSize: "12px" }} />
                                +₦{Number(r.extra_charge_amount).toLocaleString("en-NG")}
                                {r.extra_charge_reason ? ` · ${r.extra_charge_reason}` : ""}
                              </span>
                            )}
                            {r.reminder_sent && bal > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[10.5px] font-medium text-[#434654] dark:text-[#C3C6D7]">
                                <Icon name="mark_email_read" style={{ fontSize: "12px" }} />
                                Reminder sent
                              </span>
                            )}
                          </div>
                        )}

                        {/* Footer row: Due / Payments History / Discount / Remind / Record payment */}
                        <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            {(paymentsByRecordMap.get(r.id) || []).length > 0 && (
                              <button
                                type="button"
                                onClick={() => setHistoryDialog(r)}
                                className="inline-flex items-center gap-1 px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[11px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:border-[#0A52D4] rounded-none"
                              >
                                <Icon name="receipt_long" style={{ fontSize: "14px" }} />
                                <span>
                                  Payments ({(paymentsByRecordMap.get(r.id) || []).length})
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openDiscountDialog(r)}
                              className="inline-flex items-center gap-1 px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7] hover:border-[#0A52D4] hover:text-[#0A52D4] rounded-none"
                            >
                              <Icon name="sell" style={{ fontSize: "13px" }} />
                              <span>{Number(r.discount_amount) > 0 ? "Edit discount" : "Discount"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openExtraChargeDialog(r)}
                              className="inline-flex items-center gap-1 px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7] hover:border-amber-600 hover:text-amber-700 dark:hover:text-amber-300 rounded-none"
                            >
                              <Icon name="add_circle" style={{ fontSize: "13px" }} />
                              <span>
                                {Number(r.extra_charge_amount) > 0 ? "Edit charge" : "+ Extra charge"}
                              </span>
                            </button>
                            {bal > 0 && (
                              <>
                                <button
                                  type="button"
                                  disabled={sendingReminderId === r.id}
                                  onClick={() => handleSendReminders([r.id], false)}
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7] hover:border-[#0A52D4] hover:text-[#0A52D4] rounded-none disabled:opacity-50"
                                >
                                  <Icon name="notifications_active" style={{ fontSize: "13px" }} />
                                  <span>{sendingReminderId === r.id ? "Sending…" : "Remind"}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openWhatsAppShare({
                                      phone: student?.parent_phone,
                                      text: buildFeeReminderWhatsAppText({
                                        record: r,
                                        student,
                                        className: clsName,
                                        school,
                                        termLabel: selectedTermLabel,
                                        appOrigin:
                                          typeof window !== "undefined"
                                            ? window.location.origin
                                            : "https://sqoolpilot.com",
                                      }),
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-[#15803D]/50 bg-[#ECFDF5] dark:bg-emerald-950/50 text-[11px] font-semibold text-[#14532D] dark:text-emerald-300 hover:bg-[#DCFCE7] rounded-none"
                                >
                                  <Icon name="chat" style={{ fontSize: "13px" }} />
                                  <span>WhatsApp</span>
                                </button>
                                {school?.require_fee_clearance_for_reports && student && (
                                  <button
                                    type="button"
                                    disabled={togglingOverrideId === student.id}
                                    onClick={() => handleToggleFeeOverride(student)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 border text-[11px] font-semibold rounded-none disabled:opacity-50 ${
                                      student.fee_clearance_override
                                        ? "border-[#0A52D4] bg-[#EEF3FF] text-[#0A52D4] dark:bg-[#0A52D4]/20 dark:text-[#93B4FF]"
                                        : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:border-[#0A52D4]"
                                    }`}
                                  >
                                    <Icon
                                      name={student.fee_clearance_override ? "lock_open" : "lock"}
                                      style={{ fontSize: "13px" }}
                                    />
                                    <span>
                                      {student.fee_clearance_override ? "Report Unlocked" : "Unlock Report"}
                                    </span>
                                  </button>
                                )}
                              </>
                            )}
                            {r.due_date && (
                              <span
                                style={FONT_MONO}
                                className="text-[10.5px] text-[#434654] dark:text-[#C3C6D7]"
                              >
                                Due {r.due_date}
                              </span>
                            )}
                          </div>

                          {r.status !== "paid" && (
                            <button
                              type="button"
                              onClick={() => openPayDialog(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0A52D4] text-white text-[11px] leading-[14px] tracking-[0.5px] font-semibold rounded-none hover:bg-[#003CA4] shrink-0"
                            >
                              <Icon name="payments" style={{ fontSize: "14px" }} />
                              <span>Record payment</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-3 flex items-center justify-between gap-2">
                    <span
                      style={FONT_MONO}
                      className="text-[11px] text-[#434654] dark:text-[#C3C6D7] tabular-nums"
                    >
                      Page {page} of {totalPages}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold rounded-none disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="px-3 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold rounded-none disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </main>
      )}

      {/* TAB 2: PAYMENT APPROVALS */}
      {activeTab === "approvals" && (
        <main className="flex-1 w-full max-w-5xl px-4 lg:px-6 pt-4">
          {canApprovals ? (
            <PaymentApprovalsQueue />
          ) : (
            <section className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-8 text-center space-y-3 rounded-none">
              <Icon name="lock" className="text-[#0A52D4] dark:text-[#B4C5FF]" style={{ fontSize: "28px" }} />
              <h2 style={FONT_HEADLINE} className="text-lg font-bold">Payment Approval Queue is a Pro Feature</h2>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Review parent-uploaded transfer receipts and approve fee payments in one queue on the Pro and Max plans.
              </p>
              <button
                type="button"
                onClick={() => setUpgradeFeature("parentPaymentApprovals")}
                className="inline-flex items-center gap-1.5 px-4 h-10 bg-[#0A52D4] text-white text-xs font-bold uppercase tracking-[0.4px] rounded-none hover:bg-[#003CA4]"
              >
                Upgrade to Pro
              </button>
            </section>
          )}
        </main>
      )}

      {/* TAB 3: FEE REPORTS & PDF */}
      {activeTab === "report" && (
        <main className="flex-1 w-full max-w-5xl px-4 lg:px-6 pt-4">
          {canFeePdf ? (
            <FeeReportPanel
              records={allRecords}
              students={students}
              classes={classes}
              fees={fees}
              academicYears={academicYears}
              school={school}
              adminEmail={school?.admin_email}
            />
          ) : (
            <section className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-8 text-center space-y-3 rounded-none">
              <Icon name="lock" className="text-[#0A52D4] dark:text-[#B4C5FF]" style={{ fontSize: "28px" }} />
              <h2 style={FONT_HEADLINE} className="text-lg font-bold">Fee PDF Reports &amp; Statements are a Pro Feature</h2>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Generate downloadable PDF fee summaries and student statements on the Pro and Max plans.
              </p>
              <button
                type="button"
                onClick={() => setUpgradeFeature("feePdfExport")}
                className="inline-flex items-center gap-1.5 px-4 h-10 bg-[#0A52D4] text-white text-xs font-bold uppercase tracking-[0.4px] rounded-none hover:bg-[#003CA4]"
              >
                Upgrade to Pro
              </button>
            </section>
          )}
        </main>
      )}

      {/* Record Payment Dialog */}
      <Dialog open={!!payDialog} onOpenChange={(o) => { if (!o) setPayDialog(null); }}>
        <DialogContent className="max-w-md rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle style={FONT_HEADLINE} className="text-[18px]">
              Record payment
            </DialogTitle>
          </DialogHeader>
          {payDialog && (
            <div className="space-y-3.5 py-1">
              <div className="p-3 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[13px]">
                <p style={FONT_HEADLINE} className="font-semibold">
                  {studentMap[payDialog.student_id]?.full_name || "Student"}
                </p>
                <p style={FONT_MONO} className="text-[12px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
                  {payDialog.fee_name} · Balance: ₦
                  {Math.max(
                    0,
                    (payDialog.amount_due || 0) - (payDialog.amount_paid || 0)
                  ).toLocaleString("en-NG")}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="pay-amount" className={LABEL_CLS}>
                    AMOUNT (₦)
                  </label>
                  <input
                    id="pay-amount"
                    type="number"
inputMode="decimal"
                    min="1"
                    step="any"
                    value={payForm.amount}
                    onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="pay-date" className={LABEL_CLS}>
                    PAYMENT DATE
                  </label>
                  <input
                    id="pay-date"
                    type="date"
                    value={payForm.payment_date}
                    onChange={(e) => setPayForm((f) => ({ ...f, payment_date: e.target.value }))}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="pay-method" className={LABEL_CLS}>
                  PAYMENT METHOD
                </label>
                <select
                  id="pay-method"
                  value={payForm.payment_method}
                  onChange={(e) => setPayForm((f) => ({ ...f, payment_method: e.target.value }))}
                  className={INPUT_CLS}
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="online">Online</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="pay-ref" className={LABEL_CLS}>
                  REFERENCE NUMBER
                </label>
                <input
                  id="pay-ref"
                  type="text"
                  placeholder="e.g. TXN-12345"
                  value={payForm.reference_number}
                  onChange={(e) => setPayForm((f) => ({ ...f, reference_number: e.target.value }))}
                  style={FONT_MONO}
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="pay-notes" className={LABEL_CLS}>
                  NOTES (OPTIONAL)
                </label>
                <textarea
                  id="pay-notes"
                  rows={2}
                  value={payForm.notes}
                  onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="pay-receipt" className={LABEL_CLS}>
                  RECEIPT / PROOF OF PAYMENT (OPTIONAL)
                </label>
                <input
                  id="pay-receipt"
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                  className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-1.5 text-[12px] rounded-none file:mr-2.5 file:py-1 file:px-2.5 file:border-0 file:bg-[#0A52D4] file:text-white file:text-[11px] file:font-semibold file:rounded-none cursor-pointer"
                />
                {receiptFile && (
                  <p className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                    Selected: {receiptFile.name}
                  </p>
                )}
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              onClick={() => setPayDialog(null)}
              className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[13px] font-semibold rounded-none"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                recordPaymentMutation.mutate({
                  record: payDialog,
                  payData: payForm,
                  receipt: receiptFile,
                })
              }
              disabled={
                recordPaymentMutation.isPending ||
                uploadingReceipt ||
                !payForm.amount ||
                parseFloat(payForm.amount) <= 0
              }
              className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
            >
              {uploadingReceipt
                ? "Uploading receipt…"
                : recordPaymentMutation.isPending
                  ? "Saving…"
                  : "Record payment"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt Viewer Dialog */}
      <Dialog open={!!receiptView} onOpenChange={(o) => { if (!o) setReceiptView(null); }}>
        <DialogContent className="max-w-lg rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle style={FONT_HEADLINE} className="text-[18px]">
              Payment receipt
            </DialogTitle>
          </DialogHeader>
          {receiptView && (
            <div className="space-y-3">
              {!resolvedReceiptUrl ? (
                <div className="py-10 text-center text-xs text-muted-foreground">Loading receipt…</div>
              ) : receiptView.match(/\.(pdf)$/i) ? (
                <iframe
                  src={resolvedReceiptUrl}
                  className="w-full h-[60vh] border border-[#C3C6D7] rounded-none"
                  title="Receipt"
                />
              ) : (
                <img
                  src={resolvedReceiptUrl}
                  alt="Receipt"
                  className="w-full border border-[#C3C6D7] rounded-none"
                />
              )}
              {resolvedReceiptUrl && (
                <a
                  href={resolvedReceiptUrl}
                  download
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#0A52D4] dark:text-[#B4C5FF] text-[13px] font-semibold rounded-none hover:bg-[#DBE1FF]/40"
                >
                  <Icon name="download" style={{ fontSize: "17px" }} />
                  <span>Download receipt</span>
                </a>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Discount / Scholarship / Waiver Dialog */}
      <Dialog open={!!discountDialog} onOpenChange={(o) => { if (!o) setDiscountDialog(null); }}>
        <DialogContent className="max-w-md rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle style={FONT_HEADLINE} className="text-[18px]">
              Discount / Scholarship / Waiver
            </DialogTitle>
          </DialogHeader>
          {discountDialog && (
            <div className="space-y-3 py-1">
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 text-[12.5px]">
                <p className="font-semibold">{studentMap[discountDialog.student_id]?.full_name || "Student"}</p>
                <p className="text-[#434654] dark:text-[#C3C6D7]">
                  {discountDialog.fee_name} · Base fee:{" "}
                  <span style={FONT_MONO} className="font-semibold text-[#191B23] dark:text-white">
                    ₦{Number(discountDialog.original_amount_due || discountDialog.amount_due || 0).toLocaleString("en-NG")}
                  </span>
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <label className={LABEL_CLS}>DISCOUNT AMOUNT (₦)</label>
                <input
                  type="number"
inputMode="decimal"
                  min="0"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  placeholder="e.g. 10000 (enter 0 to remove)"
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className={LABEL_CLS}>REASON</label>
                <input
                  type="text"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  placeholder="e.g. Sibling discount, Merit scholarship, Staff child"
                  className={INPUT_CLS}
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => setDiscountDialog(null)}
              className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] text-[13px] font-semibold rounded-none"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingDiscount}
              onClick={handleSaveDiscount}
              className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#0844B3] disabled:opacity-60"
            >
              {savingDiscount ? "Saving…" : "Apply Discount"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Extra Charge Dialog */}
      <Dialog
        open={!!extraChargeDialog}
        onOpenChange={(o) => {
          if (!o) setExtraChargeDialog(null);
        }}
      >
        <DialogContent className="max-w-md rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle style={FONT_HEADLINE} className="text-[18px]">
              Add Extra Charge to Student Fee
            </DialogTitle>
          </DialogHeader>
          {extraChargeDialog && (() => {
            const baseAmt =
              Number(extraChargeDialog.original_amount_due || 0) > 0
                ? Number(extraChargeDialog.original_amount_due)
                : Math.max(
                    0,
                    Number(extraChargeDialog.amount_due || 0) +
                      Number(extraChargeDialog.discount_amount || 0) -
                      Number(extraChargeDialog.extra_charge_amount || 0)
                  );
            const discAmt = Number(extraChargeDialog.discount_amount || 0);
            const previewExtra = Math.max(
              0,
              parseFloat(String(extraChargeAmount || "0").replace(/,/g, "")) || 0
            );
            const previewNet = Math.max(0, baseAmt - discAmt + previewExtra);
            return (
              <div className="space-y-3 py-1">
                <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 text-[12.5px] space-y-1">
                  <p className="font-semibold">
                    {studentMap[extraChargeDialog.student_id]?.full_name || "Student"}
                  </p>
                  <p className="text-[#434654] dark:text-[#C3C6D7]">
                    {extraChargeDialog.fee_name} · Base fee:{" "}
                    <span style={FONT_MONO} className="font-semibold text-[#191B23] dark:text-white">
                      ₦{baseAmt.toLocaleString("en-NG")}
                    </span>
                    {discAmt > 0 && (
                      <span className="ml-1.5 text-[#0A52D4] dark:text-[#93B4FF]">
                        (-₦{discAmt.toLocaleString("en-NG")} discount)
                      </span>
                    )}
                  </p>
                  <p className="text-[#191B23] dark:text-[#E1E2ED] font-semibold pt-1 border-t border-[#C3C6D7]/70 dark:border-[#434654]">
                    New total payable:{" "}
                    <span style={FONT_MONO} className="text-[#0A52D4] dark:text-[#B4C5FF]">
                      ₦{previewNet.toLocaleString("en-NG")}
                    </span>
                  </p>
                </div>
                <div className="flex flex-col gap-1">
                  <label className={LABEL_CLS}>EXTRA AMOUNT TO ADD (₦)</label>
                  <input
                    type="number"
inputMode="decimal"
                    min="0"
                    value={extraChargeAmount}
                    onChange={(e) => setExtraChargeAmount(e.target.value)}
                    placeholder="e.g. 5000 (enter 0 to remove)"
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className={LABEL_CLS}>REASON</label>
                  <input
                    type="text"
                    value={extraChargeReason}
                    onChange={(e) => setExtraChargeReason(e.target.value)}
                    placeholder="e.g. School bus, Late registration, Extra uniform, Excursion"
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            );
          })()}
          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => setExtraChargeDialog(null)}
              className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] text-[13px] font-semibold rounded-none"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingExtraCharge}
              onClick={handleSaveExtraCharge}
              className="px-4 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#0844B3] disabled:opacity-60"
            >
              {savingExtraCharge ? "Saving…" : "Apply Extra Charge"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payments History, Receipt PDF & Void Dialog */}
      <Dialog
        open={!!historyDialog}
        onOpenChange={(o) => {
          if (!o) {
            setHistoryDialog(null);
            setVoidTarget(null);
            setVoidReason("");
          }
        }}
      >
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto rounded-none border-[#C3C6D7] dark:border-[#434654]">
          <DialogHeader>
            <DialogTitle style={FONT_HEADLINE} className="text-[18px]">
              Payment History &amp; Receipts
            </DialogTitle>
          </DialogHeader>
          {historyDialog && (
            <div className="space-y-3 py-1">
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 text-[12.5px]">
                <p className="font-semibold">{studentMap[historyDialog.student_id]?.full_name || "Student"}</p>
                <p className="text-[#434654] dark:text-[#C3C6D7]">
                  {historyDialog.fee_name} · Paid ₦{Number(historyDialog.amount_paid || 0).toLocaleString("en-NG")} of ₦{Number(historyDialog.amount_due || 0).toLocaleString("en-NG")}
                </p>
              </div>

              {(paymentsByRecordMap.get(historyDialog.id) || []).length === 0 ? (
                <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] py-4 text-center">
                  No payments recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border border-[#C3C6D7] dark:border-[#434654]">
                  {(paymentsByRecordMap.get(historyDialog.id) || []).map((p) => {
                    const isVoided = Boolean(p.is_voided);
                    const isApproved = p.verification_status === "approved";
                    return (
                      <div key={p.id} className="p-3 space-y-2 bg-white dark:bg-[#1D1F27]">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p
                              style={FONT_MONO}
                              className={`text-[14px] font-bold ${
                                isVoided ? "line-through text-[#737686]" : "text-[#191B23] dark:text-white"
                              }`}
                            >
                              ₦{Number(p.amount || 0).toLocaleString("en-NG")}
                            </p>
                            <p className="text-[11.5px] text-[#434654] dark:text-[#C3C6D7]">
                              {p.payment_date || "—"} · {(p.payment_method || "cash").replace("_", " ")}
                              {p.reference_number ? ` · Ref: ${p.reference_number}` : ""}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              isVoided
                                ? "bg-[#FFDAD6] text-[#93000A]"
                                : isApproved
                                  ? "bg-[#DCFCE7] text-[#14532D]"
                                  : p.verification_status === "rejected"
                                    ? "bg-[#FFDAD6] text-[#93000A]"
                                    : "bg-[#FEF3C7] text-[#78350F]"
                            }`}
                          >
                            {isVoided ? "Voided" : p.verification_status || "approved"}
                          </span>
                        </div>

                        {isVoided && p.void_reason && (
                          <p className="text-[11.5px] text-[#93000A] dark:text-[#FFB4AB]">
                            Void reason: {p.void_reason} ({p.voided_by || "admin"})
                          </p>
                        )}

                        <div className="flex items-center flex-wrap gap-2 pt-1">
                          {isApproved && !isVoided && (
                            <button
                              type="button"
                              disabled={downloadingPdfId === p.id}
                              onClick={() => handleDownloadReceiptPdf(p, historyDialog)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0A52D4] text-white text-[11px] font-semibold rounded-none hover:bg-[#0844B3] disabled:opacity-50"
                            >
                              <Icon name="download" style={{ fontSize: "13px" }} />
                              <span>{downloadingPdfId === p.id ? "Generating…" : "Receipt PDF"}</span>
                            </button>
                          )}
                          {p.receipt_url && (
                            <button
                              type="button"
                              onClick={() => setReceiptView(p.receipt_url)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] text-[11px] font-semibold rounded-none hover:border-[#0A52D4]"
                            >
                              <Icon name="receipt" style={{ fontSize: "13px" }} />
                              <span>View upload</span>
                            </button>
                          )}
                          {isApproved && !isVoided && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(p);
                                setVoidReason("");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-[11px] font-semibold rounded-none hover:bg-red-50 dark:hover:bg-red-950/40 ml-auto"
                            >
                              <Icon name="undo" style={{ fontSize: "13px" }} />
                              <span>Void</span>
                            </button>
                          )}
                        </div>

                        {voidTarget?.id === p.id && (
                          <div className="mt-2 border border-red-300 dark:border-red-800 bg-red-50/60 dark:bg-red-950/30 p-2.5 space-y-2">
                            <p className="text-[11.5px] font-semibold text-red-800 dark:text-red-300">
                              Void this ₦{Number(p.amount || 0).toLocaleString("en-NG")} payment? The student&apos;s balance will be recalculated.
                            </p>
                            <input
                              type="text"
                              value={voidReason}
                              onChange={(e) => setVoidReason(e.target.value)}
                              placeholder="Reason (e.g. Entered on wrong student / duplicate entry)"
                              className={INPUT_CLS}
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setVoidTarget(null);
                                  setVoidReason("");
                                }}
                                className="px-2.5 py-1 border border-[#C3C6D7] bg-white dark:bg-[#191B23] text-[11.5px] font-semibold rounded-none"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={voiding}
                                onClick={handleVoidPayment}
                                className="px-3 py-1 bg-red-600 text-white text-[11.5px] font-semibold rounded-none hover:bg-red-700 disabled:opacity-50"
                              >
                                {voiding ? "Voiding…" : "Confirm Void"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <UpgradeModal
        open={Boolean(upgradeFeature)}
        onClose={() => setUpgradeFeature(null)}
        featureKey={upgradeFeature || "feePdfExport"}
        currentPlan={subscription?.current_plan}
      />
    </div>
  );
}
