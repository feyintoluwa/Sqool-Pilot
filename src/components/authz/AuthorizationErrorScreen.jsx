import { ShieldAlert, Loader2 } from "@/lib/icons";
import { Button } from "@/components/ui/button";
import { useAuthorization } from "@/lib/authorization/AuthorizationContext";

export default function AuthorizationErrorScreen() {
  const { error, refresh, status } = useAuthorization();
  const busy = status === "loading" || status === "refreshing";

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
        <ShieldAlert className="h-6 w-6 text-muted-foreground" />
      </div>
      <h1 className="text-lg font-semibold">We could not confirm your access</h1>
      <p className="text-sm text-muted-foreground max-w-sm">
        {error || "Something interrupted the check. Your dashboard is hidden until it succeeds."}
      </p>
      <Button variant="outline" className="rounded-xl" disabled={busy} onClick={() => refresh()}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Try again
      </Button>
    </div>
  );
}