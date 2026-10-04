import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, CheckCircle2, XCircle, ArrowRight } from "@/lib/icons";

export default function SearchChildForm({ onSubmit, loading, error }) {
  const [schoolUsername, setSchoolUsername] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [schoolLookup, setSchoolLookup] = useState({ status: "idle", name: "" });

  useEffect(() => {
    const username = schoolUsername.trim().toLowerCase();
    if (!username) { setSchoolLookup({ status: "idle", name: "" }); return; }
    setSchoolLookup({ status: "searching", name: "" });
    const t = setTimeout(async () => {
      try {
        const { base44 } = await import("@/api/base44Client");
        const schools = await base44.entities.School.filter({ username });
        if (schools.length > 0) {
          setSchoolLookup({ status: "found", name: schools[0].name || "" });
        } else {
          setSchoolLookup({ status: "not_found", name: "" });
        }
      } catch {
        setSchoolLookup({ status: "not_found", name: "" });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [schoolUsername]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      schoolUsername: schoolUsername.trim().toLowerCase(),
      admissionNumber: admissionNumber.trim(),
      dateOfBirth,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <Label htmlFor="schoolUsername">School username</Label>
        <Input
          id="schoolUsername"
          value={schoolUsername}
          onChange={(e) => setSchoolUsername(e.target.value.toLowerCase())}
          placeholder="e.g. greenfieldacademy"
          className="mt-1.5 h-11 font-mono"
        />
        {schoolLookup.status === "searching" && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1.5">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking school...
          </div>
        )}
        {schoolLookup.status === "found" && (
          <div className="flex items-center gap-1.5 text-xs text-success mt-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Found: {schoolLookup.name}</span>
          </div>
        )}
        {schoolLookup.status === "not_found" && (
          <div className="flex items-center gap-1.5 text-xs text-destructive mt-1.5">
            <XCircle className="h-3.5 w-3.5 shrink-0" /> No school found
          </div>
        )}
      </div>

      <div>
        <Label htmlFor="admissionNumber">Admission number</Label>
        <Input
          id="admissionNumber"
          value={admissionNumber}
          onChange={(e) => setAdmissionNumber(e.target.value)}
          placeholder="e.g. GA/2026/0042"
          className="mt-1.5 h-11"
        />
      </div>

      <div>
        <Label htmlFor="dateOfBirth">Child's date of birth</Label>
        <Input
          id="dateOfBirth"
          type="date"
          value={dateOfBirth}
          onChange={(e) => setDateOfBirth(e.target.value)}
          className="mt-1.5 h-11"
        />
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>
      )}

      <Button type="submit" disabled={loading} className="w-full h-11">
        {loading ? "Searching..." : "Find my child"}
        <ArrowRight className="ml-2 h-4 w-4" />
      </Button>
    </form>
  );
}