import { useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import AuthShell from "@/components/auth/AuthShell";
import { Link2, ArrowRight, AlertCircle } from "lucide-react";

export default function SignIn() {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const clean = username.trim().toLowerCase();
    if (!clean) {
      setError("Enter your school username");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const schools = await base44.entities.School.filter({ username: clean });
      if (schools.length === 0) {
        setError("No school found with this username");
        setLoading(false);
        return;
      }
      const school = schools[0];
      localStorage.setItem(
        "sqool_pending_school",
        JSON.stringify({ id: school.id, name: school.name, username: school.username })
      );
      base44.auth.redirectToLogin(window.location.href);
    } catch (err) {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Sign in to Sqool Pilot"
      subtitle="Enter your school username to continue."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-destructive/10 text-destructive text-xs">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {error}
          </div>
        )}

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
            School Username
          </label>
          <div className="flex items-stretch rounded-xl border border-input bg-background focus-within:ring-1 focus-within:ring-ring overflow-hidden">
            <span className="flex items-center pl-3 text-muted-foreground">
              <Link2 className="h-4 w-4" />
            </span>
            <input
              value={username}
              onChange={(e) => {
                setUsername(e.target.value.toLowerCase().replace(/\s/g, ""));
                setError("");
              }}
              placeholder="schoolusername"
              autoFocus
              className="flex-1 bg-transparent px-2 py-2.5 text-sm outline-none font-mono min-w-0"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-11 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center"
        >
          {loading ? "Checking..." : "Continue"}
          {!loading && <ArrowRight className="ml-1.5 h-4 w-4" />}
        </button>

        <div className="text-center">
          <a
            href="mailto:support@sqoolpilot.app"
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            What's my username?
          </a>
        </div>
      </form>

      <p className="text-center text-xs text-muted-foreground mt-4">
        Don't have a school account?{" "}
        <Link to="/school-register" className="text-primary font-medium hover:underline">
          Register your school
        </Link>
      </p>
    </AuthShell>
  );
}