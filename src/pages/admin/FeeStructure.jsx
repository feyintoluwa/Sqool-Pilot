import { useState, useMemo, useEffect, useRef } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { getActiveTermValue } from "@/lib/academicTerm";
import { useAuth } from "@/lib/AuthContext";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import FeeTargetingControls from "@/components/fees/FeeTargetingControls";
import DuplicateFeeDialog from "@/components/fees/DuplicateFeeDialog";
import { departmentLabel } from "@/lib/departments";
import { archiveAndDelete } from "@/lib/recycleBin";
import { toast } from "@/lib/toastCompat";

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
  { value: "term_1", label: "Term 1", fullLabel: "1st Term" },
  { value: "term_2", label: "Term 2", fullLabel: "2nd Term" },
  { value: "term_3", label: "Term 3", fullLabel: "3rd Term" },
];

const FEE_TYPES = [
  "Tuition",
  "Transport",
  "ICT",
  "Exam",
  "Development Levy",
  "PTA Fee",
  "Library",
  "Sports",
  "Uniform",
  "Other",
];

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);

const EMPTY_FORM = {
  name: "",
  custom_name: "",
  academic_year_id: "",
  term: "term_1",
  amount: "",
  due_date: "",
  apply_to_all_classes: true,
  class_ids: [],
  description: "",
  gender_filter_mode: "apply_to",
  gender_filter_value: "all",
  religion_filter_mode: "apply_to",
  religion_filter_value: "all",
  department_filter_values: [],
  status: "Draft",
};

export default function FeeStructure() {
  useStatusBarTint("#0A52D4");
  const outletCtx = useOutletContext() || {};
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const schoolId = school?.id;
  const qc = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [editFee, setEditFee] = useState(null);
  const formRef = useRef(null);
  const [showTargeting, setShowTargeting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [duplicateFee, setDuplicateFee] = useState(null);

  const [sessionFilter, setSessionFilter] = useState("all");
  const [termFilter, setTermFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "Published" | "Draft"
  const [classFilter, setClassFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [bulkPublishing, setBulkPublishing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [initializedSession, setInitializedSession] = useState(false);

  const [showBankForm, setShowBankForm] = useState(false);
  const [savedBank, setSavedBank] = useState(null);
  const [bankForm, setBankForm] = useState({
    bank_name: "",
    bank_account_number: "",
    bank_account_name: "",
    bank_payment_note: "",
  });

  useEffect(() => {
    if (!school) return;
    const next = {
      bank_name: school.bank_name || "",
      bank_account_number: school.bank_account_number || "",
      bank_account_name: school.bank_account_name || "",
      bank_payment_note: school.bank_payment_note || "",
    };
    setBankForm(next);
    if (next.bank_name && next.bank_account_number) {
      setSavedBank(next);
    }
  }, [school?.id, school?.bank_name, school?.bank_account_number, school?.bank_account_name, school?.bank_payment_note]);

  const effectiveBank =
    savedBank?.bank_name && savedBank?.bank_account_number
      ? savedBank
      : school?.bank_name && school?.bank_account_number
        ? {
            bank_name: school.bank_name,
            bank_account_number: school.bank_account_number,
            bank_account_name: school.bank_account_name || "",
            bank_payment_note: school.bank_payment_note || "",
          }
        : null;

  const saveBankMutation = useMutation({
    mutationFn: async (payload) => {
      if (!schoolId) throw new Error("School not loaded");
      const cleaned = {
        bank_name: payload.bank_name.trim(),
        bank_account_number: payload.bank_account_number.trim(),
        bank_account_name: payload.bank_account_name.trim(),
        bank_payment_note: payload.bank_payment_note.trim(),
      };
      await base44.entities.School.update(schoolId, cleaned);
      return cleaned;
    },
    onSuccess: (cleaned) => {
      setSavedBank(cleaned);
      setBankForm(cleaned);
      qc.invalidateQueries({ queryKey: ["school-context"] });
      qc.invalidateQueries({ queryKey: ["school"] });
      qc.invalidateQueries({ queryKey: ["schools"] });
      qc.invalidateQueries({ queryKey: ["school-parent-header"] });
      setShowBankForm(false);
      toast.success("School bank details saved — parents will see them on the Fees page.");
    },
    onError: (e) => toast.error(e?.message || "Could not save bank details."),
  });

  const { data: fees = [], isLoading } = useQuery({
    queryKey: ["fees", schoolId],
    queryFn: () => base44.entities.Fee.filter({ school_id: schoolId }).then(toArray),
    enabled: !!schoolId,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () => base44.entities.Class.filter({ school_id: schoolId }).then(toArray),
    enabled: !!schoolId,
  });

  const { data: mappings = [] } = useQuery({
    queryKey: ["fee_class_mappings", schoolId],
    queryFn: () => base44.entities.FeeClassMapping.filter({ school_id: schoolId }).then(toArray),
    enabled: !!schoolId,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic_years", schoolId],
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

  // Default session filter to current academic year once loaded if any fees exist for it, otherwise "all"
  useEffect(() => {
    if (initializedSession || academicYears.length === 0) return;
    if (currentYear?.id) {
      const hasForCurrent = fees.some((f) => f.academic_year_id === currentYear.id);
      setSessionFilter(hasForCurrent ? currentYear.id : "all");
    }
    setInitializedSession(true);
  }, [academicYears, currentYear, fees, initializedSession]);

  const yearById = useMemo(() => {
    const m = new Map();
    academicYears.forEach((y) => m.set(y.id, y));
    return m;
  }, [academicYears]);

  const classById = useMemo(() => {
    const m = new Map();
    classes.forEach((c) => m.set(c.id, c));
    return m;
  }, [classes]);

  const getMappedClasses = (feeId) =>
    mappings
      .filter((m) => m.fee_id === feeId)
      .map((m) => classById.get(m.class_id)?.name)
      .filter(Boolean);

  // Publish / generate fee records & notify parents (reused for both toggle and immediate publish on create)
  const runPublishFlow = async (feeId, feeObj, affectedClassIdsOverride) => {
    const fee = feeObj || fees.find((f) => f.id === feeId);
    if (!fee) return;

    const affectedClassIds =
      affectedClassIdsOverride ||
      (fee.apply_to_all_classes
        ? classes.map((c) => c.id)
        : mappings.filter((m) => m.fee_id === feeId).map((m) => m.class_id));

    if (affectedClassIds.length === 0) return;

    const gVal = fee.gender_filter_value || "all";
    const gMode = fee.gender_filter_mode || "apply_to";
    const rVal = fee.religion_filter_value || "all";
    const rMode = fee.religion_filter_mode || "apply_to";
    const deptValues = fee.department_filter_values || [];

    const studentQuery = {
      school_id: schoolId,
      status: "active",
      class_id: { $in: affectedClassIds },
    };
    if (gVal !== "all") {
      studentQuery.gender = gMode === "exclude" ? { $ne: gVal } : gVal;
    }
    if (rVal !== "all") {
      studentQuery.religion = rMode === "exclude" ? { $ne: rVal } : rVal;
    }
    if (deptValues.length > 0) {
      studentQuery.department = { $in: deptValues };
    }

    const affectedStudents = toArray(await base44.entities.Student.filter(studentQuery)).filter(
      (s) => !s.is_archived
    );
    if (affectedStudents.length === 0) return;

    const existingRecords = toArray(
      await base44.entities.FeeRecord.filter({
        school_id: schoolId,
        fee_id: feeId,
        term: fee.term,
      })
    );
    const existingByStudentId = new Map(existingRecords.map((r) => [r.student_id, r]));

    const dueDate = fee.due_date || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const recordsToCreate = affectedStudents
      .filter((s) => !existingByStudentId.has(s.id))
      .map((s) => ({
        student_id: s.id,
        class_id: s.class_id || "",
        school_id: schoolId,
        fee_id: feeId,
        fee_name: fee.name,
        term: fee.term,
        academic_year_id: fee.academic_year_id || currentYear?.id || "",
        original_amount_due: fee.amount,
        amount_due: fee.amount,
        discount_amount: 0,
        extra_charge_amount: 0,
        amount_paid: 0,
        status: "unpaid",
        due_date: dueDate,
        parent_email: s.parent_email || "",
        parent_name: s.parent_name || "",
      }));

    if (recordsToCreate.length > 0) {
      await base44.entities.FeeRecord.bulkCreate(recordsToCreate);
    }

    // Republish / edit sync: update existing unpaid records (preserving student discounts & extra charges)
    const affectedSet = new Set(affectedStudents.map((s) => s.id));
    const unpaidToSync = existingRecords.filter(
      (r) => affectedSet.has(r.student_id) && (r.amount_paid || 0) <= 0
    );
    if (unpaidToSync.length > 0) {
      await Promise.all(
        unpaidToSync.map((r) => {
          const disc = Number(r.discount_amount || 0);
          const extra = Number(r.extra_charge_amount || 0);
          const nextDue = Math.max(0, Number(fee.amount || 0) - disc + extra);
          return base44.entities.FeeRecord.update(r.id, {
            fee_name: fee.name,
            original_amount_due: Number(fee.amount || 0),
            amount_due: nextDue,
            due_date: dueDate,
          });
        })
      );
    }

    // Remove unpaid records for students no longer targeted by this fee
    const removedUnpaid = existingRecords.filter(
      (r) => !affectedSet.has(r.student_id) && (r.amount_paid || 0) <= 0
    );
    if (removedUnpaid.length > 0) {
      await Promise.all(
        removedUnpaid.map((r) => base44.entities.FeeRecord.delete(r.id).catch(() => {}))
      );
    }

    const affectedStudentIds = affectedStudents.map((s) => s.id);
    const parentLinks = toArray(
      await base44.entities.ParentStudentLink.filter({
        school_id: schoolId,
        student_id: { $in: affectedStudentIds },
      })
    );
    const parentEmails = [...new Set(parentLinks.map((l) => l.parent_email).filter(Boolean))];
    if (parentEmails.length === 0) return;

    const tLabel = TERMS.find((t) => t.value === fee.term)?.fullLabel || fee.term;
    const title = `New fee published: ${fee.name}`;
    const message = `A fee of ₦${fee.amount?.toLocaleString()} for ${fee.name} (${tLabel}) has been published for your child. Tap to view.`;

    await base44.entities.Notification.bulkCreate(
      parentEmails.map((email) => ({
        school_id: schoolId,
        recipient_email: email,
        recipient_role: "parent",
        type: "fee",
        title,
        message,
        ref_id: feeId,
        link: "/parent/fees",
        is_read: false,
      }))
    );
  };

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      const { class_ids, publish_immediately, ...feeData } = data;
      let feeId;

      if (editFee) {
        await base44.entities.Fee.update(editFee.id, feeData);
        feeId = editFee.id;
        const oldMappings = mappings.filter((m) => m.fee_id === feeId);
        for (const m of oldMappings) {
          await base44.entities.FeeClassMapping.delete(m.id);
        }
      } else {
        const created = await base44.entities.Fee.create(feeData);
        feeId = created.id;
      }

      if (!data.apply_to_all_classes && class_ids.length > 0) {
        for (const classId of class_ids) {
          await base44.entities.FeeClassMapping.create({
            fee_id: feeId,
            class_id: classId,
            school_id: schoolId,
          });
        }
      }

      if (publish_immediately) {
        const affectedClassIds = data.apply_to_all_classes
          ? classes.map((c) => c.id)
          : class_ids;
        await runPublishFlow(feeId, { ...feeData, id: feeId }, affectedClassIds);
      } else if (editFee?.is_published) {
        await base44.functions
          .invoke("feeOperations", {
            action: "cleanup_fee_records",
            school_id: schoolId,
            fee_id: feeId,
          })
          .catch(() => {});
      }

      return { feeName: feeData.name, amount: feeData.amount, published: publish_immediately };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["fee_class_mappings"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard"] });
      qc.invalidateQueries({ queryKey: ["parent-school-fees"] });
      setShowForm(false);
      setEditFee(null);
      setShowTargeting(false);
      toast.success(
        editFee
          ? `${res.feeName} updated`
          : res.published
            ? `${res.feeName} (₦${Number(res.amount).toLocaleString()}) published`
            : `${res.feeName} (₦${Number(res.amount).toLocaleString()}) saved as draft`
      );
    },
    onError: (e) => toast.error(e?.message || "Could not save fee."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (feeId) => {
      const record = fees.find((f) => f.id === feeId);
      if (!record) throw new Error("Fee not found");
      const cleanupRes = await base44.functions
        .invoke("feeOperations", {
          action: "cleanup_fee_records",
          school_id: schoolId,
          fee_id: feeId,
        })
        .catch(() => null);
      const relatedMappings = mappings.filter((m) => m.fee_id === feeId);
      for (const m of relatedMappings) {
        await base44.entities.FeeClassMapping.delete(m.id);
      }
      await archiveAndDelete("Fee", record, user);
      return cleanupRes?.data || cleanupRes || {};
    },
    onSuccess: (cleanup) => {
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["fee_class_mappings"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard"] });
      qc.invalidateQueries({ queryKey: ["parent-school-fees"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      const removed = Number(cleanup?.removed_unpaid || 0);
      toast.success(
        removed > 0
          ? `Fee deleted & ${removed} unpaid parent bill${removed === 1 ? "" : "s"} removed`
          : "Fee moved to Recycle Bin"
      );
    },
    onError: (e) => toast.error(e?.message || "Could not delete fee."),
  });

  const duplicateMutation = useMutation({
    mutationFn: async ({ fee, targetClasses }) => {
      const feeData = {
        name: fee.name,
        term: fee.term,
        amount: fee.amount,
        due_date: fee.due_date || undefined,
        apply_to_all_classes: false,
        school_id: schoolId,
        academic_year_id: fee.academic_year_id,
        description: fee.description,
        gender_filter_mode: fee.gender_filter_mode || "apply_to",
        gender_filter_value: fee.gender_filter_value || "all",
        religion_filter_mode: fee.religion_filter_mode || "apply_to",
        religion_filter_value: fee.religion_filter_value || "all",
        department_filter_values: fee.department_filter_values || [],
        is_published: false,
      };
      for (const cls of targetClasses) {
        const created = await base44.entities.Fee.create(feeData);
        await base44.entities.FeeClassMapping.create({
          fee_id: created.id,
          class_id: cls.id,
          school_id: schoolId,
        });
      }
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["fee_class_mappings"] });
      setDuplicateFee(null);
      toast.success(`Duplicated to ${variables.targetClasses.length} class(es)`);
    },
    onError: (e) => toast.error(e?.message || "Could not duplicate fee."),
  });

  const publishMutation = useMutation({
    mutationFn: async ({ id, is_published }) => {
      await base44.entities.Fee.update(id, { is_published });
      if (is_published) {
        await runPublishFlow(id);
        return { is_published };
      } else {
        const res = await base44.functions
          .invoke("feeOperations", {
            action: "cleanup_fee_records",
            school_id: schoolId,
            fee_id: id,
          })
          .catch(() => null);
        return { is_published, ...(res?.data || res || {}) };
      }
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      qc.invalidateQueries({ queryKey: ["fee-records-dashboard"] });
      qc.invalidateQueries({ queryKey: ["parent-school-fees"] });
      if (res?.is_published) {
        toast.success("Fee published and student bills generated");
      } else {
        const removed = Number(res?.removed_unpaid || 0);
        const kept = Number(res?.kept_paid || 0);
        toast.success(
          removed > 0
            ? `Fee unpublished — ${removed} unpaid bill${removed === 1 ? "" : "s"} hidden from parents${kept > 0 ? ` (${kept} paid record${kept === 1 ? "" : "s"} preserved)` : ""}`
            : "Fee unpublished (moved back to draft)"
        );
      }
    },
    onError: (e) => toast.error(e?.message || "Could not update fee status."),
  });

  const openCreate = () => {
    if (showForm && !editFee) {
      setShowForm(false);
      return;
    }
    setEditFee(null);
    setShowTargeting(false);
    setForm({
      ...EMPTY_FORM,
      academic_year_id:
        sessionFilter !== "all" ? sessionFilter : currentYear?.id || academicYears[0]?.id || "",
      term: termFilter !== "all" ? termFilter : getActiveTermValue(currentYear),
      status: "Published",
    });
    setShowForm(true);
  };

  const openEdit = (fee) => {
    const existingClassIds = mappings.filter((m) => m.fee_id === fee.id).map((m) => m.class_id);
    const isPreset = FEE_TYPES.includes(fee.name);
    const hasTargeting =
      (fee.gender_filter_value && fee.gender_filter_value !== "all") ||
      (fee.religion_filter_value && fee.religion_filter_value !== "all") ||
      (fee.department_filter_values && fee.department_filter_values.length > 0);
    setEditFee(fee);
    setShowTargeting(Boolean(hasTargeting));
    setForm({
      name: isPreset ? fee.name : "Other",
      custom_name: isPreset ? "" : fee.name,
      academic_year_id: fee.academic_year_id || currentYear?.id || "",
      term: fee.term || "term_1",
      amount: fee.amount?.toString() || "",
      due_date: fee.due_date || "",
      apply_to_all_classes: fee.apply_to_all_classes !== false,
      class_ids: existingClassIds,
      description: fee.description || "",
      gender_filter_mode: fee.gender_filter_mode || "apply_to",
      gender_filter_value: fee.gender_filter_value || "all",
      religion_filter_mode: fee.religion_filter_mode || "apply_to",
      religion_filter_value: fee.religion_filter_value || "all",
      department_filter_values: fee.department_filter_values || [],
      status: fee.is_published ? "Published" : "Draft",
    });
    setShowForm(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const handleSave = (e) => {
    e?.preventDefault?.();
    const feeName = (form.name === "Other" ? form.custom_name : form.name).trim();
    const cleanedAmount = String(form.amount || "").replace(/,/g, "").trim();
    const parsedAmount = parseFloat(cleanedAmount);

    if (!feeName) return toast.error("Enter a fee name");
    if (!form.academic_year_id) return toast.error("Select an academic session");
    if (!form.term) return toast.error("Select a term");
    if (!cleanedAmount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      return toast.error("Enter a valid amount");
    }
    if (!form.apply_to_all_classes && form.class_ids.length === 0) {
      return toast.error("Select at least one class");
    }

    const publishImmediately = form.status === "Published";
    saveMutation.mutate({
      name: feeName,
      term: form.term,
      amount: parsedAmount,
      due_date: form.due_date || undefined,
      apply_to_all_classes: form.apply_to_all_classes,
      class_ids: form.class_ids,
      school_id: schoolId,
      academic_year_id: form.academic_year_id,
      description: form.description.trim(),
      gender_filter_mode: form.gender_filter_mode,
      gender_filter_value: form.gender_filter_value,
      religion_filter_mode: form.religion_filter_mode,
      religion_filter_value: form.religion_filter_value,
      department_filter_values: form.department_filter_values || [],
      is_published: publishImmediately,
      publish_immediately: publishImmediately,
    });
  };

  const toggleClass = (classId) => {
    setForm((f) => ({
      ...f,
      class_ids: f.class_ids.includes(classId)
        ? f.class_ids.filter((id) => id !== classId)
        : [...f.class_ids, classId],
    }));
  };

  // Filter by session + term first (used for KPIs), then by status filter for list
  const scopedFees = useMemo(() => {
    return fees.filter((f) => {
      if (sessionFilter !== "all" && f.academic_year_id !== sessionFilter) return false;
      if (termFilter !== "all" && f.term !== termFilter) return false;
      return true;
    });
  }, [fees, sessionFilter, termFilter]);

  const filteredFees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedFees.filter((f) => {
      if (statusFilter === "Published" && !f.is_published) return false;
      if (statusFilter === "Draft" && f.is_published) return false;
      if (classFilter !== "all") {
        if (f.apply_to_all_classes === false) {
          const feeClassIds = mappings.filter((m) => m.fee_id === f.id).map((m) => m.class_id);
          if (!feeClassIds.includes(classFilter)) return false;
        }
      }
      if (q) {
        const mappedNames = getMappedClasses(f.id).join(" ").toLowerCase();
        const hay = `${f.name || ""} ${f.description || ""} ${mappedNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedFees, statusFilter, classFilter, searchQuery, mappings, classById]);

  const handlePublishAllDrafts = async () => {
    const drafts = scopedFees.filter((f) => !f.is_published);
    if (drafts.length === 0 || bulkPublishing) return;
    setBulkPublishing(true);
    try {
      for (const f of drafts) {
        await base44.entities.Fee.update(f.id, { is_published: true });
        await runPublishFlow(f.id, { ...f, is_published: true });
      }
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee_records_parent"] });
      toast.success(`Published ${drafts.length} draft fee item${drafts.length === 1 ? "" : "s"} and generated records`);
    } catch (e) {
      toast.error(e?.message || "Could not publish all drafts.");
    } finally {
      setBulkPublishing(false);
    }
  };

  const publishedCount = useMemo(
    () => scopedFees.filter((f) => f.is_published).length,
    [scopedFees]
  );
  const draftCount = scopedFees.length - publishedCount;

  // Base tuition KPI: find Tuition item in current scope, else show total configured sum
  const baseTuitionKpi = useMemo(() => {
    const tuitionItems = scopedFees.filter((f) =>
      String(f.name || "")
        .toLowerCase()
        .includes("tuition")
    );
    if (tuitionItems.length > 0) {
      const top = [...tuitionItems].sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0))[0];
      const mapped = top.apply_to_all_classes ? "All classes" : getMappedClasses(top.id).slice(0, 3).join(", ") || "Assigned classes";
      return {
        label:
          termFilter !== "all"
            ? `${TERMS.find((t) => t.value === termFilter)?.label.toUpperCase()} BASE TUITION`
            : "BASE TUITION",
        value: `₦${Number(top.amount || 0).toLocaleString("en-NG")}`,
        sub: mapped,
      };
    }
    const totalSum = scopedFees.reduce((acc, f) => acc + (Number(f.amount) || 0), 0);
    return {
      label: "TOTAL CONFIGURED",
      value: `₦${totalSum.toLocaleString("en-NG")}`,
      sub: scopedFees.length > 0 ? `Across ${scopedFees.length} fee item(s)` : "No fees set",
    };
  }, [scopedFees, termFilter, mappings, classById]);

  const selectedSessionLabel =
    sessionFilter !== "all"
      ? yearById.get(sessionFilter)?.name || "Selected session"
      : currentYear?.name || "All sessions";
  const selectedTermLabel =
    termFilter !== "all"
      ? TERMS.find((t) => t.value === termFilter)?.label || termFilter
      : "All terms";

  const termShort = (t) => TERMS.find((x) => x.value === t)?.label || t;

  if (schoolLoading) {
    return <PageSkeleton variant="band" rows={5} label="Loading fee structure" />;
  }

  return (
    <div
      style={FONT_BODY}
      className="min-h-full w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
    >
      {/* Top Royal Blue Administrative Header */}
      <header className="bg-[#0A52D4] text-white px-4 lg:px-6 pt-4 lg:pt-5 pb-6 flex flex-col gap-4">
        <div className="hidden lg:flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white/95 truncate">
              {school?.name || "SQOOL PILOT"}
            </span>
            <span className="text-[14px] leading-[20px] text-white/90">Administration</span>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] text-white/90 tabular-nums">
            {selectedSessionLabel} · {selectedTermLabel}
          </span>
          <h1
            style={FONT_HEADLINE}
            className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white"
          >
            Fee structure
          </h1>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl lg:px-6 lg:pt-4 flex flex-col gap-3">
        {/* Section 1: Session & Term Filter + Set New Fee Item Action */}
        <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label htmlFor="fee-session" className={LABEL_CLS}>
                SESSION
              </label>
              <select
                id="fee-session"
                value={sessionFilter}
                onChange={(e) => setSessionFilter(e.target.value)}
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
              <label htmlFor="fee-term" className={LABEL_CLS}>
                TERM
              </label>
              <select
                id="fee-term"
                value={termFilter}
                onChange={(e) => setTermFilter(e.target.value)}
                className={SELECT_LOW_CLS}
              >
                <option value="all">All terms</option>
                {TERMS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#0A52D4] text-white text-[14px] leading-[18px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100"
          >
            <Icon name={showForm && !editFee ? "close" : "add"} style={{ fontSize: "18px" }} />
            <span>{showForm && !editFee ? "Close fee form" : "Set new fee item"}</span>
          </button>

          {/* Inline Set / Edit Fee Form */}
          {showForm && (
            <form
              ref={formRef}
              onSubmit={handleSave}
              className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex flex-col gap-3 scroll-mt-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
                  {editFee ? `EDIT FEE: ${editFee.name}` : "ADD FEE ITEM"}
                </span>
                {editFee && (
                  <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                    {editFee.is_published ? "Published · unpaid bills auto-sync" : "Draft editing"}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="new-fee-type" className={LABEL_CLS}>
                    FEE NAME *
                  </label>
                  <select
                    id="new-fee-type"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    className={INPUT_CLS}
                    required
                  >
                    <option value="">Select fee type…</option>
                    {FEE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="new-fee-amount" className={LABEL_CLS}>
                    AMOUNT (₦) *
                  </label>
                  <input
                    id="new-fee-amount"
                    type="number"
                    min="1"
                    step="any"
                    placeholder="60000"
                    value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                    required
                  />
                </div>
              </div>

              {form.name === "Other" && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="new-fee-custom-name" className={LABEL_CLS}>
                    CUSTOM FEE NAME *
                  </label>
                  <input
                    id="new-fee-custom-name"
                    type="text"
                    placeholder="e.g. Science & Lab Levy"
                    value={form.custom_name}
                    onChange={(e) => setForm((f) => ({ ...f, custom_name: e.target.value }))}
                    className={INPUT_CLS}
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="new-fee-year" className={LABEL_CLS}>
                    SESSION *
                  </label>
                  <select
                    id="new-fee-year"
                    value={form.academic_year_id}
                    onChange={(e) => setForm((f) => ({ ...f, academic_year_id: e.target.value }))}
                    style={FONT_MONO}
                    className={INPUT_CLS}
                    required
                  >
                    <option value="">Select session…</option>
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                        {y.is_current ? " (Current)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="new-fee-term" className={LABEL_CLS}>
                    TERM *
                  </label>
                  <select
                    id="new-fee-term"
                    value={form.term}
                    onChange={(e) => setForm((f) => ({ ...f, term: e.target.value }))}
                    className={INPUT_CLS}
                    required
                  >
                    {TERMS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Applicable Classes */}
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={LABEL_CLS}>APPLICABLE CLASSES</span>
                  <div className="flex flex-wrap items-center border border-[#C3C6D7] dark:border-[#434654]">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({ ...f, apply_to_all_classes: true, class_ids: [] }))
                      }
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-none ${
                        form.apply_to_all_classes
                          ? "bg-[#0A52D4] text-white"
                          : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7]"
                      }`}
                    >
                      All classes
                    </button>
                    {school?.school_type === "nursery_primary_secondary" && (() => {
                      const primaryIds = classes.filter((c) => c.level === "primary").map((c) => c.id);
                      const secondaryIds = classes.filter((c) => c.level === "secondary").map((c) => c.id);
                      const isPrimarySel =
                        !form.apply_to_all_classes &&
                        primaryIds.length > 0 &&
                        form.class_ids.length === primaryIds.length &&
                        primaryIds.every((id) => form.class_ids.includes(id));
                      const isSecondarySel =
                        !form.apply_to_all_classes &&
                        secondaryIds.length > 0 &&
                        form.class_ids.length === secondaryIds.length &&
                        secondaryIds.every((id) => form.class_ids.includes(id));
                      return (
                        <>
                          {primaryIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setForm((f) => ({
                                  ...f,
                                  apply_to_all_classes: false,
                                  class_ids: primaryIds,
                                }))
                              }
                              className={`px-2 py-0.5 text-[11px] font-semibold border-l border-[#C3C6D7] dark:border-[#434654] rounded-none ${
                                isPrimarySel
                                  ? "bg-[#0A52D4] text-white"
                                  : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7]"
                              }`}
                            >
                              All Primary ({primaryIds.length})
                            </button>
                          )}
                          {secondaryIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setForm((f) => ({
                                  ...f,
                                  apply_to_all_classes: false,
                                  class_ids: secondaryIds,
                                }))
                              }
                              className={`px-2 py-0.5 text-[11px] font-semibold border-l border-[#C3C6D7] dark:border-[#434654] rounded-none ${
                                isSecondarySel
                                  ? "bg-[#0A52D4] text-white"
                                  : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7]"
                              }`}
                            >
                              All Secondary ({secondaryIds.length})
                            </button>
                          )}
                        </>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, apply_to_all_classes: false }))}
                      className={`px-2 py-0.5 text-[11px] font-semibold border-l border-[#C3C6D7] dark:border-[#434654] rounded-none ${
                        !form.apply_to_all_classes
                          ? "bg-[#0A52D4] text-white"
                          : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7]"
                      }`}
                    >
                      Specific
                    </button>
                  </div>
                </div>

                {!form.apply_to_all_classes && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto">
                    {classes.map((c) => {
                      const checked = form.class_ids.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`flex items-center gap-2 border px-2.5 py-1.5 cursor-pointer transition-colors ${
                            checked
                              ? "border-[#0A52D4] bg-[#DBE1FF]/40 dark:bg-[#334477]/50"
                              : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleClass(c.id)}
                            className="w-4 h-4 accent-[#0A52D4] rounded-none shrink-0"
                          />
                          <span
                            style={FONT_MONO}
                            className="text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                          >
                            {c.name}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Status & Due Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1 min-w-0">
                  <label htmlFor="new-fee-status" className={LABEL_CLS}>
                    STATUS
                  </label>
                  <select
                    id="new-fee-status"
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                    className={INPUT_CLS}
                  >
                    <option value="Published">Published (Visible to parents)</option>
                    <option value="Draft">Draft (Admin only)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <label htmlFor="new-fee-due-date" className={LABEL_CLS}>
                    DUE DATE (OPTIONAL)
                  </label>
                  <input
                    id="new-fee-due-date"
                    type="date"
                    value={form.due_date}
                    onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))}
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              {/* Optional Targeting Controls (Gender, Religion, Department) */}
              <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-2">
                <button
                  type="button"
                  onClick={() => setShowTargeting((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF]"
                >
                  <Icon name={showTargeting ? "expand_less" : "tune"} style={{ fontSize: "16px" }} />
                  <span>
                    {showTargeting
                      ? "Hide student targeting & description"
                      : "Optional: Gender, religion, department targeting & note"}
                  </span>
                </button>

                {showTargeting && (
                  <div className="mt-2.5 flex flex-col gap-2.5">
                    <FeeTargetingControls
                      form={form}
                      setForm={(partial) => setForm((f) => ({ ...f, ...partial }))}
                    />
                    <div className="flex flex-col gap-1">
                      <label htmlFor="new-fee-desc" className={LABEL_CLS}>
                        DESCRIPTION (OPTIONAL)
                      </label>
                      <input
                        id="new-fee-desc"
                        type="text"
                        placeholder="e.g. Mandatory termly fee"
                        value={form.description}
                        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditFee(null);
                  }}
                  className="px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] text-[14px] font-semibold rounded-none hover:bg-[#EDEDF8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="px-3 py-2 bg-[#0A52D4] text-white text-[14px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                >
                  {saveMutation.isPending ? "Saving…" : editFee ? "Update fee" : "Save fee"}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Section 2: Summary Overview (2-column KPIs) */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1">
              <span className={LABEL_CLS}>CONFIGURED FEES</span>
              <span
                style={FONT_MONO}
                className="text-[14px] leading-[18px] font-semibold text-[#191B23] dark:text-[#E1E2ED] tabular-nums"
              >
                {scopedFees.length} {scopedFees.length === 1 ? "item" : "items"}
              </span>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                {publishedCount} published · {draftCount} draft
              </span>
            </div>

            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1">
              <span className={LABEL_CLS}>{baseTuitionKpi.label}</span>
              <span
                style={FONT_MONO}
                className="text-[14px] leading-[18px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] tabular-nums"
              >
                {baseTuitionKpi.value}
              </span>
              <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                {baseTuitionKpi.sub}
              </span>
            </div>
          </div>
        </section>

        {/* Section 2B: School Bank Account Details (Shown to Parents) */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={LABEL_CLS}>SCHOOL BANK ACCOUNT (PARENT TRANSFERS)</span>
                {effectiveBank && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]">
                    Saved · Visible to parents
                  </span>
                )}
              </div>
              {!effectiveBank && !showBankForm && (
                <p className="text-[12.5px] text-[#434654] dark:text-[#C3C6D7] mt-1">
                  Add your school bank account so parents can copy it when paying fees and declaring transfers.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowBankForm((v) => !v)}
              className="px-3 py-1.5 border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] text-[12px] font-semibold text-[#0A52D4] dark:text-[#B4C5FF] hover:bg-[#0A52D4] hover:text-white transition-colors rounded-none shrink-0"
            >
              {showBankForm
                ? "Close"
                : effectiveBank
                  ? "Change Bank Details"
                  : "Add Bank Details"}
            </button>
          </div>

          {/* Saved Bank Details Display Card */}
          {effectiveBank && !showBankForm && (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="min-w-0">
                <span className="block text-[10px] uppercase tracking-wider font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Bank Name
                </span>
                <span className="text-[13.5px] font-bold text-[#191B23] dark:text-[#E1E2ED] block mt-0.5 truncate">
                  {effectiveBank.bank_name}
                </span>
              </div>
              <div className="min-w-0">
                <span className="block text-[10px] uppercase tracking-wider font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Account Number
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span style={FONT_MONO} className="text-[14px] font-bold text-[#0A52D4] dark:text-[#B4C5FF]">
                    {effectiveBank.bank_account_number}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(effectiveBank.bank_account_number);
                      toast.success("Account number copied");
                    }}
                    title="Copy account number"
                    className="text-[11px] font-semibold text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4]"
                  >
                    <Icon name="content_copy" style={{ fontSize: "14px" }} />
                  </button>
                </div>
              </div>
              <div className="min-w-0">
                <span className="block text-[10px] uppercase tracking-wider font-semibold text-[#434654] dark:text-[#C3C6D7]">
                  Account Name
                </span>
                <span className="text-[13px] font-semibold text-[#191B23] dark:text-[#E1E2ED] block mt-0.5 truncate">
                  {effectiveBank.bank_account_name || school?.name || "—"}
                </span>
              </div>
              {effectiveBank.bank_payment_note && (
                <div className="sm:col-span-3 pt-2 border-t border-[#C3C6D7]/70 dark:border-[#434654] text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                  <strong className="text-[#191B23] dark:text-[#E1E2ED]">Note:</strong>{" "}
                  {effectiveBank.bank_payment_note}
                </div>
              )}
            </div>
          )}

          {showBankForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!bankForm.bank_name.trim() || !bankForm.bank_account_number.trim()) {
                  toast.error("Enter both bank name and account number");
                  return;
                }
                saveBankMutation.mutate(bankForm);
              }}
              className="border-t border-[#C3C6D7] dark:border-[#434654] pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              <div className="flex flex-col gap-1">
                <label className={LABEL_CLS}>BANK NAME *</label>
                <input
                  type="text"
                  placeholder="e.g. GTBank / Access Bank / Zenith Bank"
                  value={bankForm.bank_name}
                  onChange={(e) => setBankForm((b) => ({ ...b, bank_name: e.target.value }))}
                  className={INPUT_CLS}
                  required
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className={LABEL_CLS}>ACCOUNT NUMBER *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="e.g. 0123456789"
                  value={bankForm.bank_account_number}
                  onChange={(e) =>
                    setBankForm((b) => ({ ...b, bank_account_number: e.target.value }))
                  }
                  className={INPUT_CLS}
                  required
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className={LABEL_CLS}>ACCOUNT NAME</label>
                <input
                  type="text"
                  placeholder={school?.name || "School account name"}
                  value={bankForm.bank_account_name}
                  onChange={(e) =>
                    setBankForm((b) => ({ ...b, bank_account_name: e.target.value }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className={LABEL_CLS}>PAYMENT NOTE (OPTIONAL)</label>
                <input
                  type="text"
                  placeholder="e.g. Use student full name as transfer narration"
                  value={bankForm.bank_payment_note}
                  onChange={(e) =>
                    setBankForm((b) => ({ ...b, bank_payment_note: e.target.value }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowBankForm(false)}
                  className="px-3.5 py-2 border border-[#C3C6D7] dark:border-[#434654] text-[12.5px] font-semibold rounded-none"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveBankMutation.isPending}
                  className="px-4 py-2 bg-[#0A52D4] text-white text-[12.5px] font-semibold rounded-none hover:bg-[#0844B3] disabled:opacity-60"
                >
                  {saveBankMutation.isPending ? "Saving…" : "Save Bank Details"}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Section 3: Configured Fee Structure List */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-5 py-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className={LABEL_CLS}>FEE BREAKDOWN</span>
              {draftCount > 0 && (
                <button
                  type="button"
                  disabled={bulkPublishing}
                  onClick={handlePublishAllDrafts}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0A52D4] text-white text-[11px] font-semibold rounded-none hover:bg-[#003CA4] disabled:opacity-60"
                >
                  <Icon name="publish" style={{ fontSize: "13px" }} />
                  {bulkPublishing ? "Publishing…" : `Publish all drafts (${draftCount})`}
                </button>
              )}
            </div>
            <div className="flex items-center border border-[#C3C6D7] dark:border-[#434654]">
              {[
                { key: "all", label: "All" },
                { key: "Published", label: "Published" },
                { key: "Draft", label: "Draft" },
              ].map((tab, idx) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-2.5 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none transition-colors duration-100 ${
                      idx > 0 ? "border-l border-[#C3C6D7] dark:border-[#434654]" : ""
                    } ${
                      active
                        ? "bg-[#0A52D4] text-white"
                        : "bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search & Class Filter */}
          {scopedFees.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search fee name or class…"
                  className={SELECT_LOW_CLS}
                />
              </div>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className={SELECT_LOW_CLS}
              >
                <option value="all">All classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isLoading ? (
            <div className="py-10 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
              Loading fee structure…
            </div>
          ) : filteredFees.length === 0 ? (
            <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-8 text-center flex flex-col items-center gap-2">
              <Icon
                name="payments"
                className="text-[#434654] dark:text-[#C3C6D7]"
                style={{ fontSize: "28px" }}
              />
              <p style={FONT_HEADLINE} className="text-[16px] font-semibold">
                No fees found
              </p>
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] max-w-xs">
                {scopedFees.length > 0
                  ? "No fees match this status filter. Switch to All to see configured fees."
                  : "Set your first fee item for this session and term, assign classes, and publish when ready."}
              </p>
              {scopedFees.length === 0 && (
                <button
                  type="button"
                  onClick={openCreate}
                  className="mt-1 px-3.5 py-2 bg-[#0A52D4] text-white text-[13px] font-semibold rounded-none hover:bg-[#003CA4]"
                >
                  Set new fee item
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              {filteredFees.map((fee) => {
                const mappedClasses = getMappedClasses(fee.id);
                const yrName = yearById.get(fee.academic_year_id)?.name;
                const isPublished = Boolean(fee.is_published);
                const isBusy =
                  publishMutation.isPending && publishMutation.variables?.id === fee.id;

                return (
                  <div
                    key={fee.id}
                    className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-3.5 flex flex-col justify-between gap-2.5 rounded-none"
                  >
                    <div className="flex flex-col gap-2">
                      {/* Top row: Name + Amount + Status Badge */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            style={FONT_HEADLINE}
                            className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                          >
                            {fee.name}
                          </p>
                          <p
                            style={FONT_MONO}
                            className={`text-[14px] leading-[18px] font-semibold mt-0.5 tabular-nums ${
                              isPublished
                                ? "text-[#0A52D4] dark:text-[#B4C5FF]"
                                : "text-[#191B23] dark:text-[#E1E2ED]"
                            }`}
                          >
                            ₦{Number(fee.amount || 0).toLocaleString("en-NG")}
                          </p>
                        </div>

                        <span
                          className={`px-2 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none shrink-0 ${
                            isPublished
                              ? "bg-[#DCFCE7] text-[#14532D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]"
                              : "bg-[#FEF3C7] text-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]"
                          }`}
                        >
                          {isPublished ? "Published" : "Draft"}
                        </span>
                      </div>

                      {/* Class chips + Targeting + Session/Term */}
                      <div className="flex items-center flex-wrap gap-1">
                        {fee.apply_to_all_classes !== false ? (
                          <span
                            style={FONT_MONO}
                            className="px-1.5 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[11px] leading-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                          >
                            All classes
                          </span>
                        ) : mappedClasses.length > 0 ? (
                          mappedClasses.map((clsName) => (
                            <span
                              key={clsName}
                              style={FONT_MONO}
                              className="px-1.5 py-0.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[11px] leading-[14px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                            >
                              {clsName}
                            </span>
                          ))
                        ) : (
                          <span className="px-1.5 py-0.5 border border-[#BA1A1A]/40 bg-[#FFDAD6]/40 text-[11px] font-semibold text-[#93000A]">
                            No classes
                          </span>
                        )}

                        {fee.gender_filter_value && fee.gender_filter_value !== "all" && (
                          <span className="px-1.5 py-0.5 border border-[#0A52D4]/30 bg-[#DBE1FF]/40 text-[11px] font-semibold capitalize text-[#1B2E5F] dark:text-[#DBE1FF]">
                            {fee.gender_filter_mode === "exclude" ? "No " : ""}
                            {fee.gender_filter_value}
                          </span>
                        )}
                        {fee.religion_filter_value && fee.religion_filter_value !== "all" && (
                          <span className="px-1.5 py-0.5 border border-[#0A52D4]/30 bg-[#DBE1FF]/40 text-[11px] font-semibold capitalize text-[#1B2E5F] dark:text-[#DBE1FF]">
                            {fee.religion_filter_mode === "exclude" ? "No " : ""}
                            {fee.religion_filter_value}
                          </span>
                        )}
                        {(fee.department_filter_values || []).map((d) => (
                          <span
                            key={d}
                            className="px-1.5 py-0.5 border border-[#0A52D4]/30 bg-[#DBE1FF]/40 text-[11px] font-semibold text-[#1B2E5F] dark:text-[#DBE1FF]"
                          >
                            {departmentLabel(d)}
                          </span>
                        ))}

                        <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] ml-0.5">
                          · {yrName ? `${yrName} · ` : ""}
                          {termShort(fee.term)}
                          {fee.due_date ? ` · Due ${fee.due_date}` : ""}
                        </span>
                      </div>

                      {fee.description && (
                        <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                          {fee.description}
                        </p>
                      )}
                    </div>

                    {/* Footer action strip */}
                    <div className="border-t border-[#C3C6D7] dark:border-[#434654] pt-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] truncate">
                          {isPublished ? "Mandatory · Termly" : "Draft · Admin only"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          title="Duplicate to other classes"
                          aria-label={`Duplicate ${fee.name}`}
                          onClick={() => setDuplicateFee(fee)}
                          className="w-7 h-7 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4] hover:border-[#0A52D4] inline-flex items-center justify-center rounded-none"
                        >
                          <Icon name="content_copy" style={{ fontSize: "14px" }} />
                        </button>

                        <button
                          type="button"
                          title="Edit fee"
                          aria-label={`Edit ${fee.name}`}
                          onClick={() => openEdit(fee)}
                          className="w-7 h-7 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4] hover:border-[#0A52D4] inline-flex items-center justify-center rounded-none"
                        >
                          <Icon name="edit" style={{ fontSize: "14px" }} />
                        </button>

                        <button
                          type="button"
                          title="Delete fee (Move to Recycle Bin)"
                          aria-label={`Delete ${fee.name}`}
                          onClick={() => setConfirmDelete(fee)}
                          className="w-7 h-7 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:text-[#BA1A1A] hover:border-[#BA1A1A]/60 inline-flex items-center justify-center rounded-none"
                        >
                          <Icon name="delete" style={{ fontSize: "14px" }} />
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            publishMutation.mutate({ id: fee.id, is_published: !isPublished })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none transition-colors duration-100 disabled:opacity-60 ${
                            isPublished
                              ? "border border-amber-500/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50"
                              : "bg-[#0A52D4] text-white hover:bg-[#003CA4]"
                          }`}
                        >
                          <Icon
                            name={isPublished ? "visibility_off" : "publish"}
                            style={{ fontSize: "13px" }}
                          />
                          {isBusy ? "Updating…" : isPublished ? "Unpublish" : "Publish"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => {
          if (!o) setConfirmDelete(null);
        }}
        title={`Delete "${confirmDelete?.name || "fee"}"?`}
        description={
          confirmDelete?.is_published
            ? "This fee is currently published. Deleting it will move the fee definition to Recycle Bin (existing student payment history in Fee Records stays intact)."
            : "This draft fee will be moved to the Recycle Bin where it can be restored later."
        }
        onConfirm={() => {
          if (confirmDelete?.id) deleteMutation.mutate(confirmDelete.id);
          setConfirmDelete(null);
        }}
        loading={deleteMutation.isPending}
      />

      <DuplicateFeeDialog
        open={!!duplicateFee}
        onOpenChange={(o) => {
          if (!o) setDuplicateFee(null);
        }}
        fee={duplicateFee}
        classes={classes}
        onConfirm={(targetClasses) =>
          duplicateMutation.mutate({ fee: duplicateFee, targetClasses })
        }
      />
    </div>
  );
}
