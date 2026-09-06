import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * Subscribes to realtime changes on all key entities and invalidates
 * the React Query cache when any record is created/updated/deleted.
 * This keeps every page's data fresh without manual pull-to-refresh.
 *
 * Mount once at the layout level (DashboardLayout) so it stays active
 * across all authenticated pages.
 */
const ENTITIES = [
  "Student",
  "Teacher",
  "Class",
  "Attendance",
  "TeacherAttendance",
  "GradeEntry",
  "FeeRecord",
  "FeePayment",
  "Fee",
  "Notice",
  "Notification",
  "Subject",
  "CalendarEvent",
  "AcademicYear",
  "InvitationCode",
  "ParentStudentLink",
  "ParentFeedback",
  "SchoolAdmin",
  "AttendanceUnlock",
  "AuditLog",
];

export function useRealtimeSync() {
  const qc = useQueryClient();
  const debounceRef = useRef(null);

  useEffect(() => {
    // Debounce so rapid-fire events (bulk ops) only trigger one invalidate
    const invalidate = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        qc.invalidateQueries();
      }, 300);
    };

    const unsubscribers = ENTITIES.map((entityName) => {
      const entity = base44.entities[entityName];
      if (!entity?.subscribe) return null;
      try {
        return entity.subscribe(invalidate);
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