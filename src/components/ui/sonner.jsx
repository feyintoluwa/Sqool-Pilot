import { Toaster as Sonner } from "sonner";
import Icon from "@/components/ui/icon";

function StatusTile({ className, icon, spin = false }) {
  return (
    <span
      className={`w-9 h-9 flex items-center justify-center shrink-0 rounded-none border ${className}`}
      aria-hidden="true"
    >
      <Icon
        name={icon}
        className={spin ? "animate-spin" : ""}
        style={{ fontSize: "20px" }}
      />
    </span>
  );
}

const STITCH_TOAST_ICONS = {
  success: (
    <StatusTile
      icon="check_circle"
      className="bg-[#DCFCE7] text-[#14532D] border-[#15803D]/30 dark:bg-[#14532D]/40 dark:text-[#86EFAC] dark:border-[#15803D]/50"
    />
  ),
  error: (
    <StatusTile
      icon="error"
      className="bg-[#FFDAD6] text-[#93000A] border-[#BA1A1A]/30 dark:bg-[#93000A]/40 dark:text-[#FFB4AB] dark:border-[#BA1A1A]/50"
    />
  ),
  warning: (
    <StatusTile
      icon="warning"
      className="bg-[#FEF3C7] text-[#78350F] border-[#D97706]/30 dark:bg-[#78350F]/40 dark:text-[#FDE68A] dark:border-[#D97706]/50"
    />
  ),
  info: (
    <StatusTile
      icon="info"
      className="bg-[#DBE1FF] text-[#1B2E5F] border-[#0A52D4]/30 dark:bg-[#334477]/50 dark:text-[#DBE1FF] dark:border-[#B4C5FF]/40"
    />
  ),
  loading: (
    <StatusTile
      icon="progress_activity"
      spin
      className="bg-[#F3F3FE] text-[#0A52D4] border-[#C3C6D7] dark:bg-[#282A32] dark:text-[#B4C5FF] dark:border-[#434654]"
    />
  ),
  close: <Icon name="close" style={{ fontSize: "18px" }} />,
};

const Toaster = ({ ...props }) => {
  return (
    <Sonner
      position="top-right"
      closeButton
      offset={16}
      mobileOffset={{
        top: "calc(var(--mobile-header-total) + 8px)",
        left: "12px",
        right: "12px",
      }}
      icons={STITCH_TOAST_ICONS}
      className="toaster sqool-sonner-toaster group"
      toastOptions={{
        style: {
          borderRadius: "0px",
          zIndex: 120,
        },
        ...props.toastOptions,
      }}
      {...props}
    />
  );
};

export { Toaster, STITCH_TOAST_ICONS };
