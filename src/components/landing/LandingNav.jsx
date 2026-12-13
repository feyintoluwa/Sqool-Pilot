import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, Moon, Sun, Download } from "@/lib/icons";
import { useTheme } from "@/lib/ThemeContext";
import { Container, AppButton } from "./primitives";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import { authLinkProps } from "@/lib/appDomain";

const navLinks = [
{ label: "Product", href: "#product" },
{ label: "Solutions", href: "#how" },
{ label: "Pricing", href: "#pricing" },
{ label: "Resources", href: "#faq" },
{ label: "Jobs", to: "/jobs" },
{ label: "Careers", to: "/careers" },
{ label: "About", to: "/about" },
{ label: "Contact", to: "/contact" }];


export default function LandingNav() {
  const [open, setOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const isHome = pathname === "/";

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <Container>
        <div className="flex h-20 items-center justify-between gap-6 sm:h-24">
          <a href="#home" className="flex shrink-0 items-center gap-2.5" onClick={() => setOpen(false)}>
            <AppHeaderLogo className="w-[48vw] max-w-64 h-auto shrink-0" />
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {navLinks.map((item) =>
            item.to ?
              <Link
                key={item.to}
                to={item.to}
                className="relative px-3 py-2 text-[0.9375rem] font-medium text-muted-foreground transition-colors hover:text-primary">
                {item.label}
              </Link> :
              <a
                key={item.href}
                href={isHome ? item.href : `/${item.href}`}
                className="relative px-3 py-2 text-[0.9375rem] font-medium text-muted-foreground transition-colors hover:text-primary">
                {item.label}
              </a>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              aria-label="Toggle theme">
              
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors hidden sm:flex"
              aria-label="Download">
              
              <Download className="h-4 w-4" />
            </button>
            <div className="hidden items-center gap-2 lg:flex">
              <AppButton {...authLinkProps("/login")} variant="ghost" className="px-3">
                Log in
              </AppButton>
              <AppButton {...authLinkProps("/create-account")} className="px-4">
                Create an account
              </AppButton>
            </div>

            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              className="flex h-10 w-10 items-center justify-center border border-border-strong text-ink lg:hidden">
              
              {open ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </div>
      </Container>

      {open ?
      <div className="border-t border-border bg-surface lg:hidden">
          <Container>
            <nav className="flex flex-col py-2" aria-label="Mobile">
              {navLinks.map((item) =>
            item.to ?
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className="border-b border-border py-3.5 text-base font-medium text-ink">
                {item.label}
              </Link> :
              <a
                key={item.href}
                href={isHome ? item.href : `/${item.href}`}
                onClick={() => setOpen(false)}
                className="border-b border-border py-3.5 text-base font-medium text-ink">
                {item.label}
              </a>
            )}
            </nav>
            <div className="flex flex-col gap-2 pb-5 pt-4">
              <AppButton {...authLinkProps("/create-account")} onClick={() => setOpen(false)}>
                Create an account
              </AppButton>
              <AppButton {...authLinkProps("/login")} variant="outline" onClick={() => setOpen(false)}>
                Log in
              </AppButton>
            </div>
          </Container>
        </div> :
      null}
    </header>);

}