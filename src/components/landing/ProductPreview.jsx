import { BarChart3, Bell, GraduationCap, DollarSign } from "lucide-react";

function MiniStat({ label, value, tone = "primary" }) {
  return (
    <div className="bg-muted rounded-xl p-3">
      <p className="text-[10px] text-muted-foreground mb-0.5">{label}</p>
      <p className={`text-lg font-bold ${tone === "emerald" ? "text-emerald-600" : "text-foreground"}`}>{value}</p>
    </div>
  );
}

export default function ProductPreview() {
  return (
    <section className="py-16 px-4 sm:px-8 bg-background">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">See your school at a glance.</h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">From student records to attendance and academic performance, Sqool Pilot gives administrators the information they need without digging through files.</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Admin dashboard mock */}
          <div className="bg-card rounded-2xl shadow-lg border border-border overflow-hidden">
            <div className="bg-primary px-5 py-3 flex items-center justify-between">
              <span className="text-white text-sm font-semibold flex items-center gap-2"><BarChart3 className="h-4 w-4" /> Admin Dashboard</span>
              <Bell className="h-4 w-4 text-white/70" />
            </div>
            <div className="p-5">
              <div className="grid grid-cols-3 gap-2 mb-4">
                <MiniStat label="Students" value="1,247" />
                <MiniStat label="Teachers" value="86" />
                <MiniStat label="Fees Paid" value="73%" tone="emerald" />
              </div>
              <div className="flex items-end gap-2 h-20 bg-muted rounded-xl p-3">
                {[60, 80, 70, 90, 75, 95, 85].map((h, i) => (
                  <div key={i} className="flex-1 bg-primary rounded-sm" style={{ height: `${h}%` }} />
                ))}
              </div>
            </div>
          </div>

          {/* Attendance + fees mock */}
          <div className="grid grid-cols-2 gap-6">
            <div className="bg-card rounded-2xl shadow-lg border border-border p-5">
              <div className="flex items-center gap-2 mb-4"><GraduationCap className="h-5 w-5 text-primary" /><span className="text-sm font-semibold">Attendance</span></div>
              <div className="space-y-2">
                {["Present", "Absent", "Late"].map((s, i) => (
                  <div key={s} className="flex items-center justify-between bg-muted rounded-lg px-3 py-2">
                    <span className="text-xs font-medium">{s}</span>
                    <span className={`text-xs font-bold ${i === 0 ? "text-emerald-600" : i === 1 ? "text-destructive" : "text-amber-600"}`}>{[1192, 41, 14][i]}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-card rounded-2xl shadow-lg border border-border p-5">
              <div className="flex items-center gap-2 mb-4"><DollarSign className="h-5 w-5 text-primary" /><span className="text-sm font-semibold">School Fees</span></div>
              <div className="bg-muted rounded-xl p-4 mb-2">
                <p className="text-xs text-muted-foreground">Collected this term</p>
                <p className="text-xl font-bold">₦4.2M</p>
              </div>
              <div className="bg-amber-50 rounded-lg px-3 py-2"><p className="text-xs text-amber-700 font-medium">12 outstanding balances</p></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}