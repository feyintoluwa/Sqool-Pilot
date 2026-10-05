import { Loader2 } from "@/lib/icons";

export default function AppLoader({ className = "h-64" }) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}