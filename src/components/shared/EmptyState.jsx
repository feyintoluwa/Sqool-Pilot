import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function EmptyState({ icon: Icon, illustration, title, description, actionLabel, onAction }) {
  return (
    <Card className="shadow-sm p-12 flex flex-col items-center justify-center text-center">
      {illustration ? (
        <img src={illustration} alt="" className="h-32 w-32 sm:h-40 sm:w-40 object-contain mb-4" />
      ) : Icon ? (
        <div className="p-4 rounded-lg bg-primary/10 mb-4">
          <Icon className="h-8 w-8 text-primary" />
        </div>
      ) : null}
      <h3 className="text-lg font-semibold mb-1">{title}</h3>
      {description && <p className="text-muted-foreground text-sm max-w-sm">{description}</p>}
      {actionLabel && onAction && (
        <Button onClick={onAction} className="mt-4">{actionLabel}</Button>
      )}
    </Card>
  );
}