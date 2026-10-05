import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookOpen, ArrowRight, AlertCircle, CheckCircle2, Loader2, XCircle } from "@/lib/icons";
import { motion } from "framer-motion";

export default function TeacherRegister() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ firstName: "", surname: "", schoolUsername: "", inviteCode: "" });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [schoolLookup, setSchoolLookup] = useState({ status: "idle", name: "" });

  // Debounced live lookup of the school by username as the teacher types
  useEffect(() => {
    const username = form.schoolUsername.trim().toLowerCase();
    if (!username) {setSchoolLookup({ status: "idle", name: "" });return;}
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
  }, [form.schoolUsername]);

  const validate = () => {
    const e = {};
    if (!form.firstName.trim()) e.firstName = "First name is required";
    if (!form.surname.trim()) e.surname = "Surname is required";
    if (!form.schoolUsername.trim()) e.schoolUsername = "School username is required";
    if (!form.inviteCode.trim()) e.inviteCode = "Invitation code is required";
    return e;
  };

  const handleSubmit = async () => {
    const e = validate();
    if (Object.keys(e).length) {setErrors(e);return;}

    setLoading(true);
    setErrors({});

    try {
      const res = await base44.functions.invoke("registerTeacher", {
        fullName: `${form.firstName} ${form.surname}`.trim(),
        schoolUsername: form.schoolUsername.trim().toLowerCase(),
        inviteCode: form.inviteCode.trim().toUpperCase()
      });
      const data = res.data || res;

      if (data && data.error) {
        setErrors({ [data.field || "inviteCode"]: data.error });
        setLoading(false);
        return;
      }

      // Store app role, school_id, teacher_id in user data for RLS
      await base44.auth.updateMe({
        app_role: "teacher",
        school_id: data.school_id,
        teacher_id: data.teacher_id || ""
      });

      window.location.href = "/teacher";
    } catch (err) {
      setErrors({ inviteCode: "Something went wrong. Please try again." });
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-primary/10 flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex h-12 w-12 rounded-xl overflow-hidden items-center justify-center mb-4">
            <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/4877e0721_SP_SVG_Logo.svg" alt="Skool Pilot Logo" className="h-full w-full object-contain" />
          </div>
          <h1 className="text-2xl font-bold">Teacher Registration</h1>
          <p className="text-muted-foreground mt-2">Join your school using an invitation code</p>
        </div>

        <Card className="p-6 border-0 shadow-lg space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>First Name</Label>
              <Input
                value={form.firstName}
                onChange={(e) => {setForm((f) => ({ ...f, firstName: e.target.value }));setErrors((er) => ({ ...er, firstName: "" }));}}
                placeholder="John"
                className="mt-1.5 h-10 rounded-xl" />
              {errors.firstName && <p className="text-destructive text-xs mt-1">{errors.firstName}</p>}
            </div>
            <div>
              <Label>Surname</Label>
              <Input
                value={form.surname}
                onChange={(e) => {setForm((f) => ({ ...f, surname: e.target.value }));setErrors((er) => ({ ...er, surname: "" }));}}
                placeholder="Smith"
                className="mt-1.5 h-10 rounded-xl" />
              {errors.surname && <p className="text-destructive text-xs mt-1">{errors.surname}</p>}
            </div>
          </div>

          <div>
            <Label>School Username</Label>
            <p className="text-xs text-muted-foreground mb-1.5">The unique username of your school</p>
            <Input
              value={form.schoolUsername}
              onChange={(e) => {setForm((f) => ({ ...f, schoolUsername: e.target.value.toLowerCase() }));setErrors((er) => ({ ...er, schoolUsername: "" }));}}
              placeholder="e.g. springfieldacademy"
              className="mt-0 h-10 rounded-xl font-mono" />
            
            {schoolLookup.status === "searching" &&
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking school...
              </div>
            }
            {schoolLookup.status === "found" &&
            <div className="flex items-center gap-1.5 text-xs text-success mt-1">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Found: {schoolLookup.name}</span>
              </div>
            }
            {schoolLookup.status === "not_found" && !errors.schoolUsername &&
            <div className="flex items-center gap-1.5 text-xs text-destructive mt-1">
                <XCircle className="h-3.5 w-3.5 shrink-0" /> No school found with this username
              </div>
            }
            {errors.schoolUsername && <p className="text-destructive text-xs mt-1">{errors.schoolUsername}</p>}
          </div>

          <div>
            <Label>Invitation Code</Label>
            <Input
              value={form.inviteCode}
              onChange={(e) => {setForm((f) => ({ ...f, inviteCode: e.target.value.toUpperCase() }));setErrors((er) => ({ ...er, inviteCode: "" }));}}
              placeholder="e.g. XKQT-8821"
              className="mt-1.5 h-10 rounded-xl font-mono tracking-widest" />
            
            {errors.inviteCode && <p className="text-destructive text-xs mt-1">{errors.inviteCode}</p>}
          </div>

          <Button
            onClick={handleSubmit}
            disabled={loading}
            className="w-full h-11 rounded-xl font-semibold">
            
            {loading ? "Verifying..." : "Join School"}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            Registering a new school?{" "}
            <Link to="/school-register" className="text-primary font-medium hover:underline">
              Register here
            </Link>
          </p>
        </Card>
      </motion.div>
    </div>);

}