import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";

const SUBJECTS = ["Mathematics", "English", "Science", "History", "Geography", "Art", "Physical Education"];

export default function TeacherGrades() {
  const [teacherId, setTeacherId] = useState(null);
  const [selectedClass, setSelectedClass] = useState("");
  const [subject, setSubject] = useState("");
  const [term, setTerm] = useState("term_1");
  const [scores, setScores] = useState({});
  const qc = useQueryClient();

  useEffect(() => {
    const load = async () => {
      const user = await base44.auth.me();
      setTeacherId(user?.teacher_id || null);
    };
    load();
  }, []);

  const { data: classes = [] } = useQuery({ queryKey: ["classes"], queryFn: () => base44.entities.Class.list() });
  const { data: students = [] } = useQuery({ queryKey: ["students"], queryFn: () => base44.entities.Student.list() });
  const { data: existingGrades = [] } = useQuery({
    queryKey: ["grades", selectedClass, subject, term],
    queryFn: () => (selectedClass && subject) ? base44.entities.Grade.filter({ class_id: selectedClass, subject, term }) : [],
    enabled: !!(selectedClass && subject),
  });

  const myClasses = classes.filter((c) => c.teacher_id === teacherId);
  const classStudents = students.filter((s) => s.class_id === selectedClass);

  useEffect(() => {
    const map = {};
    classStudents.forEach((s) => {
      const existing = existingGrades.find((g) => g.student_id === s.id);
      map[s.id] = existing?.score ?? "";
    });
    setScores(map);
  }, [existingGrades, selectedClass, students]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      for (const record of existingGrades) {
        await base44.entities.Grade.delete(record.id);
      }
      const records = classStudents
        .filter((s) => scores[s.id] !== "" && scores[s.id] !== undefined)
        .map((s) => ({
          student_id: s.id,
          class_id: selectedClass,
          subject,
          term,
          score: parseFloat(scores[s.id]),
          teacher_id: teacherId,
        }));
      if (records.length > 0) {
        await base44.entities.Grade.bulkCreate(records);
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["grades"] }); toast.success("Grades saved"); },
  });

  return (
    <div>
      <PageHeader title="Grades" description="Enter and manage student grades" />

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <Select value={selectedClass} onValueChange={setSelectedClass}>
          <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
          <SelectContent>{myClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue placeholder="Select subject" /></SelectTrigger>
          <SelectContent>{SUBJECTS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={term} onValueChange={setTerm}>
          <SelectTrigger className="w-full sm:w-36 h-10 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="term_1">Term 1</SelectItem>
            <SelectItem value="term_2">Term 2</SelectItem>
            <SelectItem value="term_3">Term 3</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {selectedClass && subject && classStudents.length > 0 ? (
        <Card className="border-0 shadow-sm overflow-hidden">
          <div className="divide-y divide-border">
            {classStudents.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
                    {s.full_name?.charAt(0)}
                  </div>
                  <span className="font-medium text-sm">{s.full_name}</span>
                </div>
                <Input
                  type="number" min={0} max={100}
                  value={scores[s.id] ?? ""}
                  onChange={(e) => setScores({ ...scores, [s.id]: e.target.value })}
                  placeholder="Score"
                  className="w-24 h-9 rounded-xl text-center"
                />
              </div>
            ))}
          </div>
          <div className="p-4 bg-muted/30 flex justify-end">
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="rounded-xl">
              <Save className="h-4 w-4 mr-2" />
              {saveMutation.isPending ? "Saving..." : "Save Grades"}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="border-0 shadow-sm p-12 text-center text-muted-foreground">
          {!selectedClass ? "Select a class" : !subject ? "Select a subject" : "No students in this class"}
        </Card>
      )}
    </div>
  );
}