import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Lock, Unlock, Send, Settings, ChevronDown, ChevronUp } from "lucide-react";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";

const DEFAULT_SCALE = [
  { grade: "A", min: 70, max: 100, remark: "Excellent" },
  { grade: "B", min: 60, max: 69, remark: "Very Good" },
  { grade: "C", min: 50, max: 59, remark: "Good" },
  { grade: "D", min: 40, max: 49, remark: "Pass" },
  { grade: "F", min: 0, max: 39, remark: "Fail" },
];

export default function AdminGrades() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const [termFilter, setTermFilter] = useState("term_1");
  const [selectedClass, setSelectedClass] = useState("all");
  const [view, setView] = useState("grades"); // grades | config
  const [showConfig, setShowConfig] = useState(false);
  const qc = useQueryClient();

  const { data: grades = [], isLoading } = useQuery({
    queryKey: ["grade-entries", school?.id, termFilter, selectedClass],
    queryFn: () => {
      if (!school) return [];
      const filter = { school_id: school.id, term: termFilter };
      if (selectedClass !== "all") filter.class_id = selectedClass;
      return base44.entities.GradeEntry.filter(filter);
    },
    enabled: !!school,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => school ? base44.entities.Student.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: config = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () => school ? base44.entities.GradingConfig.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const schoolConfig = config[0] || { ca1_weight: 10, ca2_weight: 10, midterm_weight: 20, exam_weight: 60, attendance_window_end: "10:00", attendance_threshold: 75, grade_scale: DEFAULT_SCALE };
  const [configForm, setConfigForm] = useState(null);

  const openConfig = () => { setConfigForm({ ...schoolConfig }); setShowConfig(true); };

  const saveConfigMutation = useMutation({
    mutationFn: async (data) => {
      if (config[0]?.id) {
        await base44.entities.GradingConfig.update(config[0].id, data);
      } else {
        await base44.entities.GradingConfig.create({ ...data, school_id: school.id });
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["grading-config"] }); setShowConfig(false); toast.success("Configuration saved"); },
  });

  const lockMutation = useMutation({
    mutationFn: async ({ locked }) => {
      await Promise.all(grades.map((g) => base44.entities.GradeEntry.update(g.id, { is_locked: locked })));
    },
    onSuccess: (_, { locked }) => { qc.invalidateQueries({ queryKey: ["grade-entries"] }); toast.success(locked ? "Grades locked" : "Grades unlocked"); },
  });

  const publishMutation = useMutation({
    mutationFn: async () => {
      await Promise.all(grades.map((g) => base44.entities.GradeEntry.update(g.id, { report_published: true })));
      // Notify parents via email + in-app notification
      const notified = new Set();
      for (const g of grades) {
        const student = students.find((s) => s.id === g.student_id);
        if (student?.parent_email && !notified.has(student.id)) {
          notified.add(student.id);
          await base44.integrations.Core.SendEmail({
            to: student.parent_email,
            subject: `Report Card Available – ${student.full_name}`,
            body: `Dear ${student.parent_name || "Parent/Guardian"},\n\nThe ${termFilter.replace("_", " ")} report card for ${student.full_name} is now available. Please log in to the parent portal to view it.\n\nRegards,\n${school?.name || "The School"}`,
          });
          await base44.entities.Notification.create({
            school_id: school.id,
            recipient_email: student.parent_email,
            recipient_role: "parent",
            type: "grade",
            title: `Report card available – ${student.full_name}`,
            message: `${termFilter.replace("_", " ")} results are now published.`,
            ref_id: student.id,
            link: "/parent/grades",
            is_read: false,
          });
        }
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["grade-entries"] }); toast.success("Report cards published and parents notified"); },
  });

  const filtered = grades;
  const getStudentName = (id) => students.find((s) => s.id === id)?.full_name || "Unknown";
  const getClassName = (id) => classes.find((c) => c.id === id)?.name || "—";

  const getScoreColor = (score) => score >= 70 ? "bg-emerald-50 text-emerald-700" : score >= 50 ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700";

  const columns = [
    { key: "student", label: "Student", render: (row) => <span className="font-medium">{getStudentName(row.student_id)}</span> },
    { key: "class", label: "Class", render: (row) => <Badge variant="secondary">{getClassName(row.class_id)}</Badge> },
    { key: "subject", label: "Subject" },
    { key: "ca1", label: "CA1", render: (row) => <span className="text-sm">{row.ca1 ?? "—"}</span> },
    { key: "ca2", label: "CA2", render: (row) => <span className="text-sm">{row.ca2 ?? "—"}</span> },
    { key: "midterm", label: "Mid-Term", render: (row) => <span className="text-sm">{row.midterm ?? "—"}</span> },
    { key: "exam", label: "Exam", render: (row) => <span className="text-sm">{row.exam ?? "—"}</span> },
    { key: "total", label: "Total", render: (row) => <Badge className={getScoreColor(row.total)}>{row.total ?? "—"}</Badge> },
    { key: "grade", label: "Grade", render: (row) => <span className="font-bold">{row.grade || "—"}</span> },
    { key: "pos", label: "Pos.", render: (row) => row.position ? `#${row.position}` : "—" },
    { key: "status", label: "", render: (row) => (
      <div className="flex gap-1">
        {row.is_locked && <Badge className="bg-red-50 text-red-600"><Lock className="h-3 w-3 mr-1" />Locked</Badge>}
        {row.report_published && <Badge className="bg-emerald-50 text-emerald-600">Published</Badge>}
      </div>
    )},
  ];

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader title="Grades & Assessments" description="Manage grades, locking, and report card publishing"
        actions={
          <Button variant="outline" onClick={openConfig} className="rounded-xl"><Settings className="h-4 w-4 mr-2" />Grading Config</Button>
        }
      />

      {/* Grading Config Panel */}
      {showConfig && configForm && (
        <Card className="border-0 shadow-sm p-6 mb-6">
          <h3 className="font-semibold mb-4">Grading Configuration</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
            {[["CA1 Weight (%)", "ca1_weight"], ["CA2 Weight (%)", "ca2_weight"], ["Mid-Term Weight (%)", "midterm_weight"], ["Exam Weight (%)", "exam_weight"]].map(([label, field]) => (
              <div key={field}>
                <Label className="text-xs">{label}</Label>
                <Input type="number" min={0} max={100} value={configForm[field] || 0} onChange={(e) => setConfigForm((f) => ({ ...f, [field]: parseInt(e.target.value) || 0 }))} className="mt-1 h-9 rounded-xl" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-6">
            <div>
              <Label className="text-xs">Attendance Window End</Label>
              <Input type="time" value={configForm.attendance_window_end || "10:00"} onChange={(e) => setConfigForm((f) => ({ ...f, attendance_window_end: e.target.value }))} className="mt-1 h-9 rounded-xl" />
            </div>
            <div>
              <Label className="text-xs">Low Attendance Threshold (%)</Label>
              <Input type="number" min={0} max={100} value={configForm.attendance_threshold || 75} onChange={(e) => setConfigForm((f) => ({ ...f, attendance_threshold: parseInt(e.target.value) || 75 }))} className="mt-1 h-9 rounded-xl" />
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => saveConfigMutation.mutate(configForm)} disabled={saveConfigMutation.isPending} className="rounded-xl">{saveConfigMutation.isPending ? "Saving..." : "Save Config"}</Button>
            <Button variant="outline" onClick={() => setShowConfig(false)} className="rounded-xl">Cancel</Button>
          </div>
        </Card>
      )}

      {/* Filters & Actions */}
      <div className="flex flex-col gap-3 mb-5">
        <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
          <Select value={termFilter} onValueChange={setTermFilter}>
            <SelectTrigger className="w-full sm:w-36 h-10 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="term_1">Term 1</SelectItem>
              <SelectItem value="term_2">Term 2</SelectItem>
              <SelectItem value="term_3">Term 3</SelectItem>
            </SelectContent>
          </Select>
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Classes</SelectItem>
              {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => lockMutation.mutate({ locked: true })} disabled={lockMutation.isPending || grades.length === 0} className="rounded-xl flex-1 sm:flex-none">
            <Lock className="h-4 w-4 mr-2" />Lock
          </Button>
          <Button variant="outline" onClick={() => lockMutation.mutate({ locked: false })} disabled={lockMutation.isPending || grades.length === 0} className="rounded-xl flex-1 sm:flex-none">
            <Unlock className="h-4 w-4 mr-2" />Unlock
          </Button>
          <Button onClick={() => publishMutation.mutate()} disabled={publishMutation.isPending} className="rounded-xl flex-1 sm:flex-none">
            <Send className="h-4 w-4 mr-2" />{publishMutation.isPending ? "Publishing..." : "Publish & Notify"}
          </Button>
        </div>
      </div>

      <DataTable columns={columns} data={filtered} isLoading={isLoading} emptyMessage="No grades recorded for this term" />
    </div>
  );
}