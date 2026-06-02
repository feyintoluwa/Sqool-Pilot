import { useEffect, useState, useRef } from "react";
import { Wifi, WifiOff, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function NetworkStatusToast() {
  const [status, setStatus] = useState(null); // null | "offline" | "slow" | "back-online"
  const wasOffline = useRef(false);
  const slowTimer = useRef(null);

  const checkSlowConnection = () => {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!connection) return false;
    const slowTypes = ["slow-2g", "2g"];
    return slowTypes.includes(connection.effectiveType) || connection.downlink < 0.5;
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
  };

  useEffect(() => {
    // Initial check
    if (!navigator.onLine) {
      wasOffline.current = true;
      setStatus("offline");
    } else if (checkSlowConnection()) {
      setStatus("slow");
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Also listen to connection changes
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (connection) {
      connection.addEventListener("change", () => {
        if (navigator.onLine && checkSlowConnection()) {
          setStatus("slow");
        } else if (navigator.onLine) {
          setStatus(null);
        }
      });
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      clearTimeout(slowTimer.current);
    };
  }, []);

  const config = {
    offline: {
      icon: <WifiOff className="h-4 w-4" />,
      text: "You're offline. Check your internet connection.",
      bg: "bg-red-600",
    },
    slow: {
      icon: <AlertTriangle className="h-4 w-4" />,
      text: "Slow connection detected. Some features may be delayed.",
      bg: "bg-amber-500",
    },
    "back-online": {
      icon: <Wifi className="h-4 w-4" />,
      text: "Back online!",
      bg: "bg-emerald-600",
    },
  };

  const current = config[status];

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key={status}
          initial={{ y: -60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -60, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-4 py-2.5 rounded-full text-white text-sm font-medium shadow-lg ${current.bg}`}
        >
          {current.icon}
          <span>{current.text}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}