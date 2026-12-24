import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}) {
  return (
    (<div
      className={cn("animate-pulse rounded-none bg-[#E7E7F2] dark:bg-[#282A32]", className)}
      {...props} />)
  );
}

export { Skeleton }
