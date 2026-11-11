import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, GraduationCap, Users, BookOpen } from "@/lib/icons";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";

const roles = [
  {
    title: "School owner or administrator",
    description: "Set up your school, manage classes, staff, fees and results.",
    to: "/school-register",
    icon: GraduationCap,
    tag: "School account",
  },
  {
    title: "Teacher",
    description: "Join your school with an invitation code and take attendance.",
    to: "/teacher-register",
    icon: BookOpen,
    tag: "Staff account",
  },
  {
    title: "Parent",
    description: "Follow your child's attendance, results, fees and school notices.",
    to: "/parent-register",
    icon: Users,
    tag: "Parent account",
  },
];

export default function CreateAccount() {
  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-20 max-w-5xl items-center justify-between px-5 sm:px-8">
          <Link to="/" aria-label="Sqool Pilot home">
            <AppHeaderLogo className="h-auto w-52" />
          </Link>
          <Link
            to="/login"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            Already have an account? Log in
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>

        <p className="label-mono mt-8 text-primary">Create an account</p>
        <h1 className="mt-3 text-[2rem] leading-[1.1] font-semibold tracking-[-0.02em] text-foreground sm:text-[2.5rem]">
          Who are you creating this account for?
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          Choose your role and we'll set up the right Sqool Pilot account for you.
        </p>

        <div className="mt-9 space-y-3">
          {roles.map(({ title, description, to, icon: RoleIcon, tag }) => (
            <Link
              key={to}
              to={to}
              className="group flex items-start gap-4 border border-border bg-card p-5 transition-colors hover:border-primary sm:items-center sm:p-6"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-border bg-primary-tint text-primary">
                <RoleIcon className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="label-mono block text-muted-foreground">{tag}</span>
                <span className="mt-1 block text-base font-semibold text-foreground">
                  {title}
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                  {description}
                </span>
              </span>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary sm:mt-0" />
            </Link>
          ))}
        </div>

        <p className="mt-8 text-sm text-muted-foreground">
          Not sure which one? Start with the school account — you can add teachers and
          parents afterwards.
        </p>
      </main>
    </div>
  );
}