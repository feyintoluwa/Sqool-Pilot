import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/** Immutable platform audit trail, newest first. */
export function usePlatformAudit(params) {
  return useQuery({
    queryKey: ["platform-audit", params],
    queryFn: async () => {
      const response = await base44.functions.invoke("platformAuditLog", params);
      return response.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}