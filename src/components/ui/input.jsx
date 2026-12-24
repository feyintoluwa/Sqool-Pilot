import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef(({ className, type, ...props }, ref) => {
  return (
    (<input
      type={type}
      className={cn(
        "flex h-10 w-full rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] px-3 py-2 text-base text-[#191B23] dark:text-[#E1E2ED] transition-colors duration-100 ease-out file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-[#191B23] dark:file:text-[#E1E2ED] placeholder:text-[#737686] focus-visible:outline-none focus-visible:border-[#0A52D4] focus-visible:ring-0 focus-visible:bg-white dark:focus-visible:bg-[#1D1F27] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        className
      )}
      ref={ref}
      {...props} />)
  );
})
Input.displayName = "Input"

export { Input }
