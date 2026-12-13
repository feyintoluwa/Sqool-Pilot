import { useEffect, useState } from "react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";

const TEMPLATE_META = {
  interview: {
    label: "Interview Invitation",
    targetStage: "interview",
    targetStageLabel: "Interview",
  },
  offer: {
    label: "Job Offer",
    targetStage: "offer",
    targetStageLabel: "Offer",
  },
  rejection: {
    label: "Rejection Notice",
    targetStage: "rejected",
    targetStageLabel: "Rejected",
  },
};

function formatReadableDate(dateStr) {
  if (!dateStr) return "[Date]";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function buildTemplate({ type, applicantName, vacancyTitle, schoolName, date, time, location }) {
  const name = applicantName || "Applicant";
  const role = vacancyTitle || "the position";
  const school = schoolName || "our school";

  if (type === "interview") {
    const formattedDate = formatReadableDate(date);
    const formattedTime = time || "[Time]";
    const formattedLocation = location || "[Venue or Meeting Link]";
    return {
      subject: `Interview Invitation — ${role} at ${school}`,
      body: `Dear ${name},\n\nThank you for applying for the ${role} position at ${school}. We were impressed with your application and would like to invite you for an interview.\n\nInterview Details:\n• Date: ${formattedDate}\n• Time: ${formattedTime}\n• Venue / Link: ${formattedLocation}\n\nPlease reply to this email to confirm your availability. You can also view your interview details anytime on your private application status page.\n\nWe look forward to speaking with you.\n\nWarm regards,\nRecruitment Team\n${school}`,
    };
  }

  if (type === "offer") {
    return {
      subject: `Job Offer — ${role} at ${school}`,
      body: `Dear ${name},\n\nFollowing your recent interview, we are pleased to offer you the position of ${role} at ${school}.\n\nOur HR team will share your formal appointment letter, start date, and onboarding checklist shortly. Please reply to this email to confirm your acceptance of this offer.\n\nCongratulations, and we look forward to welcoming you to ${school}!\n\nWarm regards,\nSchool Management\n${school}`,
    };
  }

  return {
    subject: `Update on your application for ${role} at ${school}`,
    body: `Dear ${name},\n\nThank you for taking the time to apply for the ${role} position at ${school}.\n\nAfter careful review of all applications, we regret to inform you that we will not be moving forward with your application at this time. We appreciate your interest in ${school} and encourage you to apply for future openings that match your experience.\n\nWe wish you every success in your career.\n\nKind regards,\nRecruitment Team\n${school}`,
  };
}

export default function ApplicationMessageModal({
  open,
  onClose,
  application,
  vacancy,
  school,
  initialType = "interview",
  onSent,
}) {
  const [templateType, setTemplateType] = useState(initialType);
  const [interviewDate, setInterviewDate] = useState("");
  const [interviewTime, setInterviewTime] = useState("");
  const [interviewLocation, setInterviewLocation] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [updateStage, setUpdateStage] = useState(true);
  const [sending, setSending] = useState(false);

  const defaultLocation = [school?.address, school?.city, school?.state]
    .filter(Boolean)
    .join(", ");

  useEffect(() => {
    if (!open || !application) return;
    const type = initialType || "interview";
    const existingDate = application.interview_details?.date || "";
    const existingTime = application.interview_details?.time || "";
    const existingLoc = application.interview_details?.location || defaultLocation;

    setTemplateType(type);
    setInterviewDate(existingDate);
    setInterviewTime(existingTime);
    setInterviewLocation(existingLoc);
    setUpdateStage(true);

    const tpl = buildTemplate({
      type,
      applicantName: application.applicant_name,
      vacancyTitle: vacancy?.title,
      schoolName: school?.name,
      date: existingDate,
      time: existingTime,
      location: existingLoc,
    });
    setSubject(tpl.subject);
    setBody(tpl.body);
  }, [open, application?.id, initialType]);

  if (!open || !application) return null;

  const regenerateTemplate = (nextType, nextDate, nextTime, nextLocation) => {
    const tpl = buildTemplate({
      type: nextType,
      applicantName: application.applicant_name,
      vacancyTitle: vacancy?.title,
      schoolName: school?.name,
      date: nextDate,
      time: nextTime,
      location: nextLocation,
    });
    setSubject(tpl.subject);
    setBody(tpl.body);
  };

  const handleTypeChange = (nextType) => {
    setTemplateType(nextType);
    regenerateTemplate(nextType, interviewDate, interviewTime, interviewLocation);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (templateType === "interview") {
      if (!interviewDate || !interviewTime || !interviewLocation.trim()) {
        toast.error("Please enter the interview date, time, and venue or link.");
        return;
      }
    }
    if (!subject.trim() || !body.trim()) {
      toast.error("Subject and email body are required.");
      return;
    }

    setSending(true);
    try {
      const res = await base44.functions.invoke("sendApplicationMessage", {
        applicationId: application.id,
        templateType,
        subject: subject.trim(),
        body: body.trim(),
        updateStage,
        interviewDate: templateType === "interview" ? interviewDate : "",
        interviewTime: templateType === "interview" ? interviewTime : "",
        interviewLocation: templateType === "interview" ? interviewLocation.trim() : "",
      });
      const data = res?.data ?? res;
      toast.success(
        `${TEMPLATE_META[templateType].label} sent to ${application.email}`
      );
      if (onSent) onSent(data);
      onClose();
    } catch (err) {
      toast.error(
        err?.response?.data?.error || err?.message || "Could not send email."
      );
    } finally {
      setSending(false);
    }
  };

  const meta = TEMPLATE_META[templateType] || TEMPLATE_META.interview;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-msg-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !sending) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] rounded-none shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#C3C6D7] dark:border-[#434654] bg-[#0A52D4] px-5 py-4 text-white">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.6px] text-white/80">
              CANDIDATE EMAIL TEMPLATE
            </p>
            <h2 id="app-msg-modal-title" className="text-[17px] font-bold truncate">
              Message {application.applicant_name}
            </h2>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            aria-label="Close message modal"
            className="h-8 w-8 flex items-center justify-center border border-white/30 text-white hover:bg-white/10 rounded-none"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSend} className="p-5 space-y-4">
          {/* Template Type Selector */}
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(TEMPLATE_META).map(([key, info]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleTypeChange(key)}
                className={`px-3 py-2 text-[12px] font-semibold border rounded-none transition-colors ${
                  templateType === key
                    ? "border-[#0A52D4] bg-[#0A52D4] text-white"
                    : "border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4]"
                }`}
              >
                {info.label}
              </button>
            ))}
          </div>

          <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
            Recipient: <strong className="text-[#191B23] dark:text-[#E1E2ED]">{application.email}</strong>
          </p>

          {/* Interview Schedule Fields */}
          {templateType === "interview" && (
            <div className="border border-[#0A52D4]/30 bg-[#F4F7FC] dark:bg-[#11131B] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#0A52D4]">
                  Interview Schedule (Included in email &amp; applicant status page)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    regenerateTemplate(
                      "interview",
                      interviewDate,
                      interviewTime,
                      interviewLocation
                    )
                  }
                  className="text-[11px] font-semibold text-[#0A52D4] hover:underline"
                >
                  Sync into email text
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7] mb-1">
                    Interview Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={interviewDate}
                    onChange={(e) => {
                      const v = e.target.value;
                      setInterviewDate(v);
                      regenerateTemplate("interview", v, interviewTime, interviewLocation);
                    }}
                    className="h-10 w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 text-[13px] rounded-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7] mb-1">
                    Interview Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={interviewTime}
                    onChange={(e) => {
                      const v = e.target.value;
                      setInterviewTime(v);
                      regenerateTemplate("interview", interviewDate, v, interviewLocation);
                    }}
                    className="h-10 w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 text-[13px] rounded-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7] mb-1">
                    Venue or Online Meeting Link *
                  </label>
                  <input
                    type="text"
                    required
                    value={interviewLocation}
                    onChange={(e) => {
                      const v = e.target.value;
                      setInterviewLocation(v);
                      regenerateTemplate("interview", interviewDate, interviewTime, v);
                    }}
                    placeholder="e.g. School Admin Block, Room 2 or https://meet.google.com/..."
                    className="h-10 w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 text-[13px] rounded-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Editable Subject */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7] mb-1">
              Email Subject *
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-10 w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] px-3 text-[13px] rounded-none"
            />
          </div>

          {/* Editable Body */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7]">
                Email Message (Editable) *
              </label>
              <button
                type="button"
                onClick={() =>
                  regenerateTemplate(
                    templateType,
                    interviewDate,
                    interviewTime,
                    interviewLocation
                  )
                }
                className="text-[11px] text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4] underline"
              >
                Reset to default template
              </button>
            </div>
            <textarea
              rows={9}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-3 text-[13px] leading-relaxed rounded-none"
            />
          </div>

          {/* Auto-move Stage Toggle */}
          {application.stage !== meta.targetStage && (
            <label className="flex items-center gap-2.5 text-[12px] cursor-pointer">
              <input
                type="checkbox"
                checked={updateStage}
                onChange={(e) => setUpdateStage(e.target.checked)}
                className="h-4 w-4 accent-[#0A52D4]"
              />
              <span>
                Also move application stage to <strong>{meta.targetStageLabel}</strong> and record in stage history
              </span>
            </label>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 border-t border-[#C3C6D7] dark:border-[#434654] pt-4">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="px-4 py-2 border border-[#C3C6D7] dark:border-[#434654] text-[12px] font-semibold rounded-none hover:bg-[#F4F7FC] dark:hover:bg-[#11131B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-5 py-2 border border-[#0A52D4] bg-[#0A52D4] text-white text-[12px] font-semibold uppercase tracking-wider hover:bg-[#0842B0] disabled:opacity-60 rounded-none"
            >
              {sending ? "Sending Email..." : `Send ${meta.label}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
