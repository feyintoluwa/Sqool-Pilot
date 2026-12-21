import { useState, useEffect, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const LABEL_CLS =
  "block text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] mb-1.5";
const INPUT_CLS =
  "w-full min-w-0 max-w-full h-11 border border-[#C3C6D7] bg-[#F3F3FE] px-3 text-[14px] text-[#191B23] placeholder:text-[#737686] focus:border-[#0A52D4] focus:bg-white focus:outline-none rounded-none";

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

function getInitials(name) {
  const words = String(name || "SP").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export default function PublicAdmissionsForm() {
  const { schoolSlug } = useParams();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [school, setSchool] = useState(null);
  const [classes, setClasses] = useState([]);
  const [academicYear, setAcademicYear] = useState(null);

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    date_of_birth: "",
    gender: "male",
    religion: "",
    blood_group: "",
    applying_class_id: "",
    previous_school: "",
    home_address: "",
    parent_name: "",
    parent_relationship: "Parent",
    parent_phone: "",
    parent_email: "",
    payment_reference: "",
  });

  const [photoKey, setPhotoKey] = useState("");
  const [photoPreview, setPhotoPreview] = useState("");
  const [certKey, setCertKey] = useState("");
  const [certName, setCertName] = useState("");
  const [proofKey, setProofKey] = useState("");
  const [proofName, setProofName] = useState("");
  const [uploadingField, setUploadingField] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState(null);

  const photoRef = useRef(null);
  const certRef = useRef(null);
  const proofRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    base44.functions
      .invoke("studentAdmissions", { action: "get_public_form", school_slug: schoolSlug })
      .then((res) => {
        if (!active) return;
        const data = res?.data ?? res;
        if (data?.error || !data?.school) {
          setLoadError(data?.error || "School admissions page not found.");
          return;
        }
        setSchool(data.school);
        setClasses(data.classes || []);
        setAcademicYear(data.academic_year || null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.response?.data?.error || err?.message || "Could not load admissions form.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [schoolSlug]);

  const handleUpload = async (field, file) => {
    if (!file || !school?.id) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File must be under 5 MB.");
      return;
    }
    setUploadingField(field);
    try {
      const b64 = await fileToBase64(file);
      const res = await base44.functions.invoke("studentAdmissions", {
        action: "upload_public_file",
        school_id: school.id,
        kind: field,
        file_name: file.name,
        file_base64: b64,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);

      if (field === "photo") {
        setPhotoKey(data.file_url);
        setPhotoPreview(data.view_url || "");
      } else if (field === "certificate") {
        setCertKey(data.file_url);
        setCertName(file.name);
      } else if (field === "receipt") {
        setProofKey(data.file_url);
        setProofName(file.name);
      }
      toast.success("File uploaded");
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Upload failed.");
    } finally {
      setUploadingField("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!school?.id) return;
    if (form.first_name.trim().length < 2 || form.last_name.trim().length < 2) {
      toast.error("Please enter the student's first name and surname.");
      return;
    }
    if (form.parent_name.trim().length < 2 || form.parent_phone.trim().length < 6) {
      toast.error("Please enter parent/guardian full name and phone number.");
      return;
    }

    setSubmitting(true);
    try {
      const chosenClass = classes.find((c) => c.id === form.applying_class_id);
      const res = await base44.functions.invoke("studentAdmissions", {
        action: "submit_application",
        school_id: school.id,
        ...form,
        applying_class_name: chosenClass?.name || "",
        academic_year_id: academicYear?.id || "",
        academic_year_name: academicYear?.name || "",
        student_photo_url: photoKey || undefined,
        birth_certificate_url: certKey || undefined,
        payment_proof_url: proofKey || undefined,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);

      setSubmittedApp({
        application_number: data.application_number,
        student_name: `${form.first_name.trim()} ${form.last_name.trim()}`,
        class_name: chosenClass?.name || "To be assigned",
        parent_name: form.parent_name.trim(),
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not submit application.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={FONT_BODY} className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Icon name="progress_activity" className="h-7 w-7 animate-spin text-[#0A52D4] mx-auto" />
          <p className="text-[13px] text-[#434654]">Loading school admissions form…</p>
        </div>
      </div>
    );
  }

  if (loadError || !school) {
    return (
      <div style={FONT_BODY} className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-6">
        <div className="w-full max-w-md border border-[#C3C6D7] bg-white p-6 text-center space-y-3">
          <Icon name="school" className="h-8 w-8 text-[#0A52D4] mx-auto" />
          <h1 style={FONT_HEADLINE} className="text-[20px] font-bold text-[#191B23]">
            Admissions page unavailable
          </h1>
          <p className="text-[13.5px] text-[#434654]">{loadError || "This school link could not be found."}</p>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-4 py-2.5 bg-[#0A52D4] text-white text-[13px] font-semibold"
          >
            Visit Sqool Pilot
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={FONT_BODY} className="min-h-screen bg-[#F4F7FC] text-[#191B23] flex flex-col">
      {/* School Branded Royal Blue Header */}
      <header className="bg-[#0A52D4] text-white border-b border-[#0844B3]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-white text-[#0A52D4] flex items-center justify-center shrink-0 overflow-hidden">
              {school.logo_url ? (
                <img src={school.logo_url} alt={school.name} className="w-full h-full object-contain p-1" />
              ) : (
                <span className="text-[18px] font-bold">{getInitials(school.name)}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  style={FONT_MONO}
                  className="bg-white/15 border border-white/30 px-2 py-0.5 text-[10px] uppercase tracking-[0.1em]"
                >
                  {academicYear?.name ? `${academicYear.name} ADMISSIONS` : "ONLINE ADMISSIONS"}
                </span>
                {school.admissions_open ? (
                  <span
                    style={FONT_MONO}
                    className="bg-[#DCFCE7] text-[#14532D] px-2 py-0.5 text-[10px] font-semibold uppercase"
                  >
                    Open
                  </span>
                ) : (
                  <span
                    style={FONT_MONO}
                    className="bg-[#FFDAD6] text-[#93000A] px-2 py-0.5 text-[10px] font-semibold uppercase"
                  >
                    Closed
                  </span>
                )}
              </div>
              <h1 style={FONT_HEADLINE} className="mt-1.5 text-[22px] sm:text-[28px] font-bold leading-tight">
                {school.name}
              </h1>
              {school.motto && <p className="text-[13px] text-white/85 mt-0.5 italic">{school.motto}</p>}
              {(school.address || school.phone) && (
                <p className="text-[12px] text-white/80 mt-1">
                  {[school.address, school.phone].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </div>
          {school.admissions_intro && (
            <p className="mt-4 pt-3 border-t border-white/20 text-[13.5px] text-white/90 leading-relaxed">
              {school.admissions_intro}
            </p>
          )}
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6">
        {!school.admissions_open ? (
          <div className="border border-[#C3C6D7] bg-white p-8 text-center space-y-3">
            <Icon name="lock" className="h-8 w-8 text-[#D97706] mx-auto" />
            <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
              Admissions are currently closed
            </h2>
            <p className="text-[13.5px] text-[#434654] max-w-md mx-auto">
              {school.name} is not accepting online admission applications right now. Please contact the school directly for inquiries.
            </p>
            {(school.phone || school.email) && (
              <p style={FONT_MONO} className="text-[12px] text-[#0A52D4] pt-1">
                {[school.phone, school.email].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
        ) : submittedApp ? (
          <div className="border border-[#C3C6D7] bg-white">
            <div className="bg-[#DCFCE7] border-b border-[#86EFAC] px-6 py-4 flex items-center gap-3">
              <Icon name="check_circle" className="h-6 w-6 text-[#15803D] shrink-0" />
              <div>
                <p style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#14532D] font-semibold">
                  Application Submitted
                </p>
                <h2 style={FONT_HEADLINE} className="text-[19px] font-bold text-[#14532D]">
                  Thank you, {submittedApp.parent_name}!
                </h2>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-[14px] text-[#434654]">
                Your admission application for <span className="font-semibold text-[#191B23]">{submittedApp.student_name}</span> has been received by <span className="font-semibold text-[#191B23]">{school.name}</span>.
              </p>
              <div className="border border-[#C3C6D7] bg-[#F3F3FE] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className={LABEL_CLS}>APPLICATION REFERENCE</span>
                  <span style={FONT_MONO} className="text-[18px] font-bold text-[#0A52D4]">
                    {submittedApp.application_number}
                  </span>
                </div>
                <div>
                  <span className={LABEL_CLS}>CLASS APPLIED FOR</span>
                  <span className="text-[15px] font-semibold text-[#191B23]">{submittedApp.class_name}</span>
                </div>
              </div>
              <p className="text-[13px] text-[#434654]">
                Please keep your reference number handy. The admissions office will review your submission and reach out via phone or email.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmittedApp(null);
                  setForm({
                    first_name: "",
                    last_name: "",
                    date_of_birth: "",
                    gender: "male",
                    religion: "",
                    blood_group: "",
                    applying_class_id: "",
                    previous_school: "",
                    home_address: "",
                    parent_name: form.parent_name,
                    parent_relationship: form.parent_relationship,
                    parent_phone: form.parent_phone,
                    parent_email: form.parent_email,
                    payment_reference: "",
                  });
                  setPhotoKey("");
                  setPhotoPreview("");
                  setCertKey("");
                  setCertName("");
                  setProofKey("");
                  setProofName("");
                }}
                className="px-4 py-2.5 border border-[#C3C6D7] bg-white hover:border-[#0A52D4] text-[13px] font-semibold text-[#191B23]"
              >
                Submit another child&apos;s application
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Section 1: Student Details */}
            <section className="border border-[#C3C6D7] bg-white p-4 sm:p-6 space-y-4">
              <div className="border-b border-[#E3E6F0] pb-2.5">
                <span style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#0A52D4] font-semibold">
                  STEP 1 · STUDENT DETAILS
                </span>
                <h2 style={FONT_HEADLINE} className="text-[18px] font-bold mt-0.5">
                  Prospective Student Information
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className={LABEL_CLS}>FIRST NAME *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Chinedu"
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>SURNAME *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Okafor"
                    value={form.last_name}
                    onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>DATE OF BIRTH</label>
                  <input
                    type="date"
                    value={form.date_of_birth}
                    onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>GENDER</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>CLASS APPLYING FOR</label>
                  <select
                    value={form.applying_class_id}
                    onChange={(e) => setForm({ ...form, applying_class_id: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="">Select class…</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>PREVIOUS SCHOOL (OPTIONAL)</label>
                  <input
                    type="text"
                    placeholder="Name of previous school"
                    value={form.previous_school}
                    onChange={(e) => setForm({ ...form, previous_school: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>RELIGION</label>
                  <select
                    value={form.religion}
                    onChange={(e) => setForm({ ...form, religion: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="">Select…</option>
                    <option value="christian">Christian</option>
                    <option value="muslim">Muslim</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>BLOOD GROUP</label>
                  <select
                    value={form.blood_group}
                    onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="">Select…</option>
                    {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className={LABEL_CLS}>HOME ADDRESS</label>
                  <input
                    type="text"
                    placeholder="Street address, area, city"
                    value={form.home_address}
                    onChange={(e) => setForm({ ...form, home_address: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Optional Documents */}
            <section className="border border-[#C3C6D7] bg-white p-4 sm:p-6 space-y-4">
              <div className="border-b border-[#E3E6F0] pb-2.5">
                <span style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#0A52D4] font-semibold">
                  STEP 2 · DOCUMENTS (OPTIONAL)
                </span>
                <h2 style={FONT_HEADLINE} className="text-[18px] font-bold mt-0.5">
                  Passport Photo &amp; Birth Certificate
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Student Photo */}
                <div>
                  <label className={LABEL_CLS}>STUDENT PASSPORT PHOTO</label>
                  <input
                    ref={photoRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUpload("photo", e.target.files?.[0])}
                  />
                  {photoPreview ? (
                    <div className="border border-[#0A52D4]/40 bg-[#EEF3FF] p-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img src={photoPreview} alt="Passport" className="w-11 h-11 object-cover border border-[#C3C6D7]" />
                        <span className="text-[12.5px] font-semibold text-[#191B23]">Photo attached</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setPhotoKey(""); setPhotoPreview(""); }}
                        className="text-[12px] font-semibold text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={uploadingField === "photo"}
                      onClick={() => photoRef.current?.click()}
                      className="w-full h-11 border border-dashed border-[#9BA0B8] bg-[#F4F7FC] hover:border-[#0A52D4] px-3 text-[13px] font-medium text-[#191B23] inline-flex items-center justify-center gap-2"
                    >
                      <Icon name="add_a_photo" style={{ fontSize: "17px" }} />
                      <span>{uploadingField === "photo" ? "Uploading…" : "Upload passport photo"}</span>
                    </button>
                  )}
                </div>

                {/* Birth Certificate / Result */}
                <div>
                  <label className={LABEL_CLS}>BIRTH CERTIFICATE / LAST RESULT</label>
                  <input
                    ref={certRef}
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => handleUpload("certificate", e.target.files?.[0])}
                  />
                  {certKey ? (
                    <div className="border border-[#0A52D4]/40 bg-[#EEF3FF] p-2.5 flex items-center justify-between gap-2 h-11">
                      <span className="text-[12.5px] font-semibold text-[#191B23] truncate">{certName || "Document attached"}</span>
                      <button
                        type="button"
                        onClick={() => { setCertKey(""); setCertName(""); }}
                        className="text-[12px] font-semibold text-red-600 hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={uploadingField === "certificate"}
                      onClick={() => certRef.current?.click()}
                      className="w-full h-11 border border-dashed border-[#9BA0B8] bg-[#F4F7FC] hover:border-[#0A52D4] px-3 text-[13px] font-medium text-[#191B23] inline-flex items-center justify-center gap-2"
                    >
                      <Icon name="upload_file" style={{ fontSize: "17px" }} />
                      <span>{uploadingField === "certificate" ? "Uploading…" : "Upload image or PDF"}</span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Section 3: Parent / Guardian */}
            <section className="border border-[#C3C6D7] bg-white p-4 sm:p-6 space-y-4">
              <div className="border-b border-[#E3E6F0] pb-2.5">
                <span style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#0A52D4] font-semibold">
                  STEP 3 · PARENT / GUARDIAN
                </span>
                <h2 style={FONT_HEADLINE} className="text-[18px] font-bold mt-0.5">
                  Contact Information
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className={LABEL_CLS}>PARENT / GUARDIAN FULL NAME *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mrs. Ngozi Okafor"
                    value={form.parent_name}
                    onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>RELATIONSHIP</label>
                  <select
                    value={form.parent_relationship}
                    onChange={(e) => setForm({ ...form, parent_relationship: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="Mother">Mother</option>
                    <option value="Father">Father</option>
                    <option value="Guardian">Guardian</option>
                    <option value="Parent">Parent</option>
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>PHONE NUMBER *</label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. 0803 123 4567"
                    value={form.parent_phone}
                    onChange={(e) => setForm({ ...form, parent_phone: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>EMAIL ADDRESS (FOR UPDATES)</label>
                  <input
                    type="email"
                    placeholder="parent@example.com"
                    value={form.parent_email}
                    onChange={(e) => setForm({ ...form, parent_email: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </section>

            {/* Section 4: Optional Application Form Fee */}
            {school.admissions_fee > 0 && (
              <section className="border border-[#C3C6D7] bg-white p-4 sm:p-6 space-y-4">
                <div className="border-b border-[#E3E6F0] pb-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span style={FONT_MONO} className="text-[10.5px] uppercase tracking-[0.1em] text-[#0A52D4] font-semibold">
                      APPLICATION FORM FEE
                    </span>
                    <h2 style={FONT_HEADLINE} className="text-[18px] font-bold mt-0.5">
                      ₦{Number(school.admissions_fee).toLocaleString("en-NG")}
                    </h2>
                  </div>
                </div>

                {school.bank_name && school.bank_account_number && (
                  <div className="border border-[#0A52D4]/30 bg-[#EEF3FF] p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span style={FONT_MONO} className="text-[10.5px] font-semibold uppercase text-[#0A52D4]">
                        SCHOOL BANK ACCOUNT
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(school.bank_account_number);
                          toast.success("Account number copied");
                        }}
                        className="px-2.5 py-1 bg-[#0A52D4] text-white text-[11px] font-semibold"
                      >
                        Copy Account No.
                      </button>
                    </div>
                    <p className="text-[14px] font-semibold">
                      {school.bank_name} · <span style={FONT_MONO} className="text-[#0A52D4]">{school.bank_account_number}</span>
                    </p>
                    {school.bank_account_name && <p className="text-[12.5px] text-[#434654]">{school.bank_account_name}</p>}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className={LABEL_CLS}>PAYMENT REFERENCE (OPTIONAL)</label>
                    <input
                      type="text"
                      placeholder="Transfer reference"
                      value={form.payment_reference}
                      onChange={(e) => setForm({ ...form, payment_reference: e.target.value })}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>PAYMENT RECEIPT (OPTIONAL)</label>
                    <input
                      ref={proofRef}
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => handleUpload("receipt", e.target.files?.[0])}
                    />
                    {proofKey ? (
                      <div className="border border-[#0A52D4]/40 bg-[#EEF3FF] px-3 flex items-center justify-between gap-2 h-11">
                        <span className="text-[12.5px] font-semibold truncate">{proofName || "Receipt attached"}</span>
                        <button
                          type="button"
                          onClick={() => { setProofKey(""); setProofName(""); }}
                          className="text-[12px] font-semibold text-red-600 shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={uploadingField === "receipt"}
                        onClick={() => proofRef.current?.click()}
                        className="w-full h-11 border border-dashed border-[#9BA0B8] bg-[#F4F7FC] hover:border-[#0A52D4] px-3 text-[13px] font-medium inline-flex items-center justify-center gap-2"
                      >
                        <Icon name="receipt" style={{ fontSize: "17px" }} />
                        <span>{uploadingField === "receipt" ? "Uploading…" : "Upload payment proof"}</span>
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            <button
              type="submit"
              disabled={submitting || Boolean(uploadingField)}
              className="w-full h-12 bg-[#0A52D4] hover:bg-[#0844B3] disabled:opacity-60 text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Icon name={submitting ? "progress_activity" : "send"} className={submitting ? "animate-spin" : ""} style={{ fontSize: "18px" }} />
              <span>{submitting ? "Submitting Application…" : "Submit Admission Application"}</span>
            </button>
          </form>
        )}
      </main>

      {/* Viral Powered-by-Sqool-Pilot Footer */}
      <footer className="border-t border-[#C3C6D7] bg-white py-4 px-4">
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[#434654]">
          <span>
            Online admissions powered by{" "}
            <a href="https://sqoolpilot.com" target="_blank" rel="noopener noreferrer" className="font-bold text-[#0A52D4] hover:underline">
              Sqool Pilot
            </a>
          </span>
          <a
            href="https://sqoolpilot.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[12px] font-semibold text-[#0A52D4] hover:underline"
          >
            Run your school on Sqool Pilot →
          </a>
        </div>
      </footer>
    </div>
  );
}
