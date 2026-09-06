import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useEffect, useState } from "react";

/**
 * Hook to get notifications for the current user.
 * Fetches all recent notifications (read + unread) for the panel,
 * and derives unread counts by type for badges.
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
      base44.entities.Notification.filter({ recipient_email: user.email }, "-created_date", 50),
    enabled: !!user?.email,
    refetchInterval: 30000,
  });

  const unreadNotifications = notifications.filter((n) => !n.is_read);
  const totalUnread = unreadNotifications.length;

  // Count unread by type
  const countByType = unreadNotifications.reduce((acc, n) => {
    acc[n.type] = (acc[n.type] || 0) + 1;
    return acc;
  }, {});

  const markReadMutation = useMutation({
    mutationFn: async (type) => {
      const toMark = unreadNotifications.filter((n) => n.type === type);
      await Promise.all(toMark.map((n) => base44.entities.Notification.update(n.id, { is_read: true })));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications", user?.email] }),
  });

  const markOneReadMutation = useMutation({
    mutationFn: async (id) => {
      await base44.entities.Notification.update(id, { is_read: true });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications", user?.email] }),
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await Promise.all(
        unreadNotifications.map((n) => base44.entities.Notification.update(n.id, { is_read: true }))
      );
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications", user?.email] }),
  });

  return {
    notifications,
    unreadNotifications,
    countByType,
    totalUnread,
    markRead: markReadMutation.mutate,
    markOneRead: markOneReadMutation.mutate,
    markAllRead: markAllReadMutation.mutate,
  };
}