import { useEffect } from "react";

/**
 * Paints the strip the phone reserves for its status bar with the page's
 * header colour, so a coloured header reads as one continuous band that runs
 * behind the status bar instead of starting below it.
 */
export default function useStatusBarTint(color) {
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const previous = meta?.getAttribute("content");
    if (meta) meta.setAttribute("content", color);

    const root = document.documentElement;
    root.style.setProperty("--status-bar-tint", color);
    root.classList.add("status-bar-tint");

    return () => {
      if (meta) meta.setAttribute("content", previous || "#ffffff");
      root.classList.remove("status-bar-tint");
      root.style.removeProperty("--status-bar-tint");
    };
  }, [color]);
}