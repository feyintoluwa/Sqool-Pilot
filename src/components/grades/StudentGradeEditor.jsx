import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lock, Unlock, Save, Send, AlertTriangle } from "@/lib/icons";
import StudentReportCardButton from "./StudentReportCardButton";
import { toast } from "sonner";

const DEFAULT_SCALE = [
  { grade: "A", min: 70, max: 100 },
  { grade: "B", min: 60, max: 69 },
  { grade: "C", min: 50, max: 59 },
  { grade: "D", min: 40, max: 49 },
  { grade: "F", min: 0, max: 39 },
];

// Correct one student's grades for a term. Published or locked grades have to be
// unlocked first, which unpublishes the report card until it is published again.
export default function StudentGradeEditor({ open, onClose, student, school, term, academicYearId, gradeScale, subscription, onChanged, onRepublish }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [confirmUnlock, setConfirmUnlock] = useState(false);

  const filter = useMemo(() => {
    const f = { school_id: school?.id, student_id: student?.id, term };
    if (academicYearId) f.academic_year_id = academicYearId;
    return f;
  }, [school?.id, student?.id, term, academicYearId]);

  const { data: grades = [], refetch, isLoading } = useQuery({
    queryKey: ["student-grade-entries", student?.id, term, academicYearId],
    queryFn: () => base44.entities.GradeEntry.filter(filter),
    enabled: open && !!student?.id && !!school?.id,
    staleTime: 0,
  });

  const signature = useMemo(
    () => grades.map((g) => `${g.id}:${g.total ?? ""}:${g.is_locked ? 1 : 0}:${g.report_published ? 1 : 0}`).join("|"),
    [grades]
  );

  useEffect(() => {
    setRows(grades.map((g) => ({
      id: g.id,
      subject: g.subject,
      ca1: g.ca1 ?? "",
      ca2: g.ca2 ?? "",
      exam: g.exam ?? "",
      teacher_comment: g.teacher_comment || "",
    })));
    // Reset the editor only when the saved grades themselves change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const isPublished = grades.some((g) => g.report_published);
  const isLocked = grades.some((g) => g.is_locked);
  const isEditable = grades.length > 0 && !isLocked && !isPublished;

  const dirty = useMemo(() => rows.some((r) => {
    const original = grades.find((g) => g.id === r.id);
    if (!original) return false;
    return String(original.ca1 ?? "") !== String(r.ca1)
      || String(original.ca2 ?? "") !== String(r.ca2)
      || String(original.exam ?? "") !== String(r.exam)
      || (original.teacher_comment || "") !== (r.teacher_comment || "");
  }), [rows, grades]);

  const updateField = (id, field, value) => {
    if (field !== "teacher_comment") {
      if (value === "") {
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: "" } : r)));
        return;
      }
      const num = parseFloat(value);
      if (isNaN(num) || num > (field === "exam" ? 60 : 20)) return;
    }
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  };

  const gradeFor = (total) => {
    const scale = gradeScale?.length ? gradeScale : DEFAULT_SCALE;
    return scale.find((s) => total >= s.min && total <= s.max)?.grade || "—";
  };

  const handleUnlock = async () => {
    setBusy(true);
    try {
      await base44.entities.GradeEntry.updateMany(filter, { $set: { is_locked: false, report_published: false } });
      await refetch();
      onChanged?.();
      setConfirmUnlock(false);
      toast.success("Grades unlocked. The report card stays unpublished until you publish it again.");
    } catch {
      toast.error("Could not unlock these grades. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    setBusy(true);
    try {
      const corrected = rows.map((r) => {
        const ca1 = parseFloat(r.ca1) || 0;
        const ca2 = parseFloat(r.ca2) || 0;
        const exam = parseFloat(r.exam) || 0;
        return { ...r, ca1, ca2, exam, total: Math.round((ca1 + ca2 + exam) * 10) / 10 };
      });

      await Promise.all(corrected.map((r) => base44.entities.GradeEntry.update(r.id, {
        ca1: r.ca1,
        ca2: r.ca2,
        exam: r.exam,
        total: r.total,
        grade: gradeFor(r.total),
        teacher_comment: r.teacher_comment || "",
      })));

      // A changed total shifts the class position in that subject
      if (student?.class_id) {
        for (const subject of [...new Set(corrected.map((r) => r.subject).filter(Boolean))]) {
          const q = { school_id: school.id, class_id: student.class_id, subject, term };
          if (academicYearId) q.academic_year_id = academicYearId;
          const classGrades = await base44.entities.GradeEntry.filter(q);
          if (classGrades.length === 0) continue;
          const sorted = [...classGrades].sort((a, b) => (b.total || 0) - (a.total || 0));
          await base44.entities.GradeEntry.bulkUpdate(sorted.map((g, i) => ({ id: g.id, position: i + 1 })));
        }
      }

      await refetch();
      onChanged?.();
      toast.success("Grades updated");
    } catch {
      toast.error("Could not save the corrections. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleRepublish = async () => {
    setBusy(true);
    try {
      await onRepublish?.();
      await refetch();
      onChanged?.();
    } catch {
      toast.error("Could not publish the report card. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = isPublished ? (
    <Badge className="bg-emerald-50 text-emerald-700">Published</Badge>
  ) : isLocked ? (
    <Badge className="bg-red-50 text-red-600"><Lock className="h-3 w-3 mr-1" />Locked</Badge>
  ) : (
    <Badge className="bg-amber-50 text-amber-700"><Unlock className="h-3 w-3 mr-1" />Unlocked</Badge>
  );

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Correct grades
            {grades.length > 0 && statusBadge}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium truncate">{student?.full_name}</p>
              <p className="text-xs text-muted-foreground">
                {String(term || "").replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())} · {grades.length} subject{grades.length === 1 ? "" : "s"}
              </p>
            </div>
            <StudentReportCardButton
              studentId={student?.id}
              classId={student?.class_id}
              schoolId={school?.id}
              term={term}
              academicYearId={academicYearId}
              subscription={subscription}
              label="Preview"
            />
          </div>

          {!isEditable && grades.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
              <div className="text-sm text-amber-900">
                <p className="font-medium">These grades are {isPublished ? "published" : "locked"}.</p>
                <p className="text-xs mt-0.5">Unlock them to make corrections. The report card stays hidden from parents until you publish it again.</p>
              </div>
            </div>
          )}

          {isLoading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Loading grades…</p>
          ) : grades.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No grades recorded for this student this term.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <div className="min-w-[560px]">
                <div className="grid grid-cols-[1fr_64px_64px_64px_56px_48px] gap-1.5 px-3 py-2 bg-muted/50 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>Subject</span>
                  <span className="text-center">CA1</span>
                  <span className="text-center">CA2</span>
                  <span className="text-center">Exam</span>
                  <span className="text-center">Total</span>
                  <span className="text-center">Gr.</span>
                </div>
                <div className="divide-y divide-border">
                  {rows.map((r) => {
                    const total = (parseFloat(r.ca1) || 0) + (parseFloat(r.ca2) || 0) + (parseFloat(r.exam) || 0);
                    const hasScore = r.ca1 !== "" || r.ca2 !== "" || r.exam !== "";
                    return (
                      <div key={r.id} className="grid grid-cols-[1fr_64px_64px_64px_56px_48px] gap-1.5 px-3 py-2 items-center">
                        <span className="text-sm font-medium truncate">{r.subject}</span>
                        {["ca1", "ca2", "exam"].map((field) => (
                          <Input
                            key={field}
                            type="number"
                            min={0}
                            max={field === "exam" ? 60 : 20}
                            value={r[field]}
                            onChange={(e) => updateField(r.id, field, e.target.value)}
                            placeholder="—"
                            disabled={!isEditable || busy}
                            className="h-8 px-1 text-center text-sm rounded-lg"
                          />
                        ))}
                        <span className="text-center text-sm font-bold font-mono">{hasScore ? Math.round(total * 10) / 10 : "—"}</span>
                        <span className="text-center text-xs font-bold">{hasScore ? gradeFor(total) : "—"}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2">
            <Button variant="ghost" onClick={onClose} disabled={busy} className="rounded-xl">Close</Button>
            <div className="flex flex-col sm:flex-row gap-2">
              {!isEditable ? (
                <Button onClick={() => setConfirmUnlock(true)} disabled={busy || grades.length === 0} className="rounded-xl">
                  <Unlock className="h-4 w-4 mr-2" />Unlock grades
                </Button>
              ) : (
                <>
                  <Button variant="outline" onClick={handleSave} disabled={busy || !dirty} className="rounded-xl">
                    <Save className="h-4 w-4 mr-2" />{busy ? "Saving…" : "Save changes"}
                  </Button>
                  <Button onClick={handleRepublish} disabled={busy || dirty} className="rounded-xl" title={dirty ? "Save your changes first" : "Publish the corrected report card"}>
                    <Send className="h-4 w-4 mr-2" />Republish
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        <AlertDialog open={confirmUnlock} onOpenChange={(v) => { if (!busy) setConfirmUnlock(v); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500" />Unlock grades for {student?.full_name}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                All {grades.length} subject grade{grades.length === 1 ? "" : "s"} become editable and the report card is unpublished, so parents cannot open it until you publish it again.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy} className="rounded-xl">Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={(e) => { e.preventDefault(); handleUnlock(); }} disabled={busy} className="rounded-xl">
                {busy ? "Unlocking…" : "Unlock grades"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}