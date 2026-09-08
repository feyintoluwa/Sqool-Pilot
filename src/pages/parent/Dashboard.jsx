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
import { resolveActiveTerm } from "@/lib/academicTerm";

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
        <PageHeader title="Overview" description="Link your child to start tracking their progress" />
        <div className="max-w-md mx-auto">
          <ClaimChildCard onLinked={reload} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Overview"
        description={
          currentYear
            ? `${currentYear.name}${activeTerm ? ` · ${activeTerm.label}` : ""}`
            : "Track your child's progress"
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatsCard title="Children" value={linkedStudents.length} icon={GraduationCap} sublabel="Linked to your account" />
        <StatsCard title="Academic Year" value={currentYear?.name || "—"} icon={BookOpen} sublabel={`${currentYear?.terms?.length || 0} terms`} />
        <StatsCard title="Current Term" value={activeTerm?.label || "—"} icon={ClipboardCheck} sublabel={activeTerm?.is_active ? "Active" : "In session"} />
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