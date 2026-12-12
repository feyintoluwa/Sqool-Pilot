import { useEffect, useRef } from "react";

// Stack of active tint owners so route transitions (e.g. AnimatePresence)
// never flash white between two tinted pages.
const tintStack = [];
let nextTintId = 1;

function applyTopTint() {
  const root = document.documentElement;
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }

  const top = tintStack[tintStack.length - 1];
  if (top?.color) {
    root.style.setProperty("--status-bar-tint", top.color);
    root.classList.add("status-bar-tint");
    meta.setAttribute("content", top.color);
  } else {
    root.classList.remove("status-bar-tint");
    root.style.removeProperty("--status-bar-tint");
    const baseColor =
      root.getAttribute("data-theme-base-color") ||
      (root.classList.contains("dark") ? "#080d17" : "#F4F7FC");
    meta.setAttribute("content", baseColor);
  }
}

/**
 * Paints the iOS / mobile status-bar safe area and `<meta name="theme-color">`
 * with the active header's background color so the header runs seamlessly
 * edge-to-edge behind the status bar / Dynamic Island.
 */
export default function useStatusBarTint(color) {
  const idRef = useRef(null);

  useEffect(() => {
    if (idRef.current == null) {
      idRef.current = nextTintId++;
    }
    const id = idRef.current;

    const existingIdx = tintStack.findIndex((entry) => entry.id === id);
    if (color) {
      if (existingIdx >= 0) {
        tintStack[existingIdx].color = color;
      } else {
        tintStack.push({ id, color });
      }
    } else if (existingIdx >= 0) {
      tintStack.splice(existingIdx, 1);
    }

    applyTopTint();

    return () => {
      const idx = tintStack.findIndex((entry) => entry.id === id);
      if (idx >= 0) {
        tintStack.splice(idx, 1);
      }
      applyTopTint();
    };
  }, [color]);
}
