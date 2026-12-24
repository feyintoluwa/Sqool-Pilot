import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"
import { Loader2 } from "@/lib/icons"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-none text-[14px] leading-[18px] font-semibold tracking-[0.1px] transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0A52D4] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 [&_.material-symbols-outlined]:pointer-events-none [&_.material-symbols-outlined]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[#0A52D4] text-white border border-[#0A52D4] hover:bg-[#003CA4] hover:border-[#003CA4]",
        destructive:
          "bg-[#BA1A1A] text-white border border-[#BA1A1A] hover:bg-[#93000A] hover:border-[#93000A]",
        outline:
          "border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4] hover:text-[#0A52D4] hover:bg-[#F3F3FE] dark:hover:bg-[#191B23]",
        secondary:
          "bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF] border border-[#C3C6D7] dark:border-[#434654] hover:bg-[#C3C6D7]/50 dark:hover:bg-[#334477]/80",
        ghost:
          "text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#F3F3FE] dark:hover:bg-[#282A32] hover:text-[#0A52D4] dark:hover:text-[#B4C5FF]",
        link: "text-[#0A52D4] dark:text-[#B4C5FF] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-none px-3 text-xs",
        lg: "h-11 rounded-none px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Button = React.forwardRef(({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return (
    (<Comp
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      disabled={disabled || loading}
      {...props}>
      {asChild ? children : (<>{loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}</>)}
    </Comp>)
  );
})
Button.displayName = "Button"

export { Button, buttonVariants }
