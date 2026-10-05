import { Button } from "@/components/ui/button";
import { CheckCircle, ArrowRight, School, LogIn } from "@/lib/icons";
import { motion } from "framer-motion";
import OnboardingShell from "@/components/onboarding/OnboardingShell";

export default function TeacherVerifiedStep({ schoolName, teacherName, onContinue, onLogin, onBack }) {
  return (
    <OnboardingShell onBack={onBack}>
      <div className="text-center py-4">
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", duration: 0.5 }}
          className="h-16 w-16 rounded-full bg-success/10 flex items-center justify-center mx-auto mb-6"
        >
          <CheckCircle className="h-8 w-8 text-success" />
        </motion.div>

        <h1 className="text-2xl font-bold tracking-tight">Invitation verified</h1>

        <div className="mt-6 p-5 rounded-xl border border-border bg-card">
          <div className="flex items-center justify-center gap-2 text-primary mb-2">
            <School className="h-5 w-5" />
            <span className="text-lg font-semibold">{schoolName}</span>
          </div>
          <p className="text-muted-foreground text-sm">
            You've been invited to join this school as a <span className="font-semibold text-foreground">Teacher</span>.
          </p>
          {teacherName && (
            <p className="text-xs text-muted-foreground mt-3 pt-3 border-t border-border">
              Invited for: <span className="font-medium text-foreground">{teacherName}</span>
            </p>
          )}
        </div>

        <Button onClick={onContinue} size="lg" className="w-full mt-6 h-11">
          Continue <ArrowRight className="ml-2 h-4 w-4" />
        </Button>

        <button
          onClick={onLogin}
          className="mt-4 flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-full"
        >
          <LogIn className="h-4 w-4" />
          Already have an account? Log in
        </button>
      </div>
    </OnboardingShell>
  );
}