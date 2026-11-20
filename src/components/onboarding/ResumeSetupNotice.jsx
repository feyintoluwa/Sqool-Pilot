// Shown when an administrator returns to a school setup they never finished.
export default function ResumeSetupNotice() {
  return (
    <div className="mb-5 rounded-lg border border-primary/25 bg-primary-tint px-4 py-3">
      <p className="text-sm font-semibold text-ink">Finish setting up your school</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Your setup was not completed. Everything you entered is saved, so pick up from here.
      </p>
    </div>
  );
}