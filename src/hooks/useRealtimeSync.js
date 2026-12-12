import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * Subscribes to realtime changes on key entities and invalidates only the
 * React Query cache entries relevant to the entity that changed (debounced),
 * instead of invalidating the entire cache on every event.
 *
 * Mount once at the layout level (DashboardLayout) so it stays active
 * across all authenticated pages.
 */
const ENTITY_QUERY_PREFIXES = {
  Student: ["students"],
  Teacher: ["teachers"],
  Class: ["classes"],
  Attendance: ["attendance", "attendance-30d", "attendance-today-teacher", "attendance-today", "attendance-unlocks"],
  TeacherAttendance: ["teacher-attendance"],
  GradeEntry: ["grade-entries-dashboard", "grades"],
  FeeRecord: ["fee_records", "fee_records_all", "fee-records-dashboard"],
  FeePayment: ["fee_payments"],
  Fee: ["fees"],
  Notice: ["notices"],
  Notification: ["notifications"],
  Subject: ["subjects"],
  CalendarEvent: ["calendar-events"],
  AcademicYear: ["academic_years", "academic-years"],
  InvitationCode: ["invitation-codes", "invite-codes"],
  ParentStudentLink: ["parent-links", "parent-student-links", "parent-context"],
  ParentFeedback: ["parent-feedback"],
  SchoolAdmin: ["school-admins", "admin-management"],
  AttendanceUnlock: ["attendance-unlocks"],
  AuditLog: ["audit-log"],
};

export function useRealtimeSync() {
  const qc = useQueryClient();
  const debounceRef = useRef(null);
  const pendingPrefixes = useRef(new Set());

  useEffect(() => {
    const flush = () => {
      debounceRef.current = null;
      pendingPrefixes.current.forEach((prefix) => {
        qc.invalidateQueries({ queryKey: [prefix] });
      });
      pendingPrefixes.current.clear();
    };

    const schedule = (entityName) => {
      const prefixes = ENTITY_QUERY_PREFIXES[entityName] || [];
      prefixes.forEach((p) => pendingPrefixes.current.add(p));
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(flush, 300);
    };

    const unsubscribers = Object.keys(ENTITY_QUERY_PREFIXES).map((entityName) => {
      const entity = base44.entities[entityName];
      if (!entity?.subscribe) return null;
      try {
        return entity.subscribe(() => schedule(entityName));
      } catch {
        return null;
      }
    }).filter(Boolean);

    return () => {
      unsubscribers.forEach((unsub) => {
        try {
          unsub?.();
        } catch {
          /* noop */
        }
      });
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [qc]);
}