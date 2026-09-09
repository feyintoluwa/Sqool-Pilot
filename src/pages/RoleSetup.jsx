import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shield, BookOpen, Users, ArrowRight } from "lucide-react";
import AppLoader from "@/components/shared/AppLoader";
import { ILLUSTRATED_ICONS } from "@/lib/illustratedIcons";
import { motion } from "framer-motion";

const roles = [
  { value: "admin", label: "Admin", desc: "Full school management", icon: Shield, color: "bg-primary/10 text-primary border-primary" },
  { value: "teacher", label: "Teacher", desc: "Class & student management", icon: BookOpen, color: "bg-primary/10 text-primary border-primary" },
  { value: "parent", label: "Parent", desc: "View child's progress", icon: Users, color: "bg-primary/10 text-primary border-primary" },
];

export default function RoleSetup() {
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState("admin");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const checkUser = async () => {
      const user = await base44.auth.me();
      if (user?.app_role) {
        navigate(`/${user.app_role}`);
        return;
      }
      setLoading(false);
    };
    checkUser();
  }, [navigate]);

  const handleSubmit = async () => {
    setSaving(true);
    if (selectedRole === "admin") {
      // Redirect to full school registration flow
      navigate("/school-register");
      return;
    }
    if (selectedRole === "teacher") {
      navigate("/teacher-register");
      return;
    }
    // Parent: set role and look up their school_id from ParentStudentLink
    const user = await base44.auth.me();
    let parentSchoolId = "";
    const links = await base44.entities.ParentStudentLink.filter({ parent_email: user.email });
    if (links.length > 0) {
      parentSchoolId = links[0].school_id || "";
    }
    await base44.auth.updateMe({ app_role: "parent", school_id: parentSchoolId });
    navigate("/parent");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AppLoader className="h-auto" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-primary/10 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl flex flex-col lg:flex-row gap-8 lg:gap-12 items-center">
        <div className="hidden lg:flex flex-1 items-center justify-center">
          <img src={ILLUSTRATED_ICONS.authHero} alt="" className="max-w-sm w-full object-contain" />
        </div>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-lg"
      >
        <div className="text-center mb-8">
          <div className="inline-flex h-12 w-12 rounded-xl overflow-hidden items-center justify-center mb-4">
            <img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png" alt="Skool Pilot Logo" className="h-full w-full object-contain" />
          </div>
          <h1 className="text-2xl font-bold">Welcome to Skool Pilot</h1>
          <p className="text-muted-foreground mt-2">Let's set up your account</p>
        </div>

        <Card className="p-6 border-0 shadow-lg space-y-6">
          <div>
            <Label className="text-sm font-semibold mb-3 block">Select your role</Label>
            <div className="grid grid-cols-3 gap-3">
              {roles.map((r) => (
                <button
                  key={r.value}
                  onClick={() => setSelectedRole(r.value)}
                  className={`p-4 rounded-xl border-2 transition-all text-center ${
                    selectedRole === r.value
                      ? r.color + " border-2"
                      : "border-border hover:border-muted-foreground/30"
                  }`}
                >
                  <r.icon className="h-6 w-6 mx-auto mb-2" />
                  <p className="text-sm font-semibold">{r.label}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{r.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-muted text-sm text-muted-foreground">
            {selectedRole === "admin" && "You'll set up your school details on the next step."}
            {selectedRole === "teacher" && "You'll need your school's username and an invitation code."}
            {selectedRole === "parent" && "You'll be able to view your child's progress after setup."}
          </div>

          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="w-full h-11 rounded-xl font-semibold"
          >
            {saving ? "Setting up..." : "Continue"}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </Card>
      </motion.div>
      </div>
    </div>
  );
}