import { useEffect, useState, useRef } from "react";
import { WifiOff, Wifi, AlertTriangle, RefreshCw, ChevronDown, ChevronUp } from "@/lib/icons";
import { motion, AnimatePresence } from "framer-motion";
import { getQueue } from "@/lib/offlineQueue";
import { useOfflineSync } from "@/hooks/useOfflineSync";

export default function NetworkStatusToast() {
  const [status, setStatus] = useState(null); // null | "offline" | "slow" | "back-online"
  const [queue, setQueue] = useState([]);
  const [expanded, setExpanded] = useState(false);
  const wasOffline = useRef(false);
  const slowTimer = useRef(null);

  useOfflineSync();

  const refreshQueue = () => setQueue(getQueue());

  const checkSlowConnection = () => {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!connection) return false;
    return ["slow-2g", "2g"].includes(connection.effectiveType) || connection.downlink < 0.5;
  };

  const handleOnline = () => {
    clearTimeout(slowTimer.current);
    if (wasOffline.current) {
      setStatus("back-online");
      setExpanded(false);
      wasOffline.current = false;
      slowTimer.current = setTimeout(() => setStatus(null), 3000);
    } else if (checkSlowConnection()) {
      setStatus("slow");
      slowTimer.current = setTimeout(() => setStatus(null), 4000);
    } else {
      setStatus(null);
    }
  };

  const handleOffline = () => {
    clearTimeout(slowTimer.current);
    wasOffline.current = true;
    setStatus("offline");
    refreshQueue();
  };

  useEffect(() => {
    if (!navigator.onLine) {
      wasOffline.current = true;
      setStatus("offline");
      refreshQueue();
    } else if (checkSlowConnection()) {
      setStatus("slow");
      slowTimer.current = setTimeout(() => setStatus(null), 4000);
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("offline-queue-update", refreshQueue);

    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (connection) {
      connection.addEventListener("change", () => {
        if (navigator.onLine && checkSlowConnection()) {
          setStatus("slow");
          slowTimer.current = setTimeout(() => setStatus(null), 4000);
        } else if (navigator.onLine) setStatus(null);
      });
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("offline-queue-update", refreshQueue);
      clearTimeout(slowTimer.current);
    };
  }, []);

  // Group queue by label for display
  const grouped = queue.reduce((acc, item) => {
    const key = item.label || "Pending changes";
    if (!acc[key]) acc[key] = 0;
    acc[key]++;
    return acc;
  }, {});

  const totalPending = queue.length;

  return (
    <AnimatePresence>
      {status === "back-online" && (
        <motion.div
          key="back-online"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-1/2 -translate-x-1/2 z-[115] bg-emerald-600 text-white text-xs font-semibold flex items-center gap-2 px-4 py-2 rounded-none shadow-xl"
        >
          <Wifi className="h-3.5 w-3.5 shrink-0" />
          <span>Back online — syncing…</span>
          <RefreshCw className="h-3 w-3 animate-spin" />
        </motion.div>
      )}

      {status === "slow" && (
        <motion.div
          key="slow"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          onClick={() => setStatus(null)}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-1/2 -translate-x-1/2 z-[115] bg-amber-600 text-white text-xs font-semibold flex items-center gap-2 px-4 py-2 rounded-none shadow-xl cursor-pointer touch-manipulation"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Slow connection detected</span>
        </motion.div>
      )}

      {status === "offline" && (
        <motion.div
          key="offline"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: "spring", stiffness: 280, damping: 28 }}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-1/2 -translate-x-1/2 z-[115] shadow-2xl rounded-none overflow-hidden min-w-[280px] max-w-[90vw]"
        >
          {/* Queue detail rows — shown above the pill when expanded */}
          <AnimatePresence>
            {expanded && Object.entries(grouped).length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-card border border-border border-b-0 rounded-t-2xl overflow-hidden"
              >
                {Object.entries(grouped).map(([label, count]) => (
                  <div key={label} className="flex items-center justify-between px-4 py-2.5 gap-4 border-b border-border last:border-b-0">
                    <span className="text-xs font-semibold text-foreground">{label}</span>
                    <span className="shrink-0 text-[10px] font-bold bg-secondary text-secondary-foreground rounded-md px-2.5 py-0.5 border border-border">
                      {count} unsynced
                    </span>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main offline pill */}
          <button
            onClick={() => totalPending > 0 && setExpanded((e) => !e)}
            className="w-full bg-red-600 text-white flex items-center justify-between px-4 py-2 gap-3 rounded-2xl"
            style={{ borderTopLeftRadius: expanded && totalPending > 0 ? 0 : undefined, borderTopRightRadius: expanded && totalPending > 0 ? 0 : undefined }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span className="text-xs font-semibold">You are offline</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {totalPending > 0 && (
                <span className="text-[10px] font-bold bg-white/20 rounded-md px-2 py-0.5">
                  {totalPending} pending
                </span>
              )}
              {totalPending > 0 && (
                expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />
              )}
            </div>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}