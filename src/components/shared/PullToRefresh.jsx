import { useState, useRef, useEffect } from "react";
import { RefreshCw } from "lucide-react";

const THRESHOLD = 72; // px pulled before trigger
const MAX_PULL = 100;

export default function PullToRefresh({ onRefresh, children }) {
  const [pullY, setPullY] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef(null);
  const containerRef = useRef(null);

  // Refs to avoid re-attaching listeners on every state change
  const pullYRef = useRef(0);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => { pullYRef.current = pullY; }, [pullY]);
  useEffect(() => { refreshingRef.current = refreshing; }, [refreshing]);
  useEffect(() => { onRefreshRef.current = onRefresh; });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Find the nearest scrollable ancestor — that's the real scroll container
    // (e.g. the <main> in DashboardLayout), not this div.
    let parent = el.parentElement;
    while (parent && parent !== document.body) {
      const style = window.getComputedStyle(parent);
      const isScrollable =
        (style.overflowY === "auto" || style.overflowY === "scroll") &&
        parent.scrollHeight > parent.clientHeight;
      if (isScrollable) break;
      parent = parent.parentElement;
    }
    const scrollEl = parent && parent !== document.body ? parent : null;

    // Unified scroll-top check that works whether the scroll container is
    // the matched ancestor element OR the window/body (when no scrollable
    // ancestor was found — e.g. the layout lets the body scroll).
    const getScrollTop = () => {
      if (scrollEl) return scrollEl.scrollTop;
      return window.scrollY || document.documentElement.scrollTop || 0;
    };

    const onTouchStart = (e) => {
      if (getScrollTop() === 0) {
        startY.current = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e) => {
      if (startY.current === null || refreshingRef.current) return;
      const delta = e.touches[0].clientY - startY.current;
      // Only intercept when the page is actually at the top
      if (delta > 0 && getScrollTop() === 0) {
        e.preventDefault();
        setPullY(Math.min(delta, MAX_PULL));
      }
    };

    const onTouchEnd = async () => {
      if (pullYRef.current >= THRESHOLD && !refreshingRef.current) {
        setRefreshing(true);
        setPullY(THRESHOLD);
        await onRefreshRef.current?.();
        setRefreshing(false);
      }
      setPullY(0);
      startY.current = null;
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  const progress = Math.min(pullY / THRESHOLD, 1);
  const showing = pullY > 4 || refreshing;

  return (
    <div ref={containerRef}>
      {/* Pull indicator */}
      <div
        className="flex items-center justify-center overflow-hidden transition-all duration-200"
        style={{ height: showing ? Math.min(pullY, MAX_PULL) : 0 }}
      >
        <RefreshCw
          className={`h-5 w-5 text-primary transition-transform ${refreshing ? "animate-spin" : ""}`}
          style={{ transform: `rotate(${progress * 360}deg)` }}
        />
      </div>
      {children}
    </div>
  );
}