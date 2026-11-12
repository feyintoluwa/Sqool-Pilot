import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/** Platform-wide metrics. Everything is computed server-side from records. */
export function usePlatformOverview() {
  return useQuery({
    queryKey: ["platform-overview"],
    queryFn: async () => {
      const response = await base44.functions.invoke("platformOverview", {});
      return response.data;
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}