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
            <div className={`flex items-center gap-3 border p-4 shadow-lg ${
              loading
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-emerald-600 text-white border-emerald-600"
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
            <Upload className="h-5 w-5" />{title}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Template download */}
          <div className="flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3">
            <div>
              <p className="text-sm font-medium">Download template</p>
              <p className="text-xs text-muted-foreground">Use this CSV template to format your data correctly.</p>
            </div>
            <Button variant="outline" size="sm" className="rounded-xl shrink-0" onClick={downloadTemplate}>
              <Download className="h-4 w-4 mr-1" />CSV
            </Button>
          </div>

          {/* File picker */}
          {!result && (
            <label className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border p-6 cursor-pointer hover:bg-muted/30 transition-colors ${loading ? "opacity-50 pointer-events-none" : ""}`}>
              <Upload className="h-6 w-6 text-muted-foreground" />
              <span className="text-sm font-medium">{file ? file.name : "Click to upload CSV"}</span>
              <span className="text-xs text-muted-foreground">Only .csv files are supported</span>
              <input ref={inputRef} type="file" accept=".csv" className="hidden" onChange={handleFile} />
            </label>
          )}

          {/* Preview */}
          {preview && !result && (
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="bg-muted/40 px-4 py-2 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Preview</span>
                <Badge variant="secondary">{preview.rows.length} rows detected</Badge>
              </div>
              <div className="overflow-x-auto max-h-48">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/20">
                      {preview.headers.map((h) => (
                        <th key={h} className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">{h.replace(/_/g, " ")}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(0, 5).map((row, i) => (
                      <tr key={i} className="border-b border-border last:border-0">
                        {preview.headers.map((h) => (
                          <td key={h} className="px-3 py-1.5 truncate max-w-[120px]">{row[h] || "—"}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.rows.length > 5 && (
                  <p className="text-xs text-muted-foreground text-center py-2">+{preview.rows.length - 5} more rows</p>
                )}
              </div>
            </div>
          )}

          {/* Result */}
          {result && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-center">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 mx-auto mb-1" />
                  <p className="text-lg font-bold text-emerald-700">{result.success}</p>
                  <p className="text-xs text-emerald-600">Imported</p>
                </div>
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-center">
                  <XCircle className="h-5 w-5 text-red-500 mx-auto mb-1" />
                  <p className="text-lg font-bold text-red-600">{result.failed}</p>
                  <p className="text-xs text-red-500">Failed</p>
                </div>
              </div>
              {result.errors?.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 max-h-36 overflow-y-auto space-y-1">
                  <div className="flex items-center gap-1.5 mb-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <span className="text-xs font-medium text-amber-700">Errors</span>
                  </div>
                  {result.errors.map((err, i) => (
                    <p key={i} className="text-xs text-amber-700">{err}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleClose(false)} className="rounded-xl">
            {result ? "Close" : "Cancel"}
          </Button>
          {!result && (
            <Button
              onClick={handleImport}
              disabled={!preview?.rows?.length || loading}
              className="rounded-xl"
            >
              {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Importing…</> : `Import ${preview?.rows?.length || ""} records`}
            </Button>
          )}
          {result && (
            <Button onClick={reset} variant="outline" className="rounded-xl">
              Import more
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}