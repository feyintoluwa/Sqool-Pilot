import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useNotifications } from "@/hooks/useNotifications";
import PageHeader from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Megaphone } from "lucide-react";
import { format } from "date-fns";
import EmptyState from "@/components/shared/EmptyState";
import { ILLUSTRATED_ICONS } from "@/lib/illustratedIcons";

const PRIORITY_STYLES = {
  high: "bg-destructive/10 text-destructive border-destructive/20",
  medium: "bg-warning/10 text-warning border-warning/20",
  low: "bg-secondary text-secondary-foreground",
};

export default function TeacherNotices() {
  const { school } = useSchoolContext();
  const { markRead } = useNotifications();

  useEffect(() => { markRead("notice"); }, []);

  const { data: notices = [], isLoading } = useQuery({
    queryKey: ["notices", school?.id],
    queryFn: () =>
      base44.entities.Notice.filter({ school_id: school.id }),
    enabled: !!school,
  });

  // Show notices targeted at teachers or all
  const visible = notices.filter(
    (n) => n.target_audience === "teachers" || n.target_audience === "all"
  );

  return (
    <div>
      <PageHeader title="Notices" description="Announcements from your school admin" />

      {isLoading ? (
        <div className="text-muted-foreground text-sm">Loading…</div>
      ) : visible.length === 0 ? (
        <EmptyState
          illustration={ILLUSTRATED_ICONS.notices}
          title="No notices yet"
          description="School announcements will appear here."
        />
      ) : (
        <div className="space-y-4 max-w-2xl">
          {visible
            .slice()
            .sort((a, b) => new Date(b.created_date) - new Date(a.created_date))
            .map((notice) => (
              <Card key={notice.id} className="border shadow-sm">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-3">
                    <CardTitle className="text-base font-semibold">{notice.title}</CardTitle>
                    <Badge className={`text-xs shrink-0 ${PRIORITY_STYLES[notice.priority] || ""}`}>
                      {notice.priority}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {notice.created_date
                      ? format(new Date(notice.created_date), "d MMM yyyy")
                      : ""}
                  </p>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground whitespace-pre-line">{notice.content}</p>
                </CardContent>
              </Card>
            ))}
        </div>
      )}
    </div>
  );
}