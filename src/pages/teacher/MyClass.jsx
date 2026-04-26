import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import { BookOpen } from "lucide-react";

export default function MyClass() {
  const [teacherId, setTeacherId] = useState(null);

  useEffect(() => {
    const load = async () => {
      const user = await base44.auth.me();
      setTeacherId(user?.teacher_id || null);
    };
    load();
  }, []);

  const { data: classes = [] } = useQuery({ queryKey: ["classes"], queryFn: () => base44.entities.Class.list() });
  const { data: students = [], isLoading } = useQuery({ queryKey: ["students"], queryFn: () => base44.entities.Student.list() });

  const myClasses = classes.filter((c) => c.teacher_id === teacherId);
  const myClassIds = myClasses.map((c) => c.id);
  const myStudents = students.filter((s) => myClassIds.includes(s.class_id));

  const columns = [
    {
      key: "full_name", label: "Student",
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
            {row.full_name?.charAt(0)}
          </div>
          <span className="font-medium">{row.full_name}</span>
        </div>
      ),
    },
    { key: "class", label: "Class", render: (row) => <Badge variant="secondary">{classes.find((c) => c.id === row.class_id)?.name || "—"}</Badge> },
    { key: "gender", label: "Gender", render: (row) => <span className="capitalize">{row.gender || "—"}</span> },
    { key: "parent_name", label: "Parent", render: (row) => row.parent_name || "—" },
  ];

  if (!teacherId) {
    return (
      <div>
        <PageHeader title="My Class" />
        <EmptyState icon={BookOpen} title="No teacher profile linked" description="Ask your admin to link your account to a teacher profile." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="My Class" description={`${myStudents.length} students across ${myClasses.length} class(es)`} />
      <DataTable columns={columns} data={myStudents} isLoading={isLoading} emptyMessage="No students in your classes" />
    </div>
  );
}