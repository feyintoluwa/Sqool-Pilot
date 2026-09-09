import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import { useNotifications } from "@/hooks/useNotifications";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Megaphone } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import { ILLUSTRATED_ICONS } from "@/lib/illustratedIcons";
import FeedbackForm from "@/components/parent/FeedbackForm";
import { format } from "date-fns";

export default function ParentNotices() {
  const { schoolId, user, linkedStudents } = useParentContext();
  const { markRead } = useNotifications();

  useEffect(() => { markRead("notice"); }, []);

  const { data: notices = [] } = useQuery({
    queryKey: ["notices", schoolId],
    queryFn: () => base44.entities.Notice.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const visibleNotices = notices.filter(
    (n) => n.target_audience === "all" || n.target_audience === "parents"
  );

  const priorityColors = {
    low: "bg-secondary text-secondary-foreground",
    medium: "bg-warning/10 text-warning",
    high: "bg-destructive/10 text-destructive",
  };

  return (
    <div>
      <PageHeader title="School Notices" description="Latest announcements from your school" />

      {visibleNotices.length === 0 ? (
        <EmptyState illustration={ILLUSTRATED_ICONS.notices} title="No notices" description="There are no announcements at this time" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleNotices.map((n) => (
            <Card key={n.id} className="border-0 shadow-sm p-6 hover:shadow-md transition-shadow">
              <div className="flex items-center gap-2 mb-3">
                <Badge className={priorityColors[n.priority]}>{n.priority}</Badge>
              </div>
              <h3 className="font-semibold text-lg mb-2">{n.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{n.content}</p>
              <p className="text-xs text-muted-foreground mt-4">
                {n.created_date ? format(new Date(n.created_date), "MMM d, yyyy") : ""}
              </p>
            </Card>
          ))}
        </div>
      )}

      {schoolId && user && (
        <div className="mt-8 max-w-xl">
          <FeedbackForm
            schoolId={schoolId}
            parentEmail={user.email}
            parentName={user.full_name}
            studentNames={linkedStudents.map((s) => s.full_name)}
          />
        </div>
      )}
    </div>
  );
}