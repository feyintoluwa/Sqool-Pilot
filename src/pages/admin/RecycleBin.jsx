import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useAuth } from "@/lib/AuthContext";
import {
  RecycleBin as RecycleIcon, Restore, Trash2, BookCopy, Library,
  GraduationCap, Users, Link2, Newspaper, Wallet, CalendarRange,
  CalendarClock, ShieldCheck, Key, Calendar,
} from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  restoreFromBin, permanentlyDeleteFromBin, restoreAllOfType, permanentlyDeleteAllOfType,
} from "@/lib/recycleBin";

const TABS = [
  { key: "Class", label: "Classes", icon: BookCopy },
  { key: "Subject", label: "Subjects", icon: Library },
  { key: "Student", label: "Students", icon: GraduationCap },
  { key: "Teacher", label: "Teachers", icon: Users },
  { key: "ParentStudentLink", label: "Parents", icon: Link2 },
  { key: "SchoolAdmin", label: "Admins", icon: ShieldCheck },
  { key: "Notice", label: "Notices", icon: Newspaper },
  { key: "Fee", label: "Fees", icon: Wallet },
  { key: "AcademicYear", label: "Academic Years", icon: CalendarRange },
  { key: "CalendarEvent", label: "Calendar Events", icon: CalendarClock },
  { key: "CalendarOverride", label: "Calendar Overrides", icon: Calendar },
  { key: "InvitationCode", label: "Invite Codes", icon: Key },
];

export default function RecycleBinPage() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("Class");
  const [restoreConfirm, setRestoreConfirm] = useState(null); // { type: 'one'|'all', count?, id? }
  const [purgeConfirm, setPurgeConfirm] = useState(null); // { type: 'one'|'all', count?, id? }
  const [busy, setBusy] = useState(false);

  const { data: binItems = [], isLoading } = useQuery({
    queryKey: ["recycle-bin", school?.id],
    queryFn: () => school ? base44.entities.RecycleBin.filter({ school_id: school.id, status: "archived" }, "-archived_at") : [],
    enabled: !!school,
  });

  const items = binItems?.items || binItems || [];
  const tabItems = items.filter((item) => item.entity_type === activeTab);
  const tabConfig = TABS.find((t) => t.key === activeTab);

  // Count per tab for badges
  const countByType = items.reduce((acc, item) => {
    acc[item.entity_type] = (acc[item.entity_type] || 0) + 1;
    return acc;
  }, {});

  const handleRestoreOne = async (id) => {
    setBusy(true);
    try {
      await restoreFromBin(id);
      qc.invalidateQueries({ queryKey: ["recycle-bin"] });
      // Invalidate common query keys so the restored record appears in active lists
      qc.invalidateQueries({ queryKey: ["classes"] });
      qc.invalidateQueries({ queryKey: ["subjects"] });
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["teachers"] });
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      qc.invalidateQueries({ queryKey: ["notices"] });
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      qc.invalidateQueries({ queryKey: ["calendar-events"] });
      toast.success("Record restored");
    } catch (err) {
      toast.error(err?.message || "Could not restore record");
    }
    setBusy(false);
    setRestoreConfirm(null);
  };

  const handleRestoreAll = async () => {
    setBusy(true);
    try {
      const count = await restoreAllOfType(school.id, activeTab);
      qc.invalidateQueries({ queryKey: ["recycle-bin"] });
      qc.invalidateQueries({ queryKey: ["classes"] });
      qc.invalidateQueries({ queryKey: ["subjects"] });
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["teachers"] });
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      qc.invalidateQueries({ queryKey: ["notices"] });
      qc.invalidateQueries({ queryKey: ["fees"] });
      qc.invalidateQueries({ queryKey: ["academic-years"] });
      qc.invalidateQueries({ queryKey: ["calendar-events"] });
      toast.success(`${count} record${count !== 1 ? "s" : ""} restored`);
    } catch (err) {
      toast.error(err?.message || "Could not restore records");
    }
    setBusy(false);
    setRestoreConfirm(null);
  };

  const handlePurgeOne = async (id) => {
    setBusy(true);
    try {
      await permanentlyDeleteFromBin(id);
      qc.invalidateQueries({ queryKey: ["recycle-bin"] });
      toast.success("Record permanently deleted");
    } catch (err) {
      toast.error(err?.message || "Could not delete record");
    }
    setBusy(false);
    setPurgeConfirm(null);
  };

  const handlePurgeAll = async () => {
    setBusy(true);
    try {
      const count = await permanentlyDeleteAllOfType(school.id, activeTab);
      qc.invalidateQueries({ queryKey: ["recycle-bin"] });
      toast.success(`${count} record${count !== 1 ? "s" : ""} permanently deleted`);
    } catch (err) {
      toast.error(err?.message || "Could not delete records");
    }
    setBusy(false);
    setPurgeConfirm(null);
  };

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader
        title="Recycle Bin"
        description="Recover deleted school data. Items deleted by teachers appear here too."
        actions={
          tabItems.length > 0 ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => setRestoreConfirm({ type: "all", count: tabItems.length })}
                disabled={busy}
              >
                <Restore className="h-4 w-4 mr-2" /> Restore All
              </Button>
              <Button
                variant="outline"
                className="rounded-xl text-destructive hover:text-destructive border-destructive/30"
                onClick={() => setPurgeConfirm({ type: "all", count: tabItems.length })}
                disabled={busy}
              >
                <Trash2 className="h-4 w-4 mr-2" /> Empty Section
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Tab bar */}
      <div className="flex gap-2 mb-6 overflow-x-auto scrollbar-thin pb-1">
        {TABS.map((tab) => {
          const count = countByType[tab.key] || 0;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
              {count > 0 && (
                <span className={`text-[10px] font-bold rounded px-1.5 py-0.5 font-mono ${isActive ? "bg-primary-foreground/20" : "bg-primary/10 text-primary"}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tabItems.length === 0 && !isLoading ? (
        <EmptyState
          icon={RecycleIcon}
          title={`No deleted ${tabConfig?.label.toLowerCase()}`}
          description={`When you delete ${tabConfig?.label.toLowerCase()}, they'll appear here for recovery.`}
        />
      ) : (
        <div className="space-y-3">
          {tabItems.map((item) => (
            <Card key={item.id} className="p-4 border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-lg bg-destructive/10 flex items-center justify-center shrink-0">
                  <tabConfig.icon className="h-5 w-5 text-destructive" />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{item.display_name}</p>
                  <div className="flex items-center gap-2 flex-wrap mt-0.5">
                    {item.secondary_info && (
                      <span className="text-xs text-muted-foreground">{item.secondary_info}</span>
                    )}
                    <Badge
                      variant="outline"
                      className={`text-[10px] ${item.archived_by_role === "admin" ? "border-primary/30 text-primary" : "border-warning/40 text-warning"}`}
                    >
                      <ShieldCheck className="h-2.5 w-2.5 mr-1" />
                      {item.archived_by_role}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      by {item.archived_by_name} · {item.archived_at ? format(new Date(item.archived_at), "MMM d, yyyy 'at' h:mm a") : ""}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  onClick={() => setRestoreConfirm({ type: "one", id: item.id, name: item.display_name })}
                  disabled={busy}
                >
                  <Restore className="h-3.5 w-3.5 mr-1.5" /> Restore
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  onClick={() => setPurgeConfirm({ type: "one", id: item.id, name: item.display_name })}
                  disabled={busy}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Restore confirmation */}
      <Dialog open={!!restoreConfirm} onOpenChange={(o) => { if (!o) setRestoreConfirm(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Restore className="h-5 w-5 text-primary" />Restore {restoreConfirm?.type === "all" ? "all items" : "item"}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            {restoreConfirm?.type === "all"
              ? `This will restore ${restoreConfirm?.count} deleted ${tabConfig?.label.toLowerCase()}. Previous class and teacher relationships will be reconnected where those records still exist.`
              : `This will restore "${restoreConfirm?.name}". Previous relationships will be reconnected where the referenced records still exist.`}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRestoreConfirm(null)} className="rounded-xl">Cancel</Button>
            <Button
              onClick={() => restoreConfirm?.type === "all" ? handleRestoreAll() : handleRestoreOne(restoreConfirm?.id)}
              loading={busy}
              className="rounded-xl"
            >
              <Restore className="h-4 w-4 mr-1.5" /> Restore
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Permanent delete confirmation */}
      <Dialog open={!!purgeConfirm} onOpenChange={(o) => { if (!o) setPurgeConfirm(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive"><Trash2 className="h-5 w-5" />Permanently delete?</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20">
              <p className="text-sm text-destructive font-medium">Warning: This cannot be undone.</p>
              <p className="text-sm text-destructive/80 mt-1">
                {purgeConfirm?.type === "all"
                  ? `${purgeConfirm?.count} ${tabConfig?.label.toLowerCase()} will be permanently deleted and cannot be recovered.`
                  : `"${purgeConfirm?.name}" will be permanently deleted and cannot be recovered.`}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPurgeConfirm(null)} className="rounded-xl">Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => purgeConfirm?.type === "all" ? handlePurgeAll() : handlePurgeOne(purgeConfirm?.id)}
              loading={busy}
              className="rounded-xl"
            >
              <Trash2 className="h-4 w-4 mr-1.5" /> Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}