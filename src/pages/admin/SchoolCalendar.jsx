import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import UpgradeModal from "@/components/subscription/UpgradeModal";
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
import PageHeader from "@/components/shared/PageHeader";
import { toast } from "sonner";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isSameDay, parseISO, addMonths, subMonths } from "date-fns";

const EVENT_TYPES = {
  holiday: { label: "Holiday", color: "bg-red-100 text-red-700 border-red-200" },
  exam: { label: "Exam Period", color: "bg-amber-100 text-amber-700 border-amber-200" },
  pta_meeting: { label: "PTA Meeting", color: "bg-primary-tint text-primary-deep border-primary-tint-strong" },
  school_event: { label: "School Event", color: "bg-primary/10 text-primary border-primary/20" },
  other: { label: "Other", color: "bg-secondary text-secondary-foreground" },
};

export default function SchoolCalendar() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription, canUse } = useSubscription(school?.id);
  const isCalendarLocked = !canUse("schoolCalendar");
  const [showUpgrade, setShowUpgrade] = useState(false);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [form, setForm] = useState({ title: "", date: "", end_date: "", type: "school_event", description: "" });

  const { data: events = [] } = useQuery({
    queryKey: ["calendar-events", school?.id],
    queryFn: () => school ? base44.entities.CalendarEvent.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.CalendarEvent.create({ ...data, school_id: school.id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["calendar-events"] }); setOpen(false); setForm({ title: "", date: "", end_date: "", type: "school_event", description: "" }); toast.success("Event added"); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.CalendarEvent.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["calendar-events"] }); toast.success("Event removed"); },
  });

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startOffset = getDay(monthStart);

  const getEventsForDay = (day) => events.filter((e) => {
    try { return isSameDay(parseISO(e.date), day); } catch { return false; }
  });

  const upcomingEvents = [...events]
    .filter((e) => { try { return parseISO(e.date) >= new Date(); } catch { return false; } })
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .slice(0, 8);

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <PageHeader
        title="School Calendar"
        description="Manage holidays, exams, events, and important dates"
        actions={
          <Button
            onClick={() => isCalendarLocked ? setShowUpgrade(true) : setOpen(true)}
            className="rounded-xl"
          >
            {isCalendarLocked ? <Lock className="h-4 w-4 mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
            {isCalendarLocked ? "Upgrade to add events" : "Add event"}
          </Button>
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
                const dayEvents = getEventsForDay(day);
                const isToday = isSameDay(day, new Date());
                return (
                  <div key={day.toISOString()} className={`min-h-[56px] rounded-lg p-1.5 text-sm ${isToday ? "bg-primary/10 ring-1 ring-primary" : "hover:bg-muted/50"}`}>
                    <span className={`text-xs font-medium ${isToday ? "text-primary" : "text-foreground"}`}>{format(day, "d")}</span>
                    <div className="mt-0.5 space-y-0.5">
                      {dayEvents.slice(0, 2).map((e) => (
                        <div key={e.id} className={`text-[10px] rounded px-1 truncate border ${EVENT_TYPES[e.type]?.color || ""}`}>{e.title}</div>
                      ))}
                      {dayEvents.length > 2 && <div className="text-[10px] text-muted-foreground">+{dayEvents.length - 2}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Upcoming Events */}
        <div className="space-y-4">
          <Card className="border shadow-sm p-5">
            <h3 className="font-semibold mb-4">Upcoming Events</h3>
            {upcomingEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No upcoming events</p>
            ) : (
              <div className="space-y-3">
                {upcomingEvents.map((event) => (
                  <div key={event.id} className="flex items-start gap-3 group">
                    <div className="mt-0.5 w-2 h-2 rounded-full bg-primary shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{event.title}</p>
                      <p className="text-xs text-muted-foreground">{event.date ? format(parseISO(event.date), "MMM d, yyyy") : ""}</p>
                      <Badge className={`text-[10px] mt-0.5 ${EVENT_TYPES[event.type]?.color}`}>{EVENT_TYPES[event.type]?.label}</Badge>
                    </div>
                    <Button variant="ghost" size="icon" className="h-7 w-7 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive shrink-0" onClick={() => setConfirmDelete(event.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Legend */}
          <Card className="border shadow-sm p-5">
            <h3 className="font-semibold mb-3 text-sm">Event Types</h3>
            <div className="space-y-2">
              {Object.entries(EVENT_TYPES).map(([key, val]) => (
                <div key={key} className="flex items-center gap-2">
                  <Badge className={`text-[10px] ${val.color}`}>{val.label}</Badge>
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Add calendar event</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>Event Title</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Mid-term Exams" className="mt-1.5 h-10 rounded-xl" /></div>
            <div>
              <Label>Event Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(EVENT_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Start Date</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="mt-1.5 h-10 rounded-xl" /></div>
              <div><Label>End Date (opt.)</Label><Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className="mt-1.5 h-10 rounded-xl" /></div>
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