import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { Check } from "@/lib/icons"

import { cn } from "@/lib/utils"

const Checkbox = React.forwardRef(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      "peer h-4 w-4 shrink-0 rounded-none border border-[#737686] dark:border-[#8D90A0] bg-[#F3F3FE] dark:bg-[#191B23] transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0A52D4] disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[#0A52D4] data-[state=checked]:border-[#0A52D4] data-[state=checked]:text-white",
      className
    )}
    {...props}>
    <CheckboxPrimitive.Indicator className={cn("flex items-center justify-center text-current")}>
      <Check className="h-3.5 w-3.5" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
))
Checkbox.displayName = CheckboxPrimitive.Root.displayName

export { Checkbox }
