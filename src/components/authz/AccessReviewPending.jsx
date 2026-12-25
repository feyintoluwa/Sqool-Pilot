import { ShieldAlert, Loader2, KeyRound } from "@/lib/icons";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import { base44 } from "@/api/base44Client";

const REASONS = {
  multiple_schools:
    "Your account is linked to more than one school. A school owner needs to confirm which school you belong to.",
  no_verified_school_record:
    "No school has confirmed your position yet. Ask your school owner to add you, or enter an invite code to join a school.",
  access_suspended: "Your access was suspended by your school owner.",
  staff_archived:
    "Your previous school archived your staff profile and ended your access there. If you are moving to a new school on Sqool Pilot, you can use this same email to join with an invite code.",
};

export default function AccessReviewPending({ context }) {
  const [leaving, setLeaving] = useState(false);
  const navigate = useNavigate();
  const canJoinNewSchool =
    context?.review_reason === "staff_archived" ||
    context?.review_reason === "no_verified_school_record";

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
      <AppHeaderLogo className="w-40 h-auto" />
      <div className="h-12 w-12 rounded-full bg-warning/15 flex items-center justify-center">
        <ShieldAlert className="h-6 w-6 text-warning" />
      </div>
      <h1 className="text-lg font-semibold">
        {context?.review_reason === "staff_archived"
          ? "Your previous school access has ended"
          : "Your access is waiting for confirmation"}
      </h1>
      <p className="text-sm text-muted-foreground max-w-md">
        {REASONS[context?.review_reason] ||
          "Your account could not be matched to a school yet. Your school owner can confirm your position."}
      </p>
      <p className="text-xs text-muted-foreground font-mono">{context?.email}</p>
      <div className="flex flex-col sm:flex-row items-center gap-2.5 mt-1">
        {canJoinNewSchool && (
          <Button
            className="rounded-none bg-[#0A52D4] text-white hover:bg-[#003CA4]"
            onClick={() => navigate("/teacher-register")}
          >
            <KeyRound className="h-4 w-4 mr-1.5" />
            Join a New School
          </Button>
        )}
        <Button
          variant="outline"
          className="rounded-none"
          disabled={leaving}
          onClick={() => {
            setLeaving(true);
            base44.auth.logout("/signin");
          }}
        >
          {leaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Sign out
        </Button>
      </div>
    </div>
  );
}