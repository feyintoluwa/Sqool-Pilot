import LandingNav from "@/components/landing/LandingNav";
import LandingFooter from "@/components/landing/LandingFooter";
import { Container, Eyebrow } from "@/components/landing/primitives";
import useDocumentMeta from "@/hooks/useDocumentMeta";
import LegalToc from "./LegalToc";
import LegalNotice from "./LegalNotice";

export default function LegalPageLayout({
  title,
  lede,
  updated,
  metaTitle,
  metaDescription,
  sections,
  children,
}) {
  useDocumentMeta(metaTitle, metaDescription);

  return (
    <div className="min-h-screen bg-background">
      <LandingNav />
      <main>
        <section className="border-b border-border py-14 sm:py-20">
          <Container>
            <div className="max-w-3xl">
              <Eyebrow className="mb-4">Legal</Eyebrow>
              <h1 className="text-[2rem] leading-[1.1] font-semibold tracking-[-0.02em] text-ink sm:text-[2.75rem]">
                {title}
              </h1>
              <p className="mt-5 text-[1.0625rem] leading-relaxed text-muted-foreground sm:text-[1.1875rem]">
                {lede}
              </p>
              <p className="label-mono mt-5 text-muted-foreground">Last updated {updated}</p>
            </div>
          </Container>
        </section>

        <section className="py-12 sm:py-16">
          <Container>
            <div className="grid gap-10 lg:grid-cols-[220px_1fr] lg:gap-16">
              <LegalToc sections={sections} />
              <div className="max-w-3xl space-y-9">
                <LegalNotice />
                {children}
              </div>
            </div>
          </Container>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}