import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";

export default function AdminGrades() {
  const [termFilter, setTermFilter] = useState("all");

  const { data: grades = [], isLoading } = useQuery({ queryKey: ["grades"], queryFn: () => base44.entities.Grade.list() });
  const { data: students = [] } = useQuery({ queryKey: ["students"], queryFn: () => base44.entities.Student.list() });

  const getStudentName = (id) => students.find((s) => s.id === id)?.full_name || "Unknown";
  const filtered = termFilter === "all" ? grades : grades.filter((g) => g.term === termFilter);

  const getScoreColor = (score) => {
    if (score >= 80) return "bg-emerald-50 text-emerald-600";
    if (score >= 60) return "bg-amber-50 text-amber-600";
    return "bg-red-50 text-red-600";
  };

  const columns = [
    { key: "student", label: "Student", render: (row) => <span className="font-medium">{getStudentName(row.student_id)}</span> },
    { key: "subject", label: "Subject" },
    { key: "score", label: "Score", render: (row) => <Badge className={getScoreColor(row.score)}>{row.score}%</Badge> },
    { key: "term", label: "Term", render: (row) => <Badge variant="secondary" className="capitalize">{row.term?.replace("_", " ")}</Badge> },
  ];

  return (
    <div>
      <PageHeader title="Grades" description="View all student grades"
        actions={
          <Select value={termFilter} onValueChange={setTermFilter}>
            <SelectTrigger className="w-36 h-10 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Terms</SelectItem>
              <SelectItem value="term_1">Term 1</SelectItem>
              <SelectItem value="term_2">Term 2</SelectItem>
              <SelectItem value="term_3">Term 3</SelectItem>
            </SelectContent>
          </Select>
        }
      />
      <DataTable columns={columns} data={filtered} isLoading={isLoading} emptyMessage="No grades recorded yet" />
    </div>
  );
}