import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Loader2, CheckCircle2, XCircle, ArrowRight } from "@/lib/icons";
import { toast } from "@/components/ui/use-toast";

export default function ClaimChildCard({ onLinked, compact = false }) {
  const [schoolUsername, setSchoolUsername] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [loading, setLoading] = useState(false);
  const [schoolLookup, setSchoolLookup] = useState({ status: "idle", name: "" });

  useEffect(() => {
    const username = schoolUsername.trim().toLowerCase();
    if (!username) { setSchoolLookup({ status: "idle", name: "" }); return; }
    setSchoolLookup({ status: "searching", name: "" });
    const t = setTimeout(async () => {
      try {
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

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!schoolUsername.trim() || !admissionNumber.trim() || !dateOfBirth) {
      toast({ variant: "destructive", title: "Fill in all fields" });
      return;
    }
    setLoading(true);
    try {
      const res = await base44.functions.invoke("claimStudent", {
        schoolUsername: schoolUsername.trim().toLowerCase(),
        admissionNumber: admissionNumber.trim(),
        dateOfBirth,
      });
      const data = res.data || res;
      if (data && data.error) {
        toast({ variant: "destructive", title: "Couldn't link child", description: data.error });
        return;
      }
      // Persist school_id on the user if not already set
      const me = await base44.auth.me();
      if (!me.school_id && data.school_id) {
        await base44.functions.invoke("claimAppRole", { role: "parent" });
      }
      toast({
        title: data.pending_approval ? "Request sent" : "Child linked",
        description:
          data.message ||
          `${data.student?.full_name || "Your child"} is now linked to your account.`,
      });
      setAdmissionNumber("");
      setDateOfBirth("");
      onLinked?.();
    } catch (err) {
      toast({ variant: "destructive", title: "Couldn't link child", description: err?.message || "Try again." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className={compact ? "p-5" : "p-6"}>
      <div className="flex items-center gap-2 mb-4">
        <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
          <UserPlus className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h3 className="font-semibold">Link your child</h3>
          <p className="text-sm text-muted-foreground">
            {compact ? "Add another child to your account." : "Enter your child's details to link them to your account."}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label>School Username</Label>
          <Input
            value={schoolUsername}
            onChange={(e) => setSchoolUsername(e.target.value.toLowerCase())}
            placeholder="e.g. springfieldacademy"
            className="mt-1.5 h-10 rounded-xl font-mono"
          />
          {schoolLookup.status === "searching" && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking school...
            </div>
          )}
          {schoolLookup.status === "found" && (
            <div className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-500 mt-1">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Found: {schoolLookup.name}</span>
            </div>
          )}
          {schoolLookup.status === "not_found" && (
            <div className="flex items-center gap-1.5 text-xs text-destructive mt-1">
              <XCircle className="h-3.5 w-3.5 shrink-0" /> No school found
            </div>
          )}
        </div>

        <div>
          <Label>Admission Number</Label>
          <Input
            value={admissionNumber}
            onChange={(e) => setAdmissionNumber(e.target.value)}
            placeholder="e.g. SQP/2025/001"
            className="mt-1.5 h-10 rounded-xl"
          />
        </div>

        <div>
          <Label>Date of Birth</Label>
          <Input
            type="date"
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
            className="mt-1.5 h-10 rounded-xl"
          />
        </div>

        <Button type="submit" disabled={loading} className="w-full h-10 rounded-xl font-semibold">
          {loading ? "Linking..." : "Link child"}
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </form>
    </Card>
  );
}