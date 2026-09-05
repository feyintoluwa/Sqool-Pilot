import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import { GraduationCap, ClipboardCheck, Award, BookOpen, UserPlus } from "lucide-react";
import StatsCard from "@/components/shared/StatsCard";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import AppLoader from "@/components/shared/AppLoader";
import ChildSummaryCard from "@/components/parent/ChildSummaryCard";
import ClaimChildCard from "@/components/parent/ClaimChildCard";
import { Button } from "@/components/ui/button";
import { parseISO, isWithinInterval } from "date-fns";

const TERM_LABELS = {
  term_1: { label: "1st Term", value: "term_1" },
  term_2: { label: "2nd Term", value: "term_2" },
  term_3: { label: "3rd Term", value: "term_3" },
};

function resolveActiveTerm(year) {
  if (!year?.terms?.length) return null;
  const today = new Date().toISOString().slice(0, 10);

  // First: find an explicitly active term
  const active = year.terms.find((t) => t.is_active);
  if (active) {
    const key = Object.keys(TERM_LABELS).find((k) =>
      TERM_LABELS[k].label.toLowerCase() === (active.name || "").toLowerCase()
    );
    return { ...active, value: key || "term_1", label: active.name };
  }

  // Fallback: find term whose date range contains today
  const current = year.terms.find((t) =>
    t.start_date && t.end_date && today >= t.start_date && today <= t.end_date
  );
  if (current) {
    const key = Object.keys(TERM_LABELS).find((k) =>
      TERM_LABELS[k].label.toLowerCase() === (current.name || "").toLowerCase()
    );
    return { ...current, value: key || "term_1", label: current.name };
  }

  // Last resort: first term
  const first = year.terms[0];
  return { ...first, value: "term_1", label: first.name };
}

export default function ParentDashboard() {
  const { linkedStudents, schoolId, loading, reload } = useParentContext();
  const [showAddChild, setShowAddChild] = useState(false);

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () => base44.entities.Class.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", schoolId],
    queryFn: () => base44.entities.AcademicYear.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const currentYear = academicYears.find((y) => y.is_current) || academicYears[0] || null;
  const activeTerm = currentYear ? resolveActiveTerm(currentYear) : null;

  if (loading) return <AppLoader />;

  if (linkedStudents.length === 0) {
    return (
      <div>
        <PageHeader title="Parent Dashboard" description="Link your child to start tracking their progress" />
        <div className="max-w-md mx-auto">
          <ClaimChildCard onLinked={reload} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Parent Dashboard"
        description={
          currentYear
            ? `${currentYear.name}${activeTerm ? ` · ${activeTerm.label}` : ""}`
            : "Track your child's progress"
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatsCard title="Children" value={linkedStudents.length} icon={GraduationCap} iconBg="bg-primary/10" iconColor="text-primary" />
        <StatsCard title="Academic Year" value={currentYear?.name || "—"} icon={BookOpen} iconBg="bg-violet-50" iconColor="text-violet-600" />
        <StatsCard title="Current Term" value={activeTerm?.label || "—"} icon={ClipboardCheck} iconBg="bg-emerald-50" iconColor="text-emerald-600" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {linkedStudents.map((child) => {
          const cls = classes.find((c) => c.id === child.class_id);
          return (
            <ChildSummaryCard
              key={child.id}
              child={child}
              className={cls?.name}
              schoolId={schoolId}
              currentYear={currentYear}
              activeTerm={activeTerm}
            />
          );
        })}
      </div>

      {showAddChild ? (
        <div className="max-w-md mt-6">
          <ClaimChildCard
            compact
            onLinked={() => { setShowAddChild(false); reload(); }}
          />
        </div>
      ) : (
        <Button
          variant="outline"
          onClick={() => setShowAddChild(true)}
          className="mt-6"
        >
          <UserPlus className="h-4 w-4 mr-2" />
          Add another child
        </Button>
      )}
    </div>
  );
}