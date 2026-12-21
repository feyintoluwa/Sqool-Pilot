import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function Container({ children, className }) {
  return (
    <div className={cn("mx-auto w-full max-w-[1200px] px-5 sm:px-8", className)}>
      {children}
    </div>
  );
}

export function Eyebrow({ children, className }) {
  return <p className={cn("label-mono text-primary", className)}>{children}</p>;
}

export function SectionHead({ eyebrow, title, lede, align = "left" }) {
  return (
    <div className={cn("max-w-3xl", align === "center" && "mx-auto text-center")}>
      {eyebrow ? <Eyebrow className="mb-4">{eyebrow}</Eyebrow> : null}
      <h2 className="text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.02em] text-ink sm:text-[2.125rem]">
        {title}
      </h2>
      {lede ? (
        <p className="mt-4 text-[1.0625rem] leading-relaxed text-muted-foreground">{lede}</p>
      ) : null}
    </div>
  );
}

export function Section({ children, className, id }) {
  return (
    <section id={id} className={cn("scroll-mt-20 sm:scroll-mt-24 border-b border-border py-16 sm:py-24", className)}>
      <Container>{children}</Container>
    </section>
  );
}

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-none px-5 py-3 text-[0.9375rem] font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const btnStyles = {
  primary: "bg-primary text-primary-foreground hover:bg-primary-deep active:translate-y-px",
  outline:
    "border border-border-strong bg-surface text-ink hover:border-primary hover:text-primary active:translate-y-px",
  ghost: "text-ink hover:text-primary",
  inverse: "bg-white text-[#0A52D4] hover:bg-[#EEF3FF] active:translate-y-px",
  inverseOutline:
    "border border-white/40 bg-transparent text-white hover:border-white hover:bg-white/10 active:translate-y-px",
};

export function AppButton({ href, to, children, variant = "primary", className, onClick }) {
  const cls = cn(btnBase, btnStyles[variant], className);
  if (to) return <Link to={to} className={cls} onClick={onClick}>{children}</Link>;
  return <a href={href} className={cls} onClick={onClick}>{children}</a>;
}

export function LinkButton({ href, to, children, variant = "outline", className }) {
  const cls = cn(btnBase, btnStyles[variant], className);
  if (to) return <Link to={to} className={cls}>{children}</Link>;
  return <a href={href} className={cls}>{children}</a>;
}

export function TextLink({ href, to, children }) {
  const cls =
    "group inline-flex items-center gap-1.5 text-[0.9375rem] font-medium text-primary";
  const inner = (
    <>
      <span className="border-b border-primary/30 pb-0.5 transition-colors group-hover:border-primary">
        {children}
      </span>
      <span className="transition-transform duration-150 group-hover:translate-x-0.5">
        &rarr;
      </span>
    </>
  );
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  return <a href={href} className={cls}>{inner}</a>;
}

export function Panel({ children, className }) {
  return <div className={cn("border border-border bg-surface", className)}>{children}</div>;
}