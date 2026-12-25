import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import PageSkeleton from "@/components/shared/PageSkeleton";
import { useSubscription } from "@/hooks/useSubscription";
import { checkSubAdminLimit } from "@/components/subscription/LimitGuard";
import LimitReachedModal from "@/components/subscription/LimitReachedModal";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { logAuditAction } from "@/lib/auditLog";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Crown, Shield, UserPlus, Settings, PauseCircle, PlayCircle, Trash2, ShieldAlert, Clock, Copy, Mail } from "@/lib/icons";
import PageHeader from "@/components/shared/PageHeader";
import AdminFormDialog from "@/components/admin-mgmt/AdminFormDialog";
import EditPermissionsDialog from "@/components/admin-mgmt/EditPermissionsDialog";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { PERMISSIONS } from "@/components/admin-mgmt/PermissionToggle";
import { isPendingAdmin } from "@/lib/adminPermissions";
import { format } from "date-fns";
import { toast } from "sonner";

const matchesAuditCategory = (log, category) => {
  if (category === "all") return true;
  const act = String(log?.action || "").toUpperCase();
  if (category === "admin") return act.includes("ADMIN") || act.includes("PERMISSION") || act.includes("OWNER");
  if (category === "fees") return act.includes("FEE") || act.includes("PAYMENT") || act.includes("BANK") || act.includes("DISCOUNT") || act.includes("SURCHARGE");
  if (category === "students") return act.includes("STUDENT") || act.includes("ADMISSION") || act.includes("CLASS") || act.includes("GRADE") || act.includes("REPORT");
  if (category === "staff") return act.includes("TEACHER") || act.includes("STAFF") || act.includes("HIRE") || act.includes("INVITE");
  if (category === "deletions") return act.includes("DELETE") || act.includes("REMOVE") || act.includes("ARCHIVE") || act.includes("PURGE");
  return true;
};

export default function AdminManagement() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, userRole, getLimit } = useSubscription(school?.id);
  const { isOwner, loading: permLoading } = useAdminPermissions(school);
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState("admins");
  const [auditActorFilter, setAuditActorFilter] = useState("all");
  const [auditCategoryFilter, setAuditCategoryFilter] = useState("all");
  const [auditSearch, setAuditSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editAdmin, setEditAdmin] = useState(null);
  const [confirmRemoveAdmin, setConfirmRemoveAdmin] = useState(null);
  const [removingAdmin, setRemovingAdmin] = useState(false);
  const [resendingId, setResendingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [limitModal, setLimitModal] = useState(null);

  const { data: admins = [] } = useQuery({
    queryKey: ["school-admins", school?.id],
    queryFn: () => base44.entities.SchoolAdmin.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ["school-teachers-for-admin", school?.id],
    queryFn: () => base44.entities.Teacher.filter({ school_id: school.id }),
    enabled: !!school && showAdd,
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ["audit-logs", school?.id],
    queryFn: () => base44.entities.AuditLog.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const getUser = () => base44.auth.me();

  // Only the school owner can see or manage sub-admins
  if (!schoolLoading && !permLoading && !isOwner) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <ShieldAlert className="h-12 w-12 text-muted-foreground" />
        <p className="text-muted-foreground font-medium">Only the school owner can manage sub-admins.</p>
      </div>
    );
  }

  const handleAddAdmin = async (form) => {
    setSaving(true);
    try {
      const user = await getUser();
      const permFields = Object.fromEntries(PERMISSIONS.map(({ key }) => [key, !!form[key]]));
      const res = await base44.functions.invoke("manageSchoolAdmin", {
        action: "create",
        school_id: school.id,
        full_name: form.full_name,
        email: form.email,
        user_id: form.user_id || "",
        level: form.level || "all",
        school_role: form.school_role,
        title: form.title,
        permissions: permFields,
        app_origin: window.location.origin,
      });
      logAuditAction({
        schoolId: school.id, actor: user,
        action: "CREATE_ADMIN", targetType: "SchoolAdmin",
        targetId: res.data?.record?.id, targetName: form.full_name,
        details: { email: form.email, permissions: permFields },
      });
      qc.invalidateQueries({ queryKey: ["school-admins"] });
      setShowAdd(false);
      if (form.user_id) {
        toast.success(
          res.data?.email_sent
            ? `${form.full_name} promoted to sub-admin and notified by email.`
            : `${form.full_name} promoted to sub-admin.`
        );
      } else if (res.data?.email_sent || res.data?.invited) {
        toast.success(`Invite email sent to ${form.email}`);
      } else {
        toast.success(`${form.full_name} added. Share the login link or ask them to sign up with ${form.email}.`);
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not add this sub-admin.");
    } finally {
      setSaving(false);
    }
  };

  const handleResendInvite = async (admin) => {
    setResendingId(admin.id);
    try {
      const res = await base44.functions.invoke("manageSchoolAdmin", {
        action: "resend_invite",
        school_id: school.id,
        admin_id: admin.id,
        app_origin: window.location.origin,
      });
      if (res.data?.email_sent) {
        toast.success(`Invite resent to ${admin.email}`);
      } else {
        toast.warning("Invite email could not be sent right now. Try Copy Link instead.");
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not resend invite.");
    } finally {
      setResendingId(null);
    }
  };

  const handleCopyInviteLink = async (admin) => {
    const link = `${window.location.origin}/signin?email=${encodeURIComponent(admin.email || "")}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Invite link copied to clipboard");
    } catch {
      toast.info(link);
    }
  };

  const handleSavePermissions = async (perms) => {
    if (!editAdmin) return;
    if (editAdmin.is_owner) { toast.error("Cannot edit owner permissions"); return; }
    setSaving(true);
    try {
      const user = await getUser();
      const { title, level, school_role, ...permissionFields } = perms;
      await base44.functions.invoke("manageSchoolAdmin", {
        action: "update_permissions",
        school_id: school.id,
        admin_id: editAdmin.id,
        permissions: permissionFields,
        school_role,
        title,
        level,
      });
      logAuditAction({
        schoolId: school.id, actor: user,
        action: "UPDATE_PERMISSIONS", targetType: "SchoolAdmin",
        targetId: editAdmin.id, targetName: editAdmin.full_name,
        details: permissionFields,
      });
      qc.invalidateQueries({ queryKey: ["school-admins"] });
      setEditAdmin(null);
      toast.success("Permissions updated");
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not update permissions.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSuspend = async (admin) => {
    if (admin.is_owner) { toast.error("Cannot suspend the school owner"); return; }
    if (!isOwner) { toast.error("Only the owner can suspend admins"); return; }
    try {
      const user = await getUser();
      const newStatus = admin.status === "suspended" ? "active" : "suspended";
      await base44.functions.invoke("manageSchoolAdmin", {
        action: "set_status",
        school_id: school.id,
        admin_id: admin.id,
        status: newStatus,
      });
      logAuditAction({
        schoolId: school.id, actor: user,
        action: newStatus === "suspended" ? "SUSPEND_ADMIN" : "UNSUSPEND_ADMIN",
        targetType: "SchoolAdmin", targetId: admin.id, targetName: admin.full_name,
      });
      qc.invalidateQueries({ queryKey: ["school-admins"] });
      toast.success(`${admin.full_name} ${newStatus === "suspended" ? "suspended" : "reactivated"}`);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not update this sub-admin.");
    }
  };

  const handleDelete = async (admin) => {
    if (!admin) return;
    if (admin.is_owner) { toast.error("Cannot delete the school owner"); return; }
    if (!isOwner) { toast.error("Only the owner can remove admins"); return; }
    setRemovingAdmin(true);
    try {
      const user = await getUser();
      await base44.functions.invoke("manageSchoolAdmin", {
        action: "remove",
        school_id: school.id,
        admin_id: admin.id,
      });
      logAuditAction({
        schoolId: school.id, actor: user,
        action: "DELETE_ADMIN", targetType: "SchoolAdmin",
        targetId: admin.id, targetName: admin.full_name,
      });
      qc.invalidateQueries({ queryKey: ["school-admins"] });
      setConfirmRemoveAdmin(null);
      toast.success(`${admin.full_name} moved to Recycle Bin`);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Could not remove this sub-admin.");
    } finally {
      setRemovingAdmin(false);
    }
  };

  if (schoolLoading || permLoading)
    return <PageSkeleton variant="plain" rows={4} label="Loading administrators" />;

  const auditRetentionDays = getLimit("auditLogRetentionDays");
  const sortedLogs = [...auditLogs]
    .filter((log) => {
      if (auditRetentionDays == null) return true;
      if (!log.created_date) return true;
      const ageMs = Date.now() - Date.parse(log.created_date);
      return Number.isNaN(ageMs) || ageMs <= auditRetentionDays * 86400_000;
    })
    .sort((a, b) => (b.created_date || "").localeCompare(a.created_date || ""));

  const filteredLogs = sortedLogs.filter((log) => {
    if (auditActorFilter !== "all") {
      if (String(log.actor_email || "").toLowerCase() !== auditActorFilter) return false;
    }
    if (!matchesAuditCategory(log, auditCategoryFilter)) return false;
    const q = auditSearch.trim().toLowerCase();
    if (q) {
      const hay = `${log.action || ""} ${log.target_name || ""} ${log.actor_name || ""} ${log.actor_email || ""} ${log.details || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const hasActiveAuditFilter =
    auditActorFilter !== "all" || auditCategoryFilter !== "all" || auditSearch.trim().length > 0;

  return (
    <div>
      <PageHeader
        title="Admin Management"
        description="Manage sub-admins and their permissions"
        actions={
          isOwner && (
            <Button onClick={() => {
              const subAdminCount = admins.filter(a => !a.is_owner).length;
              const check = checkSubAdminLimit(subscription, subAdminCount);
              if (check) { setLimitModal(check.message); return; }
              setShowAdd(true);
            }} className="rounded-xl">
              <UserPlus className="h-4 w-4 mr-2" />Add Sub-Admin
            </Button>
          )
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6">
          <TabsTrigger value="admins">Admins</TabsTrigger>
          <TabsTrigger value="audit">Audit Log</TabsTrigger>
        </TabsList>

        <TabsContent value="admins">
          <div className="space-y-3">
            {admins.map((admin) => (
              <Card key={admin.id} className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  {/* Avatar + Info */}
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className={`h-10 w-10 rounded-none border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center text-sm font-bold shrink-0 ${admin.is_owner ? "bg-[#FEF3C7] text-[#78350F] border-[#D97706]/30" : "bg-primary/10 text-primary"}`}>
                      {admin.is_owner ? <Crown className="h-5 w-5" /> : admin.full_name?.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-sm">{admin.full_name}</p>
                        {admin.title && !admin.is_owner && <Badge variant="outline" className="text-xs">{admin.title}</Badge>}
                        {admin.is_owner && <Badge className="bg-amber-100 text-amber-700 text-xs"><Crown className="h-3 w-3 mr-1" />Owner</Badge>}
                        {!admin.is_owner && <Badge variant="secondary" className="text-xs"><Shield className="h-3 w-3 mr-1" />Sub-Admin</Badge>}
                        {!admin.is_owner && admin.level && admin.level !== "all" && <Badge variant="outline" className="text-xs capitalize">{admin.level}</Badge>}
                        {admin.status === "suspended" && <Badge className="bg-red-100 text-red-700 text-xs">Suspended</Badge>}
                        {!admin.is_owner && isPendingAdmin(admin) && <Badge variant="outline" className="text-xs text-muted-foreground">Invite pending</Badge>}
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
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-lg"
                      onClick={() => {
                        setAuditActorFilter(String(admin.email || "").toLowerCase());
                        setActiveTab("audit");
                      }}
                      title="View this administrator's activity log"
                    >
                      <Clock className="h-3.5 w-3.5 mr-1" />Activity
                    </Button>
                    {!admin.is_owner && isOwner && (
                      <>
                        {isPendingAdmin(admin) && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg"
                              onClick={() => handleCopyInviteLink(admin)}
                              title="Copy sign-in invite link"
                            >
                              <Copy className="h-3.5 w-3.5 mr-1" />Copy Link
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg"
                              disabled={resendingId === admin.id}
                              onClick={() => handleResendInvite(admin)}
                              title="Resend invite email"
                            >
                              <Mail className="h-3.5 w-3.5 mr-1" />
                              {resendingId === admin.id ? "Sending..." : "Resend"}
                            </Button>
                          </>
                        )}
                        <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setEditAdmin(admin)}>
                          <Settings className="h-3.5 w-3.5 mr-1" />Permissions
                        </Button>
                        <Button
                          size="sm" variant="outline" className={`rounded-lg ${admin.status === "suspended" ? "text-emerald-600 border-emerald-300" : "text-amber-600 border-amber-300"}`}
                          onClick={() => handleToggleSuspend(admin)}
                        >
                          {admin.status === "suspended" ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                        </Button>
                        <Button size="sm" variant="outline" className="rounded-lg text-destructive border-destructive/30 hover:bg-destructive hover:text-white" onClick={() => setConfirmRemoveAdmin(admin)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            ))}
            {admins.length === 0 && (
              <Card className="p-12 text-center text-muted-foreground">
                No admins found. Add a sub-admin to get started.
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="audit">
          {auditRetentionDays != null && (
            <div className="mb-3 px-3 py-2 border border-border bg-muted/40 text-xs text-muted-foreground flex items-center justify-between gap-2">
              <span>
                Showing the last <strong className="text-foreground">{auditRetentionDays >= 365 ? `${Math.round(auditRetentionDays / 365)} year` : `${auditRetentionDays} days`}</strong> of audit logs on your current plan.
              </span>
              <span className="text-[11px] font-medium text-primary">
                Upgrade for longer retention
              </span>
            </div>
          )}
          <div className="mb-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              aria-label="Filter by administrator"
              value={auditActorFilter}
              onChange={(e) => setAuditActorFilter(e.target.value)}
              className="h-9 border border-border bg-background px-2.5 text-xs rounded-none"
            >
              <option value="all">All Administrators</option>
              {admins.map((a) => {
                const emailVal = String(a.email || "").toLowerCase();
                if (!emailVal) return null;
                return (
                  <option key={a.id} value={emailVal}>
                    {a.full_name || a.email} ({a.is_owner ? "Owner" : a.title || "Sub-Admin"})
                  </option>
                );
              })}
            </select>
            <select
              aria-label="Filter by action category"
              value={auditCategoryFilter}
              onChange={(e) => setAuditCategoryFilter(e.target.value)}
              className="h-9 border border-border bg-background px-2.5 text-xs rounded-none"
            >
              <option value="all">All Actions</option>
              <option value="admin">Admin & Access</option>
              <option value="fees">Fees & Bank</option>
              <option value="students">Students & Academics</option>
              <option value="staff">Staff & HR</option>
              <option value="deletions">Deletions</option>
            </select>
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search target, action, or details..."
              className="h-9 border border-border bg-background px-2.5 text-xs rounded-none"
            />
          </div>
          <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing <strong className="text-foreground">{filteredLogs.length}</strong> of{" "}
              <strong className="text-foreground">{sortedLogs.length}</strong> events
            </span>
            {hasActiveAuditFilter && (
              <button
                type="button"
                onClick={() => {
                  setAuditActorFilter("all");
                  setAuditCategoryFilter("all");
                  setAuditSearch("");
                }}
                className="text-primary font-semibold hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
          <Card>
            {filteredLogs.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground">
                {sortedLogs.length === 0 ? "No audit log entries yet" : "No audit log entries match your filters"}
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredLogs.slice(0, 100).map((log) => (
                  <div key={log.id} className="p-4 flex items-start gap-3">
                    <div className="h-8 w-8 rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] flex items-center justify-center shrink-0 mt-0.5">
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

      <AdminFormDialog
        open={showAdd}
        onOpenChange={setShowAdd}
        onSubmit={handleAddAdmin}
        saving={saving}
        teachers={teachers}
        existingAdminEmails={admins.map((a) => String(a.email || "").toLowerCase())}
        isMultiLevel={school?.school_type === "both"}
      />
      <EditPermissionsDialog open={!!editAdmin} onOpenChange={(o) => { if (!o) setEditAdmin(null); }} admin={editAdmin} onSave={handleSavePermissions} saving={saving} />
      <ConfirmDeleteDialog
        open={!!confirmRemoveAdmin}
        onOpenChange={(o) => { if (!o && !removingAdmin) setConfirmRemoveAdmin(null); }}
        onConfirm={() => handleDelete(confirmRemoveAdmin)}
        loading={removingAdmin}
        title="Remove sub-admin?"
        description={`${confirmRemoveAdmin?.full_name || "This administrator"} (${confirmRemoveAdmin?.email || ""}) will lose admin access and be moved to the Recycle Bin.`}
        confirmLabel="Remove admin"
      />
      <LimitReachedModal open={!!limitModal} onClose={() => setLimitModal(null)} message={limitModal || ""} userRole={userRole} />
    </div>
  );
}