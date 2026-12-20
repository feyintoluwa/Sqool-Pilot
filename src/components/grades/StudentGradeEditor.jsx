import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { bulkCreateGrades, bulkDeleteGrades, bulkUpdateGrades } from "@/lib/bulkWrites";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Lock, Unlock, Save, Send, AlertTriangle, Sparkles, Check } from "@/lib/icons";
import StudentReportCardButton from "./StudentReportCardButton";
import { DEFAULT_GRADING_KEY } from "@/lib/reportCardPdf";
import {
  resolveStudentEnrolledSubjects,
  normalizeSubjectKey,
} from "@/lib/subjectEnrollment";
import { generateAutomatedTeacherComments } from "@/lib/automatedTeacherComments";
import { canUseFeature } from "@/lib/subscriptionConfig";
import { toast } from "sonner";

function hasScoreInput(row) {
  if (!row) return false;
  return (
    (row.ca1 !== "" && row.ca1 !== null && row.ca1 !== undefined) ||
    (row.ca2 !== "" && row.ca2 !== null && row.ca2 !== undefined) ||
    (row.exam !== "" && row.exam !== null && row.exam !== undefined)
  );
}

export default function StudentGradeEditor({
  open,
  onClose,
  student,
  school,
  term,
  academicYearId,
  gradeScale,
  weights = { ca1: 20, ca2: 20, exam: 60 },
  subscription,
  onChanged,
  onRepublish,
}) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [confirmUnlock, setConfirmUnlock] = useState(false);
  const canAutoComments = canUseFeature(subscription, "automatedTeacherComments");

  const filter = useMemo(() => {
    const f = { school_id: school?.id, student_id: student?.id, term };
    if (academicYearId) f.academic_year_id = academicYearId;
    return f;
  }, [school?.id, student?.id, term, academicYearId]);

  const { data: grades = [], refetch, isLoading } = useQuery({
    queryKey: ["student-grade-entries", student?.id, term, academicYearId],
    queryFn: () =>
      base44.entities.GradeEntry.filter(filter).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: open && !!student?.id && !!school?.id,
    staleTime: 0,
  });

  const { data: commentData, refetch: refetchComment } = useQuery({
    queryKey: ["student-term-comment", student?.id, term, academicYearId],
    queryFn: () => {
      const q = { school_id: school.id, student_id: student.id, term };
      if (academicYearId) q.academic_year_id = academicYearId;
      return base44.entities.StudentTermComment.filter(q).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      );
    },
    enabled: open && !!student?.id && !!school?.id,
    staleTime: 0,
  });
  const commentRecord = commentData?.[0] || null;
  const [commentText, setCommentText] = useState("");
  useEffect(() => {
    setCommentText(commentRecord?.comment || "");
  }, [commentRecord?.id, commentRecord?.comment, student?.id]);
  const commentDirty = commentText.trim() !== (commentRecord?.comment || "").trim();

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      base44.entities.Class.filter({ school_id: school.id }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: open && !!school?.id,
  });

  const { data: classSubjects = [] } = useQuery({
    queryKey: ["class-subjects", school?.id, student?.class_id],
    queryFn: () =>
      base44.entities.Subject.filter({
        school_id: school.id,
        class_id: student.class_id,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(open && school?.id && student?.class_id),
  });

  const { data: studentEnrollments = [] } = useQuery({
    queryKey: [
      "student-subject-enrollments",
      school?.id,
      student?.id,
      student?.class_id,
      academicYearId || "default",
      term,
    ],
    queryFn: () =>
      base44.entities.StudentSubjectEnrollment.filter({
        school_id: school.id,
        student_id: student.id,
        class_id: student.class_id,
        academic_year_id: academicYearId || "default",
        term,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(open && school?.id && student?.id && student?.class_id),
  });

  const studentClass = useMemo(
    () => classes.find((c) => c.id === student?.class_id) || null,
    [classes, student?.class_id]
  );

  const resolvedEnrollment = useMemo(
    () =>
      resolveStudentEnrolledSubjects({
        student,
        cls: studentClass,
        classSubjects,
        enrollments: studentEnrollments,
        academicYearId: academicYearId || "default",
        term,
      }),
    [student, studentClass, classSubjects, studentEnrollments, academicYearId, term]
  );

  // Build rows STRICTLY from enrolled subjects (fallback to grades only if class has zero Subject catalog records)
  const enrolledGrades = useMemo(() => {
    if (resolvedEnrollment.subjects.length === 0 && classSubjects.length === 0) {
      return grades;
    }
    const allowedSet = new Set(resolvedEnrollment.subjects.map((s) => s.subject_key));
    return grades.filter((g) => allowedSet.has(normalizeSubjectKey(g.subject)));
  }, [grades, resolvedEnrollment.subjects, classSubjects.length]);

  const signature = useMemo(() => {
    const gradePart = enrolledGrades
      .map((g) => `${g.id}:${g.total ?? ""}:${g.is_locked ? 1 : 0}:${g.report_published ? 1 : 0}`)
      .join("|");
    const enrollPart = resolvedEnrollment.subjects.map((s) => s.subject_key).join(",");
    return `${enrollPart}::${gradePart}`;
  }, [enrolledGrades, resolvedEnrollment.subjects]);

  useEffect(() => {
    const gradeByKey = new Map();
    enrolledGrades.forEach((g) => {
      const k = normalizeSubjectKey(g.subject);
      if (k && !gradeByKey.has(k)) gradeByKey.set(k, g);
    });

    if (resolvedEnrollment.subjects.length > 0) {
      setRows(
        resolvedEnrollment.subjects.map((enr) => {
          const existing = gradeByKey.get(enr.subject_key) || null;
          return {
            id: existing?.id || null,
            subjectKey: enr.subject_key,
            subject: enr.subject_name,
            ca1: existing?.ca1 ?? "",
            ca2: existing?.ca2 ?? "",
            exam: existing?.exam ?? "",
          };
        })
      );
    } else {
      setRows(
        enrolledGrades.map((g) => ({
          id: g.id,
          subjectKey: normalizeSubjectKey(g.subject),
          subject: g.subject,
          ca1: g.ca1 ?? "",
          ca2: g.ca2 ?? "",
          exam: g.exam ?? "",
        }))
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const isPublished = enrolledGrades.some((g) => g.report_published);
  const isLocked = enrolledGrades.some((g) => g.is_locked);
  const isEditable = rows.length > 0 && !isLocked && !isPublished;

  const dirty = useMemo(
    () =>
      commentDirty ||
      rows.some((r) => {
        if (!r.id) {
          return hasScoreInput(r);
        }
        const original = enrolledGrades.find((g) => g.id === r.id);
        if (!original) return false;
        return (
          String(original.ca1 ?? "") !== String(r.ca1) ||
          String(original.ca2 ?? "") !== String(r.ca2) ||
          String(original.exam ?? "") !== String(r.exam)
        );
      }),
    [rows, enrolledGrades, commentDirty]
  );

  const updateField = (subjectKey, field, value) => {
    if (value === "") {
      setRows((prev) =>
        prev.map((r) => (r.subjectKey === subjectKey ? { ...r, [field]: "" } : r))
      );
      return;
    }
    const num = parseFloat(value);
    const maxVal =
      field === "exam"
        ? weights.exam ?? 60
        : field === "ca2"
          ? weights.ca2 ?? 20
          : weights.ca1 ?? 20;
    if (Number.isNaN(num) || num < 0 || num > maxVal) return;
    setRows((prev) =>
      prev.map((r) => (r.subjectKey === subjectKey ? { ...r, [field]: value } : r))
    );
  };

  const gradeFor = (total) => {
    const scale = gradeScale?.length ? gradeScale : DEFAULT_GRADING_KEY;
    const rounded = Math.round(Number(total) || 0);
    return scale.find((s) => rounded >= Number(s.min) && rounded <= Number(s.max))?.grade || "—";
  };

  const handleUnlock = async () => {
    setBusy(true);
    try {
      await base44.entities.GradeEntry.updateMany(filter, {
        $set: { is_locked: false, report_published: false },
      });
      await refetch();
      onChanged?.();
      setConfirmUnlock(false);
      toast.success(
        "Grades unlocked. The report card stays unpublished until you publish it again."
      );
    } catch {
      toast.error("Could not unlock these grades. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    setBusy(true);
    try {
      const touchedSubjects = new Set();

      // One overall teacher comment for the whole student report card
      if (commentDirty) {
        const text = commentText.trim();
        if (commentRecord) {
          if (!text) await base44.entities.StudentTermComment.delete(commentRecord.id);
          else await base44.entities.StudentTermComment.update(commentRecord.id, { comment: text });
        } else if (text) {
          await base44.entities.StudentTermComment.create({
            student_id: student.id,
            class_id: student.class_id,
            school_id: school.id,
            term,
            academic_year_id: academicYearId || undefined,
            comment: text,
          });
        }
        await refetchComment();
      }

      const updates = [];
      const creates = [];
      const deletes = [];

      for (const r of rows) {
        const scored = hasScoreInput(r);
        if (!scored) {
          // If an existing row was cleared out completely, remove it so it returns to Incomplete (never 0/F!)
          if (r.id) {
            deletes.push(r.id);
            touchedSubjects.add(r.subject);
          }
          continue;
        }

        const ca1 = r.ca1 === "" ? 0 : parseFloat(r.ca1) || 0;
        const ca2 = r.ca2 === "" ? 0 : parseFloat(r.ca2) || 0;
        const exam = r.exam === "" ? 0 : parseFloat(r.exam) || 0;
        const total = Math.round((ca1 + ca2 + exam) * 10) / 10;

        if (r.id) {
          updates.push({ id: r.id, ca1, ca2, exam, total, grade: gradeFor(total) });
        } else {
          creates.push({
            student_id: student.id,
            class_id: student.class_id,
            school_id: school.id,
            subject: r.subject,
            term,
            academic_year_id: academicYearId || undefined,
            ca1,
            ca2,
            exam,
            total,
            grade: gradeFor(total),
            is_locked: false,
            report_published: false,
          });
        }
        touchedSubjects.add(r.subject);
      }

      if (deletes.length > 0) await bulkDeleteGrades(deletes);
      if (updates.length > 0) await bulkUpdateGrades(updates);
      if (creates.length > 0) await bulkCreateGrades(creates);

      if (student?.class_id && touchedSubjects.size > 0) {
        const q = {
          school_id: school.id,
          class_id: student.class_id,
          subject: { $in: [...touchedSubjects] },
          term,
        };
        if (academicYearId) q.academic_year_id = academicYearId;
        const classGradesRaw = await base44.entities.GradeEntry.filter(q);
        const classGrades = Array.isArray(classGradesRaw)
          ? classGradesRaw
          : classGradesRaw?.items || [];

        const bySubject = new Map();
        for (const rec of classGrades) {
          if (!bySubject.has(rec.subject)) bySubject.set(rec.subject, []);
          bySubject.get(rec.subject).push(rec);
        }

        const positionUpdates = [];
        for (const subjectGrades of bySubject.values()) {
          const sorted = [...subjectGrades].sort((a, b) => (b.total || 0) - (a.total || 0));
          sorted.forEach((g, i) => {
            if (g.position !== i + 1) positionUpdates.push({ id: g.id, position: i + 1 });
          });
        }
        if (positionUpdates.length > 0) await bulkUpdateGrades(positionUpdates);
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
    const missingRows = rows.filter((r) => !hasScoreInput(r));
    if (missingRows.length > 0) {
      toast.error(
        `Cannot publish incomplete results. Missing scores for: ${missingRows
          .map((r) => r.subject)
          .join(", ")}`
      );
      return;
    }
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

  const incompleteRowsCount = rows.filter((r) => !hasScoreInput(r)).length;

  const automatedComments = useMemo(() => {
    const scored = rows
      .filter(hasScoreInput)
      .map((r) => {
        const ca1 = parseFloat(r.ca1) || 0;
        const ca2 = parseFloat(r.ca2) || 0;
        const exam = parseFloat(r.exam) || 0;
        const total = Math.round((ca1 + ca2 + exam) * 10) / 10;
        return {
          subject: r.subject,
          ca1,
          ca2,
          exam,
          total,
          grade: gradeFor(total),
        };
      });
    return generateAutomatedTeacherComments({
      studentName: student?.full_name || "",
      subjectScores: scored,
      weights,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, student?.full_name, weights, gradeScale]);

  const statusBadge = isPublished ? (
    <Badge className="bg-emerald-50 text-emerald-700 rounded-none">Published</Badge>
  ) : isLocked ? (
    <Badge className="bg-red-50 text-red-600 rounded-none">
      <Lock className="h-3 w-3 mr-1" />
      Locked
    </Badge>
  ) : (
    <Badge className="bg-amber-50 text-amber-700 rounded-none">
      <Unlock className="h-3 w-3 mr-1" />
      Unlocked
    </Badge>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="sm:max-w-2xl rounded-none">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Enrolled Subject Grades
            {enrolledGrades.length > 0 && statusBadge}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium truncate">{student?.full_name}</p>
              <p className="text-xs text-muted-foreground">
                {String(term || "")
                  .replace("_", " ")
                  .replace(/\b\w/g, (c) => c.toUpperCase())}{" "}
                · {rows.length} enrolled subject{rows.length === 1 ? "" : "s"}
                {incompleteRowsCount > 0 ? ` · ${incompleteRowsCount} incomplete` : ""}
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

          {!isEditable && enrolledGrades.length > 0 && (
            <div className="flex items-start gap-2 border border-amber-200 bg-amber-50 p-3">
              <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
              <div className="text-sm text-amber-900">
                <p className="font-medium">
                  These grades are {isPublished ? "published" : "locked"}.
                </p>
                <p className="text-xs mt-0.5">
                  Unlock them to enter missing scores or make corrections.
                </p>
              </div>
            </div>
          )}

          {isLoading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Loading grades…</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No enrolled subjects or grades found for this student this term.
            </p>
          ) : (
            <div className="overflow-x-auto border border-border">
              <div className="min-w-[560px]">
                <div className="grid grid-cols-[1fr_64px_64px_64px_56px_64px] gap-1.5 px-3 py-2 bg-muted/50 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>Enrolled Subject</span>
                  <span className="text-center">CA1</span>
                  <span className="text-center">CA2</span>
                  <span className="text-center">Exam</span>
                  <span className="text-center">Total</span>
                  <span className="text-center">Status</span>
                </div>
                <div className="divide-y divide-border">
                  {rows.map((r) => {
                    const total =
                      (parseFloat(r.ca1) || 0) +
                      (parseFloat(r.ca2) || 0) +
                      (parseFloat(r.exam) || 0);
                    const hasScore = hasScoreInput(r);
                    return (
                      <div
                        key={r.subjectKey}
                        className="grid grid-cols-[1fr_64px_64px_64px_56px_64px] gap-1.5 px-3 py-2 items-center"
                      >
                        <span className="text-sm font-medium truncate">{r.subject}</span>
                        {["ca1", "ca2", "exam"].map((field) => (
                          <Input
                            key={field}
                            type="number"
                            min={0}
                            max={
                              field === "exam"
                                ? weights.exam ?? 60
                                : field === "ca2"
                                  ? weights.ca2 ?? 20
                                  : weights.ca1 ?? 20
                            }
                            value={r[field]}
                            onChange={(e) => updateField(r.subjectKey, field, e.target.value)}
                            placeholder="—"
                            disabled={!isEditable || busy}
                            className="h-8 px-1 text-center text-sm rounded-none"
                          />
                        ))}
                        <span className="text-center text-sm font-bold font-mono">
                          {hasScore ? Math.round(total * 10) / 10 : "—"}
                        </span>
                        <span className="text-center text-xs font-bold">
                          {hasScore ? (
                            gradeFor(total)
                          ) : (
                            <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5">
                              Incomp.
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {rows.length > 0 && !isLoading && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Teacher&apos;s comment (Use automated or overwrite)
                </label>
              </div>
              {!canAutoComments && isEditable ? (
                <div className="p-2.5 border border-border bg-muted/30 flex items-center gap-2 text-[11px] text-muted-foreground">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>
                    Automated comment suggestions require the <strong>Pro</strong> or <strong>Max</strong> plan. Enter a custom comment below.
                  </span>
                </div>
              ) : automatedComments.length > 0 && isEditable && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {automatedComments.map((opt, idx) => {
                    const selected = commentText.trim() === opt.text.trim();
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={busy}
                        onClick={() => setCommentText(opt.text)}
                        className={`text-left p-2 border text-xs transition-colors ${
                          selected
                            ? "border-primary bg-primary/5"
                            : "border-border bg-card hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <span className="text-[10px] font-bold uppercase text-primary">
                            Option {idx + 1} · {opt.label}
                          </span>
                          {selected && <Check className="h-3 w-3 text-primary" />}
                        </div>
                        <p className="text-[11px] leading-snug text-foreground line-clamp-2">
                          {opt.text}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
              <Textarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Select an automated comment above or write a custom comment for this student's report card..."
                rows={2}
                maxLength={1000}
                disabled={!isEditable || busy}
                className="rounded-none resize-none text-sm"
              />
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2">
            <Button variant="ghost" onClick={onClose} disabled={busy} className="rounded-none">
              Close
            </Button>
            <div className="flex flex-col sm:flex-row gap-2">
              {!isEditable && enrolledGrades.length > 0 ? (
                <Button
                  onClick={() => setConfirmUnlock(true)}
                  disabled={busy}
                  className="rounded-none"
                >
                  <Unlock className="h-4 w-4 mr-2" />
                  Unlock grades
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    onClick={handleSave}
                    disabled={busy || !dirty}
                    className="rounded-none"
                  >
                    <Save className="h-4 w-4 mr-2" />
                    {busy ? "Saving…" : "Save changes"}
                  </Button>
                  <Button
                    onClick={handleRepublish}
                    disabled={busy || dirty || incompleteRowsCount > 0}
                    className="rounded-none"
                    title={
                      dirty
                        ? "Save your changes first"
                        : incompleteRowsCount > 0
                          ? "Enter all enrolled subject scores before publishing"
                          : "Publish the report card"
                    }
                  >
                    <Send className="h-4 w-4 mr-2" />
                    Republish
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        <AlertDialog
          open={confirmUnlock}
          onOpenChange={(v) => {
            if (!busy) setConfirmUnlock(v);
          }}
        >
          <AlertDialogContent className="rounded-none">
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                Unlock grades for {student?.full_name}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Enrolled subject grades become editable and the report card is unpublished until you
                publish it again.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy} className="rounded-none">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  handleUnlock();
                }}
                disabled={busy}
                className="rounded-none"
              >
                {busy ? "Unlocking…" : "Unlock grades"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}