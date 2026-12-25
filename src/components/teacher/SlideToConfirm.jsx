import { useRef, useState, useEffect } from "react";
import { ArrowRight } from "@/lib/icons";

/**
 * A slide-to-confirm gesture track styled to match the Sqool Pilot Royal Blue
 * Stitch clock-in bar. The user drags the handle from left to right (or presses
 * Enter / Space / ArrowRight when focused); when it reaches ~85% of the track
 * width, onComplete fires. Pass a changing `resetTrigger` to snap back.
 */
export default function SlideToConfirm({
  label = "Swipe to clock in",
  completeLabel = "Verifying…",
  onComplete,
  disabled = false,
  resetTrigger = 0,
  icon: Icon = ArrowRight,
  trackClassName = "",
  fillClassName = "",
  thumbClassName = "",
}) {
  const trackRef = useRef(null);
  const [slide, setSlide] = useState(0);
  const [maxSlide, setMaxSlide] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [completed, setCompleted] = useState(false);
  const maxSlideRef = useRef(0);
  const slideRef = useRef(0); // tracks live drag position without waiting for re-render

  useEffect(() => {
    setSlide(0);
    slideRef.current = 0;
    setCompleted(false);
  }, [resetTrigger]);

  const measureMaxSlide = () => {
    const width = trackRef.current?.offsetWidth ?? 0;
    const max = Math.max(0, width - 56); // 48px handle + 4px left + 4px right padding
    maxSlideRef.current = max;
    setMaxSlide(max || 1);
    return max;
  };

  const triggerComplete = () => {
    const max = measureMaxSlide();
    setCompleted(true);
    setSlide(max);
    slideRef.current = max;
    onComplete?.();
  };

  const onPointerDown = (e) => {
    if (disabled || completed) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    measureMaxSlide();
    setDragging(true);
  };

  const onPointerMove = (e) => {
    if (!dragging || disabled || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const delta = e.clientX - rect.left - 28;
    const clamped = Math.max(0, Math.min(delta, maxSlideRef.current));
    slideRef.current = clamped;
    setSlide(clamped);
  };

  const finish = () => {
    if (!dragging) return;
    setDragging(false);
    // Read from ref — state may not have committed the last move yet
    if (maxSlideRef.current > 0 && slideRef.current >= maxSlideRef.current * 0.85) {
      triggerComplete();
    } else {
      setSlide(0);
      slideRef.current = 0;
    }
  };

  const onKeyDown = (e) => {
    if (disabled || completed) return;
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
      e.preventDefault();
      triggerComplete();
    }
  };

  const progressPct = completed
    ? 100
    : Math.max(0, Math.min(100, Math.round((slide / Math.max(1, maxSlide)) * 100)));

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progressPct}
      aria-disabled={disabled ? true : undefined}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={onKeyDown}
      className={`relative w-full h-14 bg-[#EDEDF8] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center select-none overflow-hidden rounded-full touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A52D4] focus-visible:ring-offset-2 ${
        disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
      } ${trackClassName}`}
    >
      <div
        className={`absolute inset-y-0 left-0 bg-[#DBE1FF] dark:bg-[#334477] rounded-full transition-colors duration-100 pointer-events-none ${fillClassName}`}
        style={{
          width: completed ? "100%" : slide > 0 ? `${slide + 52}px` : "0px",
        }}
      />
      <span className="relative z-10 font-semibold text-[14px] leading-[18px] tracking-[0.1px] text-[#434654] dark:text-[#C3C6D7] pl-10 pr-4 pointer-events-none select-none truncate">
        {completed ? completeLabel || label : label}
      </span>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        className={`absolute left-1 top-1 bottom-1 w-12 h-12 bg-[#0A52D4] text-white flex items-center justify-center z-20 rounded-full transition-colors duration-100 ${
          disabled ? "opacity-70 cursor-not-allowed" : "cursor-grab active:cursor-grabbing hover:bg-[#003CA4]"
        } ${thumbClassName}`}
        style={{ transform: `translateX(${slide}px)`, touchAction: "none" }}
      >
        <Icon className="h-5 w-5" />
      </div>
    </div>
  );
}
