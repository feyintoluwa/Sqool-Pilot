import { Button } from "@/components/ui/button";
import { Menu, X, Moon, Sun, Download } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "@/lib/ThemeContext";

const navLinks = [
  { label: "Product", href: "#product" },
  { label: "Solutions", href: "#how" },
  { label: "Pricing", href: "#pricing" },
  { label: "Resources", href: "#faq" },
  { label: "About", href: "#how-its-built" },
];

export default function LandingNav() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const goToSignup = () => navigate("/login?returnTo=/setup");
  const goToLogin = () => navigate("/login");

  return (
    <nav className="fixed top-0 inset-x-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
        <a href="#home" className="flex items-center gap-2.5">
          <div className="h-8 w-8 overflow-hidden flex items-center justify-center">
            <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/4877e0721_SP_SVG_Logo.svg" alt="Sqool Pilot Logo" className="h-full w-full object-contain" />
          </div>
          <span className="font-bold text-base tracking-tight">SQOOL PILOT</span>
        </a>

        <div className="hidden md:flex items-center gap-7 absolute left-1/2 -translate-x-1/2">
          {navLinks.map((l) => (
            <a key={l.href} href={l.href} className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              {l.label}
            </a>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-3">
          <button onClick={toggleTheme} className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors" aria-label="Toggle theme">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors" aria-label="Download">
            <Download className="h-4 w-4" />
          </button>
          <button onClick={goToLogin} className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-3">
            Login
          </button>
          <Button size="sm" onClick={goToSignup} className="rounded-none px-5">
            Register your school
          </Button>
        </div>

        <button className="md:hidden p-2" onClick={() => setOpen((v) => !v)} aria-label="Menu">
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-border bg-background px-4 py-4 space-y-3">
          {navLinks.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block text-sm font-medium text-muted-foreground hover:text-foreground">
              {l.label}
            </a>
          ))}
          <div className="flex items-center gap-2 pt-2 border-t border-border">
            <button onClick={toggleTheme} className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors" aria-label="Toggle theme">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button onClick={() => { setOpen(false); goToLogin(); }} className="text-sm font-medium text-muted-foreground hover:text-foreground px-3">
              Login
            </button>
          </div>
          <Button size="sm" onClick={() => { setOpen(false); goToSignup(); }} className="rounded-none w-full">Register your school</Button>
        </div>
      )}
    </nav>
  );
}