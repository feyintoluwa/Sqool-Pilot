import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function EmptyState({ icon: Icon, title, description, actionLabel, onAction }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <Card className="shadow-sm p-12 flex flex-col items-center justify-center text-center">
        {Icon && (
          <div className="p-4 rounded-lg bg-primary/10 mb-4">
            <Icon className="h-8 w-8 text-primary" />
          </div>
        )}
        <h3 className="text-lg font-semibold mb-1">{title}</h3>
        {description && <p className="text-muted-foreground text-sm max-w-sm">{description}</p>}
        {actionLabel && onAction && (
          <Button onClick={onAction} className="mt-4">{actionLabel}</Button>
        )}
      </Card>
    </motion.div>
  );
}