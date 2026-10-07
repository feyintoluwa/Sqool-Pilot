import { Card } from "@/components/ui/card";

/**
 * View-only profile card. Displays a list of label/value fields
 * without any editing controls.
 */
export default function ProfileCard({ title, description, icon: Icon, fields }) {
  return (
    <Card className="border shadow-sm p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
          <Icon className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <dl className="space-y-0">
        {fields.map((field, i) => (
          <div
            key={field.label}
            className={`flex justify-between items-start gap-4 py-3 ${i < fields.length - 1 ? "border-b border-border/60" : ""}`}
          >
            <dt className="text-sm text-muted-foreground shrink-0">{field.label}</dt>
            <dd className="text-sm font-medium text-right break-words min-w-0">
              {field.value || "—"}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export const SCHOOL_TYPE_LABELS = {
  nursery_primary: "Nursery & Primary",
  secondary: "Secondary",
  nursery_primary_secondary: "Nursery, Primary & Secondary",
  other: "Other",
};