import { useQuery } from "@tanstack/react-query";
import { isR2PhotoKey, resolvePhotoUrls } from "@/lib/photoStorage";

// Resolves stored teacher photo keys into short-lived viewing links in one
// batched call, and passes legacy photo URLs straight through.
export default function usePhotoUrls(values = []) {
  const keys = [...new Set((values || []).filter(isR2PhotoKey))].sort();

  const { data } = useQuery({
    queryKey: ["photo-view-urls", keys],
    queryFn: () => resolvePhotoUrls(keys),
    enabled: keys.length > 0,
    staleTime: 4 * 60 * 1000,
    gcTime: 4 * 60 * 1000,
  });

  return (value) => {
    if (!value) return null;
    if (!isR2PhotoKey(value)) return value;
    return (data || {})[value] || null;
  };
}