const WHATSAPP_NUMBER = "2349120363518";
const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello Sqool Pilot! I'd like to know more about using it for my school. Can you tell me about pricing and how to get started?")}`;

const cols = [
  { title: "Product", links: [
    { label: "Student Management", href: "#product" },
    { label: "Attendance", href: "#product" },
    { label: "Results & Report Cards", href: "#product" },
    { label: "School Fees", href: "#product" },
  ]},
  { title: "Company", links: [
    { label: "How it works", href: "#how" },
    { label: "Pricing", href: "#pricing" },
    { label: "FAQ", href: "#faq" },
  ]},
];

export default function LandingFooter() {
  return (
    <footer className="py-12 px-4 sm:px-8 border-t border-border bg-background">
      <div className="max-w-5xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
          <div className="col-span-2">
            <div className="flex items-center gap-2.5 mb-3">
              <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/4877e0721_SP_SVG_Logo.svg" alt="Sqool Pilot Logo" className="h-7 w-7 object-contain" />
              <span className="font-bold text-base tracking-tight">SQOOL PILOT</span>
            </div>
            <p className="text-sm text-muted-foreground max-w-xs">
              School management software built for Nigerian private schools — students, attendance, results, fees and parent access in one platform.
            </p>
          </div>
          {cols.map((c) => (
            <div key={c.title}>
              <h4 className="text-sm font-semibold mb-3">{c.title}</h4>
              <ul className="space-y-2">
                {c.links.map((l) => (
                  <li key={l.label}>
                    <a href={l.href} className="text-sm text-muted-foreground hover:text-foreground transition-colors">{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>© 2026 Sqool Pilot. All rights reserved.</p>
          <a href={waLink} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-emerald-600 hover:text-emerald-700 transition-colors">
            Chat with us on WhatsApp
          </a>
        </div>
      </div>
    </footer>
  );
}