import { Mail, MessageCircle, Clock } from "@/lib/icons";
import LandingNav from "@/components/landing/LandingNav";
import LandingFooter from "@/components/landing/LandingFooter";
import SocialLinks from "@/components/landing/SocialLinks";
import { Container, Eyebrow, Panel } from "@/components/landing/primitives";
import useDocumentMeta from "@/hooks/useDocumentMeta";

const WHATSAPP_NUMBER = "2349120363518";
const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Hello Sqool Pilot! I'd like to know more about using it for my school."
)}`;

const channels = [
  {
    icon: Mail,
    title: "Email",
    body: "The most reliable way to reach us. We read every message ourselves.",
    links: [
      { label: "hello@sqoolpilot.com", href: "mailto:hello@sqoolpilot.com", note: "General enquiries" },
      { label: "support@sqoolpilot.com", href: "mailto:support@sqoolpilot.com", note: "Schools already using Sqool Pilot" },
    ],
  },
  {
    icon: MessageCircle,
    title: "WhatsApp",
    body: "Prefer to talk? Message us and a real person replies — usually the same day.",
    links: [{ label: "Chat with us on WhatsApp", href: waLink, note: "+234 912 036 3518", external: true }],
  },
];

export default function Contact() {
  useDocumentMeta(
    "Contact Sqool Pilot — Talk to the team",
    "Contact Sqool Pilot by email or WhatsApp for questions about pricing, onboarding or support for your school."
  );

  return (
    <div className="min-h-screen bg-background">
      <LandingNav />
      <main>
        <section className="border-b border-border py-14 sm:py-20">
          <Container>
            <div className="max-w-3xl">
              <Eyebrow className="mb-4">Contact</Eyebrow>
              <h1 className="text-[2rem] leading-[1.1] font-semibold tracking-[-0.02em] text-ink sm:text-[2.75rem]">
                Contact Sqool Pilot
              </h1>
              <p className="mt-5 text-[1.0625rem] leading-relaxed text-muted-foreground sm:text-[1.1875rem]">
                Questions about pricing, onboarding or moving your school&rsquo;s records across?
                Tell us about your school and we will walk you through it.
              </p>
            </div>
          </Container>
        </section>

        <section className="border-b border-border py-14 sm:py-20">
          <Container>
            <div className="grid gap-6 sm:grid-cols-2">
              {channels.map((c) => {
                const Icon = c.icon;
                return (
                  <Panel key={c.title} className="p-6">
                    <div className="mb-4 flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center border border-border bg-surface-sunken text-primary">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h2 className="text-[1.0625rem] font-semibold text-ink">{c.title}</h2>
                    </div>
                    <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">{c.body}</p>
                    <ul className="mt-4 space-y-3">
                      {c.links.map((l) => (
                        <li key={l.label}>
                          <a
                            href={l.href}
                            {...(l.external
                              ? { target: "_blank", rel: "noopener noreferrer" }
                              : {})}
                            className="text-[0.9375rem] font-medium text-primary hover:text-primary-deep transition-colors"
                          >
                            {l.label}
                          </a>
                          <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{l.note}</p>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                );
              })}
            </div>

            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <Panel className="p-6">
                <div className="mb-4 flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center border border-border bg-surface-sunken text-primary">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="text-[1.0625rem] font-semibold text-ink">When we reply</h2>
                </div>
                <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">
                  Monday to Friday, 9am to 5pm West Africa Time. Messages sent outside those hours
                  are answered the next working day.
                </p>
              </Panel>

              <Panel className="p-6">
                <h2 className="mb-2 text-[1.0625rem] font-semibold text-ink">Follow Sqool Pilot</h2>
                <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">
                  Product updates, tips for school owners and short walkthroughs.
                </p>
                <SocialLinks className="mt-4" />
              </Panel>
            </div>
          </Container>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}