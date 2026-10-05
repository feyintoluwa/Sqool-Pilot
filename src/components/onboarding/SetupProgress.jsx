import { Check } from "@/lib/icons";

const STEPS = [
  { label: "School info", key: "school" },
  { label: "Session", key: "session" },
  { label: "Classes", key: "classes" },
  { label: "Staff", key: "staff" },
  { label: "Students", key: "students" },
];

export default function SetupProgress({ current }) {
  const currentIndex = STEPS.findIndex((s) => s.key === current);
  return (
    <div className="mb-6">
      <div className="flex items-center gap-1">
        {STEPS.map((s, i) => (
          <div key={s.key} className="flex items-center gap-1 flex-1 last:flex-none">
            <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold shrink-0 ${
              i <= currentIndex ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            }`}>
              {i < currentIndex ? <Check className="h-4 w-4" /> : i + 1}
            </div>
            <span className={`text-xs font-medium hidden sm:inline ${i <= currentIndex ? "text-foreground" : "text-muted-foreground"}`}>{s.label}</span>
            {i < STEPS.length - 1 && <div className={`h-px flex-1 mx-1 ${i < currentIndex ? "bg-primary" : "bg-border"}`} />}
          </div>
        ))}
      </div>
    </div>
  );
}