import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { FileText, Loader2, Lock } from "lucide-react";
import ReportCardView from "./ReportCardView";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { canUseFeature } from "@/lib/subscriptionConfig";
import { toast } from "sonner";

export default function StudentReportCardButton({ studentId, classId, schoolId, term, academicYearId, label = "Report Card", subscription, userRole = "admin" }) {
  const [loading, setLoading] = useState(false);
  const [reportCard, setReportCard] = useState(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const isLocked = !canUseFeature(subscription, "reportCardPdfExport");

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("generateReportCard", {
        student_id: studentId,
        class_id: classId,
        school_id: schoolId,
        term,
        academic_year_id: academicYearId || null,
      });
      if (res.data?.error) {
        toast.error(res.data.error);
      } else if (res.data?.report_card) {
        setReportCard(res.data.report_card);
      } else {
        toast.error("Unexpected response from server. Please try again.");
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || err.message || "Failed to generate report card.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="rounded-lg gap-1.5"
        onClick={isLocked ? () => setShowUpgrade(true) : handleGenerate}
        disabled={loading && !isLocked}
        title={isLocked ? "Upgrade to export Report Cards" : label}
      >
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : isLocked ? <Lock className="h-3.5 w-3.5 text-muted-foreground" /> : <FileText className="h-3.5 w-3.5" />}
        {label}
      </Button>
      {reportCard && <ReportCardView reportCard={reportCard} onClose={() => setReportCard(null)} />}
      <UpgradeModal open={showUpgrade} onClose={() => setShowUpgrade(false)} featureKey="reportCardPdfExport" currentPlan={subscription?.current_plan} userRole={userRole} />
    </>
  );
}