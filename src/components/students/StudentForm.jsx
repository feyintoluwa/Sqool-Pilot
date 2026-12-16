import { useState, useEffect, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { formatNigerianPhone } from "@/lib/phone";
import EmailInput from "@/components/shared/EmailInput";
import { findSimilarStudents } from "@/lib/smartChecks";
import { upperName } from "@/lib/nameCase";
import { DEPARTMENTS, useSchoolDepartments } from "@/lib/departments";
import { isSeniorSecondaryClass } from "@/lib/subjectEnrollment";
import { fetchAdmissionNumberSuggestion } from "@/lib/admissionNumber";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import SmartConfirmDialog from "@/components/shared/SmartConfirmDialog";
import Icon from "@/components/ui/icon";
import { Loader2 } from "@/lib/icons";

const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

const LABEL_CLS =
  "text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]";
const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";
const INPUT_SURFACE_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-3 py-2 text-[14px] leading-[20px] text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";
const INPUT_MONO_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-[13px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";
const INPUT_SURFACE_MONO_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] px-3 py-2 text-[13px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] placeholder:text-[#737686] focus:border-[#0A52D4] focus:outline-none rounded-none";

export default function StudentForm({
  classes = [],
  onSubmit,
  onCancel,
  isPending,
  initial = {},
  submitLabel,
  existingAdmissionNumbers = [],
  existingStudents = [],
  enrolledConfirmation = null,
  variant = "dialog", // "page" | "dialog"
}) {
  const { school } = useSchoolContext();
  const { departments: schoolDepartments } = useSchoolDepartments(school?.id);
  const availableDepartments = schoolDepartments?.length ? schoolDepartments : DEPARTMENTS;
  const existingParts = (initial.full_name || "").trim().split(/\s+/);

  const [form, setForm] = useState({
    full_name: "",
    first_name: existingParts[0] || "",
    surname: existingParts.slice(1).join(" ") || "",
    admission_number: "",
    admission_date: "",
    date_of_birth: "",
    gender: "male",
    address: "",
    blood_group: "",
    medical_notes: "",
    special_needs: false,
    student_id: "",
    class_id: "",
    previous_school: "",
    parent_name: "",
    parent_email: "",
    parent_phone: "",
    guardian2_name: "",
    guardian2_email: "",
    guardian2_phone: "",
    religion: "",
    department: "",
    ...initial,
  });

  const isEditMode = Boolean(initial?.id);
  const [admSuggestion, setAdmSuggestion] = useState(null);
  const [autoSuggestedValue, setAutoSuggestedValue] = useState("");
  const userTouchedAdmRef = useRef(false);

  useEffect(() => {
    if (isEditMode || !school?.id) return;
    let cancelled = false;
    fetchAdmissionNumberSuggestion(school.id)
      .then((res) => {
        if (cancelled || !res) return;
        setAdmSuggestion(res);
        if (res.has_clear_pattern && res.suggested && !userTouchedAdmRef.current) {
          setForm((prev) => {
            if ((prev.admission_number || "").trim()) return prev;
            return { ...prev, admission_number: res.suggested };
          });
          setAutoSuggestedValue(res.suggested);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isEditMode, school?.id]);

  const set = (field, val) => {
    if (field === "admission_number") {
      userTouchedAdmRef.current = true;
    }
    setForm((f) => ({ ...f, [field]: val }));
  };

  const applySuggestedPrefix = (nextValue) => {
    userTouchedAdmRef.current = true;
    setForm((f) => ({ ...f, admission_number: nextValue }));
    setAutoSuggestedValue(nextValue);
  };

  const trimmedAdm = (form.admission_number || "").trim();
  const isDuplicateAdm =
    !!trimmedAdm &&
    existingAdmissionNumbers.some(
      (a) => String(a || "").trim().toLowerCase() === trimmedAdm.toLowerCase()
    );

  const [reviewMatches, setReviewMatches] = useState(null);
  const [pendingData, setPendingData] = useState(null);

  const getClassName = (classId) => classes.find((c) => c.id === classId)?.name || "Unassigned";
  const selectedCls = classes.find((c) => c.id === form.class_id) || null;
  const showDepartmentField = Boolean(!selectedCls || isSeniorSecondaryClass(selectedCls));

  const handleSubmit = (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!form.first_name.trim() || !form.surname.trim() || isDuplicateAdm || isPending) return;
    const fullName = upperName(`${form.first_name} ${form.surname}`.trim());
    const cleanedDept = selectedCls && !isSeniorSecondaryClass(selectedCls) ? "" : form.department || "";
    const matches = findSimilarStudents(form, existingStudents, initial?.id);
    const { first_name: _firstName, surname: _surname, ...recordFields } = form;
    const isUsingAutoSuggestion = Boolean(
      !isEditMode &&
        trimmedAdm &&
        autoSuggestedValue &&
        trimmedAdm.toLowerCase() === autoSuggestedValue.toLowerCase()
    );
    const data = {
      ...recordFields,
      full_name: fullName,
      department: cleanedDept,
      ...(!isEditMode ? { _adm_auto_suggested: isUsingAutoSuggestion } : {}),
    };
    if (matches.length > 0) {
      setPendingData(data);
      setReviewMatches(matches);
    } else {
      onSubmit(data);
    }
  };

  const handleConfirmContinue = () => {
    if (pendingData) onSubmit(pendingData);
    setReviewMatches(null);
    setPendingData(null);
  };

  const handleConfirmBack = () => {
    setReviewMatches(null);
    setPendingData(null);
  };

  const sectionCls =
    variant === "page"
      ? "bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3"
      : "bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 flex flex-col gap-3";

  return (
    <form
      onSubmit={handleSubmit}
      className={variant === "page" ? "flex-1 flex flex-col gap-3" : "flex flex-col gap-3 py-1"}
      style={FONT_BODY}
    >
      {/* Section 1: Personal Details */}
      <section className={variant === "page" ? sectionCls.replace("border-t ", "") : sectionCls}>
        <div className="flex flex-col gap-0.5">
          <span className={LABEL_CLS}>PERSONAL DETAILS</span>
          <h2
            style={FONT_HEADLINE}
            className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
          >
            Student identity
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="student-first-name" className={LABEL_CLS}>
              FIRST NAME *
            </label>
            <input
              id="student-first-name"
              type="text"
              required
              value={form.first_name}
              onChange={(e) => set("first_name", upperName(e.target.value))}
              placeholder="e.g. CHUKWU"
              className={INPUT_CLS}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="student-surname" className={LABEL_CLS}>
              SURNAME *
            </label>
            <input
              id="student-surname"
              type="text"
              required
              value={form.surname}
              onChange={(e) => set("surname", upperName(e.target.value))}
              placeholder="e.g. EZE"
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="student-dob" className={LABEL_CLS}>
              DATE OF BIRTH
            </label>
            <input
              id="student-dob"
              type="date"
              value={form.date_of_birth}
              onChange={(e) => set("date_of_birth", e.target.value)}
              style={FONT_MONO}
              className={INPUT_MONO_CLS}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="student-gender" className={LABEL_CLS}>
              GENDER
            </label>
            <select
              id="student-gender"
              value={form.gender}
              onChange={(e) => set("gender", e.target.value)}
              className={INPUT_CLS}
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="student-religion" className={LABEL_CLS}>
              RELIGION
            </label>
            <select
              id="student-religion"
              value={form.religion}
              onChange={(e) => set("religion", e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">Select</option>
              <option value="christian">Christianity</option>
              <option value="muslim">Islam</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="student-blood-group" className={LABEL_CLS}>
              BLOOD GROUP
            </label>
            <select
              id="student-blood-group"
              value={form.blood_group}
              onChange={(e) => set("blood_group", e.target.value)}
              style={FONT_MONO}
              className={INPUT_MONO_CLS}
            >
              <option value="">Select</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="student-address" className={LABEL_CLS}>
            HOME ADDRESS
          </label>
          <textarea
            id="student-address"
            rows={2}
            value={form.address}
            onChange={(e) => set("address", e.target.value)}
            placeholder="Street address, area, city"
            className={`${INPUT_CLS} resize-none`}
          />
        </div>
      </section>

      {/* Section 2: Academic & Admission */}
      <section className={sectionCls}>
        <div className="flex flex-col gap-0.5">
          <span className={LABEL_CLS}>ACADEMIC PLACEMENT</span>
          <h2
            style={FONT_HEADLINE}
            className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
          >
            Department &amp; admission
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="admission-number" className={LABEL_CLS}>
              ADMISSION NUMBER
            </label>
            <input
              id="admission-number"
              type="text"
              value={form.admission_number}
              onChange={(e) => set("admission_number", e.target.value)}
              placeholder={admSuggestion?.prefixes?.[0]?.next || "ADM-2026-001"}
              style={FONT_MONO}
              className={`${INPUT_MONO_CLS} ${isDuplicateAdm ? "border-[#BA1A1A] focus:border-[#BA1A1A]" : ""}`}
            />
            {isDuplicateAdm ? (
              <span className="text-[11px] font-semibold text-[#BA1A1A]">
                This admission number is already in use.
              </span>
            ) : !isEditMode && admSuggestion?.has_clear_pattern && admSuggestion?.suggested ? (
              <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                Suggested next for{" "}
                <span style={FONT_MONO} className="font-semibold text-[#0A52D4] dark:text-[#B4C5FF]">
                  {admSuggestion.suggested_prefix}
                </span>{" "}
                (editable)
              </span>
            ) : !isEditMode && admSuggestion?.prefixes?.length > 0 ? (
              <span className="text-[11px] text-[#434654] dark:text-[#C3C6D7]">
                Choose a prefix below or enter one manually
              </span>
            ) : null}
            {!isEditMode && admSuggestion?.prefixes?.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {admSuggestion.prefixes.slice(0, 4).map((p) => {
                  const selected = trimmedAdm.toLowerCase() === p.next.toLowerCase();
                  return (
                    <button
                      key={p.prefix}
                      type="button"
                      onClick={() => applySuggestedPrefix(p.next)}
                      style={FONT_MONO}
                      className={`px-2 py-0.5 text-[11px] font-semibold border rounded-none transition-colors duration-100 ${
                        selected
                          ? "border-[#0A52D4] bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]"
                          : "border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:border-[#0A52D4] hover:text-[#0A52D4]"
                      }`}
                      title={`Use next available for ${p.prefix} (${p.count} existing)`}
                    >
                      {p.next}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="lin-student-id" className={LABEL_CLS}>
              LIN / STUDENT ID
            </label>
            <input
              id="lin-student-id"
              type="text"
              value={form.student_id}
              onChange={(e) => set("student_id", e.target.value)}
              placeholder="Optional LIN"
              style={FONT_MONO}
              className={INPUT_MONO_CLS}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="academic-department" className={LABEL_CLS}>
              ACADEMIC DEPARTMENT
            </label>
            {showDepartmentField ? (
              <select
                id="academic-department"
                value={form.department || ""}
                onChange={(e) => set("department", e.target.value)}
                className={INPUT_CLS}
              >
                <option value="">Unassigned (Senior Sec.)</option>
                {availableDepartments.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            ) : (
              <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#EDEDF8] dark:bg-[#191B23] px-3 py-2 text-[12px] leading-[20px] text-[#434654] dark:text-[#C3C6D7] truncate">
                Not required ({selectedCls?.name})
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="student-class" className={LABEL_CLS}>
              CLASS *
            </label>
            <select
              id="student-class"
              value={form.class_id}
              onChange={(e) => set("class_id", e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">Select class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="admission-date" className={LABEL_CLS}>
              ADMISSION DATE
            </label>
            <input
              id="admission-date"
              type="date"
              value={form.admission_date}
              onChange={(e) => set("admission_date", e.target.value)}
              style={FONT_MONO}
              className={INPUT_MONO_CLS}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="previous-school" className={LABEL_CLS}>
              PREVIOUS SCHOOL
            </label>
            <input
              id="previous-school"
              type="text"
              value={form.previous_school}
              onChange={(e) => set("previous_school", upperName(e.target.value))}
              placeholder="Previous school name"
              className={INPUT_CLS}
            />
          </div>
        </div>
      </section>

      {/* Section 3: Health & Safety */}
      <section className={sectionCls}>
        <div className="flex flex-col gap-0.5">
          <span className={LABEL_CLS}>HEALTH &amp; SAFETY</span>
          <h2
            style={FONT_HEADLINE}
            className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
          >
            Medical notes
          </h2>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="medical-notes" className={LABEL_CLS}>
            MEDICAL NOTES
          </label>
          <textarea
            id="medical-notes"
            rows={3}
            value={form.medical_notes}
            onChange={(e) => set("medical_notes", e.target.value)}
            placeholder="Allergies, asthma inhaler, dietary restrictions, or chronic conditions..."
            className={`${INPUT_CLS} resize-none`}
          />
        </div>
      </section>

      {/* Section 4: Family Contacts (Guardian 1 & Guardian 2) */}
      <section className={`${sectionCls} gap-4`}>
        <div className="flex flex-col gap-0.5">
          <span className={LABEL_CLS}>FAMILY CONTACTS</span>
          <h2
            style={FONT_HEADLINE}
            className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
          >
            Parent / guardian details
          </h2>
        </div>

        {/* Guardian 1 (Primary) */}
        <div className="p-3 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] flex flex-col gap-3 rounded-none">
          <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#0A52D4] dark:text-[#B4C5FF]">
            GUARDIAN 1 (PRIMARY)
          </span>

          <div className="flex flex-col gap-1">
            <label htmlFor="guardian-1-name" className={LABEL_CLS}>
              PARENT / GUARDIAN NAME
            </label>
            <input
              id="guardian-1-name"
              type="text"
              value={form.parent_name}
              onChange={(e) => set("parent_name", upperName(e.target.value))}
              placeholder="e.g. ADAEZE EZE"
              className={INPUT_SURFACE_CLS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="guardian-1-email" className={LABEL_CLS}>
              EMAIL ADDRESS
            </label>
            <EmailInput
              id="guardian-1-email"
              value={form.parent_email}
              onChange={(v) => set("parent_email", v)}
              placeholder="parent@email.com"
              className={INPUT_SURFACE_CLS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="guardian-1-phone" className={LABEL_CLS}>
              PHONE NUMBER
            </label>
            <input
              id="guardian-1-phone"
              type="tel"
              inputMode="tel"
              value={form.parent_phone}
              onChange={(e) => set("parent_phone", formatNigerianPhone(e.target.value))}
              placeholder="+2348012345678"
              style={FONT_MONO}
              className={INPUT_SURFACE_MONO_CLS}
            />
          </div>
        </div>

        {/* Guardian 2 (Optional) */}
        <div className="p-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] flex flex-col gap-3 rounded-none">
          <span className={LABEL_CLS}>GUARDIAN 2 (OPTIONAL)</span>

          <div className="flex flex-col gap-1">
            <label htmlFor="guardian-2-name" className={LABEL_CLS}>
              PARENT / GUARDIAN NAME
            </label>
            <input
              id="guardian-2-name"
              type="text"
              value={form.guardian2_name}
              onChange={(e) => set("guardian2_name", upperName(e.target.value))}
              placeholder="e.g. CHIDI EZE"
              className={INPUT_CLS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="guardian-2-email" className={LABEL_CLS}>
              EMAIL ADDRESS
            </label>
            <EmailInput
              id="guardian-2-email"
              value={form.guardian2_email}
              onChange={(v) => set("guardian2_email", v)}
              placeholder="guardian@email.com"
              className={INPUT_CLS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="guardian-2-phone" className={LABEL_CLS}>
              PHONE NUMBER
            </label>
            <input
              id="guardian-2-phone"
              type="tel"
              inputMode="tel"
              value={form.guardian2_phone}
              onChange={(e) => set("guardian2_phone", formatNigerianPhone(e.target.value))}
              placeholder="+2348098765432"
              style={FONT_MONO}
              className={INPUT_MONO_CLS}
            />
          </div>
        </div>

        {/* Optional inline confirmation banner */}
        {enrolledConfirmation && (
          <div className="border border-[#0A52D4] bg-[#F3F3FE] dark:bg-[#191B23] p-3 flex flex-col gap-1 rounded-none">
            <div className="flex items-center gap-2">
              <Icon name="check_circle" className="text-[#0A52D4] shrink-0" style={{ fontSize: "20px" }} />
              <span
                style={FONT_HEADLINE}
                className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
              >
                Student enrolled
              </span>
            </div>
            <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
              <span className="font-semibold text-[#191B23] dark:text-white">
                {enrolledConfirmation.full_name}
              </span>{" "}
              has been registered and added to the active directory.
            </p>
          </div>
        )}

        {/* Form Actions */}
        <div className="pt-3 border-t border-[#C3C6D7] dark:border-[#434654] grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center px-3 py-3 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!form.first_name.trim() || !form.surname.trim() || isDuplicateAdm || isPending}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-3 bg-[#0A52D4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 disabled:opacity-60"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>{submitLabel || "Enroll student"}</span>
            )}
          </button>
        </div>
      </section>

      <SmartConfirmDialog
        open={!!reviewMatches}
        title="Possible existing student found"
        description="A student with similar details may already be enrolled. Review before continuing."
        onContinue={handleConfirmContinue}
        onBack={handleConfirmBack}
        continueLabel="Continue and save"
      >
        {reviewMatches?.map(({ student, reasons }) => (
          <div key={student.id} className="border rounded-none p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-sm">{student.full_name}</p>
              <Badge variant="secondary" className="text-xs shrink-0">
                {getClassName(student.class_id)}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-1">
              {reasons.map((r) => (
                <span
                  key={r}
                  className="text-xs px-2 py-0.5 rounded-none bg-warning/10 text-warning border border-warning/20"
                >
                  {r}
                </span>
              ))}
            </div>
            {(student.admission_number || student.parent_name || student.parent_email) && (
              <div className="text-xs text-muted-foreground space-y-0.5 pt-1 border-t">
                {student.admission_number && (
                  <p>
                    Adm No: <span className="font-mono">{student.admission_number}</span>
                  </p>
                )}
                {student.parent_name && <p>Parent: {student.parent_name}</p>}
                {student.parent_email && <p>{student.parent_email}</p>}
              </div>
            )}
          </div>
        ))}
      </SmartConfirmDialog>
    </form>
  );
}
