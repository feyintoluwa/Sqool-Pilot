import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import { ShieldAlert } from "@/lib/icons";

/**
 * Shown when the platform has suspended this school. Every account at the
 * school is blocked here, not merely hidden from the dashboard.
 */
export default function SuspendedSchoolScreen({ context }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <div className="w-full max-w-md border border-border bg-card p-6">
        <AppHeaderLogo className="w-40 h-auto" />
        <div className="mt-5 flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div>
            <h1 className="text-base font-semibold text-ink">Access suspended</h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
              {context?.school_name ? `${context.school_name} has` : "This school has"} been suspended on Sqool Pilot.
              All accounts at the school are paused until the platform reactivates it. Your records are safe.
            </p>
            <p className="mt-2 text-[12px] text-muted-foreground">
              Contact the Sqool Pilot team to resolve this and restore access.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          className="mt-5 w-full rounded-none"
          onClick={() => base44.auth.logout("/")}
        >
          Sign out
        </Button>
      </div>
    </div>
  );
}