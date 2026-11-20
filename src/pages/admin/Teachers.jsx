import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { checkStaffLimit } from "@/components/subscription/LimitGuard";
import LimitReachedModal from "@/components/subscription/LimitReachedModal";
import { Plus, Trash2, UserPlus, Key, Camera, Upload, Loader2, ShieldCheck, ScanFace } from "@/lib/icons";
import BulkImportDialog from "@/components/shared/BulkImportDialog";
import FaceDescriptorBackfillDialog from "@/components/admin/FaceDescriptorBackfillDialog";
import { upperName } from "@/lib/nameCase";
import PromoteTeacherDialog from "@/components/admin-mgmt/PromoteTeacherDialog";
import { PERMISSIONS } from "@/components/admin-mgmt/PermissionToggle";
import AppLoader from "@/components/shared/AppLoader";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { formatNigerianPhone } from "@/lib/phone";
import EmailInput from "@/components/shared/EmailInput";
import { uploadTeacherPhoto } from "@/lib/photoStorage";
import usePhotoUrls from "@/hooks/usePhotoUrls";

export default function Teachers() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const { isOwner } = useAdminPermissions(school);
  const { subscription, userRole } = useSubscription(school?.id);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ first_name: "", surname: "", email: "", subject: "", phone: "", level: "" });
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [levelFilter, setLevelFilter] = useState("all");
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [photoTeacher, setPhotoTeacher] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [limitModal, setLimitModal] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [promoteTarget, setPromoteTarget] = useState(null);
  const [promoting, setPromoting] = useState(false);
  const [faceSetupOpen, setFaceSetupOpen] = useState(false);

  const { data: teachers = [], isLoading } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () => school ? base44.entities.Teacher.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const resolvePhoto = usePhotoUrls(teachers.map((t) => t.reference_photo_url));

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: schoolAdmins = [] } = useQuery({
    queryKey: ["school-admins", school?.id],
    queryFn: () => school ? base44.entities.SchoolAdmin.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Teacher.create({ ...data, school_id: school.id, status: "active" }),
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: ["teachers", school?.id] });
      const prev = qc.getQueryData(["teachers", school?.id]);
      const optimistic = { id: `optimistic-${Date.now()}`, ...data, school_id: school.id, status: "active" };
      qc.setQueryData(["teachers", school?.id], (old = []) => [...old, optimistic]);
      return { prev };
    },
    onSuccess: () => { setOpen(false); resetForm(); toast.success("Teacher added"); },
    onError: (_err, _vars, ctx) => { if (ctx?.prev) qc.setQueryData(["teachers", school?.id], ctx.prev); toast.error("Couldn't add teacher. Try again."); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["teachers"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = teachers.find((t) => t.id === id);
      if (!record) throw new Error("Teacher not found");
      await archiveAndDelete("Teacher", record, user);
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ["teachers", school?.id] });
      const prev = qc.getQueryData(["teachers", school?.id]);
      qc.setQueryData(["teachers", school?.id], (old = []) => old.filter((t) => t.id !== id));
      return { prev };
    },
    onSuccess: () => toast.success("Teacher moved to Recycle Bin"),
    onError: (_err, _vars, ctx) => { if (ctx?.prev) qc.setQueryData(["teachers", school?.id], ctx.prev); toast.error("Couldn't remove teacher. Try again."); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["teachers"] }),
  });

  const resetForm = () => setForm({ first_name: "", surname: "", email: "", subject: "", phone: "", level: "" });

  const handleTeacherImport = async (rows) => {
    let success = 0;
    let failed = 0;
    const errors = [];
    for (const row of rows) {
      const name = upperName(row.full_name || row.name || "");
      const email = row.email || "";
      if (!name || !email) { failed++; errors.push(`Row skipped: missing full_name or email (${name || email || "unknown"})`); continue; }
      const levelVal = row.level || "";
      const payload = { full_name: name, email, school_id: school.id, status: "active", subject: row.subject || undefined, phone: row.phone || undefined, level: (levelVal === "primary" || levelVal === "secondary") ? levelVal : undefined };
      Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);
      await base44.entities.Teacher.create(payload);
      success++;
    }
    qc.invalidateQueries({ queryKey: ["teachers"] });
    return { success, failed, errors };
  };
  const getAssignedClass = (teacherId) => classes.find((c) => c.teacher_id === teacherId)?.name || "—";
  const getTeacherLevel = (teacherId) => classes.find((c) => c.teacher_id === teacherId)?.level || null;

  const filteredTeachers = levelFilter === "all"
    ? teachers
    : teachers.filter((t) => getTeacherLevel(t.id) === levelFilter);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !photoTeacher) return;
    setPhotoUploading(true);
    const photoKey = await uploadTeacherPhoto(photoTeacher.id, file);
    await base44.entities.Teacher.update(photoTeacher.id, { reference_photo_url: photoKey });
    qc.invalidateQueries({ queryKey: ["teachers"] });
    setPhotoUploading(false);
    setPhotoTeacher(null);
    toast.success("Reference photo uploaded");
  };

  const handlePromote = async (form) => {
    if (!promoteTarget?.user_id) {
      toast.error("This teacher hasn't registered yet and can't be promoted.");
      setPromoteTarget(null);
      return;
    }
    setPromoting(true);
    try {
      const permFields = Object.fromEntries(PERMISSIONS.map(({ key }) => [key, !!form[key]]));
      await base44.functions.invoke("manageSchoolAdmin", {
        action: "create",
        school_id: school.id,
        full_name: promoteTarget.full_name,
        email: promoteTarget.email,
        user_id: promoteTarget.user_id,
        title: form.title,
        level: form.level,
        permissions: permFields,
      });
      qc.invalidateQueries({ queryKey: ["school-admins"] });
      setPromoteTarget(null);
      toast.success(`${promoteTarget.full_name} promoted to ${form.title}. They'll see admin access on next login.`);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not promote this teacher.");
    } finally {
      setPromoting(false);
    }
  };

  const columns = [
    {
      key: "full_name", label: "Name", sortable: true,
      render: (row) => (
        <button className="flex items-center gap-3 text-left" onClick={() => navigate(`/admin/teachers/${row.id}`)}>
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
            {row.full_name?.charAt(0)}
          </div>
          <span className="font-medium hover:text-primary transition-colors">{row.full_name}</span>
        </button>
      ),
    },
    { key: "email", label: "Email", sortable: true },
    { key: "subject", label: "Subject", render: (row) => row.subject || "—" },
    { key: "class", label: "Assigned Class", render: (row) => <Badge variant="secondary">{getAssignedClass(row.id)}</Badge> },
    { key: "status", label: "Status", sortable: true, align: "center", render: (row) => <Badge className={row.status === "inactive" ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success"}>{row.status || "active"}</Badge> },
    {
      key: "photo", label: "Face ID", align: "center",
      render: (row) => (
        <div className="inline-flex items-center gap-2">
          {resolvePhoto(row.reference_photo_url)
            ? <img src={resolvePhoto(row.reference_photo_url)} alt="ref" className="h-8 w-8 rounded-full object-cover border border-border" />
            : <span className="text-xs text-muted-foreground">Not set</span>
          }
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary" title="Upload reference photo" onClick={(e) => { e.stopPropagation(); setPhotoTeacher(row); }}>
            <Camera className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
    {
      key: "actions", label: "", align: "center",
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          {isOwner && row.user_id && !schoolAdmins.some((a) => a.user_id === row.user_id) && (
            <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary" title="Promote to Admin" onClick={(e) => { e.stopPropagation(); setPromoteTarget(row); }}>
              <ShieldCheck className="h-4 w-4" />
            </Button>
          )}
          {schoolAdmins.some((a) => a.user_id === row.user_id) && (
            <Badge className="bg-primary/10 text-primary text-[10px]"><ShieldCheck className="h-3 w-3 mr-0.5" />Admin</Badge>
          )}
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={(e) => { e.stopPropagation(); setConfirmDelete(row); }}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  if (schoolLoading) return <AppLoader />;

  return (
    <div>
      <PageHeader
        title="Teachers"
        description={`Teaching staff at ${school?.name || "your school"}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild className="rounded-xl">
              <Link to="/admin/invite-codes"><Key className="h-4 w-4 mr-2" />Invite Codes</Link>
            </Button>
            <Button variant="outline" onClick={() => setFaceSetupOpen(true)} className="rounded-xl">
              <ScanFace className="h-4 w-4 mr-2" />Face setup
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)} className="rounded-xl">
              <Upload className="h-4 w-4 mr-2" />Import CSV
            </Button>
            <Button onClick={() => {
              const check = checkStaffLimit(subscription, teachers.length);
              if (check) { setLimitModal(check.message); return; }
              setOpen(true);
            }} className="rounded-xl"><Plus className="h-4 w-4 mr-2" />Add teacher</Button>
          </div>
        }
      />
      <div className="flex gap-2 mb-4">
        {["all", "primary", "secondary"].map((lvl) => (
          <button
            key={lvl}
            onClick={() => setLevelFilter(lvl)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors capitalize ${
              levelFilter === lvl
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-accent"
            }`}
          >
            {lvl === "all" ? `All (${teachers.length})` : `${lvl.charAt(0).toUpperCase() + lvl.slice(1)} (${teachers.filter((t) => getTeacherLevel(t.id) === lvl).length})`}
          </button>
        ))}
      </div>
      <DataTable
        columns={columns}
        data={filteredTeachers}
        isLoading={isLoading}
        paginate
        emptyMessage="No teachers in this category"
        emptyAction="Add teacher"
        onEmptyAction={() => setOpen(true)}
        onResetFilters={() => setLevelFilter("all")}
      />
      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        onConfirm={() => { deleteMutation.mutate(confirmDelete.id); setConfirmDelete(null); }}
        loading={deleteMutation.isPending}
        title={`Remove ${confirmDelete?.full_name || "this teacher"}?`}
        description="This removes the teacher from your school staff. Their linked user account stays active. This can't be undone."
        confirmLabel="Remove teacher"
      />

      {/* Reference photo upload dialog */}
      <Dialog open={!!photoTeacher} onOpenChange={(o) => { if (!o) setPhotoTeacher(null); }}>
        <DialogContent className="w-full max-w-[95vw] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Camera className="h-5 w-5" />Upload Reference Photo</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">Upload a clear face photo for <strong>{photoTeacher?.full_name}</strong>. This will be used to verify their identity at clock-in.</p>
            {resolvePhoto(photoTeacher?.reference_photo_url) && (
              <div className="flex items-center gap-3">
                <img src={resolvePhoto(photoTeacher.reference_photo_url)} alt="current" className="h-16 w-16 rounded-xl object-cover border border-border" />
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
            <Button variant="outline" onClick={() => setPhotoTeacher(null)} className="rounded-xl">Cancel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LimitReachedModal open={!!limitModal} onClose={() => setLimitModal(null)} message={limitModal || ""} userRole={userRole} />

      <BulkImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import Teachers"
        templateHeaders={["full_name","email","subject","phone","level"]}
        templateRows={[["Chukwu Eze","chukwu@school.com","Mathematics","08012345678","primary"]]}
        requiredFields={[{ csvKey: "full_name", label: "full_name" }, { csvKey: "email", label: "email" }]}
        onImport={handleTeacherImport}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-full max-w-[95vw] sm:max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" />Add teacher</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>First Name</Label><Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} placeholder="Chukwu" className="mt-1.5 h-10 rounded-xl" /></div>
              <div><Label>Surname</Label><Input value={form.surname} onChange={(e) => setForm({ ...form, surname: e.target.value })} placeholder="Eze" className="mt-1.5 h-10 rounded-xl" /></div>
            </div>
            <div><Label>Email</Label><EmailInput value={form.email} onChange={(v) => setForm({ ...form, email: v })} placeholder="chukwu@school.com" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Subject</Label><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Mathematics" className="mt-1.5 h-10 rounded-xl" /></div>
            <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: formatNigerianPhone(e.target.value) })} placeholder="+2348012345678" inputMode="tel" className="mt-1.5 h-10 rounded-xl" /></div>
            <div>
              <Label>Campus</Label>
              <p className="text-xs text-muted-foreground mt-1 mb-1.5">Used to select the correct geo-fence for clock-in. Leave blank to derive from the teacher's assigned class.</p>
              <div className="flex gap-2">
                {["", "primary", "secondary"].map((lvl) => (
                  <button
                    key={lvl || "auto"}
                    type="button"
                    onClick={() => setForm({ ...form, level: lvl })}
                    className={`flex-1 px-3 py-2 rounded-xl text-sm font-medium border transition-colors ${
                      form.level === lvl
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-input bg-background hover:bg-accent"
                    }`}
                  >
                    {lvl === "" ? "Auto" : lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate({ ...form, full_name: `${form.first_name} ${form.surname}`.trim() })} loading={createMutation.isPending} disabled={!form.first_name || !form.surname || !form.email} className="rounded-xl">
              {createMutation.isPending ? "Adding..." : "Add teacher"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PromoteTeacherDialog
        open={!!promoteTarget}
        onOpenChange={(o) => { if (!o) setPromoteTarget(null); }}
        teacher={promoteTarget}
        onSave={handlePromote}
        saving={promoting}
      />

      <FaceDescriptorBackfillDialog open={faceSetupOpen} onClose={() => setFaceSetupOpen(false)} />
    </div>
  );
}