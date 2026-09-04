import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import AuthShell from "@/components/auth/AuthShell";
import { Mail, Lock, ArrowLeft, ArrowRight, AlertCircle, Eye, EyeOff } from "lucide-react";

export default function CreateAccount() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const e = {};
    if (!form.email.trim()) e.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = "Enter a valid email";
    if (!form.password) e.password = "Password is required";
    else if (form.password.length < 8) e.password = "Min. 8 characters";
    if (form.confirm !== form.password) e.confirm = "Passwords do not match";
    return e;
  };

  const handleSubmit = async (ev) => {
    ev?.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setLoading(true);
    // Hand off to the platform's hosted signup, then land on school registration
    base44.auth.redirectToLogin("/school-register");
  };

  return (
    <AuthShell title="Create your account" subtitle="Sign up to get started with Sqool Pilot">
      <button
        type="button"
        onClick={() => navigate("/signin")}
        className="flex items-center gap-1.5 text-sm font-medium text-primary hover:opacity-80 transition-opacity mb-4"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to sign in
      </button>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Email</label>
          <div className="flex items-stretch rounded-xl border border-input bg-background focus-within:ring-1 focus-within:ring-ring overflow-hidden">
            <span className="flex items-center pl-3 text-muted-foreground">
              <Mail className="h-4 w-4" />
            </span>
            <input
              type="email"
              value={form.email}
              onChange={(ev) => { setForm((f) => ({ ...f, email: ev.target.value })); setErrors((e) => ({ ...e, email: "" })); }}
              placeholder="you@example.com"
              className="flex-1 bg-transparent px-2 py-2.5 text-sm outline-none min-w-0"
            />
          </div>
          {errors.email && <p className="text-destructive text-xs mt-1">{errors.email}</p>}
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Password</label>
          <div className="flex items-stretch rounded-xl border border-input bg-background focus-within:ring-1 focus-within:ring-ring overflow-hidden">
            <span className="flex items-center pl-3 text-muted-foreground">
              <Lock className="h-4 w-4" />
            </span>
            <input
              type={showPwd ? "text" : "password"}
              value={form.password}
              onChange={(ev) => { setForm((f) => ({ ...f, password: ev.target.value })); setErrors((e) => ({ ...e, password: "" })); }}
              placeholder="Min. 8 characters"
              className="flex-1 bg-transparent px-2 py-2.5 text-sm outline-none min-w-0"
            />
            <button
              type="button"
              onClick={() => setShowPwd((s) => !s)}
              className="flex items-center px-3 text-muted-foreground hover:text-foreground"
              tabIndex={-1}
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="text-destructive text-xs mt-1">{errors.password}</p>}
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Confirm Password</label>
          <div className="flex items-stretch rounded-xl border border-input bg-background focus-within:ring-1 focus-within:ring-ring overflow-hidden">
            <span className="flex items-center pl-3 text-muted-foreground">
              <Lock className="h-4 w-4" />
            </span>
            <input
              type={showPwd ? "text" : "password"}
              value={form.confirm}
              onChange={(ev) => { setForm((f) => ({ ...f, confirm: ev.target.value })); setErrors((e) => ({ ...e, confirm: "" })); }}
              placeholder="Re-enter password"
              className="flex-1 bg-transparent px-2 py-2.5 text-sm outline-none min-w-0"
            />
          </div>
          {errors.confirm && <p className="text-destructive text-xs mt-1">{errors.confirm}</p>}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-11 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center"
        >
          {loading ? "Redirecting..." : "Create account"}
          {!loading && <ArrowRight className="ml-1.5 h-4 w-4" />}
        </button>

        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link to="/signin" className="text-primary font-medium hover:underline">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}