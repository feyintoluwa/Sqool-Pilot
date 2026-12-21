import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { FileText, Loader2, Lock } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import ReportCardView from "./ReportCardView";
import UpgradeModal from "@/components/subscription/UpgradeModal";
import { canUseFeature } from "@/lib/subscriptionConfig";
import { toast } from "sonner";

const fmtNaira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;

export default function StudentReportCardButton({
  studentId,
  classId,
  schoolId,
  term,
  academicYearId,
  label = "Report Card",
  subscription,
  userRole = "admin",
}) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [reportCard, setReportCard] = useState(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [feeGateInfo, setFeeGateInfo] = useState(null);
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
      if (res.data?.code === "fee_clearance_required") {
        setFeeGateInfo(res.data);
      } else if (res.data?.error) {
        toast.error(res.data.error);
      } else if (res.data?.report_card) {
        setReportCard(res.data.report_card);
      } else {
        toast.error("Unexpected response from server. Please try again.");
      }
    } catch (err) {
      const errData = err?.response?.data;
      if (errData?.code === "fee_clearance_required") {
        setFeeGateInfo(errData);
      } else {
        toast.error(errData?.error || err.message || "Failed to generate report card.");
      }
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
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : isLocked ? (
          <Lock className="h-3.5 w-3.5 text-muted-foreground" />
        ) : (
          <FileText className="h-3.5 w-3.5" />
        )}
        {label}
      </Button>

      {reportCard && <ReportCardView reportCard={reportCard} onClose={() => setReportCard(null)} />}

      <UpgradeModal
        open={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        featureKey="reportCardPdfExport"
        currentPlan={subscription?.current_plan}
        userRole={userRole}
      />

      {/* Branded Fee Clearance Required Modal for Parents */}
      <Dialog open={!!feeGateInfo} onOpenChange={(o) => !o && setFeeGateInfo(null)}>
        <DialogContent className="max-w-md rounded-none p-0 gap-0 overflow-hidden [&>button.absolute]:hidden">
          {feeGateInfo && (
            <>
              <div className="bg-[#0A52D4] text-white px-5 py-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Icon name="account_balance_wallet" style={{ fontSize: "18px" }} />
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.08em]">
                    FEE CLEARANCE REQUIRED
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeeGateInfo(null)}
                  aria-label="Close"
                  className="w-7 h-7 border border-white/40 flex items-center justify-center hover:bg-[#003CA4]"
                >
                  <Icon name="close" style={{ fontSize: "16px" }} />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <DialogHeader className="text-left space-y-1">
                  <DialogTitle className="text-[18px] font-bold">
                    Report Card Locked Pending Fee Clearance
                  </DialogTitle>
                  <p className="text-[13px] text-muted-foreground leading-relaxed">
                    {feeGateInfo.error}
                  </p>
                </DialogHeader>

                <div className="grid grid-cols-3 border border-[#C3C6D7] dark:border-[#434654] divide-x divide-[#C3C6D7] dark:divide-[#434654] bg-[#F3F3FE] dark:bg-[#191B23]">
                  <div className="p-2.5">
                    <span className="font-mono text-[9.5px] uppercase text-muted-foreground block">
                      Total Due
                    </span>
                    <span className="font-mono text-[12.5px] font-bold">
                      {fmtNaira(feeGateInfo.total_due)}
                    </span>
                  </div>
                  <div className="p-2.5">
                    <span className="font-mono text-[9.5px] uppercase text-muted-foreground block">
                      Paid ({feeGateInfo.paid_pct}%)
                    </span>
                    <span className="font-mono text-[12.5px] font-bold text-[#15803D]">
                      {fmtNaira(feeGateInfo.total_paid)}
                    </span>
                  </div>
                  <div className="p-2.5">
                    <span className="font-mono text-[9.5px] uppercase text-muted-foreground block">
                      Balance
                    </span>
                    <span className="font-mono text-[12.5px] font-bold text-[#D97706]">
                      {fmtNaira(feeGateInfo.balance)}
                    </span>
                  </div>
                </div>

                {feeGateInfo.bank_name && feeGateInfo.bank_account_number && (
                  <div className="border border-[#0A52D4]/30 bg-[#EEF3FF] dark:bg-[#0A52D4]/15 p-3 space-y-1 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase text-[#0A52D4] dark:text-[#93B4FF]">
                        School Bank Account
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(feeGateInfo.bank_account_number);
                          toast.success("Account number copied");
                        }}
                        className="px-2 py-0.5 bg-[#0A52D4] text-white text-[11px] font-semibold"
                      >
                        Copy No.
                      </button>
                    </div>
                    <p className="font-semibold">
                      {feeGateInfo.bank_name} ·{" "}
                      <span className="font-mono text-[#0A52D4] dark:text-[#93B4FF]">
                        {feeGateInfo.bank_account_number}
                      </span>
                    </p>
                    {feeGateInfo.bank_account_name && (
                      <p className="text-xs text-muted-foreground">{feeGateInfo.bank_account_name}</p>
                    )}
                  </div>
                )}

                <DialogFooter className="flex-row justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-none h-9 text-xs"
                    onClick={() => setFeeGateInfo(null)}
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    className="rounded-none h-9 text-xs bg-[#0A52D4] hover:bg-[#0844B3] text-white"
                    onClick={() => {
                      setFeeGateInfo(null);
                      navigate("/parent/fees");
                    }}
                  >
                    Go to Fees &amp; Declare Payment
                  </Button>
                </DialogFooter>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
