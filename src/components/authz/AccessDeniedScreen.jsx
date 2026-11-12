import { Link } from "react-router-dom";
import { ShieldAlert } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";

const MESSAGES = {
  platform_only: "This area belongs to Sqool Pilot platform staff.",
  not_granted: "Your school owner has not granted access to this section.",
  owner_only: "This section is limited to the school owner.",
  not_active: "Your account is not active yet.",
};

export default function AccessDeniedScreen({ context }) {
  const home = context?.home_route || "/";
  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
      <AppHeaderLogo className="w-40 h-auto" />
      <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
        <ShieldAlert className="h-6 w-6 text-muted-foreground" />
      </div>
      <h1 className="text-lg font-semibold">You don't have access to this dashboard</h1>
      <p className="text-sm text-muted-foreground max-w-sm">
        This account is signed in as {context?.role ? context.role.replace(/_/g, " ") : "a school user"}.
        Open your own dashboard to continue.
      </p>
      <Button asChild variant="outline" className="rounded-xl">
        <Link to={home}>Go to my dashboard</Link>
      </Button>
    </div>
  );
}