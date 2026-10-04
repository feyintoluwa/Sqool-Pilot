import React from "react";
import { Button } from "@/components/ui/button";
import { User, GraduationCap, School, Link2 } from "@/lib/icons";

export default function FinalConnect({ parentName, match, onConnect, connecting }) {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-xl font-bold text-foreground">You're all set to connect</h2>
        <p className="text-sm text-muted-foreground mt-1">Confirm the details below to link your account.</p>
      </div>

      <div className="rounded-lg border border-border divide-y divide-border">
        <div className="flex items-center gap-3 p-4">
          <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
            <User className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="label-mono text-muted-foreground">Parent</p>
            <p className="text-sm font-medium text-foreground truncate">{parentName}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-4">
          <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <GraduationCap className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="label-mono text-muted-foreground">Child</p>
            <p className="text-sm font-medium text-foreground">{match.student.full_name}</p>
            <p className="text-xs text-muted-foreground">{match.student.class_name || "Class not set"}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-4">
          <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
            <School className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="label-mono text-muted-foreground">School</p>
            <p className="text-sm font-medium text-foreground">{match.school.name}</p>
          </div>
        </div>
      </div>

      <Button onClick={onConnect} disabled={connecting} className="w-full h-11">
        <Link2 className="mr-2 h-4 w-4" />
        {connecting ? "Connecting..." : "Connect my account"}
      </Button>
    </div>
  );
}