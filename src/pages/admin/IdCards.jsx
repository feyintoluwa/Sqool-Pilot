import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import PageFeatureLocked from "@/components/subscription/PageFeatureLocked";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { useR2Url } from "@/lib/r2Client";
import { downloadIdCardsPdf, buildVerifyUrl } from "@/lib/idCardPdf";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";
import SchoolLogoMark from "@/components/shared/SchoolLogoMark";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 py-2 text-[13.5px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

const toArray = (r) => (Array.isArray(r) ? r : r?.items || []);

function PersonAvatar({ photoKey, name, size = "w-9 h-9" }) {
  const url = useR2Url(photoKey);
  const initials = String(name || "SP")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <div className={`${size} bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] flex items-center justify-center shrink-0 overflow-hidden font-bold text-[12px]`}>
      {url ? <img src={url} alt={name} className="w-full h-full object-cover" /> : initials}
    </div>
  );
}

function LiveIdCardPreview({ person, school, sessionName }) {
  const photoUrl = useR2Url(person?.photo_url);
  const [qrDataUrl, setQrDataUrl] = useState("");

  useEffect(() => {
    if (!person?.id) {
      setQrDataUrl("");
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "https://sqoolpilot.com";
    const verifyUrl = buildVerifyUrl(person.type, person.id, origin);
    QRCode.toDataURL(verifyUrl, {
      width: 180,
      margin: 1,
      color: { dark: "#191B23", light: "#FFFFFF" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [person?.id, person?.type]);

  if (!person) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Front Preview */}
      <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white text-[#191B23] flex flex-col justify-between min-h-[205px]">
        <div className="bg-[#0A52D4] text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <SchoolLogoMark
              schoolId={school?.id}
              logoUrl={school?.logo_url}
              schoolName={school?.name}
              sizeClass="w-8 h-8"
            />
            <div className="min-w-0">
              <p style={FONT_HEADLINE} className="text-[12px] font-bold uppercase truncate leading-tight">
                {school?.name || "School"}
              </p>
              <p style={FONT_MONO} className="text-[9.5px] uppercase tracking-[0.08em] text-white/85">
                {person.type === "staff" ? "STAFF IDENTITY CARD" : "STUDENT IDENTITY CARD"}
              </p>
            </div>
          </div>
          {sessionName && (
            <span style={FONT_MONO} className="text-[9.5px] text-white/85 shrink-0">
              {sessionName}
            </span>
          )}
        </div>

        <div className="p-3.5 flex items-start gap-3.5 flex-1">
          <div className="w-16 h-20 bg-[#EEF3FF] border border-[#C3C6D7] flex items-center justify-center shrink-0 overflow-hidden">
            {photoUrl ? (
              <img src={photoUrl} alt={person.full_name} className="w-full h-full object-cover" />
            ) : (
              <span className="text-[16px] font-bold text-[#0A52D4]">
                {String(person.full_name || "SP")
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase())
                  .join("")}
              </span>
            )}
          </div>
          <div className="min-w-0 space-y-1.5 flex-1">
            <p style={FONT_HEADLINE} className="text-[15px] font-bold leading-tight truncate">
              {person.full_name}
            </p>
            <div>
              <span style={FONT_MONO} className="text-[9px] uppercase text-[#5B5F70] block">
                {person.type === "staff" ? "ROLE / DEPT" : "CLASS"}
              </span>
              <span className="text-[12px] font-semibold text-[#0A52D4]">{person.subtitle}</span>
            </div>
            <div>
              <span style={FONT_MONO} className="text-[9px] uppercase text-[#5B5F70] block">
                {person.type === "staff" ? "STAFF ID" : "ADMISSION NO."}
              </span>
              <span style={FONT_MONO} className="text-[12px] font-semibold">{person.identifier}</span>
            </div>
          </div>
        </div>
        <div className="h-2 bg-[#0A52D4]" />
      </div>

      {/* Back Preview */}
      <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F8FAFE] text-[#191B23] flex flex-col justify-between min-h-[205px]">
        <div className="h-2 bg-[#0A52D4]" />
        <div className="p-3.5 flex items-center gap-4 flex-1">
          <div className="flex flex-col items-center shrink-0">
            <div className="w-24 h-24 bg-white border border-[#C3C6D7] p-1 flex items-center justify-center">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="Verification QR" className="w-full h-full object-contain" />
              ) : (
                <Icon name="qr_code_2" className="h-10 w-10 text-[#0A52D4]" />
              )}
            </div>
            <span style={FONT_MONO} className="mt-1 text-[9px] font-bold text-[#0A52D4] uppercase">
              SCAN TO VERIFY
            </span>
          </div>

          <div className="min-w-0 space-y-1.5 flex-1">
            <p className="text-[11px] font-bold uppercase text-[#191B23] truncate">
              Property of {school?.name || "School"}
            </p>
            <p className="text-[10.5px] text-[#434654] leading-snug">
              Scan the QR code with any phone camera to confirm active school status. If found, please return to the school office.
            </p>
            {(school?.phone || school?.admin_phone) && (
              <p style={FONT_MONO} className="text-[10.5px] font-semibold text-[#191B23]">
                Tel: {school.phone || school.admin_phone}
              </p>
            )}
            <p style={FONT_MONO} className="text-[9.5px] text-[#737686] pt-1">
              Verified by Sqool Pilot
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminIdCards() {
  useStatusBarTint("#0A52D4");
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, canUse, loading: subLoading, userRole } = useSubscription(school?.id);
  const [upgradeFeature, setUpgradeFeature] = useState(null);
  const schoolId = school?.id;

  const [tab, setTab] = useState("student"); // "student" | "staff"
  const [classFilter, setClassFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [previewPerson, setPreviewPerson] = useState(null);
  const [generating, setGenerating] = useState(false);

  const { data: students = [], isLoading: loadingStudents } = useQuery({
    queryKey: ["students", schoolId],
    enabled: !!schoolId,
    queryFn: () => base44.entities.Student.filter({ school_id: schoolId }).then(toArray),
  });

  const { data: teachers = [], isLoading: loadingTeachers } = useQuery({
    queryKey: ["teachers", schoolId],
    enabled: !!schoolId,
    queryFn: () => base44.entities.Teacher.filter({ school_id: schoolId }).then(toArray),
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    enabled: !!schoolId,
    queryFn: () => base44.entities.Class.filter({ school_id: schoolId }).then(toArray),
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic_years", schoolId],
    enabled: !!schoolId,
    queryFn: () =>
      base44.entities.AcademicYear.filter({ school_id: schoolId })
        .then(toArray)
        .then((arr) => arr.filter((y) => !y.is_archived)),
  });

  const classMap = useMemo(() => Object.fromEntries(classes.map((c) => [c.id, c.name])), [classes]);
  const currentSession = useMemo(
    () => (academicYears.find((y) => y.is_current) || academicYears[0])?.name || "",
    [academicYears]
  );

  const normalizedPeople = useMemo(() => {
    if (tab === "student") {
      return students
        .filter((s) => !s.is_archived && s.status === "active")
        .map((s) => ({
          id: s.id,
          type: "student",
          full_name: s.full_name || "Student",
          identifier: s.admission_number || "—",
          subtitle: classMap[s.class_id] || "Unassigned",
          class_id: s.class_id || "",
          meta: [s.gender ? s.gender.toUpperCase() : "", s.blood_group ? `Blood: ${s.blood_group}` : ""]
            .filter(Boolean)
            .join(" · "),
          photo_url: s.photo_url || "",
        }));
    }
    return teachers
      .filter((t) => !t.is_archived && t.status !== "inactive")
      .map((t) => ({
        id: t.id,
        type: "staff",
        full_name: t.full_name || "Staff",
        identifier: t.staff_id || t.employee_id || `STF-${String(t.id).slice(-5).toUpperCase()}`,
        subtitle: t.role_title || t.subject_specialty || "Teaching Staff",
        class_id: "",
        meta: t.phone || t.email || "",
        photo_url: t.reference_photo_url || t.photo_url || "",
      }));
  }, [tab, students, teachers, classMap]);

  const filteredPeople = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedPeople.filter((p) => {
      if (tab === "student" && classFilter !== "all" && p.class_id !== classFilter) return false;
      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.identifier.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
      );
    });
  }, [normalizedPeople, tab, classFilter, search]);

  useEffect(() => {
    setSelectedIds(new Set());
    setPreviewPerson(filteredPeople[0] || null);
  }, [tab, classFilter]);

  useEffect(() => {
    if (!previewPerson && filteredPeople.length > 0) {
      setPreviewPerson(filteredPeople[0]);
    }
  }, [filteredPeople, previewPerson]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePrint = async (list, label) => {
    if (!list.length) {
      toast.error("Select at least one person first.");
      return;
    }
    if (list.length > 40 && !canUse("bulkIdCardsExport")) {
      setUpgradeFeature("bulkIdCardsExport");
      return;
    }
    setGenerating(true);
    try {
      const safeLabel = String(label || "ID_Cards").replace(/[^a-zA-Z0-9]+/g, "_");
      await downloadIdCardsPdf({
        people: list,
        school,
        sessionName: currentSession,
        appOrigin: typeof window !== "undefined" ? window.location.origin : "https://sqoolpilot.com",
        fileName: `${safeLabel}.pdf`,
      });
      toast.success(`Generated print-ready PDF for ${list.length} ID card${list.length === 1 ? "" : "s"}`);
    } catch (err) {
      toast.error(err?.message || "Could not generate ID card PDF.");
    } finally {
      setGenerating(false);
    }
  };

  if (schoolLoading || subLoading) {
    return <PageSkeleton variant="band" rows={5} label="Loading ID card studio" />;
  }

  if (!canUse("digitalIdCards")) {
    return (
      <PageFeatureLocked
        featureKey="digitalIdCards"
        subscription={subscription}
        userRole={userRole}
        title="Digital Student & Staff ID Cards + Live QR Verify"
        description="Generate print-ready CR80/A4 ID card PDF sheets for students and staff with live scannable QR verification pages."
      />
    );
  }

  const isLoading = tab === "student" ? loadingStudents : loadingTeachers;
  const selectedPeople = filteredPeople.filter((p) => selectedIds.has(p.id));

  return (
    <div
      style={FONT_BODY}
      className="min-h-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] pb-24 lg:pb-12 antialiased"
    >
      {/* Royal Blue Header Band */}
      <header className="bg-[#0A52D4] text-white border-b border-[#0844B3] pt-3 lg:pt-6 pb-5 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.12em] text-white/80">
              Identity &amp; Campus Security
            </p>
            <h1 style={FONT_HEADLINE} className="mt-1 text-[24px] sm:text-[28px] font-bold leading-tight">
              Digital ID Cards &amp; QR Passes
            </h1>
            <p className="mt-1 text-[13px] text-white/85">
              Generate print-ready CR80 double-sided ID cards with scannable QR verification codes for students and staff.
            </p>
          </div>

          <div className="inline-flex border border-white/30 bg-white/10 p-0.5 self-start sm:self-auto">
            {[
              { key: "student", label: "Students" },
              { key: "staff", label: "Teachers & Staff" },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3.5 py-1.5 text-[12.5px] font-semibold rounded-none transition-colors ${
                  tab === t.key ? "bg-white text-[#0A52D4]" : "text-white/90 hover:bg-white/10"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
        {/* Live Front + Back Preview */}
        {previewPerson && (
          <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#434654] dark:text-[#C3C6D7] font-semibold">
                  LIVE FRONT &amp; BACK PREVIEW (CR80 STANDARD)
                </span>
                <p className="text-[12.5px] text-[#434654] dark:text-[#C3C6D7]">
                  Scanning the QR code opens <span style={FONT_MONO} className="text-[#0A52D4] dark:text-[#93B4FF]">/verify-id/{previewPerson.type}/{previewPerson.id.slice(0, 8)}…</span>
                </p>
              </div>
              <button
                type="button"
                disabled={generating}
                onClick={() => handlePrint([previewPerson], `ID_${previewPerson.full_name}`)}
                className="h-9 px-3.5 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-60 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
              >
                <Icon name="download" style={{ fontSize: "16px" }} />
                <span>{generating ? "Generating…" : "Download This Card PDF"}</span>
              </button>
            </div>
            <LiveIdCardPreview person={previewPerson} school={school} sessionName={currentSession} />
          </section>
        )}

        {/* Directory & Bulk Print Controls */}
        <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]">
          <div className="p-3.5 border-b border-[#C3C6D7] dark:border-[#434654] flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === "student" ? "Search student name, admission no, or class…" : "Search staff name or role…"}
              className={INPUT_CLS}
            />
            {tab === "student" && (
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className={`${INPUT_CLS} sm:w-48`}
              >
                <option value="all">All classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="px-3.5 py-2.5 border-b border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-[12px]">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(filteredPeople.map((p) => p.id)))}
                className="font-semibold text-[#0A52D4] dark:text-[#93B4FF] hover:underline"
              >
                Select all ({filteredPeople.length})
              </button>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-[#434654] dark:text-[#C3C6D7] hover:underline"
                >
                  Clear ({selectedIds.size})
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={generating || selectedPeople.length === 0}
              onClick={() =>
                handlePrint(
                  selectedPeople,
                  tab === "student" ? `Student_ID_Cards_${selectedPeople.length}` : `Staff_ID_Cards_${selectedPeople.length}`
                )
              }
              className="h-9 px-3.5 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-50 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
            >
              <Icon name="print" style={{ fontSize: "16px" }} />
              <span>
                {generating
                  ? "Building PDF…"
                  : `Print Selected PDF (${selectedPeople.length})`}
              </span>
            </button>
          </div>

          {isLoading ? (
            <div className="p-8 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
              Loading directory…
            </div>
          ) : filteredPeople.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[#434654] dark:text-[#C3C6D7]">
              No active {tab === "student" ? "students" : "staff"} match your filter.
            </div>
          ) : (
            <div className="divide-y divide-[#C3C6D7] dark:divide-[#434654]">
              {filteredPeople.map((p) => {
                const checked = selectedIds.has(p.id);
                const isPreviewing = previewPerson?.id === p.id;
                return (
                  <div
                    key={p.id}
                    className={`px-3.5 py-3 flex items-center justify-between gap-3 ${
                      isPreviewing ? "bg-[#EEF3FF]/70 dark:bg-[#0A52D4]/10" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(p.id)}
                        className="w-4 h-4 accent-[#0A52D4] shrink-0"
                        aria-label={`Select ${p.full_name}`}
                      />
                      <PersonAvatar photoKey={p.photo_url} name={p.full_name} />
                      <div className="min-w-0">
                        <p style={FONT_HEADLINE} className="text-[14px] font-bold truncate">
                          {p.full_name}
                        </p>
                        <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7] truncate">
                          <span style={FONT_MONO} className="text-[#0A52D4] dark:text-[#93B4FF]">
                            {p.identifier}
                          </span>{" "}
                          · {p.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewPerson(p);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="h-8 px-2.5 border border-[#C3C6D7] dark:border-[#434654] text-[11.5px] font-semibold hover:border-[#0A52D4] rounded-none"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        disabled={generating}
                        onClick={() => handlePrint([p], `ID_${p.full_name}`)}
                        className="h-8 px-2.5 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-50 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 rounded-none"
                      >
                        <Icon name="download" style={{ fontSize: "14px" }} />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
      <UpgradeModal
        open={!!upgradeFeature}
        onClose={() => setUpgradeFeature(null)}
        featureKey={upgradeFeature}
        currentPlan={subscription?.current_plan || "basic"}
        userRole={userRole}
      />
    </div>
  );
}
