import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useNotifications } from "@/hooks/useNotifications";
import PageHeader from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Megaphone } from "@/lib/icons";
import { format } from "date-fns";
import EmptyState from "@/components/shared/EmptyState";

const PRIORITY_STYLES = {
  high: "bg-destructive/10 text-destructive border-destructive/20",
  medium: "bg-warning/10 text-warning border-warning/20",
  low: "bg-secondary text-secondary-foreground",
};

export default function TeacherNotices() {
  const { school, teacher } = useSchoolContext();
  const { markRead } = useNotifications();

  useEffect(() => { markRead("notice"); }, []);

  const [morePages, setMorePages] = useState([]);
  const [loadingMore, setLoadingMore] = useState(false);

  const noticeQuery = {
    school_id: school?.id,
    target_audience: { $in: ["all", "teachers"] },
  };

  const { data: firstPage, isLoading } = useQuery({
    queryKey: ["notices", school?.id, "teachers"],
    queryFn: () =>
      base44.entities.Notice.filter(noticeQuery, { sort: "-created_date", limit: 100 }),
    enabled: !!school,
  });

  // Newest first, straight from the read; filter by teacher's campus level in multi-level schools.
  const rawVisible = [...(firstPage?.items || []), ...morePages.flatMap((page) => page.items || [])];
  const teacherLevel = teacher?.level;
  const visible = rawVisible.filter((n) => {
    if (!n.target_level || n.target_level === "all") return true;
    if (!teacherLevel || teacherLevel === "both") return true;
    return n.target_level === teacherLevel;
  });
  const lastPage = morePages.length > 0 ? morePages[morePages.length - 1] : firstPage;

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const page = await base44.entities.Notice.filter(noticeQuery, {
        sort: "-created_date",
        limit: 100,
        cursor: lastPage.next_cursor,
      });
      setMorePages((prev) => [...prev, page]);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div>
      <PageHeader title="Notices" description="Announcements from your school admin" />

      {isLoading ? (
        <div className="text-muted-foreground text-sm">Loading…</div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No notices yet"
          description="School announcements will appear here."
        />
      ) : (
        <div className="space-y-4 max-w-2xl">
          {visible.map((notice) => (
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
          {lastPage?.has_more && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" size="sm" loading={loadingMore} onClick={loadMore}>
                Load more
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}