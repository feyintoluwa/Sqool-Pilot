import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { format } from "date-fns";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save, CheckCircle } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";

export default function TeacherAttendance() {
  const [teacherId, setTeacherId] = useState(null);
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [selectedClass, setSelectedClass] = useState("");
  const [attendanceMap, setAttendanceMap] = useState({});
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
  const { data: existingAttendance = [] } = useQuery({
    queryKey: ["attendance", date, selectedClass],
    queryFn: () => selectedClass ? base44.entities.Attendance.filter({ date, class_id: selectedClass }) : [],
    enabled: !!selectedClass,
  });

  const myClasses = classes.filter((c) => c.teacher_id === teacherId);
  const classStudents = students.filter((s) => s.class_id === selectedClass);

  useEffect(() => {
    const map = {};
    classStudents.forEach((s) => {
      const existing = existingAttendance.find((a) => a.student_id === s.id);
      map[s.id] = existing ? existing.status === "present" : true;
    });
    setAttendanceMap(map);
  }, [existingAttendance, selectedClass, students]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const user = await base44.auth.me();
      for (const record of existingAttendance) {
        await base44.entities.Attendance.delete(record.id);
      }
      const records = classStudents.map((s) => ({
        student_id: s.id,
        class_id: selectedClass,
        date,
        status: attendanceMap[s.id] ? "present" : "absent",
        marked_by: user.email,
      }));
      if (records.length > 0) {
        await base44.entities.Attendance.bulkCreate(records);
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["attendance"] }); toast.success("Attendance saved"); },
  });

  return (
    <div>
      <PageHeader title="Mark Attendance" description="Record daily attendance" />

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <Select value={selectedClass} onValueChange={setSelectedClass}>
          <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
          <SelectContent>{myClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
        </Select>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full sm:w-44 h-10 rounded-xl" />
      </div>

      {selectedClass && classStudents.length > 0 ? (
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
                <div className="flex items-center gap-3">
                  <span className={`text-xs font-medium ${attendanceMap[s.id] ? "text-emerald-600" : "text-red-500"}`}>
                    {attendanceMap[s.id] ? "Present" : "Absent"}
                  </span>
                  <Switch
                    checked={attendanceMap[s.id] || false}
                    onCheckedChange={(checked) => setAttendanceMap({ ...attendanceMap, [s.id]: checked })}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="p-4 bg-muted/30 flex justify-end">
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="rounded-xl">
              <Save className="h-4 w-4 mr-2" />
              {saveMutation.isPending ? "Saving..." : "Submit Attendance"}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="border-0 shadow-sm p-12 text-center text-muted-foreground">
          {selectedClass ? "No students in this class" : "Select a class to mark attendance"}
        </Card>
      )}
    </div>
  );
}