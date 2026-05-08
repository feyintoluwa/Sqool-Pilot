import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

const PERMISSIONS = [
  { key: "can_manage_teachers", label: "Manage Teachers", desc: "Add, edit, remove teachers" },
  { key: "can_manage_students", label: "Manage Students", desc: "Enrol, edit, remove students" },
  { key: "can_manage_parents", label: "Manage Parents", desc: "Manage parent links" },
  { key: "can_manage_fees", label: "Manage Fees", desc: "Create and update fee records" },
  { key: "can_manage_reports", label: "Manage Reports", desc: "Publish and manage report cards" },
  { key: "can_view_finance", label: "View Finance", desc: "See fee collection and revenue" },
  { key: "can_delete_records", label: "Delete Records", desc: "Permanently delete data" },
  { key: "can_manage_admins", label: "Manage Admins", desc: "Add and configure sub-admins" },
];

export { PERMISSIONS };

export default function PermissionToggle({ permissions, onChange, disabled }) {
  return (
    <div className="space-y-3">
      {PERMISSIONS.map(({ key, label, desc }) => (
        <div key={key} className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/30">
          <div>
            <p className="text-sm font-medium">{label}</p>
            <p className="text-xs text-muted-foreground">{desc}</p>
          </div>
          <Switch
            checked={!!permissions[key]}
            onCheckedChange={(val) => onChange(key, val)}
            disabled={disabled}
          />
        </div>
      ))}
    </div>
  );
}