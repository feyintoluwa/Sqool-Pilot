import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import LandingNav from "@/components/landing/LandingNav";
import LandingFooter from "@/components/landing/LandingFooter";
import { Container, Eyebrow } from "@/components/landing/primitives";
import ReportVacancyModal from "@/components/public/ReportVacancyModal";
import useDocumentMeta from "@/hooks/useDocumentMeta";
import {
  CONTRACT_LABELS,
  fetchPublicCareers,
  formatContractType,
  formatDeadline,
  getSchoolInitials,
} from "@/lib/publicCareersApi";

const PAGE_SIZE = 12;

export default function JobBoard() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [subject, setSubject] = useState("all");
  const [classLevel, setClassLevel] = useState("all");
  const [contractType, setContractType] = useState("all");
  const [location, setLocation] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [filterOptions, setFilterOptions] = useState({
    subjects: [],
    class_levels: [],
    locations: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reportTarget, setReportTarget] = useState(null);

  useDocumentMeta(
    "Teaching & School Jobs in Nigeria — Sqool Pilot Job Board",
    "Browse open teaching and school staff vacancies across Nigerian schools on Sqool Pilot. Filter by subject, class level, contract type, and location."
  );

  // Debounce keyword input to avoid spamming requests on weak networks
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Reset to page 1 when filters or sort change
  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, subject, classLevel, contractType, location, sort]);

  const loadJobs = useCallback(
    async (force = false) => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchPublicCareers(
          {
            mode: "job_board",
            q: debouncedQuery,
            subject,
            class_level: classLevel,
            contract_type: contractType,
            location,
            sort,
            page,
            page_size: PAGE_SIZE,
          },
          { force }
        );
        setItems(Array.isArray(data?.items) ? data.items : []);
        setTotal(Number(data?.total || 0));
        setTotalPages(Math.max(1, Number(data?.total_pages || 1)));
        if (data?.filter_options) {
          setFilterOptions({
            subjects: Array.isArray(data.filter_options.subjects)
              ? data.filter_options.subjects
              : [],
            class_levels: Array.isArray(data.filter_options.class_levels)
              ? data.filter_options.class_levels
              : [],
            locations: Array.isArray(data.filter_options.locations)
              ? data.filter_options.locations
              : [],
          });
        }
      } catch {
        setError("Could not load open jobs right now. Check your connection and try again.");
      } finally {
        setLoading(false);
      }
    },
    [debouncedQuery, subject, classLevel, contractType, location, sort, page]
  );

  useEffect(() => {
    loadJobs(false);
  }, [loadJobs]);

  const hasActiveFilters =
    Boolean(debouncedQuery) ||
    subject !== "all" ||
    classLevel !== "all" ||
    contractType !== "all" ||
    location !== "all";

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setSubject("all");
    setClassLevel("all");
    setContractType("all");
    setLocation("all");
    setPage(1);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <LandingNav />
      <main className="flex-1">
        {/* Hero & Search Bar */}
        <section className="border-b border-border py-10 sm:py-14">
          <Container>
            <div className="max-w-3xl">
              <Eyebrow className="mb-3">Sqool Pilot Job Board</Eyebrow>
              <h1 className="text-[1.75rem] leading-[1.12] font-semibold tracking-[-0.02em] text-ink sm:text-[2.5rem]">
                Open teaching &amp; school jobs
              </h1>
              <p className="mt-3 text-[0.975rem] leading-relaxed text-muted-foreground sm:text-[1.0625rem]">
                Verified vacancies posted directly by active schools on Sqool Pilot. Browse and apply with no account required.
              </p>
            </div>

            {/* Search & Filter Controls */}
            <div className="mt-7 border border-border bg-surface p-4 sm:p-5 space-y-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by job title, subject, school name, or keyword..."
                  aria-label="Search vacancies by keyword"
                  className="h-11 w-full border border-border-strong bg-background px-3.5 text-sm text-ink placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                />

                <select
                  aria-label="Sort vacancies"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="h-11 w-full border border-border-strong bg-background px-3 text-sm font-medium text-ink focus:outline-none focus:border-primary"
                >
                  <option value="newest">Sort: Newest</option>
                  <option value="closing_soon">Sort: Closing soon</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  aria-label="Filter by subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="h-10 w-full border border-border-strong bg-background px-3 text-xs font-medium text-ink focus:outline-none focus:border-primary"
                >
                  <option value="all">All Subjects</option>
                  {filterOptions.subjects.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by class level"
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  className="h-10 w-full border border-border-strong bg-background px-3 text-xs font-medium text-ink focus:outline-none focus:border-primary"
                >
                  <option value="all">All Class Levels</option>
                  {filterOptions.class_levels.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by contract type"
                  value={contractType}
                  onChange={(e) => setContractType(e.target.value)}
                  className="h-10 w-full border border-border-strong bg-background px-3 text-xs font-medium text-ink focus:outline-none focus:border-primary"
                >
                  <option value="all">All Contract Types</option>
                  {Object.entries(CONTRACT_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="h-10 w-full border border-border-strong bg-background px-3 text-xs font-medium text-ink focus:outline-none focus:border-primary"
                >
                  <option value="all">All Locations (State / City)</option>
                  {filterOptions.locations.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <p className="label-mono text-muted-foreground">
                  {loading
                    ? "Loading vacancies..."
                    : `${total} open ${total === 1 ? "vacancy" : "vacancies"} found`}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="font-semibold text-[#0A52D4] hover:underline"
                  >
                    Reset all filters
                  </button>
                )}
              </div>
            </div>
          </Container>
        </section>

        {/* Results Grid */}
        <section className="py-8 sm:py-12">
          <Container>
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="border border-border bg-surface p-5 animate-pulse space-y-3"
                  >
                    <div className="h-4 w-1/3 bg-border/60" />
                    <div className="h-5 w-3/4 bg-border/60" />
                    <div className="h-3 w-1/2 bg-border/40" />
                    <div className="h-3 w-2/3 bg-border/40" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="max-w-lg border border-border bg-surface p-6">
                <p className="text-sm font-medium text-ink">{error}</p>
                <button
                  type="button"
                  onClick={() => loadJobs(true)}
                  className="mt-4 inline-flex items-center border border-[#0A52D4] bg-[#0A52D4] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0]"
                >
                  Try again
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="max-w-xl mx-auto border border-border bg-surface p-8 text-center">
                <p className="text-base font-semibold text-ink">
                  {hasActiveFilters
                    ? "No vacancies match your current filters"
                    : "No open job board vacancies right now"}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {hasActiveFilters
                    ? "Try broadening your search keyword or clearing one of the filters."
                    : "Check back soon or browse individual school careers pages."}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="border border-[#0A52D4] bg-[#0A52D4] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0]"
                    >
                      Clear filters
                    </button>
                  )}
                  <Link
                    to="/careers"
                    className="border border-border-strong px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ink hover:border-primary hover:text-primary"
                  >
                    Browse school careers
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  {items.map((job) => {
                    const detailHref = `/careers/${job.school_slug}/${job.id}`;
                    const schoolHref = `/careers/${job.school_slug}`;
                    return (
                      <article
                        key={job.id}
                        className="flex flex-col justify-between border border-border bg-background p-5 transition-colors hover:border-[#0A52D4]"
                      >
                        <div>
                          {/* Contract & Deadline */}
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <span className="inline-block border border-[#0A52D4]/30 bg-[#0A52D4]/8 px-2 py-0.5 label-mono text-[11px] font-semibold uppercase tracking-wider text-[#0A52D4]">
                              {formatContractType(job.contract_type)}
                            </span>
                            <span className="label-mono text-[11px] text-muted-foreground">
                              Deadline: {formatDeadline(job.deadline)}
                            </span>
                          </div>

                          {/* Vacancy Title */}
                          <h2 className="text-[1.0625rem] font-semibold leading-snug text-ink">
                            <Link
                              to={detailHref}
                              className="hover:text-[#0A52D4] transition-colors"
                            >
                              {job.title}
                            </Link>
                          </h2>

                          {/* Posted by School */}
                          <div className="mt-2.5 flex items-center gap-2.5">
                            {job.school_logo_url ? (
                              <img
                                src={job.school_logo_url}
                                alt={`${job.school_name} logo`}
                                loading="lazy"
                                decoding="async"
                                className="h-7 w-7 shrink-0 object-contain border border-border bg-white p-0.5"
                              />
                            ) : (
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#0A52D4] text-[10px] font-bold text-white">
                                {getSchoolInitials(job.school_name)}
                              </div>
                            )}
                            <p className="text-xs text-muted-foreground truncate">
                              Posted by{" "}
                              <Link
                                to={schoolHref}
                                className="font-semibold text-ink hover:text-[#0A52D4] hover:underline"
                              >
                                {job.school_name}
                              </Link>
                            </p>
                          </div>

                          {/* Key Metadata Grid */}
                          <dl className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border pt-3 text-xs">
                            <div>
                              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">
                                Subject
                              </dt>
                              <dd className="mt-0.5 font-medium text-ink">
                                {job.subject || "General"}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">
                                Class Level
                              </dt>
                              <dd className="mt-0.5 font-medium text-ink">
                                {job.class_level || "Not specified"}
                              </dd>
                            </div>
                            <div className="col-span-2">
                              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">
                                Location
                              </dt>
                              <dd className="mt-0.5 font-medium text-ink">
                                {job.location || "On-site"}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        {/* Actions Footer */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                          <button
                            type="button"
                            onClick={() => setReportTarget(job)}
                            className="inline-flex items-center gap-1 text-muted-foreground hover:text-red-700 transition-colors"
                          >
                            <span aria-hidden="true">⚑</span>
                            <span>Report listing</span>
                          </button>

                          <div className="flex items-center gap-3">
                            <Link
                              to={schoolHref}
                              className="text-muted-foreground hover:text-ink transition-colors"
                            >
                              School page
                            </Link>
                            <Link
                              to={detailHref}
                              className="inline-flex items-center border border-[#0A52D4] bg-[#0A52D4] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0] transition-colors"
                            >
                              View &amp; Apply →
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <nav
                    aria-label="Job board pagination"
                    className="mt-8 flex items-center justify-between gap-4 border-t border-border pt-5"
                  >
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="border border-border-strong px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ink hover:border-primary hover:text-primary disabled:opacity-40 disabled:pointer-events-none"
                    >
                      ← Previous
                    </button>

                    <span className="label-mono text-xs text-muted-foreground">
                      Page {page} of {totalPages}
                    </span>

                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(totalPages, p + 1));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="border border-border-strong px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ink hover:border-primary hover:text-primary disabled:opacity-40 disabled:pointer-events-none"
                    >
                      Next →
                    </button>
                  </nav>
                )}
              </>
            )}
          </Container>
        </section>
      </main>
      <LandingFooter />

      <ReportVacancyModal
        vacancy={reportTarget}
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
      />
    </div>
  );
}
