import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { base44 } from "@/api/base44Client";

/** One school's read-only troubleshooting snapshot (records the inspection once per visit). */
export function usePlatformSchool(schoolId, { logView = false } = {}) {
  const logged = useRef(false);

  return useQuery({
    queryKey: ["platform-school", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const response = await base44.functions.invoke("platformSchoolDetail", {
        school_id: schoolId,
        // Only the first load of a visit is recorded, not every refresh.
        log_view: logView && !logged.current,
      });
      logged.current = true;
      return response.data;
    },
  });
}

/** Any authorized platform mutation; every call is audited server-side. */
export function usePlatformSchoolAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const response = await base44.functions.invoke("platformSchoolAction", payload);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["platform-overview"] });
      queryClient.invalidateQueries({ queryKey: ["platform-schools"] });
      queryClient.invalidateQueries({ queryKey: ["platform-school"] });
      queryClient.invalidateQueries({ queryKey: ["platform-audit"] });
    },
  });
}