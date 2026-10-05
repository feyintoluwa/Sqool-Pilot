import { Button } from "@/components/ui/button";
import { CheckCircle } from "@/lib/icons";
import { motion } from "framer-motion";

export default function CompleteStep({ schoolName, username, summary, onGoToDashboard }) {
  return (
    <div className="min-h-screen flex flex-col bg-background items-center justify-center px-4">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-md text-center">
        <div className="h-16 w-16 mx-auto mb-4 rounded-full bg-success/10 flex items-center justify-center">
          <CheckCircle className="h-8 w-8 text-success" />
        </div>
        <h1 className="text-2xl font-bold">Your school is ready 🎉</h1>
        <p className="text-muted-foreground mt-2">Your Sqool Pilot workspace for {schoolName} has been created.</p>
        <div className="mt-6 border border-border rounded-lg p-4 text-left space-y-2.5">
          <div className="flex justify-between"><span className="text-sm text-muted-foreground">School</span><span className="text-sm font-semibold">{schoolName}</span></div>
          <div className="flex justify-between"><span className="text-sm text-muted-foreground">Username</span><span className="text-sm font-mono">{username}</span></div>
          <div className="flex justify-between"><span className="text-sm text-muted-foreground">Classes</span><span className="text-sm font-semibold">{summary.classes}</span></div>
          <div className="flex justify-between"><span className="text-sm text-muted-foreground">Teachers</span><span className="text-sm font-semibold">{summary.teachers}</span></div>
          <div className="flex justify-between"><span className="text-sm text-muted-foreground">Students</span><span className="text-sm font-semibold">{summary.students}</span></div>
        </div>
        <Button onClick={onGoToDashboard} size="lg" className="w-full mt-6 h-12">Go to my school dashboard</Button>
      </motion.div>
    </div>
  );
}