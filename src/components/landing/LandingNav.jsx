import { Button } from "@/components/ui/button";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

const navLinks = [
{ label: "Why", href: "#why" },
{ label: "Product", href: "#product" },
{ label: "Compare", href: "#compare" },
{ label: "Pricing", href: "#pricing" },
{ label: "FAQ", href: "#faq" }];


export default function LandingNav() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const goToSignup = () => navigate("/login?returnTo=/setup");

  return (
    <nav className="fixed top-0 inset-x-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
        <a href="#home" className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg overflow-hidden flex items-center justify-center">
            <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/4877e0721_SP_SVG_Logo.svg" alt="Sqool Pilot Logo" className="h-full w-full object-contain" />
          </div>
          <span className="font-bold text-base tracking-tight capitalize">Sqool Pilot</span>
        </a>

        <div className="hidden md:flex items-center gap-7">
          {navLinks.map((l) =>
          <a key={l.href} href={l.href} className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              {l.label}
            </a>
          )}
        </div>

        <div className="hidden md:flex items-center gap-3">
          <Button size="sm" onClick={goToSignup} className="rounded-xl px-5">
            Get Started
          </Button>
        </div>

        <button className="md:hidden p-2 [font-family:'IBM_Plex_Sans',_sans-serif] font-bold" onClick={() => setOpen((v) => !v)} aria-label="Menu">
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open &&
      <div className="md:hidden border-t border-border bg-background px-4 py-4 space-y-3">
          {navLinks.map((l) =>
        <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block text-sm font-medium text-muted-foreground hover:text-foreground">
              {l.label}
            </a>
        )}
          <Button size="sm" onClick={() => {setOpen(false);goToSignup();}} className="rounded-xl w-full">Get Started</Button>
        </div>
      }
    </nav>);

}