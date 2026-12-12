import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { base44 } from "@/api/base44Client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { normalizeStudentStatus } from "@/lib/studentAttendanceAnalytics";

const STATUS_OPTIONS = [
  { value: "present", label: "Present", activeCls: "bg-[#15803D] text-white border-[#15803D]" },
  { value: "absent", label: "Absent", activeCls: "bg-[#BA1A1A] text-white border-[#BA1A1A]" },
  { value: "excused", label: "Excused", activeCls: "bg-[#0A52D4] text-white border-[#0A52D4]" },
];

const STATUS_LABEL = {
  present: "Present",
  absent: "Absent",
  excused: "Excused",
  unmarked: "Unmarked",
};

export default function AttendanceCorrectionModal({
  open,
  onOpenChange,
  schoolId,
  student,
  className,
  date,
  existingRecord,
  activeTerm,
  actor,
}) {
  const qc = useQueryClient();
  const initialStatus = normalizeStudentStatus(existingRecord?.status);
  const [newStatus, setNewStatus] = useState(
    initialStatus === "unmarked" ? "present" : initialStatus
  );
  const [reason, setReason] = useState(existingRecord?.description || "");
  const [confirmStep, setConfirmStep] = useState(false);

  useEffect(() => {
    if (open) {
      const st = normalizeStudentStatus(existingRecord?.status);
      setNewStatus(st === "unmarked" ? "present" : st);
      setReason(existingRecord?.description || "");
      setConfirmStep(false);
    }
  }, [open, existingRecord, date, student?.id]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!schoolId || !student?.id || !date) {
        throw new Error("Missing required attendance information");
      }

      const me = actor || (await base44.auth.me());
      const actorEmail = me?.email || "";
      const actorName = me?.full_name || me?.name || actorEmail || "Administrator";
      const actorId = me?.id || actorEmail || "admin";

      const trimmedReason = reason.trim();
      const previousStatus = normalizeStudentStatus(existingRecord?.status);
      let recordId = existingRecord?.id || null;

      // Update existing record in place (never create duplicates) or create if unmarked
      if (recordId) {
        await base44.entities.Attendance.update(recordId, {
          status: newStatus,
          description: trimmedReason,
          marked_by: actorEmail || existingRecord?.marked_by || "",
        });
      } else {
        // Double-check DB before create to guarantee zero duplicate rows for (student_id, date)
        const check = await base44.entities.Attendance.filter({
          school_id: schoolId,
          student_id: student.id,
          date,
        });
        const existingArr = Array.isArray(check) ? check : check?.items || [];
        if (existingArr[0]?.id) {
          recordId = existingArr[0].id;
          await base44.entities.Attendance.update(recordId, {
            status: newStatus,
            description: trimmedReason,
            marked_by: actorEmail || existingArr[0].marked_by || "",
          });
        } else {
          const created = await base44.entities.Attendance.create({
            student_id: student.id,
            class_id: student.class_id || "",
            school_id: schoolId,
            date,
            status: newStatus,
            marked_by: actorEmail,
            term: activeTerm || "term_1",
            is_backdated: date !== format(new Date(), "yyyy-MM-dd"),
            description: trimmedReason,
          });
          recordId = created?.id || `${student.id}:${date}`;
        }
      }

      // Write audit trail entry
      await base44.entities.AuditLog.create({
        school_id: schoolId,
        actor_id: String(actorId),
        actor_name: actorName,
        actor_email: actorEmail,
        action: "ATTENDANCE_CORRECTION",
        target_type: "Attendance",
        target_id: String(recordId || student.id),
        target_name: student.full_name,
        details: JSON.stringify({
          student_id: student.id,
          admission_number: student.admission_number || "",
          class_name: className || "",
          date,
          previous_status: previousStatus,
          new_status: newStatus,
          reason: trimmedReason,
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-all", schoolId] });
      qc.invalidateQueries({ queryKey: ["attendance-audit-log", schoolId] });
      qc.invalidateQueries({ queryKey: ["attendance-range"] });
      toast.success("Attendance record updated and logged");
      onOpenChange(false);
    },
    onError: (err) => {
      toast.error(err?.message || "Could not update attendance record");
    },
  });

  if (!student) return null;

  let formattedDate = date || "";
  try {
    formattedDate = date ? format(parseISO(date), "EEEE, MMMM d, yyyy") : "";
  } catch {
    // keep raw
  }

  const previousStatus = normalizeStudentStatus(existingRecord?.status);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-none">
        <DialogHeader>
          <DialogTitle>
            {confirmStep ? "Confirm Attendance Correction" : "Manage Student Attendance"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Student summary */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] p-3 text-sm space-y-0.5">
            <p className="font-semibold text-[#191B23] dark:text-[#E1E2ED]">{student.full_name}</p>
            <p className="text-xs text-[#434654] dark:text-[#C3C6D7]">
              {student.admission_number ? `${student.admission_number} · ` : ""}
              {className || "Unassigned"} · {formattedDate}
            </p>
          </div>

          {!confirmStep ? (
            <>
              <div>
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  Attendance Status
                </Label>
                <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] mt-1.5">
                  {STATUS_OPTIONS.map((opt) => {
                    const selected = newStatus === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setNewStatus(opt.value)}
                        className={`py-2.5 text-xs font-semibold rounded-none transition-colors ${
                          selected
                            ? opt.activeCls
                            : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] hover:bg-[#F3F3FE]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  Reason / Administrative Note{" "}
                  {newStatus === "excused" ? "(Required for excused)" : "(Recommended)"}
                </Label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Medical note provided by parent, correction of marking error..."
                  rows={3}
                  className="mt-1.5 rounded-none resize-none"
                />
              </div>
            </>
          ) : (
            <div className="border border-[#C3C6D7] dark:border-[#434654] p-3.5 space-y-2 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#434654] dark:text-[#C3C6D7]">
                Review Change Before Saving
              </p>
              <div className="flex items-center justify-between py-1 border-b border-border">
                <span className="text-muted-foreground">Status change</span>
                <span className="font-semibold">
                  {STATUS_LABEL[previousStatus]} → {STATUS_LABEL[newStatus]}
                </span>
              </div>
              <div className="flex items-start justify-between gap-3 py-1">
                <span className="text-muted-foreground shrink-0">Reason / Note</span>
                <span className="text-right text-foreground">
                  {reason.trim() || "No note provided"}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground pt-1">
                This manual correction will be permanently recorded in the school&apos;s attendance audit trail with your name and timestamp.
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          {!confirmStep ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-none">
                Cancel
              </Button>
              <Button
                onClick={() => setConfirmStep(true)}
                disabled={newStatus === "excused" && !reason.trim()}
                className="rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
              >
                Continue to Confirm
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => setConfirmStep(false)}
                disabled={saveMutation.isPending}
                className="rounded-none"
              >
                Back
              </Button>
              <Button
                onClick={() => saveMutation.mutate()}
                loading={saveMutation.isPending}
                className="rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
              >
                {saveMutation.isPending ? "Saving..." : "Confirm & Save Correction"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
