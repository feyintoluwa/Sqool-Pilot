import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useEffect, useState } from "react";

/**
 * Hook to get unread notification counts for the current user.
 * Also provides a function to mark notifications as read by type/link.
 */
export function useNotifications() {
  const [user, setUser] = useState(null);
  const qc = useQueryClient();

  useEffect(() => {
    base44.auth.me().then(setUser);
  }, []);

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications", user?.email],
    queryFn: () =>
      base44.entities.Notification.filter({ recipient_email: user.email, is_read: false }),
    enabled: !!user?.email,
    refetchInterval: 30000,
  });

  const markReadMutation = useMutation({
    mutationFn: async (type) => {
      const toMark = notifications.filter((n) => n.type === type && !n.is_read);
      await Promise.all(toMark.map((n) => base44.entities.Notification.update(n.id, { is_read: true })));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications", user?.email] }),
  });

  // Count unread by type
  const countByType = notifications.reduce((acc, n) => {
    acc[n.type] = (acc[n.type] || 0) + 1;
    return acc;
  }, {});

  const totalUnread = notifications.length;

  return { notifications, countByType, totalUnread, markRead: markReadMutation.mutate };
}