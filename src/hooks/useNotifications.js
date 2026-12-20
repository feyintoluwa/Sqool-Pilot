import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

/**
 * Hook to get notifications for the current user.
 * Fetches all recent notifications (read + unread) for the panel,
 * and derives unread counts by type for badges.
 *
 * The signed-in user comes from the already-resolved auth context instead of a
 * separate `auth.me()` round trip on every page that shows a bell.
 */
export function useNotifications() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications", user?.email],
    queryFn: async () => {
      const rawEmail = String(user.email || "").trim();
      const lowerEmail = rawEmail.toLowerCase();
      const results = await Promise.all([
        base44.entities.Notification.filter({ recipient_email: lowerEmail }, "-created_date", 50).catch(() => []),
        rawEmail !== lowerEmail
          ? base44.entities.Notification.filter({ recipient_email: rawEmail }, "-created_date", 50).catch(() => [])
          : Promise.resolve([]),
      ]);
      const byId = new Map();
      for (const list of results) {
        const arr = Array.isArray(list) ? list : list?.items || [];
        for (const n of arr) {
          if (n?.id && !byId.has(n.id)) byId.set(n.id, n);
        }
      }
      return [...byId.values()].sort((a, b) =>
        String(b.created_date || "").localeCompare(String(a.created_date || ""))
      );
    },
    enabled: !!user?.email,
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 5000,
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