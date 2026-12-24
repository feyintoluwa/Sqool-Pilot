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
import { fetchAllEntities } from "@/lib/feeUtils";
import {
  downloadIdCardsPdf,
  buildVerifyUrl,
  getCardFieldRows,
  getSchoolInitials,
} from "@/lib/idCardPdf";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import Icon from "@/components/ui/icon";
import PageSkeleton from "@/components/shared/PageSkeleton";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };
const FONT_SERIF = { fontFamily: 'Georgia, "Times New Roman", serif' };

const INPUT_CLS =
  "w-full min-w-0 max-w-full min-h-[40px] border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 py-2 text-[13.5px] text-[#191B23] dark:text-[#E1E2ED] focus:border-[#0A52D4] focus:outline-none rounded-none";

function capitalize(str) {
  const s = String(str || "").trim();
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function buildSunburstPoints(cx, cy, outerR, innerR, points = 20) {
  const pts = [];
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return pts.join(" ");
}

const CREST_POINTS = buildSunburstPoints(50, 50, 48, 32, 20);
const WATERMARK_POINTS = buildSunburstPoints(100, 100, 96, 61, 20);

function PersonAvatar({ photoKey, name, size = "w-9 h-9" }) {
  const url = useR2Url(photoKey);
  const initials = getSchoolInitials(name);
  return (
    <div
      className={`${size} bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] flex items-center justify-center shrink-0 overflow-hidden font-bold text-[12px]`}
    >
      {url ? <img src={url} alt={name} className="w-full h-full object-cover object-top" /> : initials}
    </div>
  );
}

function LiveIdCardPreview({ person, school, sessionName, surnameFirst }) {
  const photoUrl = useR2Url(person?.photo_url);
  const logoUrl = useR2Url(school?.logo_url);
  const sigUrl = useR2Url(school?.principal_signature_url);
  const [qrDataUrl, setQrDataUrl] = useState("");

  useEffect(() => {
    if (!person?.id) {
      setQrDataUrl("");
      return;
    }
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://sqoolpilot.com";
    const verifyUrl = buildVerifyUrl(person.type, person.id, origin);
    QRCode.toDataURL(verifyUrl, {
      width: 220,
      margin: 1,
      color: { dark: "#11131B", light: "#FFFFFF" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [person?.id, person?.type]);

  if (!person) return null;

  const schoolName = String(school?.name || "Sqool Pilot School").trim();
  const schoolAddr = String(school?.address || "").trim();
  const schoolPhone = String(school?.phone || school?.admin_phone || "").trim();
  const initials = getSchoolInitials(schoolName);
  const rows = getCardFieldRows(person, surnameFirst);
  const microText = `${schoolName.toUpperCase()}  ·  SQOOL PILOT  ·  `;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* ── FRONT CR80 CARD ─────────────────────────────────────────────── */}
      <div className="relative aspect-[85.6/54] w-full rounded-[14px] overflow-hidden border border-[#B5C3DC] bg-white text-[#11131B] shadow-sm select-none">
        {/* Background guilloché & diagonal Sqool Pilot Ice-Blue security zone */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox="0 0 1012 638"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="sp-sec-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E4EEFF" />
              <stop offset="55%" stopColor="#D3E2FF" />
              <stop offset="100%" stopColor="#C5D9FF" />
            </linearGradient>
            <linearGradient id="sp-hdr-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#073A9E" />
              <stop offset="50%" stopColor="#0A52D4" />
              <stop offset="100%" stopColor="#063693" />
            </linearGradient>
            <clipPath id="sp-arch-clip">
              <path d="M0,0 L1012,0 L1012,198 Q506,114 0,198 Z" />
            </clipPath>
            <clipPath id="sp-sec-clip">
              <polygon points="270,110 1012,110 1012,560 655,560" />
            </clipPath>
          </defs>

          {/* Left subtle concentric arcs */}
          {Array.from({ length: 24 }).map((_, i) => (
            <circle
              key={i}
              cx="85"
              cy="580"
              r={100 + i * 24}
              fill="none"
              stroke="rgba(10,82,212,0.065)"
              strokeWidth="1.5"
            />
          ))}

          {/* Diagonal Ice-Blue security panel */}
          <polygon points="270,110 1012,110 1012,560 655,560" fill="url(#sp-sec-grad)" />
          <g clipPath="url(#sp-sec-clip)">
            {Array.from({ length: 42 }).map((_, i) => {
              const x = -220 + i * 32;
              return (
                <path
                  key={i}
                  d={`M${x},100 C${x + 120},260 ${x + 240},400 ${x + 390},580`}
                  fill="none"
                  stroke="rgba(10,82,212,0.08)"
                  strokeWidth="1.2"
                />
              );
            })}
            <g transform="translate(640,340) rotate(-8)">
              {Array.from({ length: 14 }).map((_, i) => (
                <text
                  key={i}
                  x="-580"
                  y={-220 + i * 36}
                  fill="rgba(7,58,158,0.08)"
                  fontSize="18"
                  fontWeight="700"
                  fontFamily="Helvetica, Arial, sans-serif"
                >
                  {microText.repeat(3)}
                </text>
              ))}
            </g>
          </g>

          {/* Centered translucent sunburst watermark */}
          <g transform="translate(440,236)">
            <polygon
              points={WATERMARK_POINTS}
              fill="rgba(255,255,255,0.45)"
              stroke="rgba(10,82,212,0.14)"
              strokeWidth="2.5"
            />
            <circle
              cx="100"
              cy="100"
              r="45"
              fill="rgba(255,255,255,0.45)"
              stroke="rgba(10,82,212,0.18)"
              strokeWidth="2"
            />
            <circle
              cx="100"
              cy="100"
              r="37"
              fill="none"
              stroke="rgba(10,82,212,0.18)"
              strokeWidth="1.5"
            />
            <text
              x="100"
              y="108"
              textAnchor="middle"
              fill="rgba(7,58,158,0.22)"
              fontSize="26"
              fontWeight="700"
              fontFamily="Helvetica, Arial, sans-serif"
            >
              {initials}
            </text>
          </g>

          {/* Curved Royal Blue Arch Header */}
          <path d="M0,0 L1012,0 L1012,198 Q506,114 0,198 Z" fill="url(#sp-hdr-grad)" />
          <g clipPath="url(#sp-arch-clip)">
            {Array.from({ length: 14 }).map((_, i) => (
              <path
                key={i}
                d={`M0,${-10 + i * 18} Q253,${-28 + i * 18} 506,${8 + i * 18} T1012,${-10 + i * 18}`}
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="1.3"
              />
            ))}
          </g>
          <path
            d="M0,198 Q506,114 1012,198"
            fill="none"
            stroke="#8FB5FF"
            strokeWidth="3"
          />
        </svg>

        {/* Header Overlay Content */}
        <div className="relative z-10 flex flex-col h-full justify-between">
          {/* Top Arch Row */}
          <div className="flex items-start justify-between px-[3.5%] pt-[2.8%] gap-2 h-[27%]">
            {/* Left Sunburst Crest */}
            <div className="relative w-[15%] aspect-square shrink-0 -mt-[0.5%]">
              <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-sm" aria-hidden="true">
                <polygon
                  points={CREST_POINTS}
                  fill="#DCE8FF"
                  stroke="#073A9E"
                  strokeWidth="2.5"
                />
                <circle cx="50" cy="50" r="30" fill="#FFFFFF" stroke="#073A9E" strokeWidth="3" />
                <circle cx="50" cy="50" r="25" fill="none" stroke="#1E6BF1" strokeWidth="1.4" />
              </svg>
              <div className="absolute inset-[24%] rounded-full overflow-hidden flex items-center justify-center">
                {logoUrl ? (
                  <img src={logoUrl} alt={schoolName} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-[clamp(8px,1.5vw,15px)] font-extrabold text-[#073A9E] leading-none">
                    {initials}
                  </span>
                )}
              </div>
            </div>

            {/* Centered School Title */}
            <div className="flex-1 min-w-0 text-center px-1 pt-[0.5%]">
              <p
                style={{ ...FONT_SERIF, textShadow: "0 1px 3px rgba(4,20,62,0.65)" }}
                className="text-white font-bold leading-[1.08] text-[clamp(11px,2.1vw,19px)] line-clamp-2"
              >
                {schoolName}
              </p>
              <p className="mt-0.5 text-[clamp(6.5px,0.85vw,9.5px)] font-bold tracking-[0.14em] uppercase text-[#DCE8FF]">
                {person.type === "staff" ? "STAFF IDENTITY CARD" : "STUDENT IDENTITY CARD"}
              </p>
            </div>

            {/* Top-Right Nigerian Flag */}
            <div className="w-[12.5%] aspect-[1.9/1] shrink-0 mt-[1%] border border-white/80 shadow-sm grid grid-cols-3 overflow-hidden">
              <div className="bg-[#008751]" />
              <div className="bg-white" />
              <div className="bg-[#008751]" />
            </div>
          </div>

          {/* Middle Body: 6 Underlined Field Rows + Passport Photo */}
          <div className="flex items-center justify-between gap-[3%] px-[3.5%] pb-[1%] flex-1 min-h-0">
            <div className="flex-1 min-w-0 flex flex-col justify-center gap-[3.5%] pr-1">
              {rows.map((row) => (
                <div key={row.label} className="flex items-baseline gap-2 leading-none">
                  <span className="w-[31%] shrink-0 text-right font-semibold text-[#073A9E] text-[clamp(8px,1.05vw,12px)] whitespace-nowrap">
                    {row.label} :
                  </span>
                  <span
                    style={
                      row.label === "Adm. No" || row.label === "Staff ID" || row.label === "D.O.B"
                        ? FONT_MONO
                        : FONT_BODY
                    }
                    className="flex-1 min-w-0 border-b border-[#334155]/90 pb-[2px] font-bold text-[#11131B] text-[clamp(8.5px,1.18vw,13px)] truncate"
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Passport Portrait Photo */}
            <div className="w-[25.5%] aspect-[246/290] shrink-0 bg-white p-[3px] border border-[#9BB8F8] shadow-sm">
              <div className="w-full h-full bg-[#EEF3FF] overflow-hidden flex items-center justify-center">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={person.full_name}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="text-[clamp(14px,2.8vw,28px)] font-bold text-[#0A52D4]">
                    {getSchoolInitials(person.full_name)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Footer Bar */}
          <div className="h-[12.5%] bg-[#F7F9FF] border-t border-[#C3C6D7] flex items-center justify-between px-[3.5%] gap-2 relative">
            <p className="text-[clamp(8px,1.05vw,12px)] font-bold text-[#11131B] truncate">
              {schoolAddr ? `${schoolName}, ${schoolAddr}` : schoolName}
            </p>
            {sessionName && (
              <span
                style={FONT_MONO}
                className="text-[clamp(7.5px,0.9vw,10.5px)] font-bold text-[#0A52D4] shrink-0"
              >
                {sessionName}
              </span>
            )}
            <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#0A52D4]" />
          </div>
        </div>
      </div>

      {/* ── BACK CR80 CARD ──────────────────────────────────────────────── */}
      <div className="relative aspect-[85.6/54] w-full rounded-[14px] overflow-hidden border border-[#B5C3DC] bg-[#F8FAFE] text-[#11131B] shadow-sm select-none">
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox="0 0 1012 638"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="sp-back-hdr" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#073A9E" />
              <stop offset="50%" stopColor="#0A52D4" />
              <stop offset="100%" stopColor="#063693" />
            </linearGradient>
          </defs>
          <polygon points="390,60 1012,60 1012,566 290,566" fill="#EDF3FF" />
          <g transform="translate(610,225)">
            <polygon points={WATERMARK_POINTS} fill="rgba(10,82,212,0.045)" />
            <text
              x="100"
              y="108"
              textAnchor="middle"
              fill="rgba(7,58,158,0.1)"
              fontSize="26"
              fontWeight="700"
              fontFamily="Helvetica, Arial, sans-serif"
            >
              {initials}
            </text>
          </g>
          <path d="M0,0 L1012,0 L1012,88 Q506,58 0,88 Z" fill="url(#sp-back-hdr)" />
        </svg>

        <div className="relative z-10 flex flex-col h-full justify-between">
          {/* Top Bar */}
          <div className="h-[13%] flex items-center justify-center px-3 pt-[0.5%]">
            <span
              style={FONT_MONO}
              className="text-white font-bold text-[clamp(7px,0.9vw,10px)] tracking-[0.12em] uppercase truncate"
            >
              OFFICIAL SCHOOL IDENTITY PASS · VERIFY ONLINE
            </span>
          </div>

          {/* Center Body */}
          <div className="flex items-center gap-[5%] px-[5.5%] flex-1 min-h-0">
            {/* QR Box */}
            <div className="w-[30%] flex flex-col items-center shrink-0">
              <div className="w-full aspect-square bg-white border border-[#B5C3DC] p-[6%] flex items-center justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Verification QR"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <Icon name="qr_code_2" className="h-10 w-10 text-[#0A52D4]" />
                )}
              </div>
              <span
                style={FONT_MONO}
                className="mt-1 text-[clamp(6.5px,0.85vw,9.5px)] font-bold text-[#0A52D4] uppercase tracking-[0.06em]"
              >
                SCAN TO VERIFY
              </span>
            </div>

            {/* Right Text & Signature */}
            <div className="flex-1 min-w-0 flex flex-col justify-between h-[80%]">
              <div className="space-y-[4%]">
                <p className="text-[clamp(8.5px,1.15vw,12.5px)] font-bold uppercase text-[#073A9E] leading-tight line-clamp-2">
                  Property of {schoolName}
                </p>
                <p className="text-[clamp(7.5px,0.95vw,10.5px)] text-[#334155] leading-snug">
                  This card remains the property of the school. Scan the QR code with any phone camera to confirm active status. If found, please return to the school office.
                </p>
                {schoolPhone && (
                  <p
                    style={FONT_MONO}
                    className="text-[clamp(7.5px,0.95vw,10.5px)] font-bold text-[#11131B]"
                  >
                    Tel: {schoolPhone}
                  </p>
                )}
                {schoolAddr && (
                  <p className="text-[clamp(7px,0.88vw,9.5px)] text-[#434654] line-clamp-2">
                    {schoolAddr}
                  </p>
                )}
              </div>

              <div className="pt-1">
                {sigUrl && (
                  <img
                    src={sigUrl}
                    alt="Authorized Signature"
                    className="h-[clamp(16px,2.4vw,26px)] w-auto object-contain mb-0.5"
                  />
                )}
                <div className="w-[58%] border-t border-[#475569]" />
                <p className="text-[clamp(6.5px,0.82vw,9px)] font-bold text-[#434654] mt-0.5">
                  Authorized Signature
                </p>
              </div>
            </div>
          </div>

          {/* Footer Strip */}
          <div className="h-[11.5%] bg-[#EEF3FF] border-t border-[#C3C6D7] flex items-center justify-between px-[5.5%] relative">
            <span
              style={FONT_MONO}
              className="text-[clamp(7px,0.85vw,9.5px)] font-semibold text-[#434654]"
            >
              Verified by Sqool Pilot
            </span>
            {sessionName && (
              <span
                style={FONT_MONO}
                className="text-[clamp(7px,0.85vw,9.5px)] font-bold text-[#0A52D4]"
              >
                {sessionName}
              </span>
            )}
            <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#0A52D4]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminIdCards() {
  useStatusBarTint("#0A52D4");
  const { school, adminLevel, loading: schoolLoading } = useSchoolContext();
  const isScopedAdmin = adminLevel === "primary" || adminLevel === "secondary";
  const { subscription, canUse, loading: subLoading, userRole } = useSubscription(school?.id);
  const [upgradeFeature, setUpgradeFeature] = useState(null);
  const schoolId = school?.id;

  const [tab, setTab] = useState("student"); // "student" | "staff"
  const [classFilter, setClassFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [surnameFirst, setSurnameFirst] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [previewPerson, setPreviewPerson] = useState(null);
  const [generating, setGenerating] = useState(false);

  const { data: rawStudents = [], isLoading: loadingStudents } = useQuery({
    queryKey: ["students", schoolId],
    enabled: !!schoolId,
    queryFn: () => fetchAllEntities(base44.entities.Student, { school_id: schoolId }),
  });

  const { data: rawTeachers = [], isLoading: loadingTeachers } = useQuery({
    queryKey: ["teachers", schoolId],
    enabled: !!schoolId,
    queryFn: () => fetchAllEntities(base44.entities.Teacher, { school_id: schoolId }),
  });

  const { data: rawClasses = [] } = useQuery({
    queryKey: ["classes", schoolId],
    enabled: !!schoolId,
    queryFn: () => fetchAllEntities(base44.entities.Class, { school_id: schoolId }),
  });

  const classes = useMemo(
    () => (isScopedAdmin ? rawClasses.filter((c) => c.level === adminLevel) : rawClasses),
    [rawClasses, isScopedAdmin, adminLevel]
  );
  const allowedClassIds = useMemo(() => new Set(classes.map((c) => c.id)), [classes]);
  const students = useMemo(
    () => (isScopedAdmin ? rawStudents.filter((s) => allowedClassIds.has(s.class_id)) : rawStudents),
    [rawStudents, isScopedAdmin, allowedClassIds]
  );
  const teachers = useMemo(
    () =>
      isScopedAdmin
        ? rawTeachers.filter((t) => !t.level || t.level === "both" || t.level === adminLevel)
        : rawTeachers,
    [rawTeachers, isScopedAdmin, adminLevel]
  );

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic_years", schoolId],
    enabled: !!schoolId,
    queryFn: () =>
      fetchAllEntities(base44.entities.AcademicYear, { school_id: schoolId }).then((arr) =>
        arr.filter((y) => !y.is_archived)
      ),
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
        .map((s) => {
          const clsName = classMap[s.class_id] || "Unassigned";
          const dept = s.department ? capitalize(s.department) : "";
          return {
            id: s.id,
            type: "student",
            full_name: s.full_name || "Student",
            identifier: s.admission_number || "—",
            subtitle: clsName,
            class_label: dept ? `${clsName} · ${dept}` : clsName,
            class_id: s.class_id || "",
            date_of_birth: s.date_of_birth || "",
            gender: s.gender || "",
            department: s.department || "",
            meta: [s.gender ? s.gender.toUpperCase() : "", s.blood_group ? `Blood: ${s.blood_group}` : ""]
              .filter(Boolean)
              .join(" · "),
            photo_url: s.photo_url || "",
          };
        });
    }
    return teachers
      .filter((t) => !t.is_archived && t.status !== "inactive")
      .map((t) => ({
        id: t.id,
        type: "staff",
        full_name: t.full_name || "Staff",
        identifier: t.staff_id || t.employee_id || `STF-${String(t.id).slice(-5).toUpperCase()}`,
        subtitle: t.role_title || t.subject || t.subject_specialty || "Teaching Staff",
        department_label: t.department || (t.level ? capitalize(t.level) : "Academic"),
        class_id: "",
        phone: t.phone || "",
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
        (p.class_label || p.subtitle).toLowerCase().includes(q)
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
        surnameFirst,
        appOrigin:
          typeof window !== "undefined" ? window.location.origin : "https://sqoolpilot.com",
        fileName: `${safeLabel}.pdf`,
      });
      toast.success(
        `Generated print-ready PDF for ${list.length} ID card${list.length === 1 ? "" : "s"}`
      );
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
            <p
              style={FONT_MONO}
              className="text-[10.5px] uppercase tracking-[0.12em] text-white/80"
            >
              Identity &amp; Campus Security
            </p>
            <h1
              style={FONT_HEADLINE}
              className="mt-1 text-[24px] sm:text-[28px] font-bold leading-tight"
            >
              Digital ID Cards &amp; QR Passes
            </h1>
            <p className="mt-1 text-[13px] text-white/85">
              Official CR80 double-sided ID cards styled in Sqool Pilot Royal Blue with scannable QR verification.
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span
                  style={FONT_MONO}
                  className="text-[10.5px] uppercase tracking-[0.1em] text-[#434654] dark:text-[#C3C6D7] font-semibold"
                >
                  LIVE FRONT &amp; BACK PREVIEW (CR80 · 300 DPI PDF)
                </span>
                <p className="text-[12.5px] text-[#434654] dark:text-[#C3C6D7]">
                  Scanning the QR code opens{" "}
                  <span style={FONT_MONO} className="text-[#0A52D4] dark:text-[#93B4FF]">
                    /verify-id/{previewPerson.type}/{previewPerson.id.slice(0, 8)}…
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                  <button
                    type="button"
                    onClick={() => setSurnameFirst(false)}
                    className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-none transition-colors ${
                      !surnameFirst
                        ? "bg-[#0A52D4] text-white"
                        : "text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23]"
                    }`}
                  >
                    Surname last
                  </button>
                  <button
                    type="button"
                    onClick={() => setSurnameFirst(true)}
                    className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-none border-l border-[#C3C6D7] dark:border-[#434654] transition-colors ${
                      surnameFirst
                        ? "bg-[#0A52D4] text-white"
                        : "text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23]"
                    }`}
                  >
                    Surname first
                  </button>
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
            </div>

            <LiveIdCardPreview
              person={previewPerson}
              school={school}
              sessionName={currentSession}
              surnameFirst={surnameFirst}
            />
          </section>
        )}

        {/* Directory & Bulk Print Controls */}
        <section className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27]">
          <div className="p-3.5 border-b border-[#C3C6D7] dark:border-[#434654] flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === "student"
                  ? "Search student name, admission no, or class…"
                  : "Search staff name or role…"
              }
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
                  tab === "student"
                    ? `Student_ID_Cards_${selectedPeople.length}`
                    : `Staff_ID_Cards_${selectedPeople.length}`
                )
              }
              className="h-9 px-3.5 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-50 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 rounded-none"
            >
              <Icon name="print" style={{ fontSize: "16px" }} />
              <span>
                {generating ? "Building PDF…" : `Print Selected PDF (${selectedPeople.length})`}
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
                          · {p.class_label || p.subtitle}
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
