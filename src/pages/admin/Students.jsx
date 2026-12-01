import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { checkStudentLimit } from "@/components/subscription/LimitGuard";
import LimitReachedModal from "@/components/subscription/LimitReachedModal";
import { Plus, Trash2, UserPlus, Eye, ArrowRightLeft, TrendingUp, Search, Pencil, Upload, ChevronRight } from "@/lib/icons";
import { useNavigate } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import BulkImportDialog from "@/components/shared/BulkImportDialog";
import AppLoader from "@/components/shared/AppLoader";
import { upperName } from "@/lib/nameCase";
import { departmentLabel } from "@/lib/departments";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";
import StudentForm from "@/components/students/StudentForm";
import StudentProfileModal from "@/components/students/StudentProfileModal";
import StudentActionsMenu from "@/components/students/StudentActionsMenu";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";

// Completion tracking: fields that constitute a "complete" student record
const COMPLETENESS_FIELDS = [
  "full_name", "admission_number", "date_of_birth", "gender", "class_id",
  "parent_name", "parent_email", "parent_phone", "address",
];

function getCompletionRate(data) {
  const filled = COMPLETENESS_FIELDS.filter((f) => data[f] && String(data[f]).trim() !== "");
  return Math.round((filled.length / COMPLETENESS_FIELDS.length) * 100);
}

export default function Students() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const { subscription, userRole } = useSubscription(school?.id);
  const [open, setOpen] = useState(false);
  const [editStudent, setEditStudent] = useState(null);
  const [viewStudent, setViewStudent] = useState(null);
  const [search, setSearch] = useState("");
  const [filterClass, setFilterClass] = useState("all");
  const [limitModal, setLimitModal] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();

  const { data: students = [], isLoading } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => school ? base44.entities.Student.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  // Helper: ensure a ParentStudentLink exists for a given student + parent email
  const ensureParentLink = async (studentId, studentName, parentEmail, parentName) => {
    if (!parentEmail) return;
    const email = parentEmail.toLowerCase().trim();
    const existing = await base44.entities.ParentStudentLink.filter({ school_id: school.id, student_id: studentId });
    const alreadyLinked = existing.find(l => l.parent_email?.toLowerCase().trim() === email);
    if (!alreadyLinked) {
      await base44.entities.ParentStudentLink.create({
        school_id: school.id,
        parent_id: email,
        parent_email: email,
        student_id: studentId,
        student_name: studentName || "",
        relationship: "Guardian",
      });
      // The parent's linked children are rebuilt from the link records server-side
      try {
        await base44.functions.invoke("claimAppRole", {
          role: "sync_parent_links",
          email,
          school_id: school.id,
        });
      } catch (_) {}
    }
  };

  const createMutation = useMutation({
    mutationFn: async (data) => {
      if (data.admission_number?.trim()) {
        const existing = await base44.entities.Student.filter({ school_id: school.id, admission_number: data.admission_number.trim() });
        if (existing.length > 0) throw new Error("A student with this admission number already exists.");
      }
      const student = await base44.entities.Student.create({ ...data, school_id: school.id, status: "active" });
      await ensureParentLink(student.id, data.full_name, data.parent_email, data.parent_name);
      return student;
    },
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: ["students", school?.id] });
      const prev = qc.getQueryData(["students", school?.id]);
      const optimistic = { id: `optimistic-${Date.now()}`, ...data, school_id: school.id, status: "active" };
      qc.setQueryData(["students", school?.id], (old = []) => [...old, optimistic]);
      return { prev };
    },
    onSuccess: () => { setOpen(false); toast.success("Student enrolled"); },
    onError: (_err, _vars, ctx) => { if (ctx?.prev) qc.setQueryData(["students", school?.id], ctx.prev); toast.error(_err?.message || "Couldn't enroll student. Try again."); },
    onSettled: () => { qc.invalidateQueries({ queryKey: ["students"] }); qc.invalidateQueries({ queryKey: ["parent-links"] }); },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = students.find((s) => s.id === id);
      if (!record) throw new Error("Student not found");
      await archiveAndDelete("Student", record, user);
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ["students", school?.id] });
      const prev = qc.getQueryData(["students", school?.id]);
      qc.setQueryData(["students", school?.id], (old = []) => old.filter((s) => s.id !== id));
      return { prev };
    },
    onSuccess: () => toast.success("Student moved to Recycle Bin"),
    onError: (_err, _vars, ctx) => { if (ctx?.prev) qc.setQueryData(["students", school?.id], ctx.prev); toast.error("Couldn't remove student. Try again."); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["students"] }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }) => {
      if (data.admission_number?.trim()) {
        const existing = await base44.entities.Student.filter({ school_id: school.id, admission_number: data.admission_number.trim() });
        if (existing.length > 0 && existing[0].id !== id) throw new Error("A student with this admission number already exists.");
      }
      await base44.entities.Student.update(id, data);
      await ensureParentLink(id, data.full_name, data.parent_email, data.parent_name);
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      toast.success("Student updated");
      const completionRate = getCompletionRate(data);
      base44.analytics.track({
        eventName: "student_record_update_completed",
        properties: {
          completion_rate: completionRate,
          is_fully_complete: completionRate === 100,
          has_parent_contact: !!(data.parent_email || data.parent_phone),
          has_medical_info: !!(data.blood_group || data.medical_notes),
        },
      });
    },
    onError: (_err) => { toast.error(_err?.message || "Couldn't update student. Try again."); },
  });

  const handleStudentImport = async (rows) => {
    let success = 0;
    let failed = 0;
    const errors = [];
    const existingAdm = new Set(students.filter(s => s.admission_number).map(s => s.admission_number));
    const batchAdm = new Set();
    for (const row of rows) {
      const first = (row.first_name || "").trim();
      const last = (row.surname || row.last_name || "").trim();
      const name = upperName(`${first} ${last}`.trim() || (row.full_name || row.name || "").trim());
      if (!name) { failed++; errors.push(`Row skipped: missing first_name and surname`); continue; }
      const admNum = (row.admission_number || "").trim();
      if (admNum) {
        if (existingAdm.has(admNum)) { failed++; errors.push(`Duplicate admission number: ${admNum} (already in use)`); continue; }
        if (batchAdm.has(admNum)) { failed++; errors.push(`Duplicate admission number: ${admNum} (appears more than once in file)`); continue; }
        batchAdm.add(admNum);
      }
      // Resolve class name to id
      const matchedClass = classes.find((c) => c.name?.toLowerCase() === (row.class_name || row.class || "").toLowerCase());
      const payload = {
        full_name: name,
        school_id: school.id,
        status: "active",
        gender: row.gender || undefined,
        religion: row.religion || undefined,
        admission_number: row.admission_number || undefined,
        date_of_birth: row.date_of_birth || undefined,
        parent_name: row.parent_name ? upperName(row.parent_name) : undefined,
        parent_email: row.parent_email || undefined,
        parent_phone: row.parent_phone || undefined,
        address: row.address || undefined,
        class_id: matchedClass?.id || undefined,
      };
      // Remove undefined keys
      Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);
      const student = await base44.entities.Student.create(payload);
      if (payload.parent_email) await ensureParentLink(student.id, name, payload.parent_email, payload.parent_name);
      success++;
    }
    qc.invalidateQueries({ queryKey: ["students"] });
    qc.invalidateQueries({ queryKey: ["parent-links"] });
    return { success, failed, errors };
  };

  const getClassName = (classId) => classes.find((c) => c.id === classId)?.name || "—";

  const statusColors = {
    active: "bg-success/10 text-success",
    inactive: "bg-destructive/10 text-destructive",
    transferred: "bg-warning/10 text-warning",
    graduated: "bg-primary/10 text-primary",
  };

  const filtered = students
    .filter((s) => filterClass === "all" || s.class_id === filterClass)
    .filter((s) => !search || s.full_name?.toLowerCase().includes(search.toLowerCase()) || s.student_id?.toLowerCase().includes(search.toLowerCase()));

  const columns = [
    {
      key: "full_name", label: "Student", sortable: true,
      render: (row) => (
        <button className="flex items-center gap-3 text-left" onClick={() => navigate(`/admin/students/${row.id}`)}>
          <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary shrink-0">
            {row.full_name?.charAt(0)}
          </div>
          <div>
            <p className="font-medium hover:text-primary transition-colors">{row.full_name}</p>
            {row.admission_number && <p className="text-xs text-muted-foreground font-mono">Adm: {row.admission_number}</p>}
          </div>
        </button>
      ),
    },
    { key: "class", label: "Class", render: (row) => <Badge variant="secondary">{getClassName(row.class_id)}</Badge> },
    { key: "department", label: "Department", render: (row) => row.department ? <Badge variant="outline" className="text-xs">{departmentLabel(row.department)}</Badge> : <span className="text-sm text-muted-foreground">—</span> },
    { key: "gender", label: "Gender", render: (row) => <span className="capitalize text-sm">{row.gender || "—"}</span> },
    { key: "parent", label: "Parent/Guardian", render: (row) => <div><p className="text-sm">{row.parent_name || "—"}</p><p className="text-xs text-muted-foreground">{row.parent_email || ""}</p></div> },
    { key: "status", label: "Status", sortable: true, align: "center", render: (row) => <Badge className={statusColors[row.status] || "bg-secondary"}>{row.status || "active"}</Badge> },
    {
      key: "actions", label: "", align: "center",
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={(e) => { e.stopPropagation(); setViewStudent(row); }}>
            <Eye className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={(e) => { e.stopPropagation(); setEditStudent(row); base44.analytics.track({ eventName: "student_record_edit_started", properties: { initial_completion_rate: getCompletionRate(row) } }); }}>
            <Pencil className="h-4 w-4" />
          </Button>
          <StudentActionsMenu
            student={row}
            classes={classes}
            onTransfer={(newClassId) => updateMutation.mutate({ id: row.id, data: { class_id: newClassId } })}
            onPromote={() => updateMutation.mutate({ id: row.id, data: { status: "graduated" } })}
            onDeactivate={() => updateMutation.mutate({ id: row.id, data: { status: row.status === "active" ? "inactive" : "active" } })}
            onDelete={() => deleteMutation.mutate(row.id)}
          />
        </div>
      ),
    },
  ];

  if (schoolLoading) return <AppLoader />;

  return (
    <div>
      <PageHeader
        title="Students"
        description={`${filtered.length} student${filtered.length !== 1 ? "s" : ""} at ${school?.name || "your school"}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setImportOpen(true)} className="rounded-xl">
              <Upload className="h-4 w-4 mr-2" />Import CSV
            </Button>
            <Button onClick={() => {
              const check = checkStudentLimit(subscription, students.length);
              if (check) { setLimitModal(check.message); return; }
              setOpen(true);
            }} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />Enroll Student</Button>
          </div>
        }
      />

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search students..." className="pl-9 h-9 rounded-xl w-full" />
        </div>
        <Select value={filterClass} onValueChange={setFilterClass}>
          <SelectTrigger className="h-9 rounded-xl w-full sm:w-40"><SelectValue placeholder="All Classes" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Classes</SelectItem>
            {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        isLoading={isLoading}
        paginate
        emptyMessage="No students enrolled yet"
        emptyAction="Enroll student"
        onEmptyAction={() => setOpen(true)}
        onResetFilters={() => { setSearch(""); setFilterClass("all"); }}
      />

      {/* Enroll dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" />Enroll student</DialogTitle></DialogHeader>
          <StudentForm classes={classes} existingStudents={students} existingAdmissionNumbers={students.filter(s => s.admission_number).map(s => s.admission_number)} onSubmit={(data) => createMutation.mutate(data)} onCancel={() => setOpen(false)} isPending={createMutation.isPending} />
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      {editStudent && (
        <Dialog open onOpenChange={(o) => { if (!o) setEditStudent(null); }}>
          <DialogContent className="w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle className="flex items-center gap-2"><Pencil className="h-5 w-5" />Edit Student</DialogTitle></DialogHeader>
            <StudentForm
              classes={classes}
              existingStudents={students}
              existingAdmissionNumbers={students.filter(s => s.admission_number && s.id !== editStudent.id).map(s => s.admission_number)}
              initial={editStudent}
              submitLabel="Save changes"
              isPending={updateMutation.isPending}
              onCancel={() => { base44.analytics.track({ eventName: "student_record_edit_cancelled", properties: { initial_completion_rate: getCompletionRate(editStudent) } }); setEditStudent(null); }}
              onSubmit={(data) => updateMutation.mutate({ id: editStudent.id, data }, { onSuccess: () => setEditStudent(null) })}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Profile modal */}
      {viewStudent && (
        <StudentProfileModal student={viewStudent} classes={classes} onClose={() => setViewStudent(null)} />
      )}

      <LimitReachedModal open={!!limitModal} onClose={() => setLimitModal(null)} message={limitModal || ""} userRole={userRole} />

      <BulkImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import Students"
        templateHeaders={["first_name","surname","gender","religion","date_of_birth","admission_number","class_name","parent_name","parent_email","parent_phone","address"]}
        templateRows={[["Chukwu","Eze","male","christian","2010-05-14","ADM001","JSS1","Ngozi Eze","ngozi@email.com","08012345678","12 Allen Avenue, Lagos"]]}
        requiredFields={[{ csvKey: "first_name", label: "first_name" }]}
        onImport={handleStudentImport}
      />
    </div>
  );
}