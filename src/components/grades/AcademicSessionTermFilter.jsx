import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function useAcademicYears(schoolId) {
  return useQuery({
    queryKey: ["academic-years", schoolId],
    queryFn: () => schoolId ? base44.entities.AcademicYear.filter({ school_id: schoolId }) : [],
    enabled: !!schoolId,
  });
}

export default function AcademicSessionTermFilter({ schoolId, academicYearId, onAcademicYearChange, term, onTermChange }) {
  const { data: academicYears = [] } = useAcademicYears(schoolId);

  // Auto-select the current academic session once loaded
  useEffect(() => {
    if (!academicYearId && academicYears.length > 0) {
      const current = academicYears.find((y) => y.is_current);
      if (current) onAcademicYearChange(current.id);
    }
  }, [academicYears, academicYearId, onAcademicYearChange]);

  return (
    <>
      <Select value={academicYearId} onValueChange={onAcademicYearChange}>
        <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl">
          <SelectValue placeholder="Select session" />
        </SelectTrigger>
        <SelectContent>
          {academicYears.map((y) => (
            <SelectItem key={y.id} value={y.id}>{y.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={term} onValueChange={onTermChange} disabled={!academicYearId}>
        <SelectTrigger className="w-full sm:w-36 h-10 rounded-xl">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="term_1">Term 1</SelectItem>
          <SelectItem value="term_2">Term 2</SelectItem>
          <SelectItem value="term_3">Term 3</SelectItem>
        </SelectContent>
      </Select>
    </>
  );
}