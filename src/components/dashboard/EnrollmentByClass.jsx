import { Card } from "@/components/ui/card";
import { Users } from "lucide-react";

export default function EnrollmentByClass({ classes, students }) {
  const data = classes.map((cls) => {
    const count = students.filter((s) => s.class_id === cls.id && s.status === "active").length;
    const capacity = cls.capacity || 30;
    const pct = Math.min(Math.round((count / capacity) * 100), 100);
    return { ...cls, count, capacity, pct };
  }).sort((a, b) => b.count - a.count);

  return (
    <Card className="border-0 shadow-sm p-6">
      <h3 className="font-semibold mb-4 flex items-center gap-2">
        <Users className="h-4 w-4 text-muted-foreground" />
        Enrollment by Class
      </h3>
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">No classes yet</p>
      ) : (
        <div className="space-y-3">
          {data.map((cls) => (
            <div key={cls.id}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium">{cls.name}</span>
                <span className="text-xs text-muted-foreground">{cls.count} / {cls.capacity}</span>
              </div>
              <div className="w-full bg-muted rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all ${cls.pct >= 90 ? "bg-red-400" : cls.pct >= 70 ? "bg-amber-400" : "bg-primary"}`}
                  style={{ width: `${cls.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}