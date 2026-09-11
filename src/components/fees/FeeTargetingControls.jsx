import { Label } from "@/components/ui/label";

/**
 * Gender and religion targeting controls for fee forms.
 * Each filter has a mode (apply_to / exclude) and a value (all / specific).
 *
 * Props:
 *  form     – the form state object
 *  setForm  – setter that merges a partial update into form
 */
export default function FeeTargetingControls({ form, setForm }) {
  const renderFilter = ({ label, modeKey, valueKey, options }) => {
    const isFiltered = form[valueKey] !== "all";
    return (
      <div className="rounded-xl border border-border p-3 space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
          <button
            type="button"
            onClick={() => setForm({ [valueKey]: "all", [modeKey]: "apply_to" })}
            className={`text-xs underline ${isFiltered ? "text-primary" : "text-muted-foreground/60"}`}
            disabled={!isFiltered}
          >
            {isFiltered ? "Clear" : ""}
          </button>
        </div>
        <div className="flex gap-2">
          <select
            value={form[valueKey]}
            onChange={(e) => setForm({ [valueKey]: e.target.value })}
            className="flex-1 h-9 rounded-lg border border-input bg-transparent px-2 text-sm"
          >
            <option value="all">All</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          {isFiltered && (
            <div className="flex rounded-lg border border-input overflow-hidden">
              <button
                type="button"
                onClick={() => setForm({ [modeKey]: "apply_to" })}
                className={`px-2.5 text-xs font-medium transition-colors ${form[modeKey] === "apply_to" ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:bg-muted"}`}
              >
                Only
              </button>
              <button
                type="button"
                onClick={() => setForm({ [modeKey]: "exclude" })}
                className={`px-2.5 text-xs font-medium transition-colors ${form[modeKey] === "exclude" ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:bg-muted"}`}
              >
                Except
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div>
      <Label>Targeting (optional)</Label>
      <p className="text-xs text-muted-foreground mt-0.5 mb-2">Limit which students this fee applies to by gender or religion.</p>
      <div className="grid grid-cols-2 gap-3">
        {renderFilter({
          label: "Gender",
          modeKey: "gender_filter_mode",
          valueKey: "gender_filter_value",
          options: [
            { value: "male", label: "Male" },
            { value: "female", label: "Female" },
          ],
        })}
        {renderFilter({
          label: "Religion",
          modeKey: "religion_filter_mode",
          valueKey: "religion_filter_value",
          options: [
            { value: "muslim", label: "Muslim" },
            { value: "christian", label: "Christian" },
          ],
        })}
      </div>
    </div>
  );
}