import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";

export const DEFAULT_ONBOARDING_CHECKLIST = [
  "Signed contract",
  "Valid ID",
  "Guarantor form",
  "Passport photograph",
  "Academic certificates",
  "TRCN registration",
  "NYSC certificate (if applicable)",
  "Referee details",
];

export default function OnboardingChecklistSettingsCard({ school }) {
  const qc = useQueryClient();
  const [items, setItems] = useState(DEFAULT_ONBOARDING_CHECKLIST);
  const [newItem, setNewItem] = useState("");
  const [saving, setSaving] = useState(false);
  const [retentionMonths, setRetentionMonths] = useState(12);
  const [savingRetention, setSavingRetention] = useState(false);
  const [runningCleanup, setRunningCleanup] = useState(false);

  useEffect(() => {
    if (
      Array.isArray(school?.onboarding_checklist_template) &&
      school.onboarding_checklist_template.length > 0
    ) {
      setItems(school.onboarding_checklist_template);
    } else {
      setItems(DEFAULT_ONBOARDING_CHECKLIST);
    }
    setRetentionMonths(Number(school?.recruitment_retention_months) || 12);
  }, [school?.id, school?.onboarding_checklist_template, school?.recruitment_retention_months]);

  if (!school) return null;

  const handleAdd = (e) => {
    e.preventDefault();
    const cleaned = newItem.trim();
    if (!cleaned) return;
    if (items.some((i) => i.toLowerCase() === cleaned.toLowerCase())) {
      toast.info("That item is already in the checklist.");
      return;
    }
    setItems((prev) => [...prev, cleaned]);
    setNewItem("");
  };

  const handleRemove = (index) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async () => {
    const cleaned = items.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      toast.error("Please keep at least one checklist item.");
      return;
    }
    setSaving(true);
    try {
      await base44.entities.School.update(school.id, {
        onboarding_checklist_template: cleaned,
      });
      toast.success("Default onboarding checklist saved");
      qc.invalidateQueries({ queryKey: ["school"] });
    } catch {
      toast.error("Could not save onboarding checklist.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRetention = async () => {
    const months = Math.min(Math.max(Number(retentionMonths) || 12, 1), 60);
    setSavingRetention(true);
    try {
      await base44.entities.School.update(school.id, {
        recruitment_retention_months: months,
      });
      setRetentionMonths(months);
      toast.success(`Recruitment data retention set to ${months} months`);
      qc.invalidateQueries({ queryKey: ["school"] });
    } catch {
      toast.error("Could not save retention setting.");
    } finally {
      setSavingRetention(false);
    }
  };

  const handleRunCleanup = async () => {
    setRunningCleanup(true);
    try {
      const res = await base44.functions.invoke("enforceRecruitmentRetention", {
        schoolId: school.id,
      });
      const count = res?.data?.anonymized_count || 0;
      toast.success(
        count > 0
          ? `Anonymized ${count} expired rejected ${count === 1 ? "application" : "applications"}.`
          : "No rejected applications past the retention period."
      );
      qc.invalidateQueries({ queryKey: ["hr-applications", school.id] });
    } catch {
      toast.error("Could not run retention cleanup.");
    } finally {
      setRunningCleanup(false);
    }
  };

  return (
    <div className="space-y-5">
    <Card id="onboarding-checklist" className="border shadow-sm p-6 rounded-none space-y-4">
      <div>
        <h3 className="font-semibold text-foreground">Default Staff Onboarding Checklist</h3>
        <p className="text-sm text-muted-foreground mt-0.5">
          Automatically assigned to every newly hired teacher from School HR.
        </p>
      </div>

      <ul className="divide-y divide-border border border-border">
        {items.map((item, idx) => (
          <li key={`${item}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2 text-sm">
            <input
              type="text"
              value={item}
              onChange={(e) =>
                setItems((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
              }
              className="flex-1 bg-transparent text-foreground focus:outline-none focus:underline"
            />
            <button
              type="button"
              onClick={() => handleRemove(idx)}
              className="text-xs font-semibold text-destructive hover:underline shrink-0"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          placeholder="Add custom checklist item..."
          className="h-9 flex-1 border border-border bg-background px-3 text-sm rounded-none"
        />
        <button
          type="submit"
          className="px-3.5 py-1.5 border border-border bg-muted text-xs font-semibold uppercase tracking-wider hover:border-primary hover:text-primary rounded-none"
        >
          Add
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
        <button
          type="button"
          onClick={() => setItems(DEFAULT_ONBOARDING_CHECKLIST)}
          className="text-xs text-muted-foreground hover:text-foreground underline"
        >
          Reset to defaults
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-4 py-2 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#0842B0] disabled:opacity-60 rounded-none"
        >
          {saving ? "Saving..." : "Save Checklist"}
        </button>
      </div>
    </Card>

    <Card id="recruitment-retention" className="border shadow-sm p-6 rounded-none space-y-4">
      <div>
        <h3 className="font-semibold text-foreground">Recruitment Data Retention</h3>
        <p className="text-sm text-muted-foreground mt-0.5">
          Automatically anonymize rejected applicants&apos; personal data and documents after this period (NDPR compliance).
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="retention-months" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Retain rejected applications for
        </label>
        <input
          id="retention-months"
          type="number"
          min="1"
          max="60"
          value={retentionMonths}
          onChange={(e) => setRetentionMonths(e.target.value)}
          className="h-9 w-24 border border-border bg-background px-3 text-sm font-semibold rounded-none"
        />
        <span className="text-sm text-muted-foreground">months (default: 12)</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
        <button
          type="button"
          disabled={runningCleanup}
          onClick={handleRunCleanup}
          className="px-3.5 py-2 border border-border bg-background text-xs font-semibold uppercase tracking-wider hover:border-primary hover:text-primary disabled:opacity-60 rounded-none"
        >
          {runningCleanup ? "Running..." : "Run Retention Cleanup Now"}
        </button>
        <button
          type="button"
          disabled={savingRetention}
          onClick={handleSaveRetention}
          className="px-4 py-2 bg-[#0A52D4] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#0842B0] disabled:opacity-60 rounded-none"
        >
          {savingRetention ? "Saving..." : "Save Retention Policy"}
        </button>
      </div>
    </Card>
    </div>
  );
}
