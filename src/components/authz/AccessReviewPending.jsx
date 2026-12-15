import { ShieldAlert, Loader2 } from "@/lib/icons";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import { base44 } from "@/api/base44Client";

const REASONS = {
  multiple_schools:
    "Your account is linked to more than one school. A school owner needs to confirm which school you belong to.",
  no_verified_school_record:
    "No school has confirmed your position yet. Ask your school owner to add you from Admin Management.",
  access_suspended: "Your access was suspended by your school owner.",
  staff_archived:
    "Your staff record for this school has been archived and your school access has ended. Contact your school administrator if you return or believe this was an error.",
};

export default function AccessReviewPending({ context }) {
  const [leaving, setLeaving] = useState(false);

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
      <AppHeaderLogo className="w-40 h-auto" />
      <div className="h-12 w-12 rounded-full bg-warning/15 flex items-center justify-center">
        <ShieldAlert className="h-6 w-6 text-warning" />
      </div>
      <h1 className="text-lg font-semibold">
        {context?.review_reason === "staff_archived"
          ? "Your school access has ended"
          : "Your access is waiting for confirmation"}
      </h1>
      <p className="text-sm text-muted-foreground max-w-md">
        {REASONS[context?.review_reason] ||
          "Your account could not be matched to a school yet. Your school owner can confirm your position."}
      </p>
      <p className="text-xs text-muted-foreground font-mono">{context?.email}</p>
      <Button
        variant="outline"
        className="rounded-xl"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          base44.auth.logout("/login");
        }}
      >
        {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Sign out
      </Button>
    </div>
  );
}