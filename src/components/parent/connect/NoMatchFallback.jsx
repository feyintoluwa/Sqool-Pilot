import React from "react";
import { Button } from "@/components/ui/button";
import { XCircle, ArrowLeft, School } from "@/lib/icons";

export default function NoMatchFallback({ match, onTryAgain }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5 p-2 rounded-lg bg-destructive/5 border border-destructive/20">
        <XCircle className="h-5 w-5 text-destructive shrink-0" />
        <p className="text-sm font-medium text-foreground">We couldn't confirm your child with those details.</p>
      </div>

      <div className="rounded-lg border border-border p-5 space-y-3">
        <p className="text-sm text-muted-foreground">
          This can happen if the admission number or date of birth doesn't match what your child's school has on file.
        </p>
        {match?.school?.name && (
          <div className="flex items-center gap-2 pt-3 border-t border-border">
            <School className="h-4 w-4 text-muted-foreground shrink-0" />
            <p className="text-sm">
              <span className="text-muted-foreground">Contact </span>
              <span className="font-medium text-foreground">{match.school.name}</span>
              {match.school.admin_email && (
                <>
                  <span className="text-muted-foreground"> at </span>
                  <span className="font-medium text-primary">{match.school.admin_email}</span>
                </>
              )}
              {" "}to confirm your child's details.
            </p>
          </div>
        )}
        {!match?.school?.name && (
          <p className="text-sm text-muted-foreground">
            Please contact your child's school directly to confirm your child's admission details.
          </p>
        )}
      </div>

      <Button onClick={onTryAgain} variant="outline" className="w-full h-11">
        <ArrowLeft className="mr-2 h-4 w-4" />
        Try again
      </Button>
    </div>
  );
}