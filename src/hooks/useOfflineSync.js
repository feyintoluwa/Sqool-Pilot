import { useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { getQueue, removeFromQueue } from "@/lib/offlineQueue";

/**
 * Drains the offline queue when connectivity returns.
 * Each queued item is dispatched by its id prefix to the matching backend
 * function. On success the item is removed; on failure it stays queued and
 * is retried on the next reconnect.
 */
export function useOfflineSync() {
  const syncing = useRef(false);

  useEffect(() => {
    const drain = async () => {
      if (syncing.current) return;
      if (!navigator.onLine) return;
      const queue = getQueue();
      if (queue.length === 0) return;

      syncing.current = true;
      for (const item of queue) {
        try {
          if (item.id.startsWith("attendance-")) {
            const res = await base44.functions.invoke("saveAttendance", item.data);
            if (res?.data?.success === false) throw new Error(res?.data?.error || "sync failed");
          }
          removeFromQueue(item.id);
        } catch {
          // leave in queue for the next reconnect retry
        }
      }
      syncing.current = false;
    };

    window.addEventListener("online", drain);
    // try once on mount in case we reconnected before the listener attached
    drain();
    return () => window.removeEventListener("online", drain);
  }, []);
}