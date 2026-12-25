import { Link } from "react-router-dom";
import { Container } from "./primitives";
import SocialLinks from "./SocialLinks";
import { openCookieSettings } from "@/lib/cookieConsent";
import { appAuthUrl } from "@/lib/appDomain";

const WHATSAPP_NUMBER = "2349120363518";
const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Hello Sqool Pilot! I'd like to know more about using it for my school. Can you tell me about pricing and how to get started?"
)}`;

const cols = [
  {
    title: "Product",
    links: [
      { label: "Student records", href: "#product" },
      { label: "Student attendance", href: "#product" },
      { label: "Results & report cards", href: "#product" },
      { label: "Fees & balances", href: "#product" },
      { label: "Parent portal", href: "#product" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Job Board", to: "/jobs" },
      { label: "Careers", to: "/careers" },
      { label: "About", to: "/about" },
      { label: "Contact", to: "/contact" },
      { label: "How it works", href: "#how" },
      { label: "Pricing", href: "#pricing" },
      { label: "FAQ", href: "#faq" },
    ],
  },
  {
    title: "Get started",
    links: [
      { label: "Create an account", authPath: "/create-account" },
      { label: "Sign in", authPath: "/signin" },
    ],
  },
];

export default function LandingFooter() {
  return (
    <footer className="border-t border-border bg-background">
      <Container>
        <div className="grid grid-cols-2 gap-8 py-12 md:grid-cols-4">
          <div className="col-span-2">
            <div className="flex items-center gap-2.5 mb-3">
              <img
                src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png"
                alt="Sqool Pilot"
                width="36"
                height="36"
                loading="lazy"
                decoding="async"
                className="h-9 w-9 shrink-0 object-contain"
              />
              <span className="font-bold text-lg tracking-tight text-primary">SQOOL PILOT</span>
            </div>
            <p className="text-sm text-muted-foreground max-w-xs">
              School management software built for Nigerian private schools — students,
              attendance, results, fees and parent access in one platform.
            </p>
            <SocialLinks className="mt-5" />
            <div className="mt-6 space-y-2">
              <p className="label-mono text-muted-foreground">Contact</p>
              <p className="text-sm text-muted-foreground">
                General enquiries{" "}
                <a
                  href="mailto:hello@sqoolpilot.com"
                  className="font-medium text-primary hover:text-primary-deep transition-colors"
                >
                  hello@sqoolpilot.com
                </a>
              </p>
              <p className="text-sm text-muted-foreground">
                School support{" "}
                <a
                  href="mailto:support@sqoolpilot.com"
                  className="font-medium text-primary hover:text-primary-deep transition-colors"
                >
                  support@sqoolpilot.com
                </a>
              </p>
            </div>
          </div>
          {cols.map((c) => (
            <div key={c.title}>
              <p className="label-mono mb-3 text-muted-foreground">{c.title}</p>
              <ul className="space-y-2">
                {c.links.map((l) => (
                  <li key={l.label}>
                    {l.authPath ? (
                      <a
                        href={appAuthUrl(l.authPath)}
                        className="text-sm text-muted-foreground hover:text-primary transition-colors"
                      >
                        {l.label}
                      </a>
                    ) : l.to ? (
                      <Link
                        to={l.to}
                        className="text-sm text-muted-foreground hover:text-primary transition-colors"
                      >
                        {l.label}
                      </Link>
                    ) : (
                      <a
                        href={l.href}
                        className="text-sm text-muted-foreground hover:text-primary transition-colors"
                      >
                        {l.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border py-6 text-xs text-muted-foreground sm:flex-row">
          <p>© 2026 Sqool Pilot. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/terms"
              className="text-xs text-muted-foreground hover:text-primary transition-colors"
            >
              Terms of Service
            </Link>
            <Link
              to="/privacy"
              className="text-xs text-muted-foreground hover:text-primary transition-colors"
            >
              Privacy Policy
            </Link>
            <button
              type="button"
              onClick={openCookieSettings}
              className="text-xs text-muted-foreground hover:text-primary transition-colors"
            >
              Cookie settings
            </button>
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-primary hover:text-primary-deep transition-colors"
            >
              Chat with us on WhatsApp
            </a>
          </div>
        </div>
      </Container>
    </footer>
  );
}