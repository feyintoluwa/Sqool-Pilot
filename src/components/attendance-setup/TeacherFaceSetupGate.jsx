import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import Icon from "@/components/ui/icon";
import useStatusBarTint from "@/hooks/useStatusBarTint";
import SetupFaceReferenceModal from "@/components/teacher/SetupFaceReferenceModal";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

const PHOTO_TIPS = [
  {
    icon: "wb_sunny",
    title: "Use bright, even lighting",
    body: "Face a window or well-lit area. Avoid dark rooms or strong light behind you.",
  },
  {
    icon: "center_focus_strong",
    title: "Look straight at the camera",
    body: "Hold your phone at eye level and center your full face inside the guide.",
  },
  {
    icon: "visibility",
    title: "Keep your face unobstructed",
    body: "Remove hats, sunglasses, or masks so your features are clearly visible.",
  },
  {
    icon: "photo_camera",
    title: "Use a plain background",
    body: "Stand in front of a clear wall with no other people in the frame.",
  },
];

export default function TeacherFaceSetupGate({ teacher }) {
  useStatusBarTint("#0A52D4");
  const navigate = useNavigate();
  const [showSetup, setShowSetup] = useState(false);
  const [photoStatus, setPhotoStatus] = useState(teacher?.photo_status || "none");

  useEffect(() => {
    setPhotoStatus(teacher?.photo_status || "none");
  }, [teacher?.photo_status, teacher?.reference_photo_url]);

  const isPending = photoStatus === "pending_approval";
  const isRejected = photoStatus === "rejected";
  const isApproved = photoStatus === "approved";

  const topPill = isPending
    ? {
        label: "Under Review",
        cls: "bg-[#DBE1FF] text-[#1B2E5F] dark:bg-[#334477] dark:text-[#DBE1FF]",
      }
    : isRejected
      ? {
          label: "Action Needed",
          cls: "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A] dark:text-[#FFDAD6]",
        }
      : isApproved
        ? {
            label: "Verified",
            cls: "bg-[#DCFCE7] text-[#14532D] dark:bg-emerald-950/70 dark:text-emerald-200",
          }
        : {
            label: "Required",
            cls: "bg-[#FEF3C7] text-[#78350F] dark:bg-amber-950/70 dark:text-amber-200",
          };

  const statusMeta = isPending
    ? {
        icon: "hourglass_top",
        iconCls: "text-[#0A52D4] dark:text-[#B4C5FF]",
        text: "Awaiting admin approval",
        badge: "In Review",
        badgeCls: "bg-[#DBE1FF] text-[#1B2E5F] border-[#0A52D4]/30 dark:bg-[#334477] dark:text-[#DBE1FF]",
      }
    : isRejected
      ? {
          icon: "error",
          iconCls: "text-[#BA1A1A] dark:text-[#FFB4AB]",
          text: "Photo was not approved",
          badge: "Rejected",
          badgeCls: "bg-[#FFDAD6] text-[#93000A] border-[#BA1A1A]/30 dark:bg-[#93000A] dark:text-[#FFDAD6]",
        }
      : isApproved
        ? {
            icon: "check_circle",
            iconCls: "text-[#15803D] dark:text-emerald-400",
            text: "Reference photo saved",
            badge: "Verified",
            badgeCls: "bg-[#DCFCE7] text-[#14532D] border-[#15803D]/30 dark:bg-emerald-950/70 dark:text-emerald-200",
          }
        : {
            icon: "pending",
            iconCls: "text-[#D97706] dark:text-amber-400",
            text: "Not set up yet",
            badge: "Pending",
            badgeCls: "bg-[#EDEDF8] text-[#434654] border-[#C3C6D7] dark:bg-[#282A32] dark:text-[#C3C6D7] dark:border-[#434654]",
          };

  return (
    <div
      style={FONT_BODY}
      className="-mx-4 sm:-mx-6 lg:mx-0 -mt-4 lg:mt-0 min-h-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] pb-24 lg:pb-12 antialiased"
    >
      {/* Top Royal Blue Header Band */}
      <header className="bg-[#0A52D4] text-white px-4 sm:px-6 pt-3 lg:pt-6 pb-6 border-b border-[#003CA4]">
        <div className="max-w-2xl mx-auto flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Back"
              className="inline-flex items-center justify-center w-10 h-10 border border-white/40 text-white bg-[#0A52D4] rounded-none hover:bg-[#003CA4] transition-colors shrink-0"
            >
              <Icon name="arrow_back" style={{ fontSize: "20px" }} />
            </button>
            <div className="flex flex-col text-right">
              <span
                style={FONT_MONO}
                className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white/90"
              >
                SQOOL PILOT
              </span>
              <span className="text-[12px] leading-[16px] text-white/85">Staff Attendance</span>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[12px] leading-[16px] text-white/85">Identity verification</span>
            <h1
              style={FONT_HEADLINE}
              className="text-[28px] leading-[34px] tracking-[-0.25px] font-bold text-white"
            >
              Facial recognition setup
            </h1>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto flex flex-col gap-3 lg:pt-4">
        {/* Section 1: Why Facial Recognition is Required */}
        <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span
              style={FONT_MONO}
              className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
            >
              REQUIRED FOR CHECK-IN
            </span>
            <span
              className={`px-2 py-0.5 text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none ${topPill.cls}`}
            >
              {topPill.label}
            </span>
          </div>

          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3.5 flex items-start gap-3">
            <div className="w-11 h-11 bg-[#DBE1FF] dark:bg-[#334477] text-[#0A52D4] dark:text-[#DBE1FF] border border-[#0A52D4]/20 flex items-center justify-center shrink-0 rounded-none">
              <Icon name="face" style={{ fontSize: "24px" }} />
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <h2
                style={FONT_HEADLINE}
                className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
              >
                {isPending
                  ? "Reference photo submitted"
                  : isRejected
                    ? "New reference photo needed"
                    : "Reference photo required"}
              </h2>
              <p className="text-[12.5px] leading-[18px] text-[#434654] dark:text-[#C3C6D7]">
                {isPending
                  ? "Your photo has been submitted and is waiting for your school administrator to approve it before you can clock in."
                  : isRejected
                    ? "Your previous reference photo was not approved. Please review the tips below and capture a clearer photo."
                    : "Your school requires facial recognition to verify attendance when you clock in and out on campus. Your reference photo is encrypted and used only for check-in verification."}
              </p>
            </div>
          </div>

          {/* Reference Photo Status Box */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-3.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon name={statusMeta.icon} className={`shrink-0 ${statusMeta.iconCls}`} style={{ fontSize: "20px" }} />
              <div className="flex flex-col min-w-0">
                <span
                  style={FONT_MONO}
                  className="text-[10.5px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
                >
                  PHOTO STATUS
                </span>
                <span
                  style={FONT_HEADLINE}
                  className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED] truncate"
                >
                  {statusMeta.text}
                </span>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 border text-[10.5px] leading-[14px] tracking-[0.6px] font-semibold uppercase rounded-none shrink-0 ${statusMeta.badgeCls}`}
            >
              {statusMeta.badge}
            </span>
          </div>
        </section>

        {/* Section 2: Tips for Taking a Good Reference Photo */}
        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 sm:px-6 py-4 flex flex-col gap-3">
          <span
            style={FONT_MONO}
            className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]"
          >
            TIPS FOR A GOOD REFERENCE PHOTO
          </span>

          <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654]">
            {PHOTO_TIPS.map((tip) => (
              <div key={tip.title} className="p-3.5 flex items-start gap-3">
                <div className="w-8 h-8 bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] text-[#0A52D4] dark:text-[#B4C5FF] flex items-center justify-center shrink-0 rounded-none">
                  <Icon name={tip.icon} style={{ fontSize: "18px" }} />
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <p
                    style={FONT_HEADLINE}
                    className="text-[15px] leading-[20px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                  >
                    {tip.title}
                  </p>
                  <p className="text-[12.5px] leading-[17px] text-[#434654] dark:text-[#C3C6D7]">
                    {tip.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 3: Primary CTA */}
        {!isPending && !isApproved && (
          <section className="px-4 sm:px-6 lg:px-0 pt-1">
            <button
              type="button"
              onClick={() => setShowSetup(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors"
            >
              <Icon name="photo_camera" style={{ fontSize: "18px" }} />
              <span>
                {isRejected ? "Submit new reference photo" : "Set up facial recognition photo"}
              </span>
            </button>
          </section>
        )}
      </main>

      <SetupFaceReferenceModal
        open={showSetup}
        onClose={() => setShowSetup(false)}
        teacher={teacher}
        onSaved={(result) => {
          if (result?.status === "pending_approval") {
            setPhotoStatus("pending_approval");
            toast.success("Reference photo submitted for admin approval");
          } else if (result?.status === "updated") {
            setPhotoStatus("approved");
            toast.success("Facial recognition photo saved");
          }
        }}
      />
    </div>
  );
}
