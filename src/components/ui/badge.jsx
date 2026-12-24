import * as React from "react"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-none border px-2 py-0.5 text-[11px] leading-[14px] font-semibold uppercase tracking-[0.5px] transition-colors duration-100 ease-out focus:outline-none focus:ring-1 focus:ring-[#0A52D4]",
  {
    variants: {
      variant: {
        default:
          "border-[#0A52D4] bg-[#0A52D4] text-white",
        secondary:
          "border-[#C3C6D7] dark:border-[#434654] bg-[#DBE1FF] dark:bg-[#334477] text-[#1B2E5F] dark:text-[#DBE1FF]",
        destructive:
          "border-[#BA1A1A]/30 bg-[#FFDAD6] dark:bg-[#93000A] text-[#93000A] dark:text-[#FFDAD6]",
        outline:
          "border-[#C3C6D7] dark:border-[#434654] bg-transparent text-[#434654] dark:text-[#C3C6D7]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  ...props
}) {
  return (<div className={cn(badgeVariants({ variant }), className)} {...props} />);
}

export { Badge, badgeVariants }
