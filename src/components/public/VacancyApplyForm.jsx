import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import {
  ACCEPTED_DOC_TYPES,
  fetchApplyChallenge,
  MAX_FILES_PER_APPLICATION,
  uploadPublicApplicationFile,
} from "@/lib/publicCareersApi";

function isCvDocLabel(label) {
  const s = String(label || "").trim().toLowerCase();
  return s === "cv" || s === "resume" || s === "cv / resume" || s === "curriculum vitae";
}

export default function VacancyApplyForm({ school, vacancy }) {
  const otherRequiredDocs = useMemo(() => {
    const raw = Array.isArray(vacancy?.required_documents) ? vacancy.required_documents : [];
    return raw
      .filter((label) => label && !isCvDocLabel(label))
      .slice(0, MAX_FILES_PER_APPLICATION - 1);
  }, [vacancy?.required_documents]);

  const screeningQuestions = useMemo(() => {
    return Array.isArray(vacancy?.screening_questions)
      ? vacancy.screening_questions.filter(Boolean)
      : [];
  }, [vacancy?.screening_questions]);

  const [step, setStep] = useState("form"); // "form" | "verify" | "done"

  // Form fields
  const [applicantName, setApplicantName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [qualification, setQualification] = useState("");
  const [yearsExperience, setYearsExperience] = useState("");
  const [subjectsText, setSubjectsText] = useState("");
  const [coverNote, setCoverNote] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);

  // Screening answers keyed by index
  const [screeningMap, setScreeningMap] = useState({});

  // Uploads
  const [cvUpload, setCvUpload] = useState(null); // { file_url, file_name }
  const [cvUploading, setCvUploading] = useState(false);
  const [docUploads, setDocUploads] = useState({}); // { [label]: { file_url, file_name } }
  const [docUploadingKey, setDocUploadingKey] = useState("");

  // OTP + bot protection + submission state
  const [challenge, setChallenge] = useState({ prompt: "", token: "" });
  const [challengeAnswer, setChallengeAnswer] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [result, setResult] = useState(null); // { reference_number, status_token, status_path }

  const refreshChallenge = async () => {
    try {
      const next = await fetchApplyChallenge();
      if (next?.token) {
        setChallenge({ prompt: next.prompt || "Security check", token: next.token });
        setChallengeAnswer("");
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    refreshChallenge();
  }, [vacancy?.id]);

  const handleCvChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setCvUploading(true);
    try {
      const uploaded = await uploadPublicApplicationFile({
        file,
        vacancyId: vacancy.id,
      });
      setCvUpload({
        file_url: uploaded.file_url,
        file_name: uploaded.file_name || file.name,
      });
    } catch (err) {
      setError(
        err?.response?.data?.error || err?.message || "Could not upload CV. Please try again."
      );
    } finally {
      setCvUploading(false);
      e.target.value = "";
    }
  };

  const handleOtherDocChange = async (label, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setDocUploadingKey(label);
    try {
      const uploaded = await uploadPublicApplicationFile({
        file,
        vacancyId: vacancy.id,
      });
      setDocUploads((prev) => ({
        ...prev,
        [label]: {
          file_url: uploaded.file_url,
          file_name: uploaded.file_name || file.name,
        },
      }));
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.message ||
          `Could not upload ${label}. Please try again.`
      );
    } finally {
      setDocUploadingKey("");
      e.target.value = "";
    }
  };

  const validateForm = () => {
    if (applicantName.trim().length < 2) return "Please enter your full name.";
    if (phone.replace(/\D+/g, "").length < 7) return "Please enter a valid phone number.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return "Please enter a valid email address.";
    }
    if (!qualification.trim()) return "Please enter your highest qualification.";
    if (yearsExperience === "" || Number.isNaN(Number(yearsExperience)) || Number(yearsExperience) < 0) {
      return "Please enter your years of experience (0 or more).";
    }
    const subjectsList = subjectsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (subjectsList.length === 0) {
      return "Please enter at least one subject you can teach.";
    }
    if (!cvUpload?.file_url) return "Please upload your CV before continuing.";
    for (const label of otherRequiredDocs) {
      if (!docUploads[label]?.file_url) {
        return `Please upload the required document: ${label}.`;
      }
    }
    for (let i = 0; i < screeningQuestions.length; i++) {
      if (!String(screeningMap[i] || "").trim()) {
        return `Please answer screening question ${i + 1}.`;
      }
    }
    if (!consentGiven) {
      return "You must agree to the NDPR data processing consent before applying.";
    }
    if (!challenge.token || !challengeAnswer.trim()) {
      return "Please answer the security check question before continuing.";
    }
    return "";
  };

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setError("");
    setInfoMessage("");

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSendingOtp(true);
    try {
      await base44.functions.invoke("sendApplicationOtp", {
        vacancyId: vacancy.id,
        applicantName: applicantName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        challenge_token: challenge.token,
        challenge_answer: challengeAnswer.trim(),
        company_website: honeypot,
      });
      setStep("verify");
      setInfoMessage(`We sent a 6-digit verification code to ${email.trim().toLowerCase()}.`);
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        "Could not send verification code. Please try again.";
      setError(msg);
      if (err?.response?.data?.challenge_failed) {
        refreshChallenge();
      }
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmitApplication = async (e) => {
    e.preventDefault();
    setError("");
    setInfoMessage("");

    const cleanCode = otpCode.trim().replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
      setError("Please enter the 6-digit code sent to your email.");
      return;
    }

    setSubmitting(true);
    try {
      const document_entries = otherRequiredDocs
        .map((label) => ({
          label,
          file_name: docUploads[label]?.file_name || label,
          file_url: docUploads[label]?.file_url || "",
        }))
        .filter((d) => d.file_url);

      const screening_answers = screeningQuestions.map((question, idx) => ({
        question,
        answer: String(screeningMap[idx] || "").trim(),
      }));

      const subjects_can_teach = subjectsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await base44.functions.invoke("submitPublicApplication", {
        vacancyId: vacancy.id,
        applicant_name: applicantName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        qualification: qualification.trim(),
        years_experience: Number(yearsExperience),
        subjects_can_teach,
        cover_note: coverNote.trim(),
        cv_file_url: cvUpload.file_url,
        cv_file_name: cvUpload.file_name,
        document_entries,
        screening_answers,
        consent_given: true,
        otp_code: cleanCode,
        app_origin: typeof window !== "undefined" ? window.location.origin : "",
      });

      const data = res?.data ?? res;
      setResult(data);
      setStep("done");
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        "Could not submit your application. Please check your code and try again.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "done" && result) {
    const statusPath = result.status_path || `/application-status/${result.status_token}`;
    return (
      <div className="border border-emerald-300 bg-emerald-50/70 p-5 sm:p-6 space-y-4">
        <div>
          <p className="label-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
            Application Submitted
          </p>
          <h3 className="mt-1 text-lg font-semibold text-emerald-950">
            Your application for {vacancy.title} has been received
          </h3>
          <p className="mt-1.5 text-sm text-emerald-900 leading-relaxed">
            We have emailed your reference number and private status tracking link to{" "}
            <span className="font-semibold">{email.trim().toLowerCase()}</span>.
          </p>
        </div>

        <div className="border border-emerald-300 bg-white p-4 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">
              Reference Number
            </span>
            <span className="label-mono text-base font-bold text-ink">
              {result.reference_number}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Save this reference number and keep your status link private.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={statusPath}
            className="inline-flex items-center justify-center border border-[#0A52D4] bg-[#0A52D4] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0]"
          >
            Track Application Status →
          </Link>
        </div>
      </div>
    );
  }

  if (step === "verify") {
    return (
      <form onSubmit={handleSubmitApplication} className="space-y-4">
        <div className="border border-[#0A52D4]/30 bg-white p-4">
          <p className="label-mono text-[11px] font-semibold uppercase tracking-wider text-[#0A52D4]">
            Step 2 of 2 — Email Verification
          </p>
          <h3 className="mt-1 text-base font-semibold text-ink">
            Enter your 6-digit verification code
          </h3>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            {infoMessage || `Enter the 6-digit code sent to ${email.trim().toLowerCase()}.`}{" "}
            Your application only counts once your email is verified.
          </p>
        </div>

        <div>
          <label
            htmlFor="apply-otp"
            className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
          >
            6-Digit Verification Code *
          </label>
          <input
            id="apply-otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D+/g, "").slice(0, 6))}
            placeholder="000000"
            className="h-12 w-full sm:max-w-xs border border-border-strong bg-background px-4 label-mono text-lg tracking-[0.35em] text-ink focus:outline-none focus:border-[#0A52D4]"
          />
        </div>

        {error && (
          <p className="border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center border border-[#0A52D4] bg-[#0A52D4] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0] disabled:opacity-60"
          >
            {submitting ? "Verifying & Submitting..." : "Verify & Submit Application"}
          </button>

          <button
            type="button"
            disabled={sendingOtp || submitting}
            onClick={() => handleRequestOtp()}
            className="border border-border-strong bg-background px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink hover:border-[#0A52D4] hover:text-[#0A52D4] disabled:opacity-60"
          >
            {sendingOtp ? "Resending..." : "Resend Code"}
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setStep("form");
              setError("");
            }}
            className="text-xs font-medium text-muted-foreground hover:text-ink underline"
          >
            Edit application details
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleRequestOtp} className="space-y-5">
      <div className="border-b border-border pb-3">
        <p className="label-mono text-[11px] font-semibold uppercase tracking-wider text-[#0A52D4]">
          Step 1 of 2 — Application Details
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          No account required. We will send a one-time code to verify your email before submitting.
        </p>
      </div>

      {/* Personal Details */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor="apply-name"
            className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
          >
            Full Name *
          </label>
          <input
            id="apply-name"
            type="text"
            required
            value={applicantName}
            onChange={(e) => setApplicantName(e.target.value)}
            placeholder="e.g. Adebayo Oluwaseun"
            className="h-11 w-full border border-border-strong bg-background px-3.5 text-sm text-ink focus:outline-none focus:border-[#0A52D4]"
          />
        </div>

        <div>
          <label
            htmlFor="apply-phone"
            className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
          >
            Phone Number *
          </label>
          <input
            id="apply-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="e.g. 0801 234 5678"
            className="h-11 w-full border border-border-strong bg-background px-3.5 text-sm text-ink focus:outline-none focus:border-[#0A52D4]"
          />
        </div>

        <div>
          <label
            htmlFor="apply-email"
            className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
          >
            Email Address *
          </label>
          <input
            id="apply-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-11 w-full border border-border-strong bg-background px-3.5 text-sm text-ink focus:outline-none focus:border-[#0A52D4]"
          />
        </div>

        <div>
          <label
            htmlFor="apply-qualification"
            className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
          >
            Highest Qualification *
          </label>
          <input
            id="apply-qualification"
            type="text"
            required
            value={qualification}
            onChange={(e) => setQualification(e.target.value)}
            placeholder="e.g. B.Sc (Ed), NCE, PGDE, M.Ed"
            className="h-11 w-full border border-border-strong bg-background px-3.5 text-sm text-ink focus:outline-none focus:border-[#0A52D4]"
          />
        </div>

        <div>
          <label
            htmlFor="apply-years"
            className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
          >
            Years of Experience *
          </label>
          <input
            id="apply-years"
            type="number"
            min="0"
            max="60"
            step="1"
            required
            value={yearsExperience}
            onChange={(e) => setYearsExperience(e.target.value)}
            placeholder="e.g. 3"
            className="h-11 w-full border border-border-strong bg-background px-3.5 text-sm text-ink focus:outline-none focus:border-[#0A52D4]"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="apply-subjects"
            className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
          >
            Subjects You Can Teach *
          </label>
          <input
            id="apply-subjects"
            type="text"
            required
            value={subjectsText}
            onChange={(e) => setSubjectsText(e.target.value)}
            placeholder="Separate with commas, e.g. Mathematics, Further Mathematics, Physics"
            className="h-11 w-full border border-border-strong bg-background px-3.5 text-sm text-ink focus:outline-none focus:border-[#0A52D4]"
          />
        </div>
      </div>

      {/* Document Uploads */}
      <div className="border-t border-border pt-4 space-y-4">
        <p className="label-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Documents (PDF, DOCX, JPG, or PNG only — max 5 MB per file, up to {MAX_FILES_PER_APPLICATION} files)
        </p>

        {/* CV Upload */}
        <div className="border border-border bg-background p-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">CV / Resume *</p>
            <p className="text-xs text-muted-foreground truncate">
              {cvUpload ? `Uploaded: ${cvUpload.file_name}` : "Upload your latest CV"}
            </p>
          </div>
          <label className="shrink-0 inline-flex items-center justify-center border border-[#0A52D4] bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#0A52D4] hover:bg-[#0A52D4] hover:text-white cursor-pointer transition-colors">
            <span>{cvUploading ? "Uploading..." : cvUpload ? "Replace CV" : "Upload CV"}</span>
            <input
              type="file"
              accept={ACCEPTED_DOC_TYPES}
              disabled={cvUploading}
              onChange={handleCvChange}
              className="sr-only"
            />
          </label>
        </div>

        {/* Dynamic Required Documents */}
        {otherRequiredDocs.map((label) => {
          const uploaded = docUploads[label];
          const isUploading = docUploadingKey === label;
          return (
            <div
              key={label}
              className="border border-border bg-background p-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{label} *</p>
                <p className="text-xs text-muted-foreground truncate">
                  {uploaded ? `Uploaded: ${uploaded.file_name}` : "Required by school"}
                </p>
              </div>
              <label className="shrink-0 inline-flex items-center justify-center border border-border-strong bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-ink hover:border-[#0A52D4] hover:text-[#0A52D4] cursor-pointer transition-colors">
                <span>
                  {isUploading ? "Uploading..." : uploaded ? "Replace file" : "Upload file"}
                </span>
                <input
                  type="file"
                  accept={ACCEPTED_DOC_TYPES}
                  disabled={isUploading}
                  onChange={(e) => handleOtherDocChange(label, e)}
                  className="sr-only"
                />
              </label>
            </div>
          );
        })}
      </div>

      {/* Screening Questions */}
      {screeningQuestions.length > 0 && (
        <div className="border-t border-border pt-4 space-y-4">
          <p className="label-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Screening Questions
          </p>
          {screeningQuestions.map((question, idx) => (
            <div key={`${idx}-${question.slice(0, 16)}`}>
              <label
                htmlFor={`apply-sq-${idx}`}
                className="block text-sm font-medium text-ink mb-1.5"
              >
                {idx + 1}. {question} *
              </label>
              <textarea
                id={`apply-sq-${idx}`}
                rows={2}
                required
                maxLength={1500}
                value={screeningMap[idx] || ""}
                onChange={(e) =>
                  setScreeningMap((prev) => ({ ...prev, [idx]: e.target.value }))
                }
                placeholder="Write a brief answer..."
                className="w-full border border-border-strong bg-background p-3 text-sm text-ink focus:outline-none focus:border-[#0A52D4]"
              />
            </div>
          ))}
        </div>
      )}

      {/* Optional Cover Note */}
      <div className="border-t border-border pt-4">
        <label
          htmlFor="apply-cover"
          className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5"
        >
          Cover Note (Optional)
        </label>
        <textarea
          id="apply-cover"
          rows={3}
          maxLength={3000}
          value={coverNote}
          onChange={(e) => setCoverNote(e.target.value)}
          placeholder="Briefly share why you are a strong fit for this role..."
          className="w-full border border-border-strong bg-background p-3 text-sm text-ink focus:outline-none focus:border-[#0A52D4]"
        />
      </div>

      {/* Plain-Language Privacy Notice */}
      <div className="border border-border bg-surface p-4 space-y-1.5 text-xs text-muted-foreground leading-relaxed">
        <p className="label-mono text-[11px] font-semibold uppercase tracking-wider text-ink">
          Privacy Notice
        </p>
        <p>
          <strong>What we collect:</strong> Your contact details, qualifications, teaching subjects,
          uploaded documents, and screening answers.
        </p>
        <p>
          <strong>Who can see it:</strong> Only authorized administrators of{" "}
          <strong>{school?.name || "this school"}</strong>. Sqool Pilot support staff may view an
          application only when needed for technical support, and every view is logged.
        </p>
        <p>
          <strong>Retention &amp; your rights:</strong> Unsuccessful applications are automatically
          anonymized after the school&apos;s retention period (default 12 months). You can request
          immediate deletion of your data at any time using the link on your private application
          status page.
        </p>
      </div>

      {/* Required NDPR Consent Checkbox */}
      <div className="border border-border bg-background p-4">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={consentGiven}
            onChange={(e) => setConsentGiven(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-[#0A52D4]"
          />
          <span className="text-xs leading-relaxed text-ink">
            <strong>NDPR Data Processing Consent *:</strong> I consent to{" "}
            <strong>{school?.name || "this school"}</strong> collecting, storing, and processing my
            personal information, CV, and uploaded documents solely for recruitment and hiring
            evaluation in accordance with the Nigeria Data Protection Regulation (NDPR) / Nigeria
            Data Protection Act (NDPA).
          </span>
        </label>
      </div>

      {/* Bot Protection: Honeypot + Server-Signed Human Verification */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="apply-company-website">Company Website</label>
        <input
          id="apply-company-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      <div className="border border-border bg-background p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="apply-bot-check"
            className="text-xs font-semibold uppercase tracking-wider text-ink"
          >
            {challenge.prompt || "Security check"} *
          </label>
          <button
            type="button"
            onClick={refreshChallenge}
            className="text-[11px] font-semibold text-[#0A52D4] hover:underline"
          >
            New question
          </button>
        </div>
        <input
          id="apply-bot-check"
          type="text"
          inputMode="numeric"
          required
          value={challengeAnswer}
          onChange={(e) => setChallengeAnswer(e.target.value.replace(/[^0-9]/g, ""))}
          placeholder="Enter the number"
          className="h-10 w-full sm:max-w-[180px] border border-border-strong bg-background px-3 text-sm text-ink focus:outline-none focus:border-[#0A52D4]"
        />
      </div>

      {error && (
        <p className="border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      <div className="pt-1">
        <button
          type="submit"
          disabled={sendingOtp || cvUploading || Boolean(docUploadingKey)}
          className="w-full sm:w-auto inline-flex items-center justify-center border border-[#0A52D4] bg-[#0A52D4] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0] disabled:opacity-60"
        >
          {sendingOtp ? "Sending verification code..." : "Verify Email & Continue →"}
        </button>
      </div>
    </form>
  );
}
