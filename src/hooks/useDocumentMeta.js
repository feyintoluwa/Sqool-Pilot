import { useEffect } from "react";

/**
 * Sets the page title and meta description while a public page is mounted,
 * restoring the previous values when it unmounts.
 */
export default function useDocumentMeta(title, description) {
  useEffect(() => {
    const prevTitle = document.title;
    const tag = document.querySelector('meta[name="description"]');
    const prevDescription = tag?.getAttribute("content") ?? null;

    document.title = title;
    if (tag && description) tag.setAttribute("content", description);

    return () => {
      document.title = prevTitle;
      if (tag && prevDescription !== null) tag.setAttribute("content", prevDescription);
    };
  }, [title, description]);
}