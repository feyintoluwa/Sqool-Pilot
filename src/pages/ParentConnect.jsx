import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { motion, AnimatePresence } from "framer-motion";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import AppLoader from "@/components/shared/AppLoader";
import SearchChildForm from "@/components/parent/connect/SearchChildForm";
import ConfirmChild from "@/components/parent/connect/ConfirmChild";
import NoMatchFallback from "@/components/parent/connect/NoMatchFallback";
import FinalConnect from "@/components/parent/connect/FinalConnect";
import ConnectSuccess from "@/components/parent/connect/ConnectSuccess";

const SQOOL_LOGO = "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/ed5e87d34_FullSPLogoSVG.svg";

const STEPS = [
  { key: "search", label: "Find your child" },
  { key: "confirm", label: "Confirm your child" },
  { key: "final", label: "Connect" },
];

export default function ParentConnect() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [step, setStep] = useState("search");
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const [parentName, setParentName] = useState("");
  const [match, setMatch] = useState(null);
  const [credentials, setCredentials] = useState(null);

  useEffect(() => {
    const init = async () => {
      const isAuth = await base44.auth.isAuthenticated();
      if (!isAuth) {
        navigate("/login?returnTo=/parent-connect");
        return;
      }
      const user = await base44.auth.me();
      // A staff account has its own dashboard; only parents connect children.
      if (user?.app_role && user.app_role !== "parent") {
        navigate("/");
        return;
      }
      if (!user?.app_role) {
        await base44.functions.invoke("claimAppRole", { role: "parent" });
      }
      const name = (user?.first_name || user?.last_name)
        ? `${user.first_name || ""} ${user.last_name || ""}`.trim()
        : (user?.full_name || "");
      setParentName(name);
      setChecking(false);
    };
    init();
  }, [navigate]);

  const handleSearch = async (data) => {
    setError("");
    setLoading(true);
    try {
      const res = await base44.functions.invoke("verifyStudentForParent", data);
      const result = res.data || res;
      if (result.error) {
        setError(result.error);
        setLoading(false);
        return;
      }
      setMatch(result);
      setCredentials(data);
      setStep("confirm");
      setLoading(false);
    } catch (err) {
      setError(err?.message || "Could not verify child. Try again.");
      setLoading(false);
    }
  };

  const handleConfirmYes = () => setStep("final");
  const handleConfirmNo = () => setStep("no_match");
  const handleTryAgain = () => {
    setStep("search");
    setError("");
    setMatch(null);
  };

  const handleConnect = async () => {
    setError("");
    setConnecting(true);
    try {
      // The link is created from the verified details entered during search — never from a bare student ID
      const res = await base44.functions.invoke("connectParentStudent", {
        schoolUsername: credentials?.schoolUsername,
        admissionNumber: credentials?.admissionNumber,
        dateOfBirth: credentials?.dateOfBirth,
      });
      const result = res.data || res;
      if (result.error) {
        setError(result.error);
        setConnecting(false);
        return;
      }
      const me = await base44.auth.me();
      if (!me.school_id && result.school_id) {
        await base44.functions.invoke("claimAppRole", { role: "parent" });
      }
      setStep("success");
      setConnecting(false);
    } catch (err) {
      setError(err?.message || "Could not connect. Try again.");
      setConnecting(false);
    }
  };

  const handleViewDashboard = () => {
    window.location.href = "/parent";
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AppLoader className="h-auto" />
      </div>
    );
  }

  const currentStepIndex = STEPS.findIndex((s) => s.key === step);
  const showSteps = step !== "success" && step !== "no_match";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="w-full bg-background border-b border-border">
        <div className="h-16 flex items-center justify-center px-4">
          <AppHeaderLogo className="w-[48vw] max-w-64 h-auto" />
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-[480px]">
          {showSteps && (
            <div className="flex items-center justify-center gap-2 mb-8">
              {STEPS.map((s, i) => (
                <div key={s.key} className="flex items-center gap-2">
                  <div
                    className={`h-1.5 w-10 rounded-full transition-colors ${
                      i <= currentStepIndex ? "bg-primary" : "bg-border"
                    }`}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="bg-card rounded-lg border border-border p-6 sm:p-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.2 }}
              >
                {step === "search" && (
                  <div className="space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold tracking-tight text-foreground">Find your child</h1>
                      <p className="text-muted-foreground mt-1 text-sm">
                        Enter the details your child's school uses to identify them.
                      </p>
                    </div>
                    <SearchChildForm onSubmit={handleSearch} loading={loading} error={error} />
                  </div>
                )}

                {step === "confirm" && match && (
                  <div className="space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold tracking-tight text-foreground">Confirm your child</h1>
                      <p className="text-muted-foreground mt-1 text-sm">
                        Make sure this is the right student before you connect.
                      </p>
                    </div>
                    <ConfirmChild match={match} onYes={handleConfirmYes} onNo={handleConfirmNo} />
                  </div>
                )}

                {step === "no_match" && (
                  <div className="space-y-6">
                    <div>
                      <h1 className="text-2xl font-bold tracking-tight text-foreground">Let's sort this out</h1>
                      <p className="text-muted-foreground mt-1 text-sm">
                        Your child's school can help confirm the right details.
                      </p>
                    </div>
                    <NoMatchFallback match={match} onTryAgain={handleTryAgain} />
                  </div>
                )}

                {step === "final" && match && (
                  <div className="space-y-6">
                    {error && <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
                    <FinalConnect
                      parentName={parentName}
                      match={match}
                      onConnect={handleConnect}
                      connecting={connecting}
                    />
                  </div>
                )}

                {step === "success" && (
                  <ConnectSuccess
                    studentName={match?.student?.full_name}
                    schoolName={match?.school?.name}
                    onViewDashboard={handleViewDashboard}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}