import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Search, GraduationCap, Users, BookOpen, X } from "@/lib/icons";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

function Highlight({ text = "", query = "" }) {
  if (!query.trim()) return <span>{text}</span>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return <span>{text}</span>;
  return (
    <span>
      {text.slice(0, idx)}
      <mark className="bg-primary-tint-strong text-primary-deep rounded px-0.5 font-semibold not-italic">
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </span>
  );
}

export default function GlobalSearch({ renderTrigger, disableShortcut = false } = {}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const { school } = useSchoolContext();

  // Ctrl+K / Cmd+K to open
  useEffect(() => {
    const handler = (e) => {
      if (!disableShortcut && (e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [disableShortcut]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
    else setQuery("");
  }, [open]);

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => base44.entities.Student.filter({ school_id: school.id }),
    enabled: !!school && open,
    staleTime: 30000,
  });
  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () => base44.entities.Teacher.filter({ school_id: school.id }),
    enabled: !!school && open,
    staleTime: 30000,
  });
  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => base44.entities.Class.filter({ school_id: school.id }),
    enabled: !!school && open,
    staleTime: 30000,
  });

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    const items = [];

    students
      .filter((s) => s.full_name?.toLowerCase().includes(q) || s.admission_number?.toLowerCase().includes(q))
      .slice(0, 5)
      .forEach((s) => {
        const cls = classes.find((c) => c.id === s.class_id);
        items.push({
          id: s.id,
          type: "student",
          icon: GraduationCap,
          color: "bg-primary/10 text-primary",
          name: s.full_name,
          sub: `Student · ${cls?.name || "No class"}`,
          path: `/admin/students/${s.id}`,
        });
      });

    teachers
      .filter((t) => t.full_name?.toLowerCase().includes(q) || t.email?.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((t) => {
        const cls = classes.filter((c) => c.teacher_id === t.id).map((c) => c.name).join(", ");
        items.push({
          id: t.id,
          type: "teacher",
          icon: Users,
          color: "bg-primary/10 text-primary",
          name: t.full_name,
          sub: `Teacher · ${t.subject || "—"} · ${cls || "No class"}`,
          path: `/admin/teachers/${t.id}`,
        });
      });

    classes
      .filter((c) => c.name?.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((c) => {
        const teacher = teachers.find((t) => t.id === c.teacher_id);
        const count = students.filter((s) => s.class_id === c.id && s.status === "active").length;
        items.push({
          id: c.id,
          type: "class",
          icon: BookOpen,
          color: "bg-success/10 text-success",
          name: c.name,
          sub: `Class · ${count} students · ${teacher?.full_name || "No teacher"}`,
          path: "/admin/classes",
        });
      });

    return items;
  }, [query, students, teachers, classes]);

  if (!open) {
    if (renderTrigger) {
      return renderTrigger({ openSearch: () => setOpen(true) });
    }
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-2 lg:px-3 h-8 lg:h-9 rounded-xl lg:border lg:border-input lg:bg-background text-muted-foreground text-sm hover:bg-muted transition-colors"
        title="Search (Ctrl+K)"
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="hidden lg:inline text-sm">Search…</span>
        <kbd className="hidden lg:inline-flex items-center gap-0.5 rounded border border-border bg-muted px-1.5 text-[10px] font-mono">
          Ctrl K
        </kbd>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4" onClick={() => setOpen(false)}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />

      {/* Panel */}
      <div
        className="relative w-full max-w-lg bg-card rounded-2xl shadow-2xl border border-border overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search students, teachers, classes…"
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
          />
          <div className="flex items-center gap-2">
            <kbd className="inline-flex items-center rounded border border-border bg-muted px-1.5 text-[10px] font-mono text-muted-foreground">
              Esc
            </kbd>
            <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Results */}
        {query.trim() && (
          <div className="max-h-[60vh] overflow-y-auto divide-y divide-border">
            {results.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No results for "{query}"</p>
            ) : (
              results.map((item) => (
                <button
                  key={`${item.type}-${item.id}`}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors text-left"
                  onClick={() => { navigate(item.path); setOpen(false); }}
                >
                  <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center shrink-0", item.color)}>
                    <item.icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      <Highlight text={item.name} query={query} />
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      <Highlight text={item.sub} query={query} />
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {!query.trim() && (
          <p className="text-xs text-muted-foreground text-center py-6">Start typing to search across students, teachers, and classes</p>
        )}
      </div>
    </div>
  );
}