import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  buildSchoolIntro,
  fetchPublicCareers,
  formatContractType,
  formatDeadline,
  getSchoolInitials,
} from "@/lib/publicCareersApi";

const HEIGHT_MESSAGE_TYPE = "SQOOL_PILOT_CAREERS_HEIGHT";

export default function EmbedCareers() {
  const { schoolSlug } = useParams();
  const rootRef = useRef(null);
  const lastSentHeightRef = useRef(0);

  const [school, setSchool] = useState(null);
  const [vacancies, setVacancies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  const postHeight = useCallback(() => {
    if (typeof window === "undefined" || window.parent === window) return;
    const node = rootRef.current;
    const measured = node
      ? Math.ceil(node.getBoundingClientRect().height)
      : Math.ceil(document.documentElement.scrollHeight || document.body.scrollHeight || 0);
    if (measured > 0 && measured !== lastSentHeightRef.current) {
      lastSentHeightRef.current = measured;
      try {
        window.parent.postMessage(
          {
            type: HEIGHT_MESSAGE_TYPE,
            slug: schoolSlug || "",
            height: measured,
          },
          "*"
        );
      } catch {
        // Ignore cross-origin postMessage errors if parent restricts messaging
      }
    }
  }, [schoolSlug]);

  const loadCareers = useCallback(
    async (force = false) => {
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
        setError("Could not load open vacancies right now.");
      } finally {
        setLoading(false);
      }
    },
    [schoolSlug]
  );

  useEffect(() => {
    loadCareers(false);
  }, [loadCareers]);

  // Keep parent iframe height automatically synced with content height
  useEffect(() => {
    const node = rootRef.current;
    postHeight();
    const raf = requestAnimationFrame(postHeight);

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined" && node) {
      resizeObserver = new ResizeObserver(() => postHeight());
      resizeObserver.observe(node);
    }

    let mutationObserver = null;
    if (typeof MutationObserver !== "undefined" && node) {
      mutationObserver = new MutationObserver(() => postHeight());
      mutationObserver.observe(node, { childList: true, subtree: true, attributes: true });
    }

    const onResize = () => postHeight();
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      if (resizeObserver) resizeObserver.disconnect();
      if (mutationObserver) mutationObserver.disconnect();
    };
  }, [postHeight, loading, vacancies.length, notFound, error]);

  const effectiveSlug = school?.slug || schoolSlug;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const locationText = school
    ? [school.city, school.state].filter(Boolean).join(", ")
    : "";

  return (
    <div
      ref={rootRef}
      className="bg-white text-slate-900 font-sans antialiased p-4 sm:p-5"
    >
      {loading ? (
        <div className="space-y-3 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 bg-slate-200 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-48 bg-slate-200" />
              <div className="h-3 w-32 bg-slate-100" />
            </div>
          </div>
          <div className="border border-slate-200 p-4 space-y-2">
            <div className="h-4 w-2/3 bg-slate-200" />
            <div className="h-3 w-1/2 bg-slate-100" />
          </div>
        </div>
      ) : notFound ? (
        <div className="border border-slate-200 p-5 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">Careers page not found</p>
          <p className="mt-1 text-xs text-slate-500">
            Check that the school slug in the embed URL is correct.
          </p>
        </div>
      ) : error ? (
        <div className="border border-slate-200 p-5 text-sm text-slate-700">
          <p className="font-medium text-slate-900">{error}</p>
          <button
            type="button"
            onClick={() => loadCareers(true)}
            className="mt-3 inline-flex items-center border border-[#0A52D4] bg-[#0A52D4] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#0842B0]"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Minimal School Header */}
          <div className="flex items-start gap-3 border-b border-slate-200 pb-4">
            {school.logo_url ? (
              <img
                src={school.logo_url}
                alt={`${school.name} logo`}
                onLoad={postHeight}
                className="h-12 w-12 shrink-0 object-contain border border-slate-200 bg-white p-1"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center bg-[#0A52D4] text-sm font-bold text-white">
                {getSchoolInitials(school.name)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="text-base sm:text-lg font-semibold text-slate-900 leading-tight">
                  {school.name} — Open Vacancies
                </h1>
                <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                  {vacancies.length} {vacancies.length === 1 ? "role" : "roles"}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {buildSchoolIntro(school)}
              </p>
            </div>
          </div>

          {/* Minimal Vacancy List */}
          {vacancies.length === 0 ? (
            <div className="border border-slate-200 bg-slate-50 p-5 text-center">
              <p className="text-sm font-medium text-slate-800">
                No open vacancies at the moment.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Please check back later for new openings.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {vacancies.map((v) => {
                const detailUrl = `${origin}/careers/${effectiveSlug}/${v.id}`;
                return (
                  <a
                    key={v.id}
                    href={detailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col justify-between border border-slate-200 bg-white p-4 transition-colors hover:border-[#0A52D4]"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="inline-block border border-[#0A52D4]/30 bg-[#0A52D4]/8 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0A52D4]">
                          {formatContractType(v.contract_type)}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          Closes {formatDeadline(v.deadline)}
                        </span>
                      </div>

                      <h2 className="text-sm sm:text-[0.95rem] font-semibold text-slate-900 group-hover:text-[#0A52D4] transition-colors">
                        {v.title}
                      </h2>

                      <p className="mt-1.5 text-xs text-slate-600">
                        {[v.subject || "General", v.class_level]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                      <span className="text-slate-500 truncate pr-2">
                        {v.location || locationText || "On-site"}
                      </span>
                      <span className="shrink-0 font-semibold text-[#0A52D4]">
                        View & Apply ↗
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
