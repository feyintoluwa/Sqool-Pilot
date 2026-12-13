import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import LandingNav from "@/components/landing/LandingNav";
import LandingFooter from "@/components/landing/LandingFooter";
import { Container, Eyebrow } from "@/components/landing/primitives";
import useDocumentMeta from "@/hooks/useDocumentMeta";
import {
  fetchPublicCareers,
  getSchoolInitials,
} from "@/lib/publicCareersApi";

export default function PublicCareersIndex() {
  const [schools, setSchools] = useState([]);
  const [totalOpen, setTotalOpen] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useDocumentMeta(
    "School Careers — Sqool Pilot",
    "Browse open teaching and school staff vacancies at schools using Sqool Pilot across Nigeria."
  );

  const loadDirectory = async (force = false) => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchPublicCareers({ mode: "directory" }, { force });
      setSchools(Array.isArray(data?.schools) ? data.schools : []);
      setTotalOpen(Number(data?.total_open_vacancies || 0));
    } catch {
      setError("Could not load open school vacancies. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDirectory(false);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return schools;
    return schools.filter((s) => {
      const hay = `${s.name} ${s.city} ${s.state} ${s.motto}`.toLowerCase();
      return hay.includes(q);
    });
  }, [schools, query]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <LandingNav />
      <main className="flex-1">
        <section className="border-b border-border py-10 sm:py-16">
          <Container>
            <div className="max-w-3xl">
              <Eyebrow className="mb-3">School Careers</Eyebrow>
              <h1 className="text-[1.75rem] leading-[1.12] font-semibold tracking-[-0.02em] text-ink sm:text-[2.5rem]">
                Find open roles at Nigerian schools
              </h1>
              <p className="mt-3 text-[0.975rem] leading-relaxed text-muted-foreground sm:text-[1.0625rem]">
                Explore schools currently hiring teachers and staff. No account required to browse openings.
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by school name, city, or state..."
                  aria-label="Search schools hiring"
                  className="h-11 w-full sm:max-w-md border border-border-strong bg-background px-3.5 text-sm text-ink placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                />
                {!loading && !error && (
                  <p className="label-mono text-xs text-muted-foreground">
                    {totalOpen} open {totalOpen === 1 ? "role" : "roles"} across {schools.length}{" "}
                    {schools.length === 1 ? "school" : "schools"}
                  </p>
                )}
              </div>
            </div>
          </Container>
        </section>

        <section className="py-10 sm:py-14">
          <Container>
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="border border-border bg-surface p-5 animate-pulse space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-11 w-11 bg-border/60 shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-3/4 bg-border/60" />
                        <div className="h-3 w-1/2 bg-border/40" />
                      </div>
                    </div>
                    <div className="h-3 w-2/3 bg-border/40" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="border border-border bg-surface p-6 max-w-lg">
                <p className="text-sm text-ink font-medium">{error}</p>
                <button
                  type="button"
                  onClick={() => loadDirectory(true)}
                  className="mt-4 inline-flex items-center justify-center border border-primary bg-primary px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-primary-deep transition-colors"
                >
                  Try again
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="border border-border bg-surface p-8 text-center max-w-xl mx-auto">
                <p className="text-base font-semibold text-ink">
                  {query.trim()
                    ? "No hiring schools match your search."
                    : "No open school vacancies right now."}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {query.trim()
                    ? "Try a different school name, city, or state."
                    : "Check back soon as schools publish new teaching and staff roles."}
                </p>
                {query.trim() && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="mt-4 inline-flex items-center border border-border-strong px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ink hover:border-primary hover:text-primary"
                  >
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((school) => {
                  const loc = [school.city, school.state].filter(Boolean).join(", ");
                  return (
                    <Link
                      key={school.id}
                      to={`/careers/${school.slug}`}
                      className="group flex flex-col justify-between border border-border bg-background p-5 transition-colors hover:border-primary"
                    >
                      <div>
                        <div className="flex items-start gap-3.5">
                          {school.logo_url ? (
                            <img
                              src={school.logo_url}
                              alt={`${school.name} logo`}
                              loading="lazy"
                              decoding="async"
                              className="h-12 w-12 shrink-0 object-contain border border-border bg-white p-1"
                            />
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-border bg-[#0A52D4] text-sm font-bold text-white">
                              {getSchoolInitials(school.name)}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h2 className="text-base font-semibold text-ink group-hover:text-primary transition-colors line-clamp-2">
                              {school.name}
                            </h2>
                            {loc && (
                              <p className="mt-0.5 text-xs text-muted-foreground truncate">
                                {loc}
                              </p>
                            )}
                          </div>
                        </div>
                        {school.motto && (
                          <p className="mt-3 text-xs text-muted-foreground line-clamp-2">
                            {school.motto}
                          </p>
                        )}
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-border pt-3">
                        <span className="label-mono text-xs font-semibold text-[#0A52D4]">
                          {school.open_vacancies_count}{" "}
                          {school.open_vacancies_count === 1 ? "open role" : "open roles"}
                        </span>
                        <span className="text-xs font-semibold text-ink group-hover:text-primary">
                          View openings →
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </Container>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
