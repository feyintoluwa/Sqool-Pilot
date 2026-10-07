import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Download, Loader2, CheckCircle2, AlertCircle } from "@/lib/icons";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

/**
 * Button + result dialog that imports Nigerian public holidays for a given year
 * via the importNigerianHolidays backend function (LLM + web search).
 */
export default function HolidayImportButton({ schoolId }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const qc = useQueryClient();

  const handleImport = async () => {
    setLoading(true);
    setResult(null);
    try {
      const year = new Date().getFullYear();
      const response = await base44.functions.invoke("importNigerianHolidays", {
        year,
        school_id: schoolId,
      });
      setResult(response.data);
      qc.invalidateQueries({ queryKey: ["public-holidays"] });
      qc.invalidateQueries({ queryKey: ["school-calendar"] });
      toast.success(
        `Imported ${response.data.created} new, updated ${response.data.updated} holidays`
      );
    } catch (err) {
      toast.error("Failed to import holidays. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button onClick={handleImport} disabled={loading} variant="outline" className="rounded-xl">
        {loading ? (
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <Download className="h-4 w-4 mr-2" />
        )}
        {loading ? "Importing..." : "Import Holidays"}
      </Button>

      <Dialog open={!!result} onOpenChange={(o) => !o && setResult(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              Holiday Import Complete
            </DialogTitle>
          </DialogHeader>
          {result && (
            <div className="space-y-3 py-2">
              <div className="flex gap-4 text-sm">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-emerald-600">{result.created}</span>
                  <span className="text-muted-foreground">new</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-primary">{result.updated}</span>
                  <span className="text-muted-foreground">updated</span>
                </div>
                {result.skipped > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-amber-600">{result.skipped}</span>
                    <span className="text-muted-foreground">skipped</span>
                  </div>
                )}
                <div className="text-muted-foreground ml-auto">Year {result.year}</div>
              </div>
              <div className="max-h-60 overflow-y-auto space-y-1.5 border border-border rounded-lg p-3">
                {result.holidays?.map((h, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="font-medium">{h.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground font-mono">{h.date}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          h.action === "created"
                            ? "bg-emerald-50 text-emerald-600"
                            : h.action === "updated"
                            ? "bg-primary-tint text-primary-deep"
                            : "bg-amber-50 text-amber-600"
                        }`}
                      >
                        {h.action}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              {(result.skipped > 0 || result.updated > 0) && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  <p className="text-xs text-amber-700">
                    {result.skipped > 0 &&
                      `${result.skipped} holiday(s) were skipped because you previously edited them. `}
                    {result.updated > 0 &&
                      `${result.updated} holiday(s) were updated with the latest official dates. Review them below and edit if needed.`}
                  </p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setResult(null)} className="rounded-xl">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}