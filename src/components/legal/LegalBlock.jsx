import { cn } from "@/lib/utils";

export default function LegalBlock({ id, title, children, className }) {
  return (
    <section id={id} className={cn("scroll-mt-24 border-t border-border pt-8", className)}>
      <h2 className="text-[1.0625rem] font-semibold tracking-[-0.01em] text-ink sm:text-[1.1875rem]">
        {title}
      </h2>
      <div className="legal-prose mt-3 text-ink/85">{children}</div>
    </section>
  );
}