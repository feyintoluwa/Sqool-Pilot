import { cn } from "@/lib/utils";

/**
 * Page-shaped loading placeholder.
 *
 * It mirrors the real page structure (royal blue header band or standard page
 * heading, then bordered content sections) so that while a page's essential
 * data resolves, the application shell, navigation and page outline stay on
 * screen instead of collapsing into a bare centred spinner.
 */

const BAR = "animate-pulse bg-[#E7E7F2] dark:bg-[#282A32]";
const WIDTHS = ["w-2/3", "w-1/2", "w-3/5", "w-2/5", "w-1/2", "w-3/4"];

function ListRows({ rows }) {
  return (
    <ul className="divide-y divide-[#C3C6D7] dark:divide-[#434654] border-t border-b border-[#C3C6D7] dark:border-[#434654]">
      {Array.from({ length: rows }).map((_, index) => (
        <li key={index} className="py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className={cn("w-10 h-10 shrink-0", BAR)} />
            <div className="flex flex-col gap-1.5 min-w-0 flex-1">
              <div className={cn("h-3.5", BAR, WIDTHS[index % WIDTHS.length])} />
              <div className={cn("h-2.5 w-1/3", BAR)} />
            </div>
          </div>
          <div className={cn("w-12 h-5 shrink-0", BAR)} />
        </li>
      ))}
    </ul>
  );
}

function BandHeader() {
  return (
    <header
      data-skeleton-band-header="true"
      className="bg-[#0A52D4] px-4 lg:px-6 pb-6 flex flex-col gap-6"
      style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 bg-white/30 shrink-0" />
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="h-2.5 w-28 bg-white/30" />
            <div className="h-3 w-20 bg-white/25" />
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-10 h-10 border border-white/40" />
          <div className="w-10 h-10 border border-white/40" />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="h-3 w-40 bg-white/25" />
        <div className="h-7 w-56 max-w-full bg-white/30" />
      </div>
    </header>
  );
}

export default function PageSkeleton({
  variant = "band",
  rows = 5,
  label = "Loading page",
  className = "",
}) {
  if (variant === "plain") {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-live="polite"
        className={cn("w-full flex flex-col gap-5", className)}
      >
        <span className="sr-only">{label}</span>
        <div className="flex flex-col gap-2">
          <div className={cn("h-6 w-56 max-w-full", BAR)} />
          <div className={cn("h-3.5 w-72 max-w-full", BAR)} />
        </div>

        <section className="bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] p-4 flex flex-col gap-3">
          <ListRows rows={rows} />
        </section>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={cn(
        "w-full bg-[#F4F7FC] dark:bg-[#11131B] flex flex-col antialiased",
        className
      )}
    >
      <span className="sr-only">{label}</span>
      <BandHeader />

      <div className="flex flex-col gap-3 lg:mt-4 lg:gap-4">
        <section className="bg-white dark:bg-[#1D1F27] border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 flex flex-col gap-3">
          <div className={cn("h-9 w-full", BAR)} />
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className={cn("h-8 flex-1", BAR)} />
            ))}
          </div>
        </section>

        <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-4 lg:py-5 flex flex-col gap-3">
          <div className={cn("h-4 w-32", BAR)} />
          <ListRows rows={rows} />
        </section>
      </div>
    </div>
  );
}