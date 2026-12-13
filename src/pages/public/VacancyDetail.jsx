import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import LandingNav from "@/components/landing/LandingNav";
import LandingFooter from "@/components/landing/LandingFooter";
import { Container, Eyebrow } from "@/components/landing/primitives";
import ReportVacancyModal from "@/components/public/ReportVacancyModal";
import useDocumentMeta from "@/hooks/useDocumentMeta";
import {
  fetchPublicCareers,
  formatContractType,
  formatDeadline,
  getSchoolInitials,
} from "@/lib/publicCareersApi";

export default function VacancyDetail() {
  const { schoolSlug, vacancyId } = useParams();
  const [school, setSchool] = useState(null);
  const [vacancy, setVacancy] = useState(null);
  const [closed, setClosed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [showApplyPanel, setShowApplyPanel] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  useDocumentMeta(
    vacancy && school
      ? `${vacancy.title} at ${school.name} — Sqool Pilot`
      : "Vacancy Details — Sqool Pilot",
    vacancy?.description
      ? String(vacancy.description).slice(0, 155)
      : "View job requirements and apply."
  );

  const loadDetail = async (force = false) => {
    if (!schoolSlug || !vacancyId) return;
    setLoading(true);
    setError("");
    setNotFound(false);
    try {
      const data = await fetchPublicCareers({ schoolSlug, vacancyId }, { force });
      if (data?.not_found || !data?.vacancy) {
        setNotFound(true);
        setSchool(data?.school || null);
        setVacancy(null);
      } else {
        setSchool(data.school);
        setVacancy(data.vacancy);
        setClosed(Boolean(data.closed));
      }
    } catch {
      setError("Could not load this vacancy. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail(false);
    setShowApplyPanel(false);
  }, [schoolSlug, vacancyId]);

  const effectiveSlug = school?.slug || schoolSlug;
  const schoolLocation = school
    ? [school.city, school.state].filter(Boolean).join(", ")
    : "";

  const handleApplyClick = () => {
    setShowApplyPanel(true);
    setTimeout(() => {
      const el = document.getElementById("apply-section");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <LandingNav />
      <main className="flex-1">
        {loading ? (
          <section className="py-10 sm:py-16">
            <Container>
              <div className="max-w-3xl animate-pulse space-y-4">
                <div className="h-4 w-36 bg-border/50" />
                <div className="h-8 w-3/4 bg-border/60" />
                <div className="h-4 w-1/2 bg-border/40" />
                <div className="mt-6 h-32 w-full bg-border/30" />
              </div>
            </Container>
          </section>
        ) : notFound ? (
          <section className="py-16 sm:py-24">
            <Container>
              <div className="max-w-lg border border-border bg-surface p-6 sm:p-8">
                <Eyebrow className="mb-3">Vacancy</Eyebrow>
                <h1 className="text-xl font-semibold text-ink sm:text-2xl">
                  Vacancy not found
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  This vacancy may have been removed or the link may be incorrect.
                </p>
                <Link
                  to={school ? `/careers/${effectiveSlug}` : "/careers"}
                  className="mt-5 inline-flex items-center justify-center border border-primary bg-primary px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-primary-deep transition-colors"
                >
                  {school ? `Back to ${school.name} careers` : "Browse hiring schools"}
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
                  onClick={() => loadDetail(true)}
                  className="mt-4 inline-flex items-center justify-center border border-primary bg-primary px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-primary-deep transition-colors"
                >
                  Try again
                </button>
              </div>
            </Container>
          </section>
        ) : (
          <>
            {/* Top Header */}
            <section className="border-b border-border py-8 sm:py-12">
              <Container>
                <div className="mb-5">
                  <Link
                    to={`/careers/${effectiveSlug}`}
                    className="label-mono text-xs text-muted-foreground hover:text-primary transition-colors"
                  >
                    ← Back to {school?.name || "Careers"}
                  </Link>
                </div>

                <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 max-w-3xl">
                    <div className="flex items-center gap-3 mb-4">
                      {school?.logo_url ? (
                        <img
                          src={school.logo_url}
                          alt={`${school.name} logo`}
                          loading="eager"
                          decoding="async"
                          className="h-11 w-11 shrink-0 object-contain border border-border bg-white p-1"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-border bg-[#0A52D4] text-sm font-bold text-white">
                          {getSchoolInitials(school?.name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm text-muted-foreground truncate">
                          Posted by{" "}
                          <Link
                            to={`/careers/${effectiveSlug}`}
                            className="font-semibold text-ink hover:text-[#0A52D4] hover:underline"
                          >
                            {school?.name}
                          </Link>
                        </p>
                        {schoolLocation && (
                          <p className="text-xs text-muted-foreground truncate">
                            {schoolLocation}
                          </p>
                        )}
                      </div>
                    </div>

                    <h1 className="text-[1.625rem] leading-[1.15] font-semibold tracking-[-0.02em] text-ink sm:text-[2.25rem]">
                      {vacancy.title}
                    </h1>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className="inline-block border border-[#0A52D4]/30 bg-[#0A52D4]/8 px-2.5 py-1 label-mono text-[11px] font-semibold uppercase tracking-wider text-[#0A52D4]">
                        {formatContractType(vacancy.contract_type)}
                      </span>
                      {vacancy.subject && (
                        <span className="inline-block border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink">
                          {vacancy.subject}
                        </span>
                      )}
                      {vacancy.class_level && (
                        <span className="inline-block border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink">
                          {vacancy.class_level}
                        </span>
                      )}
                      {closed && (
                        <span className="inline-block border border-red-300 bg-red-50 px-2.5 py-1 label-mono text-[11px] font-semibold uppercase tracking-wider text-red-700">
                          Closed
                        </span>
                      )}
                    </div>
                  </div>

                  {!closed && (
                    <div className="shrink-0 lg:pt-2">
                      <button
                        type="button"
                        onClick={handleApplyClick}
                        className="w-full sm:w-auto inline-flex items-center justify-center border border-[#0A52D4] bg-[#0A52D4] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0] transition-colors"
                      >
                        Apply for this role
                      </button>
                    </div>
                  )}
                </div>
              </Container>
            </section>

            {/* Body */}
            <section className="py-8 sm:py-12">
              <Container>
                {closed ? (
                  <div className="max-w-2xl border border-amber-300 bg-amber-50/70 p-6">
                    <h2 className="text-base font-semibold text-amber-950">
                      Applications for this vacancy are closed
                    </h2>
                    <p className="mt-2 text-sm text-amber-900">
                      The application deadline ({formatDeadline(vacancy.deadline)}) has passed or the school has closed this opening.
                    </p>
                    <Link
                      to={`/careers/${effectiveSlug}`}
                      className="mt-4 inline-flex items-center border border-amber-900 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-amber-950 hover:bg-amber-900 hover:text-white transition-colors"
                    >
                      View other open roles at {school?.name}
                    </Link>
                  </div>
                ) : (
                  <div className="grid gap-8 lg:grid-cols-[1fr_320px] lg:gap-12">
                    {/* Main Details */}
                    <div className="space-y-8 min-w-0">
                      {vacancy.description && (
                        <div>
                          <h2 className="label-mono text-xs uppercase tracking-wider text-muted-foreground mb-3">
                            Role Description
                          </h2>
                          <div className="whitespace-pre-line text-[0.95rem] leading-[1.75] text-ink/90">
                            {vacancy.description}
                          </div>
                        </div>
                      )}

                      {vacancy.requirements && (
                        <div className="border-t border-border pt-7">
                          <h2 className="label-mono text-xs uppercase tracking-wider text-muted-foreground mb-3">
                            Requirements & Qualifications
                          </h2>
                          <div className="whitespace-pre-line text-[0.95rem] leading-[1.75] text-ink/90">
                            {vacancy.requirements}
                          </div>
                        </div>
                      )}

                      {Array.isArray(vacancy.required_documents) &&
                        vacancy.required_documents.length > 0 && (
                          <div className="border-t border-border pt-7">
                            <h2 className="label-mono text-xs uppercase tracking-wider text-muted-foreground mb-3">
                              Required Documents
                            </h2>
                            <ul className="space-y-2">
                              {vacancy.required_documents.map((doc, idx) => (
                                <li
                                  key={`${doc}-${idx}`}
                                  className="flex items-start gap-2.5 text-sm text-ink"
                                >
                                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[#0A52D4]" />
                                  <span>{doc}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                      {Array.isArray(vacancy.screening_questions) &&
                        vacancy.screening_questions.length > 0 && (
                          <div className="border-t border-border pt-7">
                            <h2 className="label-mono text-xs uppercase tracking-wider text-muted-foreground mb-3">
                              Screening Questions ({vacancy.screening_questions.length})
                            </h2>
                            <p className="mb-3 text-xs text-muted-foreground">
                              Applicants will be asked to answer the following short questions:
                            </p>
                            <ol className="space-y-2 list-decimal list-inside text-sm text-ink">
                              {vacancy.screening_questions.map((q, idx) => (
                                <li key={`${idx}-${q.slice(0, 16)}`} className="leading-relaxed">
                                  {q}
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}

                      {/* Apply Action Section */}
                      <div
                        id="apply-section"
                        className="border border-[#0A52D4]/30 bg-[#0A52D4]/[0.03] p-5 sm:p-6"
                      >
                        <h2 className="text-base font-semibold text-ink">
                          Ready to apply for {vacancy.title}?
                        </h2>
                        {!showApplyPanel ? (
                          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-sm text-muted-foreground">
                              Submit your details before {formatDeadline(vacancy.deadline)}.
                            </p>
                            <button
                              type="button"
                              onClick={handleApplyClick}
                              className="inline-flex items-center justify-center border border-[#0A52D4] bg-[#0A52D4] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0] transition-colors shrink-0"
                            >
                              Apply Now
                            </button>
                          </div>
                        ) : (
                          <div className="mt-3 space-y-3 text-sm text-ink">
                            <p className="text-muted-foreground leading-relaxed">
                              Direct online application submission is being enabled for {school?.name}. Please prepare your CV and required documents listed above.
                            </p>
                            {(school?.contact_email || school?.contact_phone) && (
                              <div className="border-t border-border pt-3 space-y-1 text-xs">
                                <p className="label-mono uppercase text-muted-foreground">
                                  School Contact
                                </p>
                                {school.contact_email && (
                                  <p>
                                    Email:{" "}
                                    <a
                                      href={`mailto:${school.contact_email}?subject=${encodeURIComponent(
                                        `Application: ${vacancy.title}`
                                      )}`}
                                      className="font-semibold text-[#0A52D4] hover:underline"
                                    >
                                      {school.contact_email}
                                    </a>
                                  </p>
                                )}
                                {school.contact_phone && (
                                  <p>
                                    Phone:{" "}
                                    <a
                                      href={`tel:${school.contact_phone}`}
                                      className="font-semibold text-[#0A52D4] hover:underline"
                                    >
                                      {school.contact_phone}
                                    </a>
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Sidebar Summary */}
                    <aside className="space-y-4">
                      <div className="border border-border bg-surface p-5">
                        <p className="label-mono text-xs uppercase tracking-wider text-muted-foreground mb-4">
                          Role Summary
                        </p>
                        <dl className="space-y-3.5 text-sm">
                          <div className="border-b border-border pb-2.5">
                            <dt className="text-xs text-muted-foreground">Subject</dt>
                            <dd className="mt-0.5 font-medium text-ink">
                              {vacancy.subject || "General"}
                            </dd>
                          </div>
                          <div className="border-b border-border pb-2.5">
                            <dt className="text-xs text-muted-foreground">Class Level</dt>
                            <dd className="mt-0.5 font-medium text-ink">
                              {vacancy.class_level || "Not specified"}
                            </dd>
                          </div>
                          <div className="border-b border-border pb-2.5">
                            <dt className="text-xs text-muted-foreground">Contract Type</dt>
                            <dd className="mt-0.5 font-medium text-ink">
                              {formatContractType(vacancy.contract_type)}
                            </dd>
                          </div>
                          <div className="border-b border-border pb-2.5">
                            <dt className="text-xs text-muted-foreground">Location</dt>
                            <dd className="mt-0.5 font-medium text-ink">
                              {vacancy.location || schoolLocation || "On-site"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">
                              Application Deadline
                            </dt>
                            <dd className="mt-0.5 font-semibold text-ink">
                              {formatDeadline(vacancy.deadline)}
                            </dd>
                          </div>
                        </dl>

                        <button
                          type="button"
                          onClick={handleApplyClick}
                          className="mt-5 w-full inline-flex items-center justify-center border border-[#0A52D4] bg-[#0A52D4] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0] transition-colors"
                        >
                          Apply for this role
                        </button>

                        <button
                          type="button"
                          onClick={() => setReportOpen(true)}
                          className="mt-3 w-full inline-flex items-center justify-center gap-1.5 border border-border px-4 py-2 text-xs font-medium text-muted-foreground hover:border-red-300 hover:text-red-700 transition-colors"
                        >
                          <span aria-hidden="true">⚑</span>
                          <span>Report suspicious listing</span>
                        </button>
                      </div>
                    </aside>
                  </div>
                )}
              </Container>
            </section>
          </>
        )}
      </main>
      <LandingFooter />
      <ReportVacancyModal
        vacancy={
          vacancy
            ? {
                ...vacancy,
                school_name: school?.name || "",
              }
            : null
        }
        open={reportOpen}
        onClose={() => setReportOpen(false)}
      />
    </div>
  );
}
