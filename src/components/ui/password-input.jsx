import * as React from "react";
import { Eye, EyeOff } from "@/lib/icons";
import { cn } from "@/lib/utils";

/**
 * PasswordInput — a password field with a toggle eye button to show/hide the value.
 * Drop-in replacement for <Input type="password" ... /> — accepts all the same props.
 */
const PasswordInput = React.forwardRef(({ className, ...props }, ref) => {
  const [visible, setVisible] = React.useState(false);
  return (
    <div className="relative w-full">
      <input
        type={visible ? "text" : "password"}
        className={cn(
          "flex h-10 w-full rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 pr-10 text-base text-[#191B23] dark:text-[#E1E2ED] transition-colors duration-100 ease-out file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-[#191B23] dark:file:text-[#E1E2ED] placeholder:text-[#737686] focus-visible:outline-none focus-visible:border-[#0A52D4] focus-visible:ring-0 focus-visible:bg-white dark:focus-visible:bg-[#1D1F27] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className
        )}
        ref={ref}
        {...props}
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#434654] dark:text-[#C3C6D7] hover:text-[#0A52D4] dark:hover:text-[#B4C5FF] transition-colors duration-100 ease-out p-1"
        aria-label={visible ? "Hide password" : "Show password"}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";

export { PasswordInput };
