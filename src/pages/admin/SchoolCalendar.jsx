import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";
import { useSubscription } from "@/hooks/useSubscription";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import HolidayImportButton from "@/components/admin/HolidayImportButton";
import CalendarDayDetail from "@/components/admin/CalendarDayDetail";
import { Plus, CalendarCheck, Trash2, ChevronLeft, ChevronRight, Lock } from "@/lib/icons";
import ConfirmDeleteDialog from "@/components/shared/ConfirmDeleteDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import PageHeader from "@/components/shared/PageHeader";
import { archiveAndDelete } from "@/lib/recycleBin";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isSameDay, parseISO, addMonths, subMonths } from "date-fns";
import { classifyDate, STATUS_LABELS, STATUS_COLORS, STATUS_DOT_COLORS, DAY_STATUS } from "@/lib/schoolCalendar";

const EVENT_TYPES = {
  school_holiday: { label: "School Holiday", color: "bg-orange-100 text-orange-700 border-orange-200", closesSchool: true },
  mid_term_break: { label: "Mid-Term Break", color: "bg-amber-100 text-amber-700 border-amber-200", closesSchool: true },
  emergency_closure: { label: "Emergency Closure", color: "bg-red-100 text-red-700 border-red-200", closesSchool: true },
  holiday: { label: "Holiday", color: "bg-orange-100 text-orange-700 border-orange-200", closesSchool: true },
  exam: { label: "Exam Period", color: "bg-purple-100 text-purple-700 border-purple-200", closesSchool: false },
  pta_meeting: { label: "PTA Meeting", color: "bg-primary-tint text-primary-deep border-primary-tint-strong", closesSchool: false },
  school_event: { label: "School Event", color: "bg-primary/10 text-primary border-primary/20", closesSchool: false },
  other: { label: "Other", color: "bg-secondary text-secondary-foreground", closesSchool: false },
};

const LEGEND_ITEMS = [
  { status: DAY_STATUS.SCHOOL_DAY, label: "School Day" },
  { status: DAY_STATUS.WEEKEND, label: "Weekend" },
  { status: DAY_STATUS.PUBLIC_HOLIDAY, label: "Public Holiday" },
  { status: DAY_STATUS.SCHOOL_HOLIDAY, label: "School Holiday" },
  { status: DAY_STATUS.SCHOOL_BREAK, label: "School Break" },
  { status: DAY_STATUS.SCHOOL_CLOSURE, label: "School Closure" },
  { status: DAY_STATUS.SCHOOL_EVENT, label: "School Event" },
];

export default function SchoolCalendar() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { user } = useAuth();
  const { calendarData, holidays } = useSchoolCalendar();
  const { subscription, canUse } = useSubscription(school?.id);
  const isCalendarLocked = !canUse("schoolCalendar");
  const [showUpgrade, setShowUpgrade] = useState(false);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState(null); // { dateStr, classification, override }
  const [form, setForm] = useState({ title: "", date: "", end_date: "", type: "school_event", is_school_open: true, description: "" });

  const { data: events = [] } = useQuery({
    queryKey: ["calendar-events", school?.id],
    queryFn: () => school ? base44.entities.CalendarEvent.filter({ school_id: school.id }).then((r) => Array.isArray(r) ? r : r.items || []) : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.CalendarEvent.create({ ...data, school_id: school.id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["calendar-events"] });
      setOpen(false);
      setForm({ title: "", date: "", end_date: "", type: "school_event", is_school_open: true, description: "" });
      toast.success("Event added");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const record = events.find((e) => e.id === id);
      if (!record) throw new Error("Event not found");
      await archiveAndDelete("CalendarEvent", record, user);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["calendar-events"] }); toast.success("Event moved to Recycle Bin"); },
  });

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startOffset = getDay(monthStart);

  const getDayInfo = (day) => {
    const dateStr = format(day, "yyyy-MM-dd");
    const classification = classifyDate(dateStr, calendarData);
    const dayEvents = events.filter((e) => {
      try {
        const start = parseISO(e.date);
        const end = e.end_date ? parseISO(e.end_date) : start;
        return day >= start && day <= end;
      } catch { return false; }
    });
    const dayHoliday = holidays.find((h) => h.date === dateStr);
    const override = calendarData.overrides.find((o) => o.date === dateStr);
    return { dateStr, classification, dayEvents, dayHoliday, override };
  };

  const upcomingItems = useMemo(() => {
    const now = new Date();
    const eventItems = events
      .filter((e) => { try { return parseISO(e.date) >= now; } catch { return false; } })
      .map((e) => ({ ...e, kind: "event", sortDate: e.date }));
    const holidayItems = holidays
      .filter((h) => { try { return parseISO(h.date) >= now; } catch { return false; } })
      .map((h) => ({ ...h, kind: "holiday", sortDate: h.date, title: h.name, type: "public_holiday" }));
    return [...eventItems, ...holidayItems]
      .sort((a, b) => a.sortDate.localeCompare(b.sortDate))
      .slice(0, 10);
  }, [events, holidays]);

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  const handleTypeChange = (type) => {
    const closesSchool = EVENT_TYPES[type]?.closesSchool;
    setForm({ ...form, type, is_school_open: !closesSchool });
  };

  return (
    <div>
      <PageHeader
        title="School Calendar"
        description="Manage holidays, closures, events, and expected school days"
        actions={
          <div className="flex gap-2 flex-wrap">
            {school?.id && <HolidayImportButton schoolId={school.id} />}
            <Button
              onClick={() => isCalendarLocked ? setShowUpgrade(true) : setOpen(true)}
              className="rounded-xl"
            >
              {isCalendarLocked ? <Lock className="h-4 w-4 mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
              {isCalendarLocked ? "Upgrade to add" : "Add event"}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar Grid */}
        <div className="lg:col-span-2">
          <Card className="border shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-lg">{format(currentMonth, "MMMM yyyy")}</h3>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" onClick={() => setCurrentMonth((m) => subMonths(m, 1))}><ChevronLeft className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" onClick={() => setCurrentMonth((m) => addMonths(m, 1))}><ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1 mb-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array(startOffset).fill(null).map((_, i) => <div key={`empty-${i}`} />)}
              {days.map((day) => {
                const { dateStr, classification, dayEvents, dayHoliday, override } = getDayInfo(day);
                const isToday = isSameDay(day, new Date());
                const status = classification.status;
                const bgClass = STATUS_COLORS[status] || "";
                const isNonSchool = !classification.isExpectedSchoolDay;
                return (
                  <button
                    key={dateStr}
                    onClick={() => setSelectedDay({ dateStr, classification, override })}
                    className={`min-h-[56px] rounded-lg p-1.5 text-sm text-left transition-colors hover:ring-1 hover:ring-primary/30 ${bgClass} ${isToday ? "ring-1 ring-primary" : ""} ${isNonSchool ? "opacity-80" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-medium ${isToday ? "text-primary" : ""}`}>{format(day, "d")}</span>
                      {override && <div className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" title="Admin override" />}
                    </div>
                    <div className="mt-0.5 space-y-0.5">
                      {dayHoliday && (
                        <div className="text-[10px] rounded px-1 truncate bg-red-100 text-red-700 border border-red-200">
                          {dayHoliday.name}
                        </div>
                      )}
                      {dayEvents.slice(0, 2).map((e) => (
                        <div key={e.id} className={`text-[10px] rounded px-1 truncate border ${EVENT_TYPES[e.type]?.color || ""}`}>{e.title}</div>
                      ))}
                      {dayEvents.length > 2 && <div className="text-[10px] text-muted-foreground">+{dayEvents.length - 2}</div>}
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Upcoming + Legend */}
        <div className="space-y-4">
          <Card className="border shadow-sm p-5">
            <h3 className="font-semibold mb-4">Upcoming</h3>
            {upcomingItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">No upcoming dates</p>
            ) : (
              <div className="space-y-3">
                {upcomingItems.map((item) => (
                  <div key={item.id || item.date} className="flex items-start gap-3 group">
                    <div className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${item.kind === "holiday" ? "bg-red-400" : "bg-primary"}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{item.title}</p>
                      <p className="text-xs text-muted-foreground">{item.date ? format(parseISO(item.date), "MMM d, yyyy") : ""}</p>
                      {item.kind === "holiday" ? (
                        <Badge className="text-[10px] mt-0.5 bg-red-50 text-red-700 border border-red-200">Public Holiday</Badge>
                      ) : (
                        <Badge className={`text-[10px] mt-0.5 ${EVENT_TYPES[item.type]?.color || ""}`}>{EVENT_TYPES[item.type]?.label}</Badge>
                      )}
                    </div>
                    {item.kind === "event" && (
                      <Button variant="ghost" size="icon" className="h-7 w-7 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive shrink-0" onClick={() => setConfirmDelete(item.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Legend */}
          <Card className="border shadow-sm p-5">
            <h3 className="font-semibold mb-3 text-sm">Calendar Status</h3>
            <div className="space-y-2">
              {LEGEND_ITEMS.map((item) => (
                <div key={item.status} className="flex items-center gap-2">
                  <div className={`h-3 w-3 rounded ${STATUS_DOT_COLORS[item.status]}`} />
                  <span className="text-xs">{item.label}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDeleteDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        onConfirm={() => { deleteMutation.mutate(confirmDelete); setConfirmDelete(null); }}
        loading={deleteMutation.isPending}
      />

      <CalendarDayDetail
        dateStr={selectedDay?.dateStr}
        classification={selectedDay?.classification}
        existingOverride={selectedDay?.override}
        schoolId={school?.id}
        open={!!selectedDay}
        onOpenChange={(o) => !o && setSelectedDay(null)}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Add calendar event</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>Event Title</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Mid-term Break" className="mt-1.5 h-10 rounded-xl" /></div>
            <div>
              <Label>Event Type</Label>
              <Select value={form.type} onValueChange={handleTypeChange}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(EVENT_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Start Date</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="mt-1.5 h-10 rounded-xl" /></div>
              <div><Label>End Date (opt.)</Label><Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className="mt-1.5 h-10 rounded-xl" /></div>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg border border-border">
              <div>
                <Label className="text-sm">School is open</Label>
                <p className="text-xs text-muted-foreground mt-0.5">Turn off if this date closes the school</p>
              </div>
              <Switch checked={form.is_school_open} onCheckedChange={(v) => setForm({ ...form, is_school_open: v })} />
            </div>
            <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional details..." className="mt-1.5 rounded-xl resize-none" rows={3} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={!form.title || !form.date || createMutation.isPending} className="rounded-xl">
              {createMutation.isPending ? "Adding..." : "Add Event"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <UpgradeModal
        open={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        featureKey="schoolCalendar"
        currentPlan={subscription?.current_plan}
      />
    </div>
  );
}