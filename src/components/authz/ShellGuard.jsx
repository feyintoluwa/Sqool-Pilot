import { Navigate } from "react-router-dom";
import { Loader2 } from "@/lib/icons";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";
import { useParentContext } from "@/hooks/useParentContext";
import AccessDeniedScreen from "./AccessDeniedScreen";
import AccessReviewPending from "./AccessReviewPending";
import SuspendedSchoolScreen from "./SuspendedSchoolScreen";

function ParentPortalGate({ children }) {
  const { linkedStudents, pendingLinks, loading } = useParentContext();

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Parents/guardians may only enter the Parent Portal after connecting a child
  // (either approved or awaiting school admin approval).
  if (linkedStudents.length === 0 && pendingLinks.length === 0) {
    return <Navigate to="/parent-connect" replace />;
  }

  return children;
}

/**
 * Renders a dashboard shell only when the resolved account belongs to it.
 * While the authorization context is loading nothing else is rendered, so a
 * user can never see another dashboard flash before their own.
 */
export default function ShellGuard({ shell, allow, children }) {
  const { status, context } = useAuthorization();

  if (status === "loading" || (status === "refreshing" && !context)) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!context) return <Navigate to="/signin" replace />;
  if (context.auth_state === "platform_suspended") return <SuspendedSchoolScreen context={context} />;
  if (context.auth_state === "needs_owner_review") return <AccessReviewPending context={context} />;

  // No school relationship yet (still onboarding): let the root route decide.
  if (!context.account_type) return <Navigate to="/" replace />;

  // A school administrator whose setup is unfinished continues it, never the dashboard.
  if (context.needs_onboarding) return <Navigate to="/school-register" replace />;

  const allowed = context.shell === shell || (allow ? allow(context) : false);
  if (!allowed) return <AccessDeniedScreen context={context} />;

  if (shell === "parent") {
    return <ParentPortalGate>{children}</ParentPortalGate>;
  }

  return children;
}
