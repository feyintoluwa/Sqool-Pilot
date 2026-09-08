import { BarChart3, GraduationCap, DollarSign } from "lucide-react";

const slots = [
  { id: "product", icon: BarChart3, label: "Admin Dashboard", desc: "Enrolment, attendance and fees at a glance." },
  { id: "attendance", icon: GraduationCap, label: "Attendance", desc: "Mark and monitor student attendance in seconds." },
  { id: "fees", icon: DollarSign, label: "School Fees", desc: "Track payments and outstanding balances." },
];

function Placeholder({ icon: Icon, label, desc }) {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold">{label}</span>
      </div>
      <div className="border-2 border-dashed border-border bg-muted/30 m-4 rounded-lg p-8 flex flex-col items-center justify-center text-center min-h-[160px]">
        <p className="text-xs font-semibold text-foreground">Product screenshot</p>
        <p className="text-xs text-muted-foreground mt-1 max-w-[200px]">{desc} Swap in a real capture.</p>
      </div>
    </div>
  );
}

export default function ProductPreview() {
  return (
    <section id="product" className="py-16 sm:py-20 px-4 sm:px-8 bg-muted/40">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-12">
          <p className="font-mono text-xs text-primary mb-3 tracking-wide">The product</p>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">See your school at a glance.</h2>
          <p className="mt-3 text-muted-foreground">From student records to attendance and fees — the information you need, without digging through files.</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="lg:row-span-2">
            <Placeholder icon={slots[0].icon} label={slots[0].label} desc={slots[0].desc} />
          </div>
          <Placeholder icon={slots[1].icon} label={slots[1].label} desc={slots[1].desc} />
          <Placeholder icon={slots[2].icon} label={slots[2].label} desc={slots[2].desc} />
        </div>
      </div>
    </section>
  );
}