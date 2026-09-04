import { Zap, Layers, Globe, ShieldCheck, School } from "lucide-react";

const points = [
  { icon: Zap, title: "Simple", desc: "Designed so school administrators don't need to be technology experts." },
  { icon: Layers, title: "All-in-one", desc: "Manage multiple areas of your school from one platform." },
  { icon: Globe, title: "Accessible", desc: "Access your school information from anywhere, on any device." },
  { icon: ShieldCheck, title: "Secure", desc: "School information is protected with role-based access and appropriate security controls." },
  { icon: School, title: "Built for schools", desc: "Designed around everyday school administration, not generic business management." },
];

export default function WhySqool() {
  return (
    <section className="py-16 px-4 sm:px-8 bg-background">
      <div className="max-w-6xl mx-auto">
        <h2 className="text-3xl font-extrabold tracking-tight text-center mb-12">Why Sqool Pilot?</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
          {points.map((p) => (
            <div key={p.title} className="text-center">
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <p.icon className="h-6 w-6 text-primary" />
              </div>
              <h3 className="font-semibold mb-1.5">{p.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}