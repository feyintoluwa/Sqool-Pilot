import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useR2Url } from "@/lib/r2Client";
import { cn } from "@/lib/utils";

function getInitials(name, fallback = "SP") {
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * SchoolLogoMark — renders the school's uploaded logo (resolved from R2)
 * inside the exact same compact square badge used in headers/sidebars,
 * falling back to school initials when no logo is configured.
 */
export default function SchoolLogoMark({
  schoolId,
  logoUrl,
  schoolName = "Sqool Pilot",
  sizeClass = "w-8 h-8",
  fallbackClassName = "bg-white text-[#0A52D4]",
  textClassName = "text-[13px] leading-[16px] tracking-tight font-bold",
  className = "",
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const shouldFetch = !logoUrl && Boolean(schoolId);
  const { data: fetchedLogoUrl } = useQuery({
    queryKey: ["school-logo-mark", schoolId],
    enabled: shouldFetch,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const res = await base44.entities.School.filter({ id: schoolId });
      const list = Array.isArray(res) ? res : res?.items || [];
      return list[0]?.logo_url || "";
    },
  });

  const rawLogo = logoUrl || fetchedLogoUrl || "";
  const resolvedUrl = useR2Url(rawLogo);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  const showImg = Boolean(resolvedUrl) && !imgFailed;
  const initials = getInitials(schoolName, "SP");

  return (
    <div
      className={cn(
        "flex items-center justify-center rounded-none shrink-0 overflow-hidden",
        sizeClass,
        showImg ? "bg-white" : fallbackClassName,
        className
      )}
    >
      {showImg ? (
        <img
          src={resolvedUrl}
          alt={schoolName}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-0.5"
        />
      ) : (
        <span className={textClassName}>{initials}</span>
      )}
    </div>
  );
}
