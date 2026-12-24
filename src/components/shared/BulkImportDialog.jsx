import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Upload, Download, CheckCircle2, XCircle, Loader2, AlertTriangle } from "@/lib/icons";
import { toast } from "sonner";

/**
 * Generic CSV bulk import dialog.
 *
 * Props:
 *  open, onOpenChange
 *  title        – dialog heading
 *  templateHeaders  – array of column header strings for the template
 *  templateRows     – array of example row arrays (optional)
 *  requiredFields   – array of { csvKey, label } that must be present
 *  onImport(rows)   – async fn receiving parsed rows as objects; should return {success, failed, errors[]}
 */
export default function BulkImportDialog({
  open,
  onOpenChange,
  title = "Bulk Import",
  templateHeaders = [],
  templateRows = [],
  requiredFields = [],
  onImport,
}) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null); // { headers, rows }
  const [result, setResult] = useState(null);   // { success, failed, errors }
  const [loading, setLoading] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(false);
  const inputRef = useRef();

  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleClose = (o) => {
    if (!o && !loading) reset();
    onOpenChange(o);
  };

  const parseCSV = (text) => {
    const lines = text.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return { headers: [], rows: [] };
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
    const rows = lines.slice(1).map((line) => {
      // Handle quoted fields
      const fields = [];
      let cur = "";
      let inQuote = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { inQuote = !inQuote; }
        else if (ch === "," && !inQuote) { fields.push(cur.trim()); cur = ""; }
        else { cur += ch; }
      }
      fields.push(cur.trim());
      const obj = {};
      headers.forEach((h, i) => { obj[h] = fields[i] ?? ""; });
      return obj;
    }).filter((r) => Object.values(r).some((v) => v !== ""));
    return { headers, rows };
  };

  const handleFile = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    setFile(f);
    setResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const parsed = parseCSV(ev.target.result);
      setPreview(parsed);
    };
    reader.readAsText(f);
  };

  const handleImport = async () => {
    if (!preview?.rows?.length) return;
    // Validate required fields
    const missing = requiredFields.filter((rf) => !preview.headers.includes(rf.csvKey));
    if (missing.length) {
      toast.error(`Missing required columns: ${missing.map((m) => m.label).join(", ")}`);
      return;
    }
    setLoading(true);
    setBannerVisible(true);
    onOpenChange(false);
    const res = await onImport(preview.rows);
    setResult(res);
    setLoading(false);
    if (res.success > 0) {
      toast.success(`Imported ${res.success} record${res.success !== 1 ? "s" : ""}`);
    }
    setTimeout(() => {
      setBannerVisible(false);
      setTimeout(() => reset(), 300);
    }, 4000);
  };

  const downloadTemplate = () => {
    const csvContent = [
      templateHeaders.join(","),
      ...templateRows.map((r) => r.join(",")),
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.toLowerCase().replace(/\s+/g, "_")}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <AnimatePresence>
        {bannerVisible && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] w-[calc(100vw-2rem)] max-w-md"
          >
            <div className={`flex items-center gap-3 rounded-none border p-4 ${
              loading
                ? "bg-[#0A52D4] text-white border-[#003CA4]"
                : "bg-[#15803D] text-white border-[#14532D]"
            }`}>
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Importing data…</p>
                    <p className="text-xs opacity-90">Please don't leave the app</p>
                  </div>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Import complete</p>
                    <p className="text-xs opacity-90">
                      {result?.success || 0} imported{result?.failed > 0 ? `, ${result.failed} failed` : ""}
                    </p>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="w-full max-w-[95vw] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-[#0A52D4]" />{title}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Template download */}
          <div className="flex items-center justify-between rounded-none bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] px-4 py-3 gap-3">
            <div>
              <p className="text-sm font-semibold text-[#191B23] dark:text-[#E1E2ED]">Download template</p>
              <p className="text-xs text-[#434654] dark:text-[#C3C6D7]">Use this CSV template to format your data correctly.</p>
            </div>
            <Button variant="outline" size="sm" className="rounded-none shrink-0" onClick={downloadTemplate}>
              <Download className="h-4 w-4 mr-1" />CSV
            </Button>
          </div>

          {/* File picker */}
          {!result && (
            <label className={`flex flex-col items-center justify-center gap-2 rounded-none border border-dashed border-[#737686] dark:border-[#8D90A0] bg-[#F3F3FE]/60 dark:bg-[#191B23]/60 p-6 cursor-pointer hover:border-[#0A52D4] hover:bg-[#DBE1FF]/20 transition-colors duration-100 ease-out ${loading ? "opacity-50 pointer-events-none" : ""}`}>
              <Upload className="h-6 w-6 text-[#0A52D4] dark:text-[#B4C5FF]" />
              <span className="text-sm font-semibold text-[#191B23] dark:text-[#E1E2ED]">{file ? file.name : "Click to upload CSV"}</span>
              <span className="text-xs text-[#434654] dark:text-[#C3C6D7]">Only .csv files are supported</span>
              <input ref={inputRef} type="file" accept=".csv" className="hidden" onChange={handleFile} />
            </label>
          )}

          {/* Preview */}
          {preview && !result && (
            <div className="rounded-none border border-[#C3C6D7] dark:border-[#434654] overflow-hidden">
              <div className="bg-[#F3F3FE] dark:bg-[#191B23] border-b border-[#C3C6D7] dark:border-[#434654] px-4 py-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">Preview</span>
                <Badge variant="secondary">{preview.rows.length} rows detected</Badge>
              </div>
              <div className="overflow-x-auto max-h-48">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE]/60 dark:bg-[#191B23]/60">
                      {preview.headers.map((h) => (
                        <th key={h} className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7]">{h.replace(/_/g, " ")}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(0, 5).map((row, i) => (
                      <tr key={i} className="border-b border-[#C3C6D7] dark:border-[#434654] last:border-0">
                        {preview.headers.map((h) => (
                          <td key={h} className="px-3 py-1.5 truncate max-w-[120px] tabular-nums">{row[h] || "—"}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.rows.length > 5 && (
                  <p className="text-xs text-[#434654] dark:text-[#C3C6D7] text-center py-2">+{preview.rows.length - 5} more rows</p>
                )}
              </div>
            </div>
          )}

          {/* Result */}
          {result && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-none bg-[#DCFCE7] border border-[#15803D]/30 p-3 text-center">
                  <CheckCircle2 className="h-5 w-5 text-[#15803D] mx-auto mb-1" />
                  <p className="text-lg font-bold text-[#14532D] tabular-nums">{result.success}</p>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#14532D]">Imported</p>
                </div>
                <div className="rounded-none bg-[#FFDAD6] border border-[#BA1A1A]/30 p-3 text-center">
                  <XCircle className="h-5 w-5 text-[#BA1A1A] mx-auto mb-1" />
                  <p className="text-lg font-bold text-[#93000A] tabular-nums">{result.failed}</p>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#93000A]">Failed</p>
                </div>
              </div>
              {result.errors?.length > 0 && (
                <div className="rounded-none bg-[#FEF3C7] border border-[#D97706]/30 p-3 max-h-36 overflow-y-auto space-y-1">
                  <div className="flex items-center gap-1.5 mb-2">
                    <AlertTriangle className="h-4 w-4 text-[#D97706]" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#78350F]">Errors</span>
                  </div>
                  {result.errors.map((err, i) => (
                    <p key={i} className="text-xs text-[#78350F]">{err}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleClose(false)} className="rounded-none">
            {result ? "Close" : "Cancel"}
          </Button>
          {!result && (
            <Button
              onClick={handleImport}
              disabled={!preview?.rows?.length || loading}
              className="rounded-none"
            >
              {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Importing…</> : `Import ${preview?.rows?.length || ""} records`}
            </Button>
          )}
          {result && (
            <Button onClick={reset} variant="outline" className="rounded-none">
              Import more
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
