import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";

export default function PilotAIButton({ onClick, hasUnread }) {
  return (
    <motion.button
      onClick={onClick}
      className="fixed bottom-5 right-4 sm:right-6 z-50 flex items-center gap-2 bg-primary text-primary-foreground pl-3 pr-4 py-2.5 rounded-full shadow-lg hover:bg-primary/90 transition-colors"
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.97 }}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
    >
      <Sparkles className="h-4 w-4" />
      <span className="text-sm font-medium">Pilot AI</span>
      {hasUnread && (
        <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-amber-400 border-2 border-white" />
      )}
    </motion.button>
  );
}