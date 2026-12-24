import * as React from "react"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const alertVariants = cva(
  "relative w-full rounded-none border border-[#C3C6D7] dark:border-[#434654] border-l-[3px] px-4 py-3 text-sm [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg~*]:pl-7",
  {
    variants: {
      variant: {
        default: "border-l-[#0A52D4] bg-white dark:bg-[#1D1F27] text-[#191B23] dark:text-[#E1E2ED] [&>svg]:text-[#0A52D4] dark:[&>svg]:text-[#B4C5FF]",
        destructive:
          "border-[#BA1A1A]/40 border-l-[#BA1A1A] bg-[#FFDAD6]/40 dark:bg-[#93000A]/30 text-[#93000A] dark:text-[#FFDAD6] [&>svg]:text-[#BA1A1A]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const Alert = React.forwardRef(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(alertVariants({ variant }), className)}
    {...props} />
))
Alert.displayName = "Alert"

const AlertTitle = React.forwardRef(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn("font-['Red_Hat_Text',sans-serif] mb-1 font-bold leading-snug tracking-[-0.1px]", className)}
    {...props} />
))
AlertTitle.displayName = "AlertTitle"

const AlertDescription = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-sm [&_p]:leading-relaxed", className)}
    {...props} />
))
AlertDescription.displayName = "AlertDescription"

export { Alert, AlertTitle, AlertDescription }
