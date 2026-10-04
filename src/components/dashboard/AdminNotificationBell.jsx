import { useState, useRef, useEffect, useMemo } from "react";
import { Bell, X, AlertTriangle, CreditCard, ClipboardList, CheckCircle2, Users, Trash2 } from "@/lib/icons";
import { formatDistanceToNow } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";

const STORAGE_KEY = "admin_notifications_cleared";

function buildNotifications({ students, attendance, feeRecords, gradeEntries, classes }) {
  const notes = [];

  // Low attendance warnings — students below 75% this term
  if (attendance.length && students.length) {
    const studentAttMap = {};
    attendance.forEach((a) => {
      if (!studentAttMap[a.student_id]) studentAttMap[a.student_id] = { present: 0, total: 0, class_id: a.class_id };
      studentAttMap[a.student_id].total++;
      if (["present", "late"].includes(a.status)) studentAttMap[a.student_id].present++;
    });
    const classMap = Object.fromEntries(classes.map((c) => [c.id, c.name]));
    Object.entries(studentAttMap).forEach(([sid, val]) => {
      const rate = val.total > 0 ? Math.round((val.present / val.total) * 100) : 100;
      if (rate < 75 && val.total >= 5) {
        const student = students.find((s) => s.id === sid);
        if (student) {
          const className = classMap[val.class_id] || "";
          notes.push({
            id: `low-att-${sid}`,
            type: "attendance",
            title: "Low attendance warning",
            message: `${student.full_name}${className ? ` (${className})` : ""} has fallen below 75% — ${rate}% this term`,
            createdAt: new Date(Date.now() - 5 * 60 * 1000),
          });
        }
      }
    });
  }

  // Unpaid fee records
  const unpaidByClass = {};
  feeRecords.forEach((r) => {
    if (r.status === "unpaid" || r.status === "overdue") {
      const key = r.class_id || "unknown";
      if (!unpaidByClass[key]) unpaidByClass[key] = { count: 0, fee_name: r.fee_name, class_id: r.class_id };
      unpaidByClass[key].count++;
    }
  });
  const classMap = Object.fromEntries(classes.map((c) => [c.id, c.name]));
  Object.entries(unpaidByClass).forEach(([cid, val]) => {
    if (val.count > 0) {
      const cname = classMap[cid] || "students";
      notes.push({
        id: `unpaid-fees-${cid}`,
        type: "fee",
        title: "Unpaid fees",
        message: `${val.count} student${val.count > 1 ? "s" : ""} in ${cname} have unpaid fees`,
        createdAt: new Date(Date.now() - 60 * 60 * 1000),
      });
    }
  });

  // Unsubmitted grades — classes with zero grade entries
  const classesWithGrades = new Set(gradeEntries.map((g) => g.class_id));
  const classesWithStudents = new Set(
    (students || []).map((s) => s.class_id).filter(Boolean)
  );
  classes.forEach((c) => {
    if (classesWithStudents.has(c.id) && !classesWithGrades.has(c.id)) {
      notes.push({
        id: `no-grades-${c.id}`,
        type: "grades",
        title: "No grades submitted",
        message: `${c.name} has no grade entries recorded yet`,
        createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      });
    }
  });

  return notes;
}

const iconMap = {
  attendance: { Icon: AlertTriangle, bg: "bg-muted", color: "text-destructive" },
  fee: { Icon: CreditCard, bg: "bg-muted", color: "text-warning" },
  grades: { Icon: ClipboardList, bg: "bg-muted", color: "text-primary" },
  generic: { Icon: CheckCircle2, bg: "bg-muted", color: "text-success" },
};

export default function AdminNotificationBell({ students = [], attendance = [], feeRecords = [], gradeEntries = [], classes = [] }) {
  const [open, setOpen] = useState(false);
  const [cleared, setCleared] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
  });
  const dropdownRef = useRef(null);

  const allNotifications = useMemo(
    () => buildNotifications({ students, attendance, feeRecords, gradeEntries, classes }),
    [students, attendance, feeRecords, gradeEntries, classes]
  );

  const notifications = allNotifications.filter((n) => !cleared.includes(n.id));
  const count = notifications.length;

  const clearOne = (id) => {
    const next = [...cleared, id];
    setCleared(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const clearAll = () => {
    const next = allNotifications.map((n) => n.id);
    setCleared(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setOpen(false);
  };

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell button */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 rounded-xl hover:bg-muted transition-colors"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5 text-foreground" />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 h-4.5 min-w-[1.1rem] px-1 flex items-center justify-center rounded-md bg-destructive text-destructive-foreground text-[10px] font-bold leading-none">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {/* Dropdown */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-2 w-[340px] max-w-[92vw] bg-card border border-border rounded-lg shadow-lg z-[200] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" />
                <span className="font-semibold text-sm text-foreground">Notifications</span>
                {count > 0 && (
                  <span className="text-[10px] font-bold bg-destructive/10 text-destructive rounded-md px-2 py-0.5">{count}</span>
                )}
              </div>
              {count > 0 && (
                <button
                  onClick={clearAll}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear all
                </button>
              )}
            </div>

            {/* List */}
            <div className="max-h-[380px] overflow-y-auto divide-y divide-border">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-muted-foreground gap-2">
                  <CheckCircle2 className="h-8 w-8 text-success" />
                  <span className="text-sm font-medium">All clear! No notifications.</span>
                </div>
              ) : (
                notifications.map((n) => {
                  const { Icon, bg, color } = iconMap[n.type] || iconMap.generic;
                  return (
                    <div key={n.id} className="flex items-start gap-3 px-4 py-3.5 hover:bg-muted/40 transition-colors group">
                      <div className={`shrink-0 h-9 w-9 rounded-md ${bg} flex items-center justify-center mt-0.5`}>
                        <Icon className={`h-4 w-4 ${color}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground leading-snug">{n.title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{n.message}</p>
                        <p className="text-[11px] text-muted-foreground/70 mt-1">
                          {formatDistanceToNow(n.createdAt, { addSuffix: true })}
                        </p>
                      </div>
                      <button
                        onClick={() => clearOne(n.id)}
                        className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-muted rounded-lg"
                      >
                        <X className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}