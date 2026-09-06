import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Users, ChevronDown, ChevronUp } from "lucide-react";

const PREVIEW = 4;

export default function EnrollmentByClass({ classes, students }) {
  const [expanded, setExpanded] = useState(false);

  const data = classes.map((cls) => {
    const count = students.filter((s) => s.class_id === cls.id && s.status === "active").length;
    const capacity = cls.capacity || 30;
    const pct = Math.min(Math.round((count / capacity) * 100), 100);
    return { ...cls, count, capacity, pct };
  }).sort((a, b) => b.count - a.count);

  const visible = expanded ? data : data.slice(0, PREVIEW);

  return (
    <Card className="border shadow-sm p-6">
      <h3 className="font-semibold mb-4 flex items-center gap-2">
        <Users className="h-4 w-4 text-muted-foreground" />
        Enrollment by Class
      </h3>
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">No classes yet</p>
      ) : (
        <>
          <div className="space-y-3">
            {visible.map((cls) => (
              <div key={cls.id}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium">{cls.name}</span>
                  <span className="text-xs text-muted-foreground">{cls.count} / {cls.capacity}</span>
                </div>
                <div className="w-full bg-muted rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${cls.pct >= 90 ? "bg-destructive" : cls.pct >= 70 ? "bg-warning" : "bg-primary"}`}
                    style={{ width: `${cls.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          {data.length > PREVIEW && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="mt-4 flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              {expanded ? <><ChevronUp className="h-3.5 w-3.5" /> Show less</> : <><ChevronDown className="h-3.5 w-3.5" /> See full ({data.length} classes)</>}
            </button>
          )}
        </>
      )}
    </Card>
  );
}