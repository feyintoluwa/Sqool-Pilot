import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import LandingNav from "@/components/landing/LandingNav";
import LandingFooter from "@/components/landing/LandingFooter";
import { Container, Eyebrow } from "@/components/landing/primitives";
import useDocumentMeta from "@/hooks/useDocumentMeta";
import {
  buildSchoolIntro,
  fetchPublicCareers,
  formatContractType,
  formatDeadline,
  getSchoolInitials,
} from "@/lib/publicCareersApi";

export default function SchoolCareers() {
  const { schoolSlug } = useParams();
  const [school, setSchool] = useState(null);
  const [vacancies, setVacancies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  useDocumentMeta(
    school ? `Careers at ${school.name} — Sqool Pilot` : "School Careers — Sqool Pilot",
    school
      ? buildSchoolIntro(school)
      : "Explore open teaching and staff vacancies."
  );

  const loadCareers = async (force = false) => {
    if (!schoolSlug) return;
    setLoading(true);
    setError("");
    setNotFound(false);
    try {
      const data = await fetchPublicCareers({ schoolSlug }, { force });
      if (data?.not_found || !data?.school) {
        setNotFound(true);
        setSchool(null);
        setVacancies([]);
      } else {
        setSchool(data.school);
        setVacancies(Array.isArray(data.vacancies) ? data.vacancies : []);
      }
    } catch {
      setError("Could not load vacancies. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCareers(false);
  }, [schoolSlug]);

  const effectiveSlug = school?.slug || schoolSlug;
  const locationText = school
    ? [school.city, school.state].filter(Boolean).join(", ")
    : "";

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <LandingNav />
      <main className="flex-1">
        {loading ? (
          <section className="py-10 sm:py-16">
            <Container>
              <div className="max-w-3xl animate-pulse space-y-4">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 bg-border/60 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-6 w-2/3 bg-border/60" />
                    <div className="h-4 w-1/3 bg-border/40" />
                  </div>
                </div>
                <div className="h-4 w-full bg-border/40" />
                <div className="h-4 w-5/6 bg-border/40" />
              </div>
              <div className="mt-10 grid gap-4 sm:grid-cols-2">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="border border-border bg-surface p-5 animate-pulse space-y-3">
                    <div className="h-5 w-3/4 bg-border/60" />
                    <div className="h-4 w-1/2 bg-border/40" />
                    <div className="h-3 w-2/3 bg-border/40" />
                  </div>
                ))}
              </div>
            </Container>
          </section>
        ) : notFound ? (
          <section className="py-16 sm:py-24">
            <Container>
              <div className="max-w-lg border border-border bg-surface p-6 sm:p-8">
                <Eyebrow className="mb-3">Careers</Eyebrow>
                <h1 className="text-xl font-semibold text-ink sm:text-2xl">
                  School careers page not found
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  We could not find a school matching this link. Please check the web address or browse other schools currently hiring.
                </p>
                <Link
                  to="/careers"
                  className="mt-5 inline-flex items-center justify-center border border-primary bg-primary px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-primary-deep transition-colors"
                >
                  Browse all hiring schools
                </Link>
              </div>
            </Container>
          </section>
        ) : error ? (
          <section className="py-16 sm:py-24">
            <Container>
              <div className="max-w-lg border border-border bg-surface p-6 sm:p-8">
                <p className="text-sm font-medium text-ink">{error}</p>
                <button
                  type="button"
                  onClick={() => loadCareers(true)}
                  className="mt-4 inline-flex items-center justify-center border border-primary bg-primary px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-primary-deep transition-colors"
                >
                  Try again
                </button>
              </div>
            </Container>
          </section>
        ) : (
          <>
            {/* School Hero Header */}
            <section className="border-b border-border py-10 sm:py-14">
              <Container>
                <div className="mb-5">
                  <Link
                    to="/careers"
                    className="label-mono text-xs text-muted-foreground hover:text-primary transition-colors"
                  >
                    ← All hiring schools
                  </Link>
                </div>

                <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                  {school.logo_url ? (
                    <img
                      src={school.logo_url}
                      alt={`${school.name} logo`}
                      loading="eager"
                      decoding="async"
                      className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 object-contain border border-border bg-white p-1.5"
                    />
                  ) : (
                    <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center border border-border bg-[#0A52D4] text-xl font-bold text-white">
                      {getSchoolInitials(school.name)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 max-w-3xl">
                    <Eyebrow className="mb-2">Careers</Eyebrow>
                    <h1 className="text-[1.625rem] leading-[1.15] font-semibold tracking-[-0.02em] text-ink sm:text-[2.25rem]">
                      {school.name}
                    </h1>
                    {locationText && (
                      <p className="mt-1.5 label-mono text-xs text-muted-foreground">
                        {locationText}
                      </p>
                    )}
                    <p className="mt-3 text-[0.95rem] leading-relaxed text-muted-foreground sm:text-[1.025rem]">
                      {buildSchoolIntro(school)}
                    </p>
                  </div>
                </div>
              </Container>
            </section>

            {/* Open Vacancies Grid */}
            <section className="py-10 sm:py-14">
              <Container>
                <div className="mb-6 flex items-baseline justify-between gap-4 border-b border-border pb-3">
                  <h2 className="text-base font-semibold text-ink sm:text-lg">
                    Open Vacancies
                  </h2>
                  <span className="label-mono text-xs text-muted-foreground">
                    {vacancies.length} {vacancies.length === 1 ? "role" : "roles"}
                  </span>
                </div>

                {vacancies.length === 0 ? (
                  <div className="border border-border bg-surface p-8 text-center max-w-xl">
                    <p className="text-base font-semibold text-ink">
                      No open vacancies right now
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {school.name} does not have any active job openings at the moment. Please check back later.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {vacancies.map((v) => (
                      <Link
                        key={v.id}
                        to={`/careers/${effectiveSlug}/${v.id}`}
                        className="group flex flex-col justify-between border border-border bg-background p-5 transition-colors hover:border-[#0A52D4]"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                            <span className="inline-block border border-[#0A52D4]/30 bg-[#0A52D4]/8 px-2 py-0.5 label-mono text-[11px] font-semibold uppercase tracking-wider text-[#0A52D4]">
                              {formatContractType(v.contract_type)}
                            </span>
                            <span className="label-mono text-[11px] text-muted-foreground">
                              Deadline: {formatDeadline(v.deadline)}
                            </span>
                          </div>

                          <h3 className="text-[1.0625rem] font-semibold leading-snug text-ink group-hover:text-[#0A52D4] transition-colors">
                            {v.title}
                          </h3>

                          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border pt-3 text-xs">
                            <div>
                              <dt className="text-muted-foreground uppercase tracking-wider text-[10px]">
                                Subject
                              </dt>
                              <dd className="mt-0.5 font-medium text-ink">
                                {v.subject || "General"}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted-foreground uppercase tracking-wider text-[10px]">
                                Class Level
                              </dt>
                              <dd className="mt-0.5 font-medium text-ink">
                                {v.class_level || "Not specified"}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                          <span className="text-muted-foreground truncate pr-2">
                            {v.location || locationText || "On-site"}
                          </span>
                          <span className="shrink-0 font-semibold text-[#0A52D4] group-hover:underline">
                            View details →
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </Container>
            </section>
          </>
        )}
      </main>
      <LandingFooter />
    </div>
  );
}
