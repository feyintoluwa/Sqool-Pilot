import { useLocation } from "react-router-dom";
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
  const goBack = useGoBack("/");
  const location = useLocation();
  const showBack = !ROOT_PATHS.includes(location.pathname);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 mb-6 bg-white dark:bg-[#1D1F27] border border-[#C3C6D7] dark:border-[#434654] border-t-[3px] border-t-[#0A52D4]">
      <div className="min-w-0 flex items-start gap-2.5">
        {showBack && (
          <button
            onClick={goBack}
            className="lg:hidden mt-0.5 h-8 w-8 shrink-0 rounded-none border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center bg-[#F3F3FE] dark:bg-[#191B23] text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4] hover:text-[#0A52D4] transition-colors duration-100 ease-out"
            aria-label="Go back"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="font-['Red_Hat_Text',sans-serif] text-[22px] sm:text-[24px] leading-[28px] sm:leading-[30px] font-bold tracking-[-0.25px] text-[#191B23] dark:text-[#E1E2ED]">{title}</h1>
          {description && <p className="text-[#434654] dark:text-[#C3C6D7] mt-0.5 text-sm">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}
