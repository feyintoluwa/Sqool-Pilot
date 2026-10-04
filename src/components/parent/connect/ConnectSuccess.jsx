import React from "react";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { CheckCircle2, ArrowRight } from "@/lib/icons";

export default function ConnectSuccess({ studentName, onViewDashboard }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 text-center"
    >
      <motion.div
        initial={{ scale: 0.8 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.1, type: "spring", stiffness: 200 }}
        className="mx-auto h-16 w-16 rounded-full bg-success/10 flex items-center justify-center"
      >
        <CheckCircle2 className="h-8 w-8 text-success" />
      </motion.div>

      <div>
        <h2 className="text-2xl font-bold text-foreground">You're connected! 🎉</h2>
        <p className="text-sm text-muted-foreground mt-2 max-w-sm mx-auto">
          Your Sqool Pilot account is now connected to {studentName}'s school. You can view their attendance, grades, fees and school notices in one place.
        </p>
      </div>

      <Button onClick={onViewDashboard} className="w-full h-11">
        View my child's dashboard
        <ArrowRight className="ml-2 h-4 w-4" />
      </Button>
    </motion.div>
  );
}