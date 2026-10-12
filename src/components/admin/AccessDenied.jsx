import { Link } from "react-router-dom";
import { ShieldAlert } from "@/lib/icons";
import { Button } from "@/components/ui/button";

export default function AccessDenied({ reason }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
      <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
        <ShieldAlert className="h-6 w-6 text-muted-foreground" />
      </div>
      <h2 className="text-lg font-semibold">You don't have access to this area</h2>
      <p className="text-sm text-muted-foreground max-w-sm">
        {reason === "owner_only"
          ? "This section is limited to the school owner."
          : "Ask your school owner to grant you access from Admin Management if you need it."}
      </p>
      <Button asChild variant="outline" className="rounded-xl mt-1">
        <Link to="/admin">Back to dashboard</Link>
      </Button>
    </div>
  );
}