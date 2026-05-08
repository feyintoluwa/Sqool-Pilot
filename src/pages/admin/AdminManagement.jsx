import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { logAuditAction } from "@/lib/auditLog";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Crown, Shield, UserPlus, Settings, PauseCircle, PlayCircle, Trash2, AlertTriangle, ShieldAlert, Clock, School } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import PageHeader from "@/components/shared/PageHeader";
import AdminFormDialog from "@/components/admin-mgmt/AdminFormDialog";
import EditPermissionsDialog from "@/components/admin-mgmt/EditPermissionsDialog";
import { PERMISSIONS } from "@/components/admin-mgmt/PermissionToggle";
import { format } from "date-fns";
import { toast } from "sonner";

export default function AdminManagement() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { adminRecord, isOwner, can, loading: permLoading } = useAdminPermissions(school?.id);
  const qc = useQueryClient();

  const [showAdd, setShowAdd] = useState(false);
  const [editAdmin, setEditAdmin] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // admin record to delete
  const [saving, setSaving] = useState(false);

  const { data: admins = [] } = useQuery({
    queryKey: ["school-admins", school?.id],
    queryFn: () => base44.entities.SchoolAdmin.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ["audit-logs", school?.id],
    queryFn: () => base44.entities.AuditLog.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const getUser = () => base44.auth.me();

  // Guard: only owner can manage admins
  if (!schoolLoading && !permLoading && !isOwner && !can("can_manage_admins")) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <ShieldAlert className="h-12 w-12 text-muted-foreground" />
        <p className="text-muted-foreground font-medium">You don't have permission to manage admins.</p>
      </div>
    );
  }

  const handleAddAdmin = async (form) => {
    setSaving(true);
    const user = await getUser();
    const permFields = Object.fromEntries(PERMISSIONS.map(({ key }) => [key, !!form[key]]));
    const newAdmin = await base44.entities.SchoolAdmin.create({
      school_id: school.id,
      user_id: form.email, // placeholder until user logs in; matched by email in hook
      full_name: form.full_name,
      email: form.email,
      created_by: user.id,
      is_owner: false,
      status: "active",
      ...permFields,
    });
    logAuditAction({
      schoolId: school.id, actor: user,
      action: "CREATE_ADMIN", targetType: "SchoolAdmin",
      targetId: newAdmin.id, targetName: form.full_name,
      details: { email: form.email, permissions: permFields },
    });
    qc.invalidateQueries({ queryKey: ["school-admins"] });
    setShowAdd(false);
    setSaving(false);
    toast.success(`${form.full_name} added as sub-admin`);
  };

  const handleSavePermissions = async (perms) => {
    if (!editAdmin) return;
    if (editAdmin.is_owner) { toast.error("Cannot edit owner permissions"); return; }
    setSaving(true);
    const user = await getUser();
    await base44.entities.SchoolAdmin.update(editAdmin.id, perms);
    logAuditAction({
      schoolId: school.id, actor: user,
      action: "UPDATE_PERMISSIONS", targetType: "SchoolAdmin",
      targetId: editAdmin.id, targetName: editAdmin.full_name,
      details: perms,
    });
    qc.invalidateQueries({ queryKey: ["school-admins"] });
    setEditAdmin(null);
    setSaving(false);
    toast.success("Permissions updated");
  };

  const handleToggleSuspend = async (admin) => {
    if (admin.is_owner) { toast.error("Cannot suspend the school owner"); return; }
    if (!isOwner) { toast.error("Only the owner can suspend admins"); return; }
    const user = await getUser();
    const newStatus = admin.status === "suspended" ? "active" : "suspended";
    await base44.entities.SchoolAdmin.update(admin.id, { status: newStatus });
    logAuditAction({
      schoolId: school.id, actor: user,
      action: newStatus === "suspended" ? "SUSPEND_ADMIN" : "UNSUSPEND_ADMIN",
      targetType: "SchoolAdmin", targetId: admin.id, targetName: admin.full_name,
    });
    qc.invalidateQueries({ queryKey: ["school-admins"] });
    toast.success(`${admin.full_name} ${newStatus === "suspended" ? "suspended" : "reactivated"}`);
  };

  const handleDelete = (admin) => {
    if (admin.is_owner) { toast.error("Cannot delete the school owner"); return; }
    if (!isOwner) { toast.error("Only the owner can remove admins"); return; }
    setDeleteTarget(admin);
  };

  const confirmDelete = async (deleteSchool) => {
    if (!deleteTarget) return;
    setSaving(true);
    const user = await getUser();
    const response = await base44.functions.invoke("removeAdminAndSchool", {
      admin_id: deleteTarget.id,
      delete_school: deleteSchool,
    });
    logAuditAction({
      schoolId: school.id, actor: user,
      action: deleteSchool ? "DELETE_ADMIN_AND_SCHOOL" : "DELETE_ADMIN",
      targetType: "SchoolAdmin",
      targetId: deleteTarget.id, targetName: deleteTarget.full_name,
      details: { email: deleteTarget.email, school_deleted: deleteSchool },
    });
    qc.invalidateQueries({ queryKey: ["school-admins"] });
    setDeleteTarget(null);
    setSaving(false);
    toast.success(
      deleteSchool
        ? `${deleteTarget.full_name} removed and their school data deleted`
        : `${deleteTarget.full_name} removed`
    );
  };

  if (schoolLoading || permLoading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
    </div>
  );

  const sortedLogs = [...auditLogs].sort((a, b) => (b.created_date || "").localeCompare(a.created_date || ""));

  return (
    <div>
      <PageHeader
        title="Admin Management"
        description="Manage sub-admins and their permissions"
        actions={
          isOwner && (
            <Button onClick={() => setShowAdd(true)} className="rounded-xl">
              <UserPlus className="h-4 w-4 mr-2" />Add Sub-Admin
            </Button>
          )
        }
      />

      <Tabs defaultValue="admins">
        <TabsList className="mb-6">
          <TabsTrigger value="admins">Admins</TabsTrigger>
          <TabsTrigger value="audit">Audit Log</TabsTrigger>
        </TabsList>

        <TabsContent value="admins">
          <div className="space-y-3">
            {admins.map((admin) => (
              <Card key={admin.id} className="border-0 shadow-sm p-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  {/* Avatar + Info */}
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className={`h-10 w-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${admin.is_owner ? "bg-amber-100 text-amber-700" : "bg-primary/10 text-primary"}`}>
                      {admin.is_owner ? <Crown className="h-5 w-5" /> : admin.full_name?.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-sm">{admin.full_name}</p>
                        {admin.is_owner && <Badge className="bg-amber-100 text-amber-700 text-xs"><Crown className="h-3 w-3 mr-1" />Owner</Badge>}
                        {!admin.is_owner && <Badge variant="secondary" className="text-xs"><Shield className="h-3 w-3 mr-1" />Sub-Admin</Badge>}
                        {admin.status === "suspended" && <Badge className="bg-red-100 text-red-700 text-xs">Suspended</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{admin.email}</p>
                    </div>
                  </div>

                  {/* Permission pills */}
                  <div className="flex flex-wrap gap-1 flex-1">
                    {admin.is_owner ? (
                      <Badge className="bg-amber-50 text-amber-700 text-xs">Full Access</Badge>
                    ) : (
                      PERMISSIONS.filter(({ key }) => admin[key]).map(({ key, label }) => (
                        <Badge key={key} variant="secondary" className="text-[10px] px-1.5 py-0.5">{label}</Badge>
                      ))
                    )}
                    {!admin.is_owner && PERMISSIONS.filter(({ key }) => admin[key]).length === 0 && (
                      <Badge variant="outline" className="text-xs text-muted-foreground">No permissions</Badge>
                    )}
                  </div>

                  {/* Actions */}
                  {!admin.is_owner && isOwner && (
                    <div className="flex gap-2 shrink-0">
                      <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setEditAdmin(admin)}>
                        <Settings className="h-3.5 w-3.5 mr-1" />Permissions
                      </Button>
                      <Button
                        size="sm" variant="outline" className={`rounded-lg ${admin.status === "suspended" ? "text-emerald-600 border-emerald-300" : "text-amber-600 border-amber-300"}`}
                        onClick={() => handleToggleSuspend(admin)}
                      >
                        {admin.status === "suspended" ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                      </Button>
                      <Button size="sm" variant="outline" className="rounded-lg text-destructive border-destructive/30 hover:bg-destructive hover:text-white" onClick={() => handleDelete(admin)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            ))}
            {admins.length === 0 && (
              <Card className="border-0 shadow-sm p-12 text-center text-muted-foreground">
                No admins found. Add a sub-admin to get started.
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="audit">
          <Card className="border-0 shadow-sm">
            {sortedLogs.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground">No audit log entries yet</div>
            ) : (
              <div className="divide-y divide-border">
                {sortedLogs.slice(0, 100).map((log) => (
                  <div key={log.id} className="p-4 flex items-start gap-3">
                    <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center shrink-0 mt-0.5">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="secondary" className="text-xs font-mono">{log.action}</Badge>
                        {log.target_name && <span className="text-sm font-medium">{log.target_name}</span>}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        by <span className="font-medium">{log.actor_name || log.actor_email}</span>
                        {log.created_date && ` · ${format(new Date(log.created_date), "MMM d, yyyy HH:mm")}`}
                      </p>
                      {log.details && (
                        <p className="text-xs text-muted-foreground mt-1 font-mono bg-muted/50 rounded px-2 py-1 truncate">{log.details}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <AdminFormDialog open={showAdd} onOpenChange={setShowAdd} onSubmit={handleAddAdmin} saving={saving} />
      <EditPermissionsDialog open={!!editAdmin} onOpenChange={(o) => { if (!o) setEditAdmin(null); }} admin={editAdmin} onSave={handleSavePermissions} saving={saving} />

      {/* Delete confirmation dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" />
              Remove {deleteTarget?.full_name}?
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2 pt-1">
              <span className="block">This will remove <strong>{deleteTarget?.email}</strong> as a sub-admin.</span>
              <span className="block mt-2 font-medium text-foreground">Do you also want to delete their registered school and all its data?</span>
              <span className="block text-xs text-muted-foreground">Deleting the school will permanently erase all students, teachers, grades, fees, and attendance records — and free up their school username for re-registration. This cannot be undone.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel className="rounded-xl" disabled={saving}>Cancel</AlertDialogCancel>
            <button
              onClick={() => confirmDelete(false)}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Remove Admin Only
            </button>
            <button
              onClick={() => confirmDelete(true)}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-destructive text-destructive-foreground px-4 py-2 text-sm font-medium hover:bg-destructive/90 disabled:opacity-50"
            >
              <School className="h-4 w-4" />
              {saving ? "Deleting..." : "Remove Admin + Delete School"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}