import { Dialog, DialogContent } from "@/components/ui/dialog";
import Icon from "@/components/ui/icon";
import { useNavigate } from "react-router-dom";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };

/**
 * LimitReachedModal — shown when a usage limit is hit (students, staff, sub-admins).
 * Styled to match the Stitch sharp-edge Feature Locked modal family.
 */
export default function LimitReachedModal({ open, onClose, message, userRole = "admin" }) {
  const navigate = useNavigate();
  const isAdmin = userRole === "admin";

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent
        style={FONT_BODY}
        className="max-w-[390px] w-[calc(100%-2rem)] p-4 sm:p-5 bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] border border-[#C3C6D7] dark:border-[#434654] border-t-4 border-t-[#D97706] rounded-none sm:rounded-none shadow-none [&>button.absolute]:hidden flex flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="px-2 py-1 bg-[#FEF3C7] dark:bg-amber-950/60 border border-[#D97706]/40 text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-[#78350F] dark:text-amber-200 rounded-none">
            {isAdmin ? "Plan capacity limit" : "Plan restriction"}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-white flex items-center justify-center rounded-none transition-colors"
          >
            <Icon name="close" style={{ fontSize: "18px" }} />
          </button>
        </div>

        <div className="flex items-start gap-3">
          <div className="w-11 h-11 bg-[#FEF3C7] dark:bg-amber-950/60 text-[#78350F] dark:text-amber-300 border border-[#D97706]/30 flex items-center justify-center shrink-0 rounded-none">
            <Icon name={isAdmin ? "warning" : "lock"} style={{ fontSize: "22px" }} />
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <h2
              style={FONT_HEADLINE}
              className="text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#191B23] dark:text-[#E1E2ED]"
            >
              {isAdmin ? "Plan limit reached" : "Feature unavailable"}
            </h2>
            <p className="text-[14px] leading-[20px] text-[#434654] dark:text-[#C3C6D7]">
              {isAdmin
                ? message
                : "This action is not available on your school's current plan. Please contact your school administrator to unlock it."}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  navigate("/admin/subscription");
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none transition-colors duration-100"
              >
                <Icon name="workspace_premium" style={{ fontSize: "18px" }} />
                <span>Upgrade plan</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full inline-flex items-center justify-center px-4 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
              >
                Maybe later
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full inline-flex items-center justify-center px-4 py-2.5 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] text-[14px] leading-[18px] tracking-[0.1px] font-semibold rounded-none hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] transition-colors duration-100"
            >
              Close
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
