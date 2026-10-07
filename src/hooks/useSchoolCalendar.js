import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "./useSchoolContext";

/**
 * Fetches all calendar data for the current school in parallel:
 * public holidays, calendar events, and admin overrides.
 * Returns a unified `calendarData` object ready for classifyDate() etc.
 */
export function useSchoolCalendar() {
  const { school } = useSchoolContext();

  const { data: holidays = [] } = useQuery({
    queryKey: ["public-holidays", school?.id],
    queryFn: () =>
      school
        ? base44.entities.PublicHoliday.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r.items || []
          )
        : [],
    enabled: !!school,
  });

  const { data: events = [] } = useQuery({
    queryKey: ["calendar-events", school?.id],
    queryFn: () =>
      school
        ? base44.entities.CalendarEvent.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r.items || []
          )
        : [],
    enabled: !!school,
  });

  const { data: overrides = [] } = useQuery({
    queryKey: ["calendar-overrides", school?.id],
    queryFn: () =>
      school
        ? base44.entities.CalendarOverride.filter({ school_id: school.id }).then((r) =>
            Array.isArray(r) ? r : r.items || []
          )
        : [],
    enabled: !!school,
  });

  const calendarData = { holidays, events, overrides };

  return {
    holidays,
    events,
    overrides,
    calendarData,
    loading: !holidays.length && !events.length && !overrides.length,
  };
}