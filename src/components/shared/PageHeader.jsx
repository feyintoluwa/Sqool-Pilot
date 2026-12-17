import { useNavigate, useLocation } from "react-router-dom";
import { ChevronLeft } from "@/lib/icons";
import { useGoBack } from "@/components/shared/BackLink";

// Root paths that should NOT show a back button
const ROOT_PATHS = [
  "/admin", "/teacher", "/parent",
  "/admin/students", "/admin/attendance", "/admin/grades", "/admin/notices",
  "/teacher/class", "/teacher/attendance", "/teacher/grades", "/teacher/notices",
  "/parent/attendance", "/parent/grades", "/parent/fees", "/parent/notices",
];

export default function PageHeader({ title, description, actions }) {
  const navigate = useNavigate();
  const goBack = useGoBack("/");
  const location = useLocation();
  const showBack = !ROOT_PATHS.includes(location.pathname);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 sm:mb-8">
      <div className="min-w-0 flex items-start gap-2">
        {showBack && (
          <button
            onClick={goBack}
            className="lg:hidden mt-0.5 h-8 w-8 shrink-0 rounded-xl flex items-center justify-center bg-muted hover:bg-muted/80 active:scale-90 transition-all"
            aria-label="Go back"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{title}</h1>
          {description && <p className="text-muted-foreground mt-0.5 text-sm sm:text-base">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}