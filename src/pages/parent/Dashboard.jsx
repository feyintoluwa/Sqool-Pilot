import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import { GraduationCap, ClipboardCheck, BookOpen, UserPlus, Wallet, Award, Megaphone, CalendarDays } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import AppLoader from "@/components/shared/AppLoader";
import ChildSummaryCard from "@/components/parent/ChildSummaryCard";
import ClaimChildCard from "@/components/parent/ClaimChildCard";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { resolveActiveTerm } from "@/lib/academicTerm";

const QUICK_LINKS = [
  { to: "/parent/attendance", label: "Attendance", icon: ClipboardCheck },
  { to: "/parent/grades", label: "Grades", icon: Award },
  { to: "/parent/fees", label: "Fees", icon: Wallet },
  { to: "/parent/notices", label: "Notices", icon: Megaphone },
];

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
        <PageHeader title="Dashboard" description="Link your child to start tracking their progress" />
        <div className="max-w-md mx-auto">
          <ClaimChildCard onLinked={reload} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={
          currentYear
            ? `${currentYear.name}${activeTerm ? ` · ${activeTerm.label}` : ""}`
            : "Track your child's progress"
        }
      />

      {/* Compact info strip + quick links */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
        <div className="flex items-center gap-3 text-xs flex-1">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-card">
            <GraduationCap className="h-3.5 w-3.5 text-primary" />
            <span className="font-semibold">{linkedStudents.length}</span>
            <span className="text-muted-foreground">child{linkedStudents.length !== 1 ? "ren" : ""}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-card">
            <BookOpen className="h-3.5 w-3.5 text-primary" />
            <span className="font-semibold">{currentYear?.name || "—"}</span>
          </div>
          {activeTerm && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-card">
              <ClipboardCheck className="h-3.5 w-3.5 text-primary" />
              <span className="font-semibold">{activeTerm.label}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {QUICK_LINKS.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border bg-card text-xs font-medium hover:bg-accent transition-colors">
              <Icon className="h-3.5 w-3.5 text-primary" />{label}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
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
        <div className="max-w-md mt-4">
          <ClaimChildCard compact onLinked={() => { setShowAddChild(false); reload(); }} />
        </div>
      ) : (
        <Button variant="outline" onClick={() => setShowAddChild(true)} className="mt-4">
          <UserPlus className="h-4 w-4 mr-2" />
          Add another child
        </Button>
      )}
    </div>
  );
}