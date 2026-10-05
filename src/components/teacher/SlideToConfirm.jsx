import { useRef, useState, useEffect } from "react";
import { ChevronRight } from "@/lib/icons";

/**
 * A slide-to-confirm gesture track. The user drags the thumb from left to
 * right; when it reaches ~90% of the track width, onComplete fires.
 * Pass a changing `resetTrigger` to snap the thumb back to the start.
 */
export default function SlideToConfirm({
  label,
  completeLabel,
  onComplete,
  disabled,
  resetTrigger = 0,
  icon: Icon = ChevronRight,
}) {
  const trackRef = useRef(null);
  const [slide, setSlide] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [completed, setCompleted] = useState(false);
  const maxSlideRef = useRef(0);
  const slideRef = useRef(0); // tracks live drag position without waiting for re-render

  useEffect(() => {
    setSlide(0);
    slideRef.current = 0;
    setCompleted(false);
  }, [resetTrigger]);

  const onPointerDown = (e) => {
    if (disabled || completed) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setDragging(true);
    maxSlideRef.current = trackRef.current.offsetWidth - 56; // thumb 48 + 8 padding
  };

  const onPointerMove = (e) => {
    if (!dragging || disabled) return;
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
    if (slideRef.current >= maxSlideRef.current * 0.9) {
      setCompleted(true);
      setSlide(maxSlideRef.current);
      slideRef.current = maxSlideRef.current;
      onComplete?.();
    } else {
      setSlide(0);
      slideRef.current = 0;
    }
  };

  return (
    <div ref={trackRef} className="relative h-14 rounded-full bg-muted overflow-hidden select-none">
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-primary/20"
        style={{ width: `${slide + 52}px` }}
      />
      <div className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-muted-foreground pointer-events-none">
        {completed ? completeLabel || label : label}
      </div>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        className={`absolute top-1 left-1 h-12 w-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-md ${
          disabled ? "opacity-50 cursor-not-allowed" : "cursor-grab active:cursor-grabbing"
        }`}
        style={{ transform: `translateX(${slide}px)`, touchAction: "none" }}
      >
        <Icon className="h-5 w-5" />
      </div>
    </div>
  );
}