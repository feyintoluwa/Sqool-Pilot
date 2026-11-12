import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/** Server-filtered, server-paginated school directory. */
export function usePlatformSchools(params) {
  return useQuery({
    queryKey: ["platform-schools", params],
    queryFn: async () => {
      const response = await base44.functions.invoke("platformSchools", params);
      return response.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}