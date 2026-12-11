import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "./useSchoolContext";

/**
 * Fetches all calendar data for the current school in parallel:
 * public holidays, calendar events, and admin overrides.
 * Returns a unified `calendarData` object ready for classifyDate() etc.
 */
export function useSchoolCalendar(schoolIdOverride) {
  const { school } = useSchoolContext();
  const schoolId = schoolIdOverride || school?.id || null;

  const { data: holidays = [], isLoading: holidaysLoading } = useQuery({
    queryKey: ["public-holidays", schoolId],
    queryFn: () =>
      schoolId
        ? base44.entities.PublicHoliday.filter({ school_id: schoolId }, undefined, 500).then((r) =>
            Array.isArray(r) ? r : r.items || []
          )
        : [],
    enabled: !!schoolId,
  });

  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ["calendar-events", schoolId],
    queryFn: () =>
      schoolId
        ? base44.entities.CalendarEvent.filter({ school_id: schoolId }, undefined, 500).then((r) =>
            Array.isArray(r) ? r : r.items || []
          )
        : [],
    enabled: !!schoolId,
  });

  const { data: overrides = [], isLoading: overridesLoading } = useQuery({
    queryKey: ["calendar-overrides", schoolId],
    queryFn: () =>
      schoolId
        ? base44.entities.CalendarOverride.filter({ school_id: schoolId }, undefined, 500).then((r) =>
            Array.isArray(r) ? r : r.items || []
          )
        : [],
    enabled: !!schoolId,
  });

  const calendarData = { holidays, events, overrides };

  return {
    holidays,
    events,
    overrides,
    calendarData,
    loading: holidaysLoading || eventsLoading || overridesLoading,
  };
}