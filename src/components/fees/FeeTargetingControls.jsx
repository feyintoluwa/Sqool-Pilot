import { Label } from "@/components/ui/label";
import { DEPARTMENTS, useSchoolDepartments } from "@/lib/departments";
import { useSchoolContext } from "@/hooks/useSchoolContext";

/**
 * Gender, religion and department targeting controls for fee forms.
 * Gender and religion each have a mode (apply_to / exclude) and a value (all / specific).
 * Department allows multiple selections; none selected means every department.
 *
 * Props:
 *  form     – the form state object
 *  setForm  – setter that merges a partial update into form
 */
export default function FeeTargetingControls({ form, setForm }) {
  const { school } = useSchoolContext();
  const { departments: schoolDepartments } = useSchoolDepartments(school?.id);
  const availableDepartments = schoolDepartments?.length ? schoolDepartments : DEPARTMENTS;
  const departments = form.department_filter_values || [];

  const toggleDepartment = (value) => {
    setForm({
      department_filter_values: departments.includes(value)
        ? departments.filter((d) => d !== value)
        : [...departments, value],
    });
  };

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
      <p className="text-xs text-muted-foreground mt-0.5 mb-2">Limit which students this fee applies to by gender, religion or department.</p>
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
        <div className="col-span-2 rounded-xl border border-border p-3 space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-muted-foreground">Department</Label>
            {departments.length > 0 && (
              <button
                type="button"
                onClick={() => setForm({ department_filter_values: [] })}
                className="text-xs underline text-primary"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {availableDepartments.map((d) => {
              const active = departments.includes(d.value);
              return (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => toggleDepartment(d.value)}
                  className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors ${active ? "bg-primary text-primary-foreground border-primary" : "border-input bg-transparent text-muted-foreground hover:bg-muted"}`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            {departments.length === 0 ? "Applies to every department." : "Only students in the selected departments are charged."}
          </p>
        </div>
      </div>
    </div>
  );
}