import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { School, Shield, BookOpen, Users, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";

const roles = [
  { value: "admin", label: "Admin", desc: "Full school management", icon: Shield, color: "bg-primary/10 text-primary border-primary" },
  { value: "teacher", label: "Teacher", desc: "Class & student management", icon: BookOpen, color: "bg-emerald-50 text-emerald-600 border-emerald-500" },
  { value: "parent", label: "Parent", desc: "View child's progress", icon: Users, color: "bg-amber-50 text-amber-600 border-amber-500" },
];

export default function RoleSetup() {
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState("admin");
  const [schoolName, setSchoolName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const checkUser = async () => {
      const user = await base44.auth.me();
      if (user?.role && user.role !== "user") {
        navigate(`/${user.role}`);
        return;
      }
      setLoading(false);
    };
    checkUser();
  }, [navigate]);

  const handleSubmit = async () => {
    setSaving(true);
    const updateData = { role: selectedRole };
    if (selectedRole === "admin" && schoolName) {
      updateData.school_name = schoolName;
    }
    await base44.auth.updateMe(updateData);
    navigate(`/${selectedRole}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-lg"
      >
        <div className="text-center mb-8">
          <div className="inline-flex h-12 w-12 rounded-xl bg-primary items-center justify-center mb-4">
            <School className="h-6 w-6 text-primary-foreground" />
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

          {selectedRole === "admin" && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}>
              <Label htmlFor="school" className="text-sm font-semibold">School Name</Label>
              <Input
                id="school"
                placeholder="e.g. Springfield Academy"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="mt-2 h-11 rounded-xl"
              />
            </motion.div>
          )}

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
  );
}