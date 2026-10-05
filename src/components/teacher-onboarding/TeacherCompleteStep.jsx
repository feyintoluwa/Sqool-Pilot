import { Button } from "@/components/ui/button";
import { CheckCircle, ArrowRight, School } from "@/lib/icons";
import { motion } from "framer-motion";

export default function TeacherCompleteStep({ schoolName, onGoToDashboard }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="flex-1 flex items-center justify-center px-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md text-center">
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", duration: 0.5, delay: 0.1 }}
            className="h-16 w-16 rounded-full bg-success/10 flex items-center justify-center mx-auto mb-6"
          >
            <CheckCircle className="h-8 w-8 text-success" />
          </motion.div>

          <h1 className="text-2xl font-bold tracking-tight">You're all set!</h1>

          <div className="mt-6 p-5 rounded-xl border border-border bg-card">
            <p className="text-muted-foreground text-sm mb-3">Your teacher account has been created and you're connected to:</p>
            <div className="flex items-center justify-center gap-2 text-primary">
              <School className="h-5 w-5" />
              <span className="text-lg font-semibold">{schoolName}</span>
            </div>
          </div>

          <Button onClick={onGoToDashboard} size="lg" className="w-full mt-8 h-12 text-base">
            Go to my dashboard <ArrowRight className="ml-2 h-5 w-5" />
          </Button>
        </motion.div>
      </div>
    </div>
  );
}