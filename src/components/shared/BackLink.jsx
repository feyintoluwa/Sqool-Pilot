import { Link, useNavigate } from "react-router-dom";

/**
 * True when the user reached this page from another page inside the app
 * (react-router stores the position of each entry in history.state.idx).
 */
export function canGoBackInApp() {
  if (typeof window === "undefined") return false;
  const idx = window.history?.state?.idx;
  return typeof idx === "number" && idx > 0;
}

/** Returns a function that goes to the previous page, or `fallback` when there is none. */
export function useGoBack(fallback = "/") {
  const navigate = useNavigate();
  return () => {
    if (canGoBackInApp()) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}

/**
 * Back button that always returns to the page the user came from.
 * `to` is only the fallback for when the page was opened directly
 * (no previous in-app page), so the link still works and is crawlable.
 */
export default function BackLink({ to, children, onClick, ...props }) {
  const navigate = useNavigate();
  return (
    <Link
      to={to}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        if (canGoBackInApp()) {
          e.preventDefault();
          navigate(-1);
        }
      }}
    >
      {children}
    </Link>
  );
}
