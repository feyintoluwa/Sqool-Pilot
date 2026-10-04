import { useState } from "react";
import { Menu, X, Moon, Sun, Download } from "@/lib/icons";
import { useTheme } from "@/lib/ThemeContext";
import { Container, AppButton } from "./primitives";

const navLinks = [
  { label: "Product", href: "#product" },
  { label: "Solutions", href: "#how" },
  { label: "Pricing", href: "#pricing" },
  { label: "Resources", href: "#faq" },
  { label: "About", href: "#how-its-built" },
];

export default function LandingNav() {
  const [open, setOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/92 backdrop-blur-sm">
      <Container>
        <div className="flex h-20 items-center justify-between gap-6 sm:h-24">
          <a href="#home" className="flex shrink-0 items-center gap-2.5" onClick={() => setOpen(false)}>
            <div className="h-8 w-8 overflow-hidden flex items-center justify-center">
              <img
                src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/4877e0721_SP_SVG_Logo.svg"
                alt="Sqool Pilot"
                className="h-full w-full object-contain"
              />
            </div>
            <span className="font-bold text-base tracking-tight text-ink">SQOOL PILOT</span>
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="relative px-3 py-2 text-[0.9375rem] font-medium text-muted-foreground transition-colors hover:text-primary"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors hidden sm:flex"
              aria-label="Download"
            >
              <Download className="h-4 w-4" />
            </button>
            <div className="hidden items-center gap-2 lg:flex">
              <AppButton to="/login" variant="ghost" className="px-3">
                Login
              </AppButton>
              <AppButton to="/login?returnTo=/setup" className="px-4">
                Register your school
              </AppButton>
            </div>

            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              className="flex h-10 w-10 items-center justify-center border border-border-strong text-ink lg:hidden"
            >
              {open ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </div>
      </Container>

      {open ? (
        <div className="border-t border-border bg-surface lg:hidden">
          <Container>
            <nav className="flex flex-col py-2" aria-label="Mobile">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="border-b border-border py-3.5 text-base font-medium text-ink"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="flex flex-col gap-2 pb-5 pt-4">
              <AppButton to="/login?returnTo=/setup">Register your school</AppButton>
              <AppButton to="/login" variant="outline">
                Login
              </AppButton>
            </div>
          </Container>
        </div>
      ) : null}
    </header>
  );
}