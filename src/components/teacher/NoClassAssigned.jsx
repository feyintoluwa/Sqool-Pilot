import PageHeader from "@/components/shared/PageHeader";
import { School } from "@/lib/icons";

export default function NoClassAssigned({ title = "No Class Assigned", description }) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <div className="flex flex-col items-center justify-center text-center py-16 px-4">
        <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center mb-4">
          <School className="h-7 w-7 text-primary" />
        </div>
        <h2 className="text-lg font-semibold mb-2">You haven't been assigned a class</h2>
        <p className="text-sm text-muted-foreground max-w-sm">
          Contact your school admin to add you to a class. Once assigned, you'll be able to see your students and manage attendance and grades.
        </p>
      </div>
    </div>
  );
}