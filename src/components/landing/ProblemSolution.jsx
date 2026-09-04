import { X, CheckCircle2 } from "lucide-react";

const problems = [
  "Student records scattered across files",
  "Difficult attendance tracking",
  "Manual result preparation",
  "Difficulty tracking school fees",
  "Parents constantly asking for updates",
  "Teachers and administrators using disconnected systems",
];

export default function ProblemSolution() {
  return (
    <section className="py-16 px-4 sm:px-8 bg-muted/40">
      <div className="max-w-4xl mx-auto text-center">
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Still managing your school with spreadsheets, paper and scattered WhatsApp messages?</h2>
        <div className="mt-10 grid sm:grid-cols-2 gap-3 text-left">
          {problems.map((p) => (
            <div key={p} className="flex items-center gap-3 bg-card rounded-xl border border-border px-4 py-3">
              <X className="h-5 w-5 text-destructive shrink-0" />
              <span className="text-sm text-muted-foreground">{p}</span>
            </div>
          ))}
        </div>
        <div className="mt-12 inline-flex items-center gap-3 px-5 py-4 rounded-2xl bg-primary/10 border border-primary/20">
          <CheckCircle2 className="h-6 w-6 text-primary shrink-0" />
          <p className="text-lg font-semibold text-left">Sqool Pilot brings everything together — one platform for managing the people, processes and information that keep your school running.</p>
        </div>
      </div>
    </section>
  );
}