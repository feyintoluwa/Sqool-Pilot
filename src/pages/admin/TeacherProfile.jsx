import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Pencil, User, Mail, Phone, BookOpen, Clock, ScanFace, ShieldCheck, Camera, Upload, Loader2, Calendar, Trash2 } from "@/lib/icons";
import { format, parseISO } from "date-fns";
import AppLoader from "@/components/shared/AppLoader";
import TeacherForm from "@/components/teachers/TeacherForm";
import { toast } from "sonner";
import PageHeader from "@/components/shared/PageHeader";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { uploadTeacherPhoto } from "@/lib/photoStorage";
import usePhotoUrls from "@/hooks/usePhotoUrls";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import PromoteTeacherDialog from "@/components/admin-mgmt/PromoteTeacherDialog";
import { PERMISSIONS } from "@/components/admin-mgmt/PermissionToggle";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";

const photoStatusBadge = {
  approved: "bg-success/10 text-success",
  pending_approval: "bg-warning/10 text-warning",
  rejected: "bg-destructive/10 text-destructive",
  none: "bg-secondary text-muted-foreground",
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

function Section({ title, children, action }) {
  return (
    <Card className="border-0 shadow-sm p-5">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">{title}</h3>
        {action}
      </div>
      <div className="divide-y divide-border">{children}</div>
    </Card>
  );
}

export default function TeacherProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { school } = useSchoolContext();
  const { user } = useAuth();
  const { isOwner } = useAdminPermissions(school);
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoting, setPromoting] = useState(false);

  const { data: teacher, isLoading } = useQuery({
    queryKey: ["teacher-profile", id],
    queryFn: () => base44.entities.Teacher.filter({ id }).then((r) => r[0] || null),
    enabled: !!id,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects-teacher", id],
    queryFn: () => base44.entities.Subject.filter({ teacher_id: id }, { limit: 50 }).then((r) => r.items || []),
    enabled: !!id,
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ["teacher-attendance-profile", id],
    queryFn: () => base44.entities.TeacherAttendance.filter({ teacher_id: id }, { sort: "-date", limit: 10 }).then((r) => r.items || []),
    enabled: !!id,
  });

  const { data: schoolAdmins = [] } = useQuery({
    queryKey: ["school-admins", school?.id],
    queryFn: () => school ? base44.entities.SchoolAdmin.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: faceDescriptor } = useQuery({
    queryKey: ["teacher-face-descriptor", id],
    queryFn: () => base44.entities.TeacherFaceDescriptor.filter({ teacher_id: id }),
    select: (rows) => (rows?.items || rows || [])[0] || null,
    enabled: !!id,
  });

  const resolvePhoto = usePhotoUrls([teacher?.reference_photo_url]);

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Teacher.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teachers"] });
      qc.invalidateQueries({ queryKey: ["teacher-profile", id] });
      toast.success("Teacher updated");
      setEditing(false);
    },
    onError: (err) => toast.error(err?.message || "Couldn't update teacher. Try again."),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!teacher) throw new Error("Teacher not found");
      await archiveAndDelete("Teacher", teacher, user);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teachers"] });
      toast.success("Teacher moved to Recycle Bin");
      navigate("/admin/teachers");
    },
    onError: () => toast.error("Couldn't remove teacher. Try again."),
  });

  const handlePromote = async (promoteForm) => {
    if (!teacher?.user_id) {
      toast.error("This teacher hasn't registered yet and can't be promoted.");
      setPromoteOpen(false);
      return;
    }
    setPromoting(true);
    try {
      const permFields = Object.fromEntries(PERMISSIONS.map(({ key }) => [key, !!promoteForm[key]]));
      await base44.functions.invoke("manageSchoolAdmin", {
        action: "create",
        school_id: school.id,
        full_name: teacher.full_name,
        email: teacher.email,
        user_id: teacher.user_id,
        title: promoteForm.title,
        level: promoteForm.level,
        permissions: permFields,
      });
      qc.invalidateQueries({ queryKey: ["school-admins"] });
      setPromoteOpen(false);
      toast.success(`${teacher.full_name} promoted to ${promoteForm.title}. They'll see admin access on next login.`);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not promote this teacher.");
    } finally {
      setPromoting(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !teacher) return;
    setPhotoUploading(true);
    try {
      const photoKey = await uploadTeacherPhoto(teacher.id, file);
      await base44.entities.Teacher.update(teacher.id, { reference_photo_url: photoKey, photo_status: "approved" });
      qc.invalidateQueries({ queryKey: ["teachers"] });
      setPhotoOpen(false);
      toast.success("Reference photo updated");
    } catch (err) {
      toast.error("Couldn't upload photo. Try again.");
    }
    setPhotoUploading(false);
  };

  if (isLoading) return <AppLoader />;

  if (!teacher) {
    return (
      <div>
        <PageHeader title="Teacher Profile" />
        <Card className="border-0 shadow-sm p-8 text-center text-muted-foreground">Teacher not found.</Card>
      </div>
    );
  }

  const assignedClasses = classes.filter((c) => c.teacher_id === id || (c.teacher_ids || []).includes(id));
  const isAdmin = schoolAdmins.some((a) => a.user_id === teacher.user_id);
  const formatDate = (d) => { try { return d ? format(parseISO(d), "MMM d, yyyy") : "—"; } catch { return "—"; } };

  if (editing) {
    return (
      <div>
        <PageHeader title="Edit Teacher" onBack={() => setEditing(false)} />
        <Card className="border-0 shadow-sm p-5 sm:p-6 max-w-2xl">
          <TeacherForm
            initial={teacher}
            submitLabel="Save changes"
            isPending={updateMutation.isPending}
            onCancel={() => setEditing(false)}
            onSubmit={(data) => updateMutation.mutate({ id: teacher.id, data })}
          />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Teacher Profile" onBack={() => navigate("/admin/teachers")} />

      {/* Header card */}
      <Card className="border-0 shadow-sm p-5 mb-4">
        <div className="flex items-start gap-4">
          <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center text-2xl font-bold text-primary shrink-0">
            {teacher.full_name?.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold truncate">{teacher.full_name}</h2>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              {teacher.subject && <Badge variant="secondary">{teacher.subject}</Badge>}
              <Badge className={teacher.status === "inactive" ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success"}>
                {teacher.status || "active"}
              </Badge>
              {isAdmin && <Badge className="bg-primary/10 text-primary text-xs"><ShieldCheck className="h-3 w-3 mr-0.5" />Admin</Badge>}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isOwner && teacher.user_id && !isAdmin && (
              <Button
                variant="outline"
                size="icon"
                className="shrink-0 rounded-none"
                title="Promote to Admin"
                aria-label="Promote to Admin"
                onClick={() => setPromoteOpen(true)}
              >
                <ShieldCheck className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="outline"
              size="icon"
              className="shrink-0 rounded-none"
              aria-label="Edit teacher"
              onClick={() => setEditing(true)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="shrink-0 rounded-none text-destructive hover:text-destructive"
              title="Remove teacher"
              aria-label="Remove teacher"
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Section title="Personal">
          <InfoRow icon={Mail} label="Email" value={teacher.email} />
          <InfoRow icon={Phone} label="Phone" value={teacher.phone} />
          <InfoRow icon={BookOpen} label="Subject" value={teacher.subject} />
          <InfoRow icon={User} label="Campus" value={teacher.level ? teacher.level.charAt(0).toUpperCase() + teacher.level.slice(1) : "Auto"} />
          {teacher.description && <InfoRow icon={User} label="Notes" value={teacher.description} />}
        </Section>

        {/* Face Recognition */}
        <Section
          title="Face Recognition"
          action={
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setPhotoOpen(true)}>
              <Camera className="h-3.5 w-3.5 mr-1" />Update
            </Button>
          }
        >
          <div className="flex items-center gap-4 py-3">
            {resolvePhoto(teacher.reference_photo_url) ? (
              <img src={resolvePhoto(teacher.reference_photo_url)} alt="Reference" className="h-16 w-16 rounded-xl object-cover border border-border" />
            ) : (
              <div className="h-16 w-16 rounded-xl bg-muted flex items-center justify-center">
                <ScanFace className="h-7 w-7 text-muted-foreground" />
              </div>
            )}
            <div>
              <Badge className={`text-xs ${photoStatusBadge[teacher.photo_status] || photoStatusBadge.none}`}>
                {teacher.photo_status === "approved" ? "Approved" :
                 teacher.photo_status === "pending_approval" ? "Pending Approval" :
                 teacher.photo_status === "rejected" ? "Rejected" : "Not Set"}
              </Badge>
              {faceDescriptor?.captured_at && (
                <p className="text-xs text-muted-foreground mt-1.5">Descriptor updated {formatDate(faceDescriptor.captured_at)}</p>
              )}
            </div>
          </div>
        </Section>

        {/* Assigned Classes */}
        <Section title="Assigned Classes">
          {assignedClasses.length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">No classes assigned</p>
          ) : (
            assignedClasses.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2.5">
                <span className="text-sm font-medium flex items-center gap-2"><BookOpen className="h-3.5 w-3.5 text-muted-foreground" />{c.name}</span>
                <Badge variant="secondary" className="text-xs capitalize">{c.level || "—"}</Badge>
              </div>
            ))
          )}
        </Section>

        {/* Subjects */}
        <Section title="Subjects Teaching">
          {subjects.length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">No subjects assigned</p>
          ) : (
            subjects.map((s) => {
              const cls = classes.find((c) => c.id === s.class_id);
              return (
                <div key={s.id} className="flex items-center justify-between py-2.5">
                  <span className="text-sm font-medium flex items-center gap-2"><BookOpen className="h-3.5 w-3.5 text-muted-foreground" />{s.name}</span>
                  <Badge variant="secondary" className="text-xs">{cls?.name || "—"}</Badge>
                </div>
              );
            })
          )}
        </Section>

        {/* Recent Attendance */}
        <Section title="Recent Clock-in History">
          {attendance.length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">No attendance records</p>
          ) : (
            attendance.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="text-sm flex items-center gap-2"><Calendar className="h-3.5 w-3.5 text-muted-foreground" />{formatDate(a.date)}</span>
                  {a.clock_in_time && <p className="text-xs text-muted-foreground ml-6">In: {a.clock_in_time.slice(0, 5)}{a.clock_out_time ? ` · Out: ${a.clock_out_time.slice(0, 5)}` : ""}</p>}
                </div>
                <Badge className={`text-xs ${a.status === "on_time" ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}>
                  {a.status === "on_time" ? "On Time" : "Late"}
                </Badge>
              </div>
            ))
          )}
        </Section>
      </div>

      {/* Photo upload dialog */}
      <Dialog open={photoOpen} onOpenChange={setPhotoOpen}>
        <DialogContent className="w-full max-w-[95vw] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Camera className="h-5 w-5" />Update Reference Photo</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">Upload a clear face photo for <strong>{teacher.full_name}</strong>. This is used to verify identity at clock-in.</p>
            {resolvePhoto(teacher.reference_photo_url) && (
              <div className="flex items-center gap-3">
                <img src={resolvePhoto(teacher.reference_photo_url)} alt="current" className="h-16 w-16 rounded-xl object-cover border border-border" />
                <span className="text-xs text-muted-foreground">Current photo</span>
              </div>
            )}
            <label className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border p-6 cursor-pointer hover:bg-muted/30 transition-colors ${photoUploading ? "opacity-50 pointer-events-none" : ""}`}>
              {photoUploading ? <Loader2 className="h-6 w-6 animate-spin text-primary" /> : <Upload className="h-6 w-6 text-muted-foreground" />}
              <span className="text-sm text-muted-foreground">{photoUploading ? "Uploading…" : "Click to choose photo"}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPhotoOpen(false)} className="rounded-xl">Cancel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        onConfirm={() => {
          deleteMutation.mutate();
          setConfirmDeleteOpen(false);
        }}
        loading={deleteMutation.isPending}
        title={`Remove ${teacher.full_name || "this teacher"}?`}
        description="This removes the teacher from your school staff and moves the record to the Recycle Bin. Their linked user account stays active."
        confirmLabel="Remove teacher"
      />

      <PromoteTeacherDialog
        open={promoteOpen}
        onOpenChange={setPromoteOpen}
        teacher={teacher}
        onSave={handlePromote}
        saving={promoting}
      />
    </div>
  );
}