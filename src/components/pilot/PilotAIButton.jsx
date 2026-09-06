import { useRef, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";

const STORAGE_KEY = "pilot-ai-btn-y";
const MAX_UP = 120;   // how far up it can move
const MAX_DOWN = 40;  // how far down it can move (keeps it visible)

export default function PilotAIButton({ onClick, hasUnread }) {
  const dragged = useRef(false);
  const [y, setY] = useState(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    const n = saved ? parseInt(saved, 10) : 0;
    return Number.isFinite(n) ? Math.max(-MAX_UP, Math.min(MAX_DOWN, n)) : 0;
  });

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, String(y)); } catch (_) {}
  }, [y]);

  return (
    <motion.button
      onClick={() => { if (!dragged.current) onClick(); }}
      drag="y"
      dragConstraints={{ top: -MAX_UP, bottom: MAX_DOWN }}
      dragElastic={0.1}
      dragMomentum={false}
      onDragStart={() => { dragged.current = false; }}
      onDrag={() => { dragged.current = true; }}
      onDragEnd={(_, info) => {
        setY((prev) => Math.max(-MAX_UP, Math.min(MAX_DOWN, prev + info.offset.y)));
        // reset flag shortly after so a real click later still works
        setTimeout(() => { dragged.current = false; }, 50);
      }}
      style={{ y }}
      className="fixed bottom-5 right-4 sm:right-6 z-50 flex items-center gap-1.5 bg-card border border-border text-muted-foreground hover:text-primary hover:border-primary/40 pl-2.5 pr-3.5 py-2 rounded-lg shadow-sm transition-all touch-none cursor-grab active:cursor-grabbing"
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.3 }}
    >
      <Sparkles className="h-3.5 w-3.5" />
      <span className="text-[13px] font-medium">Ask Pilot</span>
      {hasUnread && (
        <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-primary border-2 border-card" />
      )}
    </motion.button>
  );
}