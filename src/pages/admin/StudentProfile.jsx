import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Pencil, User, Mail, Phone, Droplet, BookOpen, Calendar, AlertCircle, MapPin, Clock, GraduationCap, Wallet } from "@/lib/icons";
import { format, parseISO } from "date-fns";
import AppLoader from "@/components/shared/AppLoader";
import StudentForm from "@/components/students/StudentForm";
import { toast } from "sonner";
import PageHeader from "@/components/shared/PageHeader";
import { departmentLabel } from "@/lib/departments";
import StudentActionsMenu from "@/components/students/StudentActionsMenu";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";

const statusColors = {
  active: "bg-success/10 text-success",
  inactive: "bg-destructive/10 text-destructive",
  transferred: "bg-warning/10 text-warning",
  graduated: "bg-primary/10 text-primary",
};

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium break-words">{value || "—"}</p>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <Card className="border-0 shadow-sm p-5">
      <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-2">{title}</h3>
      <div className="divide-y divide-border">{children}</div>
    </Card>
  );
}

export default function StudentProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { school } = useSchoolContext();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);

  const { data: student, isLoading } = useQuery({
    queryKey: ["student-profile", id],
    queryFn: () => base44.entities.Student.filter({ id }).then((r) => r[0] || null),
    enabled: !!id,
  });

  const studentSchoolId = student?.school_id || school?.id;

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ["student-attendance", id],
    queryFn: () => base44.entities.Attendance.filter({ student_id: id }, { sort: "-date", limit: 10 }).then((r) => r.items || []),
    enabled: !!id,
  });

  const { data: grades = [] } = useQuery({
    queryKey: ["student-grades", id],
    queryFn: () => base44.entities.GradeEntry.filter({ student_id: id }, { sort: "-created_date", limit: 5 }).then((r) => r.items || []),
    enabled: !!id,
  });

  const { data: feeRecords = [] } = useQuery({
    queryKey: ["student-fees", id],
    queryFn: () => base44.entities.FeeRecord.filter({ student_id: id }, { limit: 20 }).then((r) => r.items || []),
    enabled: !!id,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Student.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["student-profile", id] });
      qc.invalidateQueries({ queryKey: ["student-attendance"] });
      toast.success("Student updated");
      setEditing(false);
    },
    onError: (err) => toast.error(err?.message || "Couldn't update student. Try again."),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!student) throw new Error("Student not found");
      await archiveAndDelete("Student", student, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      toast.success("Student moved to Recycle Bin");
      navigate("/admin/students");
    },
    onError: () => toast.error("Couldn't remove student. Try again."),
  });

  if (isLoading) return <AppLoader />;

  if (!student) {
    return (
      <div>
        <PageHeader title="Student Profile" />
        <Card className="border-0 shadow-sm p-8 text-center text-muted-foreground">Student not found.</Card>
      </div>
    );
  }

  const className = classes.find((c) => c.id === student.class_id)?.name || "—";
  const formatDate = (d) => { try { return d ? format(parseISO(d), "MMM d, yyyy") : "—"; } catch { return "—"; } };

  if (editing) {
    return (
      <div>
        <PageHeader
          title="Edit Student"
          onBack={() => setEditing(false)}
        />
        <Card className="border-0 shadow-sm p-5 sm:p-6 max-w-2xl">
          <StudentForm
            classes={classes}
            initial={student}
            submitLabel="Save changes"
            isPending={updateMutation.isPending}
            onCancel={() => setEditing(false)}
            onSubmit={(data) => updateMutation.mutate({ id: student.id, data })}
          />
        </Card>
      </div>
    );
  }

  const totalFees = feeRecords.reduce((sum, f) => sum + (f.amount_due || 0), 0);
  const totalPaid = feeRecords.reduce((sum, f) => sum + (f.amount_paid || 0), 0);
  const outstanding = totalFees - totalPaid;

  return (
    <div>
      <PageHeader title="Student Profile" onBack={() => navigate("/admin/students")} />

      {/* Header card */}
      <Card className="border-0 shadow-sm p-5 mb-4">
        <div className="flex items-start gap-4">
          <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center text-2xl font-bold text-primary shrink-0">
            {student.full_name?.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold truncate">{student.full_name}</h2>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <Badge variant="secondary">{className}</Badge>
              <Badge className={statusColors[student.status] || "bg-secondary"}>{student.status || "active"}</Badge>
              {student.special_needs && <Badge className="bg-warning/10 text-warning"><AlertCircle className="h-3 w-3 mr-1" />Special Needs</Badge>}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button variant="outline" size="icon" className="shrink-0 rounded-none" onClick={() => setEditing(true)} aria-label="Edit student">
              <Pencil className="h-4 w-4" />
            </Button>
            <StudentActionsMenu
              student={student}
              classes={classes}
              onTransfer={(newClassId) => updateMutation.mutate({ id: student.id, data: { class_id: newClassId } })}
              onPromote={() => updateMutation.mutate({ id: student.id, data: { status: "graduated" } })}
              onDeactivate={() => updateMutation.mutate({ id: student.id, data: { status: student.status === "active" ? "inactive" : "active" } })}
              onDelete={() => deleteMutation.mutate()}
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Section title="Personal">
          <InfoRow icon={User} label="Gender" value={student.gender ? student.gender.charAt(0).toUpperCase() + student.gender.slice(1) : null} />
          <InfoRow icon={User} label="Religion" value={student.religion ? student.religion.charAt(0).toUpperCase() + student.religion.slice(1) : null} />
          <InfoRow icon={GraduationCap} label="Department" value={departmentLabel(student.department)} />
          <InfoRow icon={Calendar} label="Date of Birth" value={formatDate(student.date_of_birth)} />
          <InfoRow icon={Droplet} label="Blood Group" value={student.blood_group} />
          <InfoRow icon={MapPin} label="Address" value={student.address} />
          {student.medical_notes && <InfoRow icon={AlertCircle} label="Medical Notes" value={student.medical_notes} />}
        </Section>

        <Section title="Admission">
          <InfoRow icon={BookOpen} label="Admission Number" value={student.admission_number} />
          <InfoRow icon={Calendar} label="Admission Date" value={formatDate(student.admission_date)} />
          <InfoRow icon={BookOpen} label="LIN Number" value={student.student_id} />
          <InfoRow icon={BookOpen} label="Previous School" value={student.previous_school} />
        </Section>

        <Section title="Parent / Guardian 1">
          <InfoRow icon={User} label="Name" value={student.parent_name} />
          <InfoRow icon={Mail} label="Email" value={student.parent_email} />
          <InfoRow icon={Phone} label="Phone" value={student.parent_phone} />
        </Section>

        {student.guardian2_name && (
          <Section title="Guardian 2">
            <InfoRow icon={User} label="Name" value={student.guardian2_name} />
            <InfoRow icon={Mail} label="Email" value={student.guardian2_email} />
            <InfoRow icon={Phone} label="Phone" value={student.guardian2_phone} />
          </Section>
        )}

        {/* Fee summary */}
        <Section title="Fees Summary">
          {feeRecords.length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">No fee records</p>
          ) : (
            <>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-sm text-muted-foreground flex items-center gap-2"><Wallet className="h-4 w-4" />Total Due</span>
                <span className="text-sm font-mono font-semibold">₦{totalFees.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-sm text-muted-foreground flex items-center gap-2"><Wallet className="h-4 w-4" />Total Paid</span>
                <span className="text-sm font-mono font-semibold text-success">₦{totalPaid.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-sm text-muted-foreground flex items-center gap-2"><Wallet className="h-4 w-4" />Outstanding</span>
                <span className={`text-sm font-mono font-semibold ${outstanding > 0 ? "text-destructive" : "text-success"}`}>₦{outstanding.toLocaleString()}</span>
              </div>
            </>
          )}
        </Section>

        {/* Recent attendance */}
        <Section title="Recent Attendance">
          {attendance.length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">No attendance records</p>
          ) : (
            attendance.slice(0, 8).map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2.5">
                <span className="text-sm flex items-center gap-2"><Clock className="h-3.5 w-3.5 text-muted-foreground" />{formatDate(a.date)}</span>
                <Badge className={`text-xs ${a.status === "present" ? "bg-success/10 text-success" : a.status === "late" ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive"}`}>
                  {a.status || "—"}
                </Badge>
              </div>
            ))
          )}
        </Section>

        {/* Recent grades */}
        <Section title="Recent Grades">
          {grades.length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">No grade entries</p>
          ) : (
            grades.slice(0, 6).map((g) => (
              <div key={g.id} className="flex items-center justify-between py-2.5">
                <span className="text-sm flex items-center gap-2"><GraduationCap className="h-3.5 w-3.5 text-muted-foreground" />{g.subject || "—"}</span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono font-semibold">{g.total ?? "—"}</span>
                  {g.grade && <Badge variant="secondary" className="text-xs">{g.grade}</Badge>}
                </div>
              </div>
            ))
          )}
        </Section>
      </div>
    </div>
  );
}