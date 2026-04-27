import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { User, Phone, Mail, Droplet, BookOpen, Calendar, AlertCircle } from "lucide-react";
import { format, parseISO } from "date-fns";

const statusColors = {
  active: "bg-emerald-50 text-emerald-600",
  inactive: "bg-red-50 text-red-600",
  transferred: "bg-amber-50 text-amber-600",
  graduated: "bg-violet-50 text-violet-600",
};

function InfoRow({ icon: Icon, label, value }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

export default function StudentProfileModal({ student, classes, onClose }) {
  const className = classes.find((c) => c.id === student.class_id)?.name || "—";
  const formatDate = (d) => { try { return d ? format(parseISO(d), "MMM d, yyyy") : "—"; } catch { return "—"; } };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Student Profile</DialogTitle>
        </DialogHeader>

        {/* Header */}
        <div className="flex items-center gap-4 py-2">
          <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center text-2xl font-bold text-primary">
            {student.full_name?.charAt(0)}
          </div>
          <div>
            <h2 className="text-xl font-bold">{student.full_name}</h2>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant="secondary">{className}</Badge>
              <Badge className={statusColors[student.status] || "bg-secondary"}>{student.status || "active"}</Badge>
              {student.special_needs && <Badge className="bg-amber-50 text-amber-600"><AlertCircle className="h-3 w-3 mr-1" />Special Needs</Badge>}
            </div>
          </div>
        </div>

        <div className="divide-y divide-border">
          <section className="py-3">
            <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-2">Personal</h3>
            <InfoRow icon={User} label="Gender" value={student.gender ? student.gender.charAt(0).toUpperCase() + student.gender.slice(1) : null} />
            <InfoRow icon={Calendar} label="Date of Birth" value={formatDate(student.date_of_birth)} />
            <InfoRow icon={Droplet} label="Blood Group" value={student.blood_group} />
            <InfoRow icon={User} label="Address" value={student.address} />
            {student.medical_notes && (
              <div className="flex items-start gap-3 py-2">
                <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-muted-foreground">Medical Notes</p>
                  <p className="text-sm">{student.medical_notes}</p>
                </div>
              </div>
            )}
          </section>

          <section className="py-3">
            <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-2">Admission</h3>
            <InfoRow icon={BookOpen} label="Admission Number" value={student.admission_number} />
            <InfoRow icon={Calendar} label="Admission Date" value={formatDate(student.admission_date)} />
            <InfoRow icon={BookOpen} label="Student ID" value={student.student_id} />
            <InfoRow icon={BookOpen} label="Previous School" value={student.previous_school} />
          </section>

          <section className="py-3">
            <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-2">Parent / Guardian 1</h3>
            <InfoRow icon={User} label="Name" value={student.parent_name} />
            <InfoRow icon={Mail} label="Email" value={student.parent_email} />
            <InfoRow icon={Phone} label="Phone" value={student.parent_phone} />
          </section>

          {student.guardian2_name && (
            <section className="py-3">
              <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-2">Guardian 2</h3>
              <InfoRow icon={User} label="Name" value={student.guardian2_name} />
              <InfoRow icon={Mail} label="Email" value={student.guardian2_email} />
              <InfoRow icon={Phone} label="Phone" value={student.guardian2_phone} />
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}