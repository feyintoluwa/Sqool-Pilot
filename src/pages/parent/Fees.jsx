import { useState, useEffect, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { downloadPaymentReceiptPdf } from "@/lib/feeReceiptPdf";
import { filterValidFeeRecords, getFeeDisplayMeta, toArray } from "@/lib/feeUtils";
import Icon from "@/components/ui/icon";
import { useParentContext } from "@/hooks/useParentContext";
import { getActiveTermValue } from "@/lib/academicTerm";
import { useNotifications } from "@/hooks/useNotifications";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DeclarePaymentDialog from "@/components/fees/DeclarePaymentDialog";
import GlobalSearch from "@/components/shared/GlobalSearch";
import NotificationPanel from "@/components/shared/NotificationPanel";
import PullToRefresh from "@/components/shared/PullToRefresh";
import PageSkeleton from "@/components/shared/PageSkeleton";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const TERMS = [
  { value: "term_1", label: "1st Term" },
  { value: "term_2", label: "2nd Term" },
  { value: "term_3", label: "3rd Term" },
];

function getSchoolInitials(name) {
  const words = (name || "School").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function formatShortDate(dateStr) {
  if (!dateStr) return "—";
  try {
    return format(parseISO(String(dateStr).slice(0, 10)), "dd MMM");
  } catch {
    return String(dateStr).slice(0, 10);
  }
}

function formatNaira(n) {
  return `₦${Number(n || 0).toLocaleString("en-NG")}`;
}

function getInvoiceBadge(record, balance) {
  if (record.status === "paid" || balance <= 0) {
    return { label: "Paid", cls: "bg-[#DCFCE7] text-[#14532D]" };
  }
  if (record.status === "flagged") {
    return { label: "Flagged", cls: "bg-[#FFDAD6] text-[#93000A]" };
  }
  if (record.status === "overdue") {
    return { label: "Overdue", cls: "bg-[#FFDAD6] text-[#93000A]" };
  }
  if (record.status === "partial") {
    return { label: "Partial", cls: "bg-[#FEF3C7] text-[#78350F]" };
  }
  return { label: "Due", cls: "bg-[#FEF3C7] text-[#78350F]" };
}

export default function ParentFees() {
  const {
    user,
    linkedStudents,
    schoolId,
    activeChild: selectedStudent,
    selectedChildId: activeStudentId,
    setSelectedChildId: setSelectedStudentId,
    loading,
  } = useParentContext();
  const { context } = useAuthorization();
  const { totalUnread, markRead } = useNotifications();
  const outletCtx = useOutletContext() || {};
  const qc = useQueryClient();

  useStatusBarTint("#0A52D4");

  const [academicYearFilter, setAcademicYearFilter] = useState("");
  const [termFilter, setTermFilter] = useState("");
  const [invoiceTab, setInvoiceTab] = useState("all"); // all | due | paid
  const [receiptDialog, setReceiptDialog] = useState(null);
  const [declareDialog, setDeclareDialog] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState(null);

  useEffect(() => {
    markRead("fee");
  }, []);

  // Reset year & term when switching between children in different schools
  useEffect(() => {
    setAcademicYearFilter("");
    setTermFilter("");
  }, [schoolId]);

  const now = new Date();

  const { data: schools = [] } = useQuery({
    queryKey: ["school-parent-header", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.School.filter({ id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["parent-classes", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.Class.filter({ school_id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.AcademicYear.filter({ school_id: schoolId }).then(toArray) : [],
    enabled: !!schoolId,
  });

  // Auto-select current academic year and active term on first load
  useEffect(() => {
    if (academicYearFilter || academicYears.length === 0) return;
    const currentYr = academicYears.find((y) => y.is_current) || academicYears[0];
    if (!currentYr) return;
    setAcademicYearFilter(currentYr.id);
    setTermFilter(getActiveTermValue(currentYr));
  }, [academicYears, academicYearFilter]);

  const { data: schoolFees = [], isFetched: schoolFeesFetched } = useQuery({
    queryKey: ["parent-school-fees", schoolId],
    queryFn: () =>
      schoolId ? base44.entities.Fee.filter({ school_id: schoolId }, undefined, 1000).then(toArray) : [],
    enabled: !!schoolId,
  });

  const feeById = useMemo(() => new Map(schoolFees.map((f) => [f.id, f])), [schoolFees]);

  const { data: rawFeeRecords = [], isLoading: feesLoading } = useQuery({
    queryKey: ["fee_records_parent", activeStudentId, academicYearFilter, termFilter, schoolId],
    queryFn: () =>
      base44.entities.FeeRecord.filter(
        {
          student_id: activeStudentId,
          academic_year_id: academicYearFilter,
          term: termFilter,
          school_id: schoolId,
        },
        undefined,
        500
      ).then(toArray),
    enabled: !!activeStudentId && !!schoolId && !!academicYearFilter && !!termFilter,
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["fee_payments_parent", activeStudentId, schoolId],
    queryFn: () =>
      base44.entities.FeePayment.filter(
        {
          student_id: activeStudentId,
          school_id: schoolId,
        },
        undefined,
        1000
      ).then(toArray),
    enabled: !!activeStudentId && !!schoolId,
  });

  // Hide unpaid invoices whose Fee definition was unpublished or deleted (always keep paid records/receipts)
  const feeRecords = useMemo(() => {
    if (!schoolFeesFetched) return rawFeeRecords;
    return filterValidFeeRecords(rawFeeRecords, schoolFees, payments);
  }, [rawFeeRecords, schoolFees, schoolFeesFetched, payments]);

  const totalDue = useMemo(
    () => feeRecords.reduce((s, r) => s + (Number(r.amount_due) || 0), 0),
    [feeRecords]
  );
  const totalPaid = useMemo(
    () => feeRecords.reduce((s, r) => s + (Number(r.amount_paid) || 0), 0),
    [feeRecords]
  );
  const totalBalance = Math.max(0, totalDue - totalPaid);

  const openInvoices = useMemo(
    () =>
      feeRecords.filter((r) => Math.max(0, (Number(r.amount_due) || 0) - (Number(r.amount_paid) || 0)) > 0),
    [feeRecords]
  );

  const earliestDueDate = useMemo(() => {
    const dates = openInvoices.map((r) => r.due_date).filter(Boolean).sort();
    return dates[0] || null;
  }, [openInvoices]);

  const filteredInvoices = useMemo(() => {
    return feeRecords.filter((r) => {
      const bal = Math.max(0, (Number(r.amount_due) || 0) - (Number(r.amount_paid) || 0));
      if (invoiceTab === "due") return bal > 0;
      if (invoiceTab === "paid") return bal <= 0;
      return true;
    });
  }, [feeRecords, invoiceTab]);

  const sortedPayments = useMemo(
    () =>
      [...payments].sort((a, b) =>
        (b.payment_date || b.created_date || "").localeCompare(
          a.payment_date || a.created_date || ""
        )
      ),
    [payments]
  );

  const paymentsForRecord = (recordId) => payments.filter((p) => p.fee_record_id === recordId);

  const handleRefresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["fee_records_parent", activeStudentId] }),
      qc.invalidateQueries({ queryKey: ["fee_payments_parent", activeStudentId] }),
    ]);

  if (loading) return <PageSkeleton variant="band" rows={4} label="Loading fees" />;

  const schoolName = schools[0]?.name || context?.school_name || "School";
  const schoolInitials = getSchoolInitials(schoolName);
  const headerDate = format(now, "EEEE, d MMM");
  const activeYear = academicYears.find((y) => y.id === academicYearFilter) || academicYears[0] || null;
  const termLabel = TERMS.find((t) => t.value === termFilter)?.label || "Current term";
  const getClassName = (classId) => classes.find((c) => c.id === classId)?.name || "—";
  const selectedClassName = selectedStudent ? getClassName(selectedStudent.class_id) : "—";

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div
        className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased"
        style={FONT_BODY}
      >
        {/* Top Royal Blue Guardian Header */}
        <header
          className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
          style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-white text-[#0A52D4] flex items-center justify-center rounded-none shrink-0">
                <span className="text-[14px] leading-[18px] tracking-tight font-semibold">
                  {schoolInitials}
                </span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
                  {schoolName}
                </span>
                <span className="text-[14px] leading-[20px] font-normal text-white truncate">
                  Guardian Portal
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <GlobalSearch
                disableShortcut
                renderTrigger={({ openSearch }) => (
                  <button
                    type="button"
                    onClick={openSearch}
                    aria-label="Search school updates"
                    className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
                  >
                    <Icon name="search" style={{ fontSize: "20px" }} />
                  </button>
                )}
              />
              <button
                type="button"
                onClick={() => outletCtx.toggleSidebar?.()}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white shrink-0"
              >
                <Icon name="menu" style={{ fontSize: "20px" }} />
              </button>
            </div>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-[12px] leading-[16px] tabular-nums text-white truncate">
                {headerDate} · {linkedStudents.length}{" "}
                {linkedStudents.length === 1 ? "child" : "children"} enrolled
              </span>
              <h1
                style={FONT_HEADLINE}
                className="text-[28px] leading-[34px] tracking-[-0.25px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.5px] font-bold text-white text-balance"
              >
                Fees &amp; billing
              </h1>
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label={totalUnread > 0 ? "Notifications, unread alerts" : "Notifications"}
                className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors duration-100 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                <Icon name="notifications" style={{ fontSize: "20px" }} />
              </button>
              {totalUnread > 0 && (
                <span
                  role="status"
                  aria-label="Unread alerts"
                  className="absolute top-1.5 right-1.5 inline-block w-2 h-2 bg-[#D97706] rounded-none pointer-events-none"
                />
              )}
            </div>
          </div>
        </header>

        {linkedStudents.length === 0 ? (
          <div className="bg-white dark:bg-[#1D1F27] border-b border-[#C3C6D7] dark:border-[#434654] px-4 py-10 text-center">
            <p className="text-[15px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
              No students linked
            </p>
            <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-1">
              No student accounts are linked to your profile yet.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
            {/* Section 1: Account Summary & Pay Action */}
            <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                  ACCOUNT SUMMARY
                </span>
                {totalBalance > 0 ? (
                  <span className="px-2 py-1 bg-[#FEF3C7] text-[#78350F] rounded-none shrink-0">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold tabular-nums">
                      {earliestDueDate ? `Due ${formatShortDate(earliestDueDate)}` : "Balance due"}
                    </span>
                  </span>
                ) : (
                  <span className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] rounded-none shrink-0">
                    <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                      {totalDue > 0 ? "Paid in full" : "No balance"}
                    </span>
                  </span>
                )}
              </div>

              {/* Child Switcher (when > 1 child) */}
              {linkedStudents.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Select child"
                  className="grid grid-cols-2 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
                >
                  {linkedStudents.map((child) => {
                    const selected = activeStudentId === child.id;
                    return (
                      <button
                        key={child.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setSelectedStudentId(child.id)}
                        className={`py-2 px-3 text-left rounded-none transition-colors duration-100 truncate ${
                          selected
                            ? "bg-[#0A52D4] text-white"
                            : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE]"
                        }`}
                      >
                        <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold block truncate">
                          {child.full_name} · {getClassName(child.class_id)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Academic Year & Term Selector Row */}
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Select academic year"
                  value={academicYearFilter}
                  onChange={(e) => setAcademicYearFilter(e.target.value)}
                  className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] px-2.5 py-2 text-[13px] font-semibold rounded-none focus:outline-none focus:border-[#0A52D4]"
                >
                  {academicYears.length === 0 && <option value="">Academic year</option>}
                  {academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                      {y.is_current ? " (Current)" : ""}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Select term"
                  value={termFilter}
                  onChange={(e) => setTermFilter(e.target.value)}
                  className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] px-2.5 py-2 text-[13px] font-semibold rounded-none focus:outline-none focus:border-[#0A52D4]"
                >
                  {TERMS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3-Column Sharp Hairline Metrics Strip */}
              <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-white dark:bg-[#191B23]">
                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className={`w-6 h-1 ${totalBalance > 0 ? "bg-[#D97706]" : "bg-[#15803D]"}`} />
                  <span
                    style={FONT_HEADLINE}
                    className={`text-[18px] sm:text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums truncate ${
                      totalBalance > 0 ? "text-[#78350F] dark:text-[#FCD34D]" : "text-[#15803D]"
                    }`}
                  >
                    {formatNaira(totalBalance)}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Due now
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                      {termLabel}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className="w-6 h-1 bg-[#15803D]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[18px] sm:text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#15803D] truncate"
                  >
                    {formatNaira(totalPaid)}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Paid
                    </span>
                    <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                      {activeYear?.name || "Current"}
                    </span>
                  </div>
                </div>

                <div className="p-3 flex flex-col gap-2 min-w-0">
                  <div className="w-6 h-1 bg-[#0A52D4]" />
                  <span
                    style={FONT_HEADLINE}
                    className="text-[18px] sm:text-[20px] leading-[26px] tracking-[-0.2px] font-bold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {String(openInvoices.length).padStart(2, "0")}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] leading-[18px] tracking-[0.1px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                      Invoices
                    </span>
                    <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                      Open items
                    </span>
                  </div>
                </div>
              </div>

              {/* Primary Pay / Declare Payment CTA */}
              {totalBalance > 0 && openInvoices[0] && (
                <button
                  type="button"
                  onClick={() => setDeclareDialog(openInvoices[0])}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
                >
                  <Icon name="credit_card" style={{ fontSize: "18px" }} />
                  <span className="tabular-nums">Pay {formatNaira(totalBalance)} balance</span>
                </button>
              )}
            </section>

            {/* School Bank Account Details (when configured by school) */}
            {schools[0]?.bank_name && schools[0]?.bank_account_number && (
              <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#0A52D4]/35 px-4 lg:px-6 py-3.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#93B4FF]">
                    SCHOOL BANK ACCOUNT FOR FEE TRANSFERS
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(schools[0].bank_account_number);
                      toast.success("Account number copied");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0A52D4] text-white text-[11px] font-semibold rounded-none hover:bg-[#0844B3] shrink-0"
                  >
                    <Icon name="content_copy" style={{ fontSize: "13px" }} />
                    <span>Copy</span>
                  </button>
                </div>
                <p className="text-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]">
                  {schools[0].bank_name} ·{" "}
                  <span style={FONT_MONO} className="text-[#0A52D4] dark:text-[#93B4FF]">
                    {schools[0].bank_account_number}
                  </span>
                </p>
                {schools[0].bank_account_name && (
                  <p className="text-[12.5px] text-[#434654] dark:text-[#C3C6D7]">
                    Account Name: {schools[0].bank_account_name}
                  </p>
                )}
                {schools[0].bank_payment_note && (
                  <p className="text-[12px] text-[#5B5F70] dark:text-[#A3A8BD] italic">
                    {schools[0].bank_payment_note}
                  </p>
                )}
              </section>
            )}

            {/* Section 2: Open Invoices */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    BILLING
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {invoiceTab === "due"
                      ? "Open invoices"
                      : invoiceTab === "paid"
                        ? "Paid invoices"
                        : "Fee invoices"}
                  </h2>
                </div>
                <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                  {filteredInvoices.length} {filteredInvoices.length === 1 ? "item" : "items"}
                </span>
              </div>

              {/* 3-Tab Filter */}
              <div
                className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654]"
                role="tablist"
                aria-label="Filter invoices"
              >
                {[
                  { key: "all", label: "All" },
                  { key: "due", label: "Due" },
                  { key: "paid", label: "Paid" },
                ].map((tab) => {
                  const selected = invoiceTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setInvoiceTab(tab.key)}
                      className={`py-2 text-center rounded-none transition-colors duration-100 ${
                        selected
                          ? "bg-[#0A52D4] text-white"
                          : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                      }`}
                    >
                      <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {feesLoading ? (
                <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="py-3 flex items-center justify-between gap-3 animate-pulse">
                      <div className="flex flex-col gap-1.5 flex-1 max-w-[220px]">
                        <div className="h-4 bg-[#E7E7F2] w-3/4" />
                        <div className="h-3 bg-[#EDEDF8] w-full" />
                      </div>
                      <div className="h-6 w-16 bg-[#E7E7F2]" />
                    </div>
                  ))}
                </div>
              ) : filteredInvoices.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 px-4 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  {feeRecords.length === 0
                    ? `No fee records generated for ${termLabel} yet.`
                    : "No invoices match this filter."}
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {filteredInvoices.map((record) => {
                    const due = Number(record.amount_due) || 0;
                    const paid = Number(record.amount_paid) || 0;
                    const balance = Math.max(0, due - paid);
                    const badge = getInvoiceBadge(record, balance);
                    const feeMeta = getFeeDisplayMeta(record, feeById);
                    const recPayments = paymentsForRecord(record.id);
                    const hasPending = recPayments.some(
                      (p) => p.verification_status === "pending"
                    );

                    return (
                      <li key={record.id} className="py-3 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                            <span
                              style={FONT_HEADLINE}
                              className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                            >
                              {feeMeta.fullLabel}
                              {selectedStudent ? ` · ${selectedStudent.full_name}` : ""}
                            </span>
                            <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate">
                              {selectedClassName}
                              {record.due_date ? ` · Due ${formatShortDate(record.due_date)}` : ""}
                              {paid > 0 && balance > 0 ? ` · Paid ${formatNaira(paid)}` : ""}
                              {Number(record.discount_amount) > 0
                                ? ` · Discount -${formatNaira(record.discount_amount)}`
                                : ""}
                              {Number(record.extra_charge_amount) > 0
                                ? ` · +${formatNaira(record.extra_charge_amount)}${record.extra_charge_reason ? ` (${record.extra_charge_reason})` : " extra"}`
                                : ""}
                              {hasPending ? " · Pending verification" : ""}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              style={FONT_MONO}
                              className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                            >
                              {formatNaira(balance > 0 ? balance : due)}
                            </span>
                            <span className={`px-2 py-1 rounded-none ${badge.cls}`}>
                              <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                                {badge.label}
                              </span>
                            </span>
                          </div>
                        </div>

                        {(balance > 0 || recPayments.length > 0) && (
                          <div className="flex items-center justify-end gap-2">
                            {recPayments.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setReceiptDialog(record)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[12px] font-semibold rounded-none hover:bg-[#F3F3FE]"
                              >
                                <Icon name="receipt_long" style={{ fontSize: "14px" }} />
                                <span>Receipt</span>
                              </button>
                            )}
                            {balance > 0 && (
                              <button
                                type="button"
                                onClick={() => setDeclareDialog(record)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0A52D4] text-white text-[12px] font-semibold rounded-none hover:bg-[#003CA4]"
                              >
                                <span>Declare payment</span>
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Section 3: Payment History */}
            <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
                    TRANSACTIONS
                  </span>
                  <h2
                    style={FONT_HEADLINE}
                    className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    Payment history
                  </h2>
                </div>
                <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7]">
                  {activeYear?.name || ""}
                </span>
              </div>

              {sortedPayments.length === 0 ? (
                <div className="border-t border-b border-[#C3C6D7] dark:border-[#434654] py-8 px-4 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
                  No payments recorded yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
                  {sortedPayments.map((p, idx) => {
                    const matchedRecord = feeRecords.find((r) => r.id === p.fee_record_id);
                    const methodLabel = (p.payment_method || "Bank transfer").replace(/_/g, " ");
                    const vStatus = p.verification_status;
                    const isVoided = Boolean(p.is_voided);
                    const pill = isVoided
                      ? { label: "Voided", cls: "bg-[#FFDAD6] text-[#93000A]" }
                      : vStatus === "pending"
                        ? { label: "Pending", cls: "bg-[#FEF3C7] text-[#78350F]" }
                        : vStatus === "rejected"
                          ? { label: "Rejected", cls: "bg-[#FFDAD6] text-[#93000A]" }
                          : { label: "Paid", cls: "bg-[#DCFCE7] text-[#14532D]" };
                    return (
                      <li
                        key={p.id || idx}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <span
                            style={FONT_HEADLINE}
                            className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                          >
                            {matchedRecord?.fee_name || p.fee_name || "Tuition & Fees"}
                          </span>
                          <span className="text-[12px] leading-[16px] tabular-nums text-[#434654] dark:text-[#C3C6D7] truncate capitalize">
                            {formatShortDate(p.payment_date || p.created_date)} · {methodLabel}
                            {p.reference_number ? ` · ${p.reference_number}` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            style={FONT_MONO}
                            className="text-[13px] leading-[18px] font-semibold tabular-nums text-[#191B23] dark:text-[#E1E2ED]"
                          >
                            {formatNaira(p.amount)}
                          </span>
                          <span className={`px-2 py-1 rounded-none ${pill.cls}`}>
                            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold">
                              {pill.label}
                            </span>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* Receipt Dialog */}
        <Dialog open={!!receiptDialog} onOpenChange={() => setReceiptDialog(null)}>
          <DialogContent className="max-w-md rounded-none">
            <DialogHeader>
              <DialogTitle>Payment receipt</DialogTitle>
            </DialogHeader>
            {receiptDialog && (
              <div className="space-y-3">
                <div className="p-4 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-sm space-y-1">
                  <p className="font-semibold text-base">{selectedStudent?.full_name}</p>
                  <p className="text-muted-foreground">
                    {getFeeDisplayMeta(receiptDialog, feeById).fullLabel} —{" "}
                    {TERMS.find((t) => t.value === receiptDialog.term)?.label}
                  </p>
                </div>
                <div className="space-y-2">
                  {paymentsForRecord(receiptDialog.id).map((p, i) => {
                    const isVoided = Boolean(p.is_voided);
                    const canDownload = p.verification_status === "approved" && !isVoided;
                    return (
                      <div key={p.id || i} className="p-3 border border-[#C3C6D7] dark:border-[#434654] text-sm space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span
                            style={FONT_MONO}
                            className={`font-semibold ${isVoided ? "line-through text-muted-foreground" : "text-[#15803D]"}`}
                          >
                            {formatNaira(p.amount)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {isVoided ? "Voided" : p.payment_date}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span className="capitalize">{p.payment_method?.replace(/_/g, " ")}</span>
                          {p.reference_number && <span>Ref: {p.reference_number}</span>}
                        </div>
                        {canDownload && (
                          <button
                            type="button"
                            disabled={downloadingPdfId === p.id}
                            onClick={async () => {
                              setDownloadingPdfId(p.id);
                              try {
                                await downloadPaymentReceiptPdf({
                                  payment: p,
                                  record: receiptDialog,
                                  student: selectedStudent,
                                  className: selectedClassName,
                                  sessionName: activeYear?.name || "",
                                  termLabel: TERMS.find((t) => t.value === receiptDialog.term)?.label || "",
                                  school: schools[0] || {},
                                });
                              } catch (e) {
                                toast.error(e?.message || "Could not generate receipt PDF.");
                              } finally {
                                setDownloadingPdfId(null);
                              }
                            }}
                            className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#0A52D4] text-white text-xs font-semibold rounded-none hover:bg-[#0844B3] disabled:opacity-50"
                          >
                            <Icon name="download" style={{ fontSize: "14px" }} />
                            <span>
                              {downloadingPdfId === p.id ? "Generating PDF…" : "Download Receipt PDF"}
                            </span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="p-3 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] flex justify-between text-sm font-semibold">
                  <span>Total Paid</span>
                  <span style={FONT_MONO} className="text-[#15803D]">
                    {formatNaira(receiptDialog.amount_paid)}
                  </span>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Declare Payment Dialog */}
        <DeclarePaymentDialog
          open={!!declareDialog}
          onOpenChange={() => setDeclareDialog(null)}
          feeRecord={declareDialog}
          feeLabel={declareDialog ? getFeeDisplayMeta(declareDialog, feeById).fullLabel : ""}
          existingPayments={declareDialog ? paymentsForRecord(declareDialog.id) : []}
          student={selectedStudent}
          parentEmail={user?.email}
          school={schools[0]}
          onSuccess={() => {
            qc.invalidateQueries({ queryKey: ["fee_payments_parent"] });
            qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
          }}
        />

        <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
    </PullToRefresh>
  );
}