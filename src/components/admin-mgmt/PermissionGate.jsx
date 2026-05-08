import { ShieldAlert } from "lucide-react";

/**
 * Wrap any section/action with this gate.
 * If `allowed` is false, renders a denied message (or nothing if `silent`).
 *
 * Usage:
 *   <PermissionGate allowed={can("can_manage_teachers")}>
 *     <Button>Add Teacher</Button>
 *   </PermissionGate>
 */
export default function PermissionGate({ allowed, silent = false, children }) {
  if (allowed) return children;
  if (silent) return null;
  return (
    <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/60 border border-border text-muted-foreground text-sm">
      <ShieldAlert className="h-4 w-4 shrink-0" />
      You don't have permission to perform this action.
    </div>
  );
}