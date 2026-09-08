const TERM_LABELS = {
  term_1: { label: "1st Term", value: "term_1" },
  term_2: { label: "2nd Term", value: "term_2" },
  term_3: { label: "3rd Term", value: "term_3" },
};

/**
 * Resolve the active term for an academic year.
 * 1. An explicitly active term wins.
 * 2. Otherwise the term whose date range contains today.
 * 3. Falls back to the first term.
 * Returns { value: "term_1"|"term_2"|"term_3", label, ...term } or null.
 */
export function resolveActiveTerm(year) {
  if (!year?.terms?.length) return null;
  const today = new Date().toISOString().slice(0, 10);

  const active = year.terms.find((t) => t.is_active);
  if (active) {
    const key = Object.keys(TERM_LABELS).find((k) =>
      TERM_LABELS[k].label.toLowerCase() === (active.name || "").toLowerCase()
    );
    return { ...active, value: key || "term_1", label: active.name };
  }

  const current = year.terms.find((t) =>
    t.start_date && t.end_date && today >= t.start_date && today <= t.end_date
  );
  if (current) {
    const key = Object.keys(TERM_LABELS).find((k) =>
      TERM_LABELS[k].label.toLowerCase() === (current.name || "").toLowerCase()
    );
    return { ...current, value: key || "term_1", label: current.name };
  }

  const first = year.terms[0];
  return { ...first, value: "term_1", label: first.name };
}

/** Convenience: just the term value string, defaulting to term_1. */
export function getActiveTermValue(year) {
  return resolveActiveTerm(year)?.value || "term_1";
}