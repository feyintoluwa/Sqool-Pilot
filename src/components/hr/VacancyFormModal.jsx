import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import Icon from "@/components/ui/icon";

const CONTRACT_TYPES = [
  { value: "full-time", label: "Full-Time" },
  { value: "part-time", label: "Part-Time" },
  { value: "visiting", label: "Visiting" },
  { value: "NYSC", label: "NYSC" },
  { value: "teaching-practice", label: "Teaching Practice" },
];

const CLASS_LEVEL_SUGGESTIONS = [
  "Nursery",
  "Primary",
  "Junior Secondary (JSS)",
  "Senior Secondary (SS)",
  "All Secondary",
  "All Levels",
];

const PRESET_DOCUMENTS = [
  "CV / Resume",
  "Degree / NCE Certificate",
  "TRCN Certificate",
  "NYSC Discharge / Exemption",
  "Valid Government ID",
  "Reference Letters",
  "Birth Certificate",
];

function buildInitialState(vacancy, defaultLocation) {
  if (vacancy) {
    return {
      title: vacancy.title || "",
      subject: vacancy.subject || "",
      class_level: vacancy.class_level || "",
      contract_type: vacancy.contract_type || "full-time",
      location: vacancy.location || defaultLocation || "",
      description: vacancy.description || "",
      requirements: vacancy.requirements || "",
      required_documents: Array.isArray(vacancy.required_documents)
        ? [...vacancy.required_documents]
        : [],
      screening_questions: Array.isArray(vacancy.screening_questions)
        ? [...vacancy.screening_questions]
        : [],
      deadline: vacancy.deadline ? String(vacancy.deadline).slice(0, 10) : "",
      show_on_careers_page: vacancy.show_on_careers_page !== false,
      show_on_job_board: !!vacancy.show_on_job_board,
    };
  }
  return {
    title: "",
    subject: "",
    class_level: "",
    contract_type: "full-time",
    location: defaultLocation || "",
    description: "",
    requirements: "",
    required_documents: ["CV / Resume", "Degree / NCE Certificate"],
    screening_questions: [],
    deadline: "",
    show_on_careers_page: true,
    show_on_job_board: false,
  };
}

export default function VacancyFormModal({
  open,
  onOpenChange,
  vacancy,
  defaultLocation = "",
  saving = false,
  onSubmit,
}) {
  const [form, setForm] = useState(() => buildInitialState(vacancy, defaultLocation));
  const [customDoc, setCustomDoc] = useState("");
  const [newQuestion, setNewQuestion] = useState("");

  useEffect(() => {
    if (open) {
      setForm(buildInitialState(vacancy, defaultLocation));
      setCustomDoc("");
      setNewQuestion("");
    }
  }, [open, vacancy, defaultLocation]);

  const toggleDocument = (docName) => {
    setForm((prev) => {
      const exists = prev.required_documents.includes(docName);
      return {
        ...prev,
        required_documents: exists
          ? prev.required_documents.filter((d) => d !== docName)
          : [...prev.required_documents, docName],
      };
    });
  };

  const addCustomDocument = () => {
    const clean = customDoc.trim();
    if (!clean) return;
    setForm((prev) => {
      if (prev.required_documents.some((d) => d.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      return {
        ...prev,
        required_documents: [...prev.required_documents, clean],
      };
    });
    setCustomDoc("");
  };

  const addScreeningQuestion = () => {
    const clean = newQuestion.trim();
    if (!clean) return;
    setForm((prev) => ({
      ...prev,
      screening_questions: [...prev.screening_questions, clean],
    }));
    setNewQuestion("");
  };

  const updateScreeningQuestion = (idx, value) => {
    setForm((prev) => {
      const next = [...prev.screening_questions];
      next[idx] = value;
      return { ...prev, screening_questions: next };
    });
  };

  const removeScreeningQuestion = (idx) => {
    setForm((prev) => ({
      ...prev,
      screening_questions: prev.screening_questions.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = (targetStatus) => {
    if (!form.title.trim()) return;
    const cleanedQuestions = form.screening_questions.map((q) => q.trim()).filter(Boolean);
    const cleanedDocs = form.required_documents.map((d) => d.trim()).filter(Boolean);
    onSubmit({
      ...form,
      title: form.title.trim(),
      subject: form.subject.trim(),
      class_level: form.class_level.trim(),
      location: form.location.trim(),
      description: form.description.trim(),
      requirements: form.requirements.trim(),
      required_documents: cleanedDocs,
      screening_questions: cleanedQuestions,
      status: targetStatus || vacancy?.status || "draft",
    });
  };

  const isEditing = !!vacancy;
  const customDocsAdded = form.required_documents.filter((d) => !PRESET_DOCUMENTS.includes(d));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-none p-0">
        <div className="bg-[#0A52D4] text-white px-5 py-4">
          <DialogHeader>
            <p className="text-[11px] uppercase tracking-[0.6px] font-semibold text-white/80">
              SCHOOL HR · RECRUITMENT
            </p>
            <DialogTitle className="text-[20px] font-bold text-white">
              {isEditing ? "Edit Vacancy" : "Create Vacancy"}
            </DialogTitle>
          </DialogHeader>
        </div>

        <div className="p-5 space-y-4">
          {/* Row 1: Title + Contract Type */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Vacancy Title *
              </Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Senior Secondary Mathematics Teacher"
                className="mt-1.5 h-10 rounded-none"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Contract Type
              </Label>
              <Select
                value={form.contract_type}
                onValueChange={(v) => setForm({ ...form, contract_type: v })}
              >
                <SelectTrigger className="mt-1.5 h-10 rounded-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  {CONTRACT_TYPES.map((ct) => (
                    <SelectItem key={ct.value} value={ct.value}>
                      {ct.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 2: Subject + Class Level */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Subject / Role Area
              </Label>
              <Input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="e.g. Mathematics, Physics, Class Teacher"
                className="mt-1.5 h-10 rounded-none"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Class Level
              </Label>
              <Input
                list="hr-class-level-options"
                value={form.class_level}
                onChange={(e) => setForm({ ...form, class_level: e.target.value })}
                placeholder="e.g. Senior Secondary (SS)"
                className="mt-1.5 h-10 rounded-none"
              />
              <datalist id="hr-class-level-options">
                {CLASS_LEVEL_SUGGESTIONS.map((lvl) => (
                  <option key={lvl} value={lvl} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Row 3: Location + Deadline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Location
              </Label>
              <Input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Ikeja, Lagos"
                className="mt-1.5 h-10 rounded-none"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Application Deadline
              </Label>
              <Input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="mt-1.5 h-10 rounded-none"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Vacancy auto-closes once this date passes.
              </p>
            </div>
          </div>

          {/* Description */}
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Job Description
            </Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Outline key responsibilities, teaching load, and expectations..."
              rows={3}
              className="mt-1.5 rounded-none resize-none"
            />
          </div>

          {/* Requirements */}
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Requirements &amp; Qualifications
            </Label>
            <Textarea
              value={form.requirements}
              onChange={(e) => setForm({ ...form, requirements: e.target.value })}
              placeholder="e.g. B.Sc(Ed) / B.Ed / NCE, TRCN registration, minimum 2 years experience..."
              rows={3}
              className="mt-1.5 rounded-none resize-none"
            />
          </div>

          {/* Required Documents */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] p-3.5 space-y-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Required Documents ({form.required_documents.length})
              </Label>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Pick from standard school documents or add custom ones.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_DOCUMENTS.map((doc) => {
                const selected = form.required_documents.includes(doc);
                return (
                  <button
                    key={doc}
                    type="button"
                    onClick={() => toggleDocument(doc)}
                    className={`px-2.5 py-1.5 text-[12px] font-semibold border rounded-none transition-colors ${
                      selected
                        ? "bg-[#0A52D4] text-white border-[#0A52D4]"
                        : "bg-white dark:bg-[#191B23] text-[#434654] dark:text-[#C3C6D7] border-[#C3C6D7] dark:border-[#434654] hover:bg-[#F3F3FE]"
                    }`}
                  >
                    {selected ? "✓ " : "+ "}
                    {doc}
                  </button>
                );
              })}
              {customDocsAdded.map((doc) => (
                <button
                  key={doc}
                  type="button"
                  onClick={() => toggleDocument(doc)}
                  className="px-2.5 py-1.5 text-[12px] font-semibold border bg-[#DBE1FF] text-[#1B2E5F] border-[#0A52D4] rounded-none"
                  title="Click to remove"
                >
                  ✓ {doc} ×
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <Input
                value={customDoc}
                onChange={(e) => setCustomDoc(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomDocument();
                  }
                }}
                placeholder="Add custom document (e.g. Teaching Portfolio)..."
                className="h-9 rounded-none text-sm"
              />
              <Button
                type="button"
                variant="outline"
                onClick={addCustomDocument}
                className="h-9 rounded-none shrink-0"
              >
                Add
              </Button>
            </div>
          </div>

          {/* Screening Questions */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] p-3.5 space-y-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Screening Questions ({form.screening_questions.length})
              </Label>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Add short questions applicants must answer when applying.
              </p>
            </div>

            {form.screening_questions.length > 0 && (
              <div className="space-y-2">
                {form.screening_questions.map((q, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-semibold text-muted-foreground w-6 shrink-0">
                      Q{idx + 1}
                    </span>
                    <Input
                      value={q}
                      onChange={(e) => updateScreeningQuestion(idx, e.target.value)}
                      className="h-9 rounded-none text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => removeScreeningQuestion(idx)}
                      aria-label={`Remove question ${idx + 1}`}
                      className="w-9 h-9 border border-[#C3C6D7] dark:border-[#434654] inline-flex items-center justify-center text-[#BA1A1A] hover:bg-[#FFDAD6]/40 shrink-0 rounded-none"
                    >
                      <Icon name="close" style={{ fontSize: "16px" }} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <Input
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addScreeningQuestion();
                  }
                }}
                placeholder="e.g. Do you have WAEC/NECO exam preparation experience?"
                className="h-9 rounded-none text-sm"
              />
              <Button
                type="button"
                variant="outline"
                onClick={addScreeningQuestion}
                className="h-9 rounded-none shrink-0"
              >
                Add Question
              </Button>
            </div>
          </div>

          {/* Two Visibility Toggles */}
          <div className="border border-[#C3C6D7] dark:border-[#434654] divide-y divide-[#C3C6D7] dark:divide-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <Label className="text-sm font-semibold">
                  Show on my school&apos;s careers page
                </Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Published vacancies appear on your school&apos;s public careers URL.
                </p>
              </div>
              <Switch
                checked={form.show_on_careers_page}
                onCheckedChange={(v) => setForm({ ...form, show_on_careers_page: v })}
              />
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <Label className="text-sm font-semibold">
                  Also list on the Sqool Pilot job board
                </Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Reach teachers browsing open school vacancies across Sqool Pilot.
                </p>
              </div>
              <Switch
                checked={form.show_on_job_board}
                onCheckedChange={(v) => setForm({ ...form, show_on_job_board: v })}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="px-5 py-4 border-t border-[#C3C6D7] dark:border-[#434654] gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="rounded-none"
          >
            Cancel
          </Button>
          {!isEditing || vacancy?.status === "draft" ? (
            <>
              <Button
                variant="outline"
                onClick={() => handleSave("draft")}
                disabled={!form.title.trim() || saving}
                className="rounded-none"
              >
                Save as Draft
              </Button>
              <Button
                onClick={() => handleSave("published")}
                loading={saving}
                disabled={!form.title.trim() || saving}
                className="rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
              >
                {saving ? "Publishing..." : "Publish Vacancy"}
              </Button>
            </>
          ) : (
            <Button
              onClick={() => handleSave(vacancy.status)}
              loading={saving}
              disabled={!form.title.trim() || saving}
              className="rounded-none bg-[#0A52D4] hover:bg-[#003CA4]"
            >
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
