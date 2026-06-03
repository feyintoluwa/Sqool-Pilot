import { useEffect, useState, useRef } from "react";
import { WifiOff, Wifi, AlertTriangle, RefreshCw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { getQueue } from "@/lib/offlineQueue";

export default function NetworkStatusToast() {
  const [status, setStatus] = useState(null); // null | "offline" | "slow" | "back-online"
  const [queue, setQueue] = useState([]);
  const wasOffline = useRef(false);
  const slowTimer = useRef(null);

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
      wasOffline.current = false;
      slowTimer.current = setTimeout(() => setStatus(null), 3000);
    } else if (checkSlowConnection()) {
      setStatus("slow");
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
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("offline-queue-update", refreshQueue);

    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (connection) {
      connection.addEventListener("change", () => {
        if (navigator.onLine && checkSlowConnection()) setStatus("slow");
        else if (navigator.onLine) setStatus(null);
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

  if (status === "back-online") {
    return (
      <AnimatePresence>
        <motion.div
          key="back-online"
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="fixed top-0 left-0 right-0 z-[9999] bg-emerald-600 text-white text-sm font-medium flex items-center gap-2 px-4 py-2.5"
        >
          <Wifi className="h-4 w-4 shrink-0" />
          <span>Back online — syncing changes…</span>
          <RefreshCw className="h-3.5 w-3.5 ml-1 animate-spin" />
        </motion.div>
      </AnimatePresence>
    );
  }

  if (status === "slow") {
    return (
      <AnimatePresence>
        <motion.div
          key="slow"
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="fixed top-0 left-0 right-0 z-[9999] bg-amber-500 text-white text-sm font-medium flex items-center gap-2 px-4 py-2.5"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Slow connection — some features may be delayed</span>
        </motion.div>
      </AnimatePresence>
    );
  }

  if (status === "offline") {
    const totalPending = queue.length;
    return (
      <AnimatePresence>
        <motion.div
          key="offline"
          initial={{ y: -80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -80, opacity: 0 }}
          transition={{ type: "spring", stiffness: 280, damping: 28 }}
          className="fixed top-0 left-0 right-0 z-[9999] shadow-lg"
        >
          {/* Main offline bar */}
          <div className="bg-red-600 text-white flex items-center justify-between px-4 py-2.5 gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span className="text-sm font-semibold">You are offline — changes will sync when reconnected</span>
            </div>
            {totalPending > 0 && (
              <span className="shrink-0 text-sm font-bold text-white/90">
                {totalPending} pending
              </span>
            )}
          </div>

          {/* Queue detail rows */}
          {Object.entries(grouped).map(([label, count]) => (
            <div
              key={label}
              className="bg-card border-b border-border flex items-center justify-between px-4 py-2.5 gap-3"
            >
              <span className="text-sm font-semibold text-foreground">{label}</span>
              <span className="shrink-0 text-xs font-semibold bg-secondary text-secondary-foreground rounded-full px-3 py-1 border border-border">
                {count} unsynced
              </span>
            </div>
          ))}
        </motion.div>
      </AnimatePresence>
    );
  }

  return null;
}