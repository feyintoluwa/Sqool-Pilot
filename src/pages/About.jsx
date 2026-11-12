import LandingNav from "@/components/landing/LandingNav";
import LandingFooter from "@/components/landing/LandingFooter";
import { Container, Eyebrow, AppButton, Panel } from "@/components/landing/primitives";
import useDocumentMeta from "@/hooks/useDocumentMeta";
import { authLinkProps } from "@/lib/appDomain";

const whatWeDo = [
  "Sqool Pilot is school management software built for the way Nigerian private schools actually run. It brings student records, class lists, daily attendance, results and report cards, school fees, notices and parent communication into one place, so an administrator no longer has to juggle paper registers, spreadsheets and three different WhatsApp groups to keep a school moving.",
  "Teachers clock in through a face-verified, geo-fenced attendance flow, form teachers enter scores once and generate a printable report card in seconds, and bursars publish a fee structure that parents can see and pay against, with a clear record of every payment received.",
];

const whoFor = [
  "Sqool Pilot is built for privately owned nursery, primary and secondary schools in Nigeria: the proprietor who wants to see what is happening across the school from their phone, the head teacher who needs attendance and results ready before assembly, the class teacher who does not want to retype marks into a register, and the parent who wants to know their child was in class today and what the term fee covers.",
];

const whoBuilds = [
  "Sqool Pilot is designed and built by Ibrahim Feyintoluwa Showunmi, an Information Technology student at Bells University of Technology in Ogun State, Nigeria. He grew up around education — his mother started a school the same year he was born — so the day-to-day realities of running one, from records and staff to parents and fees, are familiar rather than theoretical. Sqool Pilot is the tool he wished that school had.",
  "It is built in Nigeria, for Nigerian schools, priced so that a single school owner can run it without an implementation team, and supported by the people who build it.",
];

function Paragraphs({ items }) {
  return (
    <div className="space-y-5">
      {items.map((text) => (
        <p key={text.slice(0, 24)} className="text-[1rem] leading-[1.75] text-ink/85">
          {text}
        </p>
      ))}
    </div>
  );
}

export default function About() {
  useDocumentMeta(
    "About Sqool Pilot — School Management Software for Nigerian Schools",
    "Sqool Pilot is school management software built in Nigeria for private nursery, primary and secondary schools: students, attendance, results, fees and parent access in one platform."
  );

  return (
    <div className="min-h-screen bg-background">
      <LandingNav />
      <main>
        <section className="border-b border-border py-14 sm:py-20">
          <Container>
            <div className="max-w-3xl">
              <Eyebrow className="mb-4">About us</Eyebrow>
              <h1 className="text-[2rem] leading-[1.1] font-semibold tracking-[-0.02em] text-ink sm:text-[2.75rem]">
                About Sqool Pilot
              </h1>
              <p className="mt-5 text-[1.0625rem] leading-relaxed text-muted-foreground sm:text-[1.1875rem]">
                A school management platform built in Nigeria, for Nigerian private schools — so
                administrators spend less time on paperwork and more time on education.
              </p>
            </div>
          </Container>
        </section>

        <section className="border-b border-border py-14 sm:py-20">
          <Container>
            <div className="grid gap-12 lg:grid-cols-[1fr_320px] lg:gap-16">
              <div className="space-y-12">
                <div>
                  <h2 className="mb-5 text-[1.375rem] font-semibold tracking-[-0.01em] text-ink sm:text-[1.625rem]">
                    What Sqool Pilot does
                  </h2>
                  <Paragraphs items={whatWeDo} />
                </div>

                <div>
                  <h2 className="mb-5 text-[1.375rem] font-semibold tracking-[-0.01em] text-ink sm:text-[1.625rem]">
                    Who it is for
                  </h2>
                  <Paragraphs items={whoFor} />
                </div>

                <div>
                  <h2 className="mb-5 text-[1.375rem] font-semibold tracking-[-0.01em] text-ink sm:text-[1.625rem]">
                    Who builds it
                  </h2>
                  <Paragraphs items={whoBuilds} />
                </div>
              </div>

              <aside className="space-y-4">
                <Panel className="p-5">
                  <p className="label-mono mb-3 text-muted-foreground">At a glance</p>
                  <dl className="space-y-3 text-[0.9375rem]">
                    <div>
                      <dt className="text-muted-foreground">Built for</dt>
                      <dd className="font-medium text-ink">
                        Private nursery, primary and secondary schools
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Where</dt>
                      <dd className="font-medium text-ink">Nigeria</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Covers</dt>
                      <dd className="font-medium text-ink">
                        Students, staff attendance, results, fees, parent access
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Built by</dt>
                      <dd className="font-medium text-ink">
                        Ibrahim Feyintoluwa Showunmi, founder
                      </dd>
                    </div>
                  </dl>
                </Panel>

                <Panel className="p-5">
                  <p className="text-[0.9375rem] leading-relaxed text-ink">
                    Want to see it running with your own school&rsquo;s classes?
                  </p>
                  <AppButton {...authLinkProps("/create-account")} className="mt-4 w-full">
                    Create an account
                  </AppButton>
                  <AppButton to="/contact" variant="outline" className="mt-2 w-full">
                    Contact us
                  </AppButton>
                </Panel>
              </aside>
            </div>
          </Container>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}