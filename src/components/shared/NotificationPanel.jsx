import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell, X, Megaphone, Award, Receipt, ClipboardCheck, Camera, CheckCircle2, Trash2,
} from "@/lib/icons";
import { formatDistanceToNow } from "date-fns";
import { useNotifications } from "@/hooks/useNotifications";
import { cn } from "@/lib/utils";

const iconMap = {
  notice: { Icon: Megaphone, bg: "bg-primary/15 dark:bg-primary/20", color: "text-primary" },
  grade: { Icon: Award, bg: "bg-success/15 dark:bg-success/20", color: "text-success" },
  fee: { Icon: Receipt, bg: "bg-warning/15 dark:bg-warning/20", color: "text-warning" },
  attendance: { Icon: ClipboardCheck, bg: "bg-primary/15 dark:bg-primary/20", color: "text-primary" },
  photo: { Icon: Camera, bg: "bg-primary/15 dark:bg-primary/20", color: "text-primary" },
  generic: { Icon: Bell, bg: "bg-primary/10", color: "text-primary" },
};

export default function NotificationPanel({ open, onClose, allowDesktop = false }) {
  const navigate = useNavigate();
  const { notifications, unreadNotifications, totalUnread, markOneRead, markAllRead } = useNotifications();

  const handleTap = (n) => {
    if (!n.is_read) markOneRead(n.id);
    onClose();
    if (n.link) navigate(n.link);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className={cn(
              "fixed inset-0 bg-black/40 backdrop-blur-sm z-[90]",
              !allowDesktop && "lg:hidden"
            )}
            onClick={onClose}
          />

          {/* Sheet */}
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className={cn(
              "fixed bottom-0 left-0 right-0 z-[100] bg-card rounded-none border-t border-border shadow-2xl flex flex-col",
              allowDesktop ? "lg:left-auto lg:right-6 lg:bottom-6 lg:w-[400px] lg:border" : "lg:hidden"
            )}
            style={{ maxHeight: "80vh", paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            {/* Drag handle */}
            <div className="flex justify-center pt-2 pb-1 shrink-0">
              <div className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border shrink-0">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-primary" />
                <span className="font-bold text-base text-foreground">Notifications</span>
                {totalUnread > 0 && (
                  <span className="text-[10px] font-bold bg-primary text-primary-foreground rounded-md px-2 py-0.5">
                    {totalUnread > 9 ? "9+" : totalUnread}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {unreadNotifications.length > 0 && (
                  <button
                    onClick={() => markAllRead()}
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors px-2 py-1.5 rounded-lg hover:bg-muted"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                  aria-label="Close"
                >
                  <X className="h-5 w-5 text-muted-foreground" />
                </button>
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto scrollbar-thin">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
                  <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                    <Bell className="h-7 w-7 text-muted-foreground/50" />
                  </div>
                  <span className="text-sm font-medium">No notifications yet</span>
                  <span className="text-xs text-muted-foreground/70">You'll see updates here as they happen</span>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {notifications.map((n) => {
                    const { Icon, bg, color } = iconMap[n.type] || iconMap.generic;
                    return (
                      <button
                        key={n.id}
                        onClick={() => handleTap(n)}
                        className={cn(
                          "w-full flex items-start gap-3 px-4 py-3.5 hover:bg-muted/40 transition-colors text-left",
                          !n.is_read && "bg-primary/5"
                        )}
                      >
                        <div className={cn("shrink-0 h-9 w-9 rounded-full flex items-center justify-center mt-0.5", bg)}>
                          <Icon className={cn("h-4 w-4", color)} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-foreground leading-snug">{n.title}</p>
                            {!n.is_read && (
                              <span className="shrink-0 h-2 w-2 rounded-full bg-primary mt-1.5" />
                            )}
                          </div>
                          {n.message && (
                            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{n.message}</p>
                          )}
                          <p className="text-[11px] text-muted-foreground/70 mt-1">
                            {n.created_date ? formatDistanceToNow(new Date(n.created_date), { addSuffix: true }) : ""}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}