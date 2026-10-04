import React from "react";
import { Button } from "@/components/ui/button";
import { GraduationCap, School, CheckCircle2, XCircle } from "@/lib/icons";

export default function ConfirmChild({ match, onYes, onNo }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5 p-2 rounded-lg bg-success/5 border border-success/20">
        <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
        <p className="text-sm font-medium text-foreground">We found a student</p>
      </div>

      <div className="rounded-lg border border-border p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <GraduationCap className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-foreground text-lg">{match.student.full_name}</p>
            <p className="text-sm text-muted-foreground">{match.student.class_name || "Class not set"}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 pt-3 border-t border-border">
          <School className="h-4 w-4 text-muted-foreground shrink-0" />
          <p className="text-sm text-muted-foreground">{match.school.name}</p>
        </div>
      </div>

      <p className="text-center text-sm font-medium text-foreground">Is this your child?</p>

      <div className="grid grid-cols-2 gap-3">
        <Button onClick={onNo} variant="outline" className="h-11">
          <XCircle className="mr-2 h-4 w-4" />
          No, that's not mine
        </Button>
        <Button onClick={onYes} className="h-11">
          <CheckCircle2 className="mr-2 h-4 w-4" />
          Yes, this is my child
        </Button>
      </div>
    </div>
  );
}