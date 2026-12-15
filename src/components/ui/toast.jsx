import * as React from "react";
import { cva } from "class-variance-authority";
import Icon from "@/components/ui/icon";
import { cn } from "@/lib/utils";

const ToastProvider = React.forwardRef(({ children, ...props }, ref) => (
  <div
    ref={ref}
    className="sqool-toast-viewport pointer-events-none fixed inset-x-0 z-[120] flex max-h-screen w-full flex-col gap-2 px-3 lg:top-4 lg:right-4 lg:left-auto lg:bottom-auto lg:w-[360px] lg:px-0"
    {...props}
  >
    {children}
  </div>
));
ToastProvider.displayName = "ToastProvider";

const ToastViewport = React.forwardRef(({ ...props }, ref) => (
  <div ref={ref} className="sr-only" aria-hidden="true" {...props} />
));
ToastViewport.displayName = "ToastViewport";

const toastVariants = cva(
  "group pointer-events-auto relative w-full overflow-hidden rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] shadow-[0_10px_28px_rgba(15,23,42,0.16)] transition-all data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[swipe=end]:animate-out data-[state=closed]:fade-out-80 data-[state=closed]:slide-out-to-right-full data-[state=open]:slide-in-from-top-full",
  {
    variants: {
      variant: {
        default: "",
        success: "",
        warning: "",
        info: "",
        destructive: "destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const VARIANT_META = {
  success: {
    bar: "bg-[#0A52D4]",
    tile: "bg-[#DCFCE7] text-[#14532D] border-[#15803D]/30 dark:bg-[#14532D]/40 dark:text-[#86EFAC] dark:border-[#15803D]/50",
    icon: "check_circle",
  },
  destructive: {
    bar: "bg-[#BA1A1A]",
    tile: "bg-[#FFDAD6] text-[#93000A] border-[#BA1A1A]/30 dark:bg-[#93000A]/40 dark:text-[#FFB4AB] dark:border-[#BA1A1A]/50",
    icon: "error",
  },
  warning: {
    bar: "bg-[#D97706]",
    tile: "bg-[#FEF3C7] text-[#78350F] border-[#D97706]/30 dark:bg-[#78350F]/40 dark:text-[#FDE68A] dark:border-[#D97706]/50",
    icon: "warning",
  },
  info: {
    bar: "bg-[#0A52D4]",
    tile: "bg-[#DBE1FF] text-[#1B2E5F] border-[#0A52D4]/30 dark:bg-[#334477]/50 dark:text-[#DBE1FF] dark:border-[#B4C5FF]/40",
    icon: "info",
  },
  default: {
    bar: "bg-[#0A52D4]",
    tile: "bg-[#DCFCE7] text-[#14532D] border-[#15803D]/30 dark:bg-[#14532D]/40 dark:text-[#86EFAC] dark:border-[#15803D]/50",
    icon: "check_circle",
  },
};

const Toast = React.forwardRef(({ className, variant = "default", open = true, onOpenChange, children, ...props }, ref) => {
  if (!open) return null;
  const meta = VARIANT_META[variant] || VARIANT_META.default;
  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      className={cn(toastVariants({ variant }), className)}
      {...props}
    >
      <div className={cn("h-0.5 w-full", meta.bar)} />
      <div className="flex items-center gap-3 px-3 py-3">
        <div
          className={cn(
            "w-9 h-9 border flex items-center justify-center shrink-0 rounded-none",
            meta.tile
          )}
          aria-hidden="true"
        >
          <Icon name={meta.icon} style={{ fontSize: "20px" }} />
        </div>
        {children}
      </div>
    </div>
  );
});
Toast.displayName = "Toast";

const ToastAction = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "inline-flex shrink-0 items-center justify-center px-2.5 py-1.5 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#282A32] text-[13px] leading-[18px] font-semibold text-[#003CA4] dark:text-[#B4C5FF] hover:bg-[#DBE1FF]/40 dark:hover:bg-[#33343D] transition-colors duration-100 rounded-none cursor-pointer",
      className
    )}
    {...props}
  />
));
ToastAction.displayName = "ToastAction";

const ToastClose = React.forwardRef(({ className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    aria-label="Dismiss notification"
    className={cn(
      "w-8 h-8 flex items-center justify-center shrink-0 text-[#434654] dark:text-[#C3C6D7] hover:text-[#191B23] dark:hover:text-[#E1E2ED] hover:bg-[#EDEDF8] dark:hover:bg-[#282A32] transition-colors duration-100 rounded-none",
      className
    )}
    toast-close=""
    {...props}
  >
    <Icon name="close" style={{ fontSize: "18px" }} />
  </button>
));
ToastClose.displayName = "ToastClose";

const ToastTitle = React.forwardRef(({ className, ...props }, ref) => (
  <p
    ref={ref}
    style={{ fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' }}
    className={cn("text-[15px] leading-[21px] font-semibold text-[#191B23] dark:text-[#E1E2ED]", className)}
    {...props}
  />
));
ToastTitle.displayName = "ToastTitle";

const ToastDescription = React.forwardRef(({ className, ...props }, ref) => (
  <p
    ref={ref}
    style={{ fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' }}
    className={cn("text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7] mt-0.5", className)}
    {...props}
  />
));
ToastDescription.displayName = "ToastDescription";

export {
  ToastProvider,
  ToastViewport,
  Toast,
  ToastTitle,
  ToastDescription,
  ToastClose,
  ToastAction,
};