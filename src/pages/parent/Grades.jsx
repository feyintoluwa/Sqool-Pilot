import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Award } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";

export default function ParentGrades() {
  const [studentIds, setStudentIds] = useState([]);
  const [termFilter, setTermFilter] = useState("all");

  useEffect(() => {
    const load = async () => {
      const user = await base44.auth.me();
      setStudentIds(user?.student_ids || []);
    };
    load();
  }, []);

  const { data: grades = [] } = useQuery({ queryKey: ["grades"], queryFn: () => base44.entities.Grade.list() });
  const { data: students = [] } = useQuery({ queryKey: ["students"], queryFn: () => base44.entities.Student.list() });

  const myChildren = students.filter((s) => studentIds.includes(s.id));
  const childGrades = grades.filter((g) => studentIds.includes(g.student_id));
  const filtered = termFilter === "all" ? childGrades : childGrades.filter((g) => g.term === termFilter);

  const getScoreColor = (score) => {
    if (score >= 80) return "bg-emerald-50 text-emerald-600";
    if (score >= 60) return "bg-amber-50 text-amber-600";
    return "bg-red-50 text-red-600";
  };

  if (myChildren.length === 0) {
    return (
      <div>
        <PageHeader title="Grades" />
        <EmptyState icon={Award} title="No children linked" description="Ask the school admin to link your account." />
      </div>
    );
  }

  // Group by subject
  const subjectMap = {};
  filtered.forEach((g) => {
    if (!subjectMap[g.subject]) subjectMap[g.subject] = [];
    subjectMap[g.subject].push(g);
  });

  return (
    <div>
      <PageHeader title="Grades" description="View your child's academic performance"
        actions={
          <div className="flex gap-3">
            <Select value={termFilter} onValueChange={setTermFilter}>
              <SelectTrigger className="w-36 h-10 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Terms</SelectItem>
                <SelectItem value="term_1">Term 1</SelectItem>
                <SelectItem value="term_2">Term 2</SelectItem>
                <SelectItem value="term_3">Term 3</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" className="rounded-xl">
              <Download className="h-4 w-4 mr-2" />Report Card
            </Button>
          </div>
        }
      />

      {Object.keys(subjectMap).length === 0 ? (
        <EmptyState icon={Award} title="No grades yet" description="Grades will appear here once teachers enter them" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(subjectMap).map(([subject, subjectGrades]) => {
            const avg = Math.round(subjectGrades.reduce((sum, g) => sum + g.score, 0) / subjectGrades.length);
            return (
              <Card key={subject} className="border-0 shadow-sm p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold">{subject}</h3>
                  <Badge className={getScoreColor(avg)}>Avg: {avg}%</Badge>
                </div>
                <div className="space-y-2">
                  {subjectGrades.map((g) => {
                    const studentName = students.find((s) => s.id === g.student_id)?.full_name || "—";
                    return (
                      <div key={g.id} className="flex items-center justify-between py-1.5 text-sm">
                        <div>
                          <span className="font-medium">{studentName}</span>
                          <span className="text-muted-foreground ml-2 capitalize text-xs">{g.term?.replace("_", " ")}</span>
                        </div>
                        <Badge className={getScoreColor(g.score)}>{g.score}%</Badge>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}