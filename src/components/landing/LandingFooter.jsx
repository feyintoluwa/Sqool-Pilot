const cols = [
  { title: "Product", links: [{ label: "Why", href: "#why" }, { label: "Product", href: "#product" }, { label: "Compare", href: "#compare" }, { label: "Pricing", href: "#pricing" }] },
  { title: "Company", links: [{ label: "FAQ", href: "#faq" }, { label: "Contact", href: "#contact" }] },
];

export default function LandingFooter() {
  return (
    <footer className="py-10 px-4 sm:px-8 border-t border-border bg-background">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
          <div className="col-span-2">
            <div className="flex items-center gap-2.5 mb-3">
              <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png" alt="Sqool Pilot Logo" className="h-7 w-7 object-contain" />
              <span className="font-bold text-base">Sqool Pilot</span>
            </div>
            <p className="text-sm text-muted-foreground max-w-xs">School management built for Nigerian private schools — students, teachers, parents, attendance, fees and results in one platform.</p>
          </div>
          {cols.map((c) => (
            <div key={c.title}>
              <h4 className="text-sm font-semibold mb-3">{c.title}</h4>
              <ul className="space-y-2">
                {c.links.map((l) => (
                  <li key={l.label}><a href={l.href} className="text-sm text-muted-foreground hover:text-foreground transition-colors">{l.label}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png" alt="Logo" className="h-4 w-4 object-contain" />
            <span className="font-semibold text-foreground">Sqool Pilot</span>
          </div>
          <p>© 2026 Sqool Pilot. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}