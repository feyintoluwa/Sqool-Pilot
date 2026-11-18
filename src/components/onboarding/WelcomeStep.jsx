import { Button } from "@/components/ui/button";
import { ArrowRight } from "@/lib/icons";
import { motion } from "framer-motion";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";
import GoogleSignUpButton from "@/components/auth/GoogleSignUpButton";

export default function WelcomeStep({ onCreate, onLogin }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="w-full border-b border-border">
        <div className="h-16 flex items-center justify-center px-4">
          <AppHeaderLogo className="w-[48vw] max-w-64 h-auto" />
        </div>
      </header>
      <div className="flex-1 flex items-center justify-center px-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md text-center">
          <h1 className="text-3xl font-bold tracking-tight">Set up your school on Sqool Pilot</h1>
          <p className="text-muted-foreground mt-3 text-base">Manage your students, teachers, attendance, results, fees and more — all in one place.</p>
          <GoogleSignUpButton
            returnTo="/school-register"
            label="Sign up with Google"
            dividerLabel="Or create a school account with email"
            surface="bg-background"
            className="mt-8"
          />
          <Button onClick={onCreate} size="lg" className="w-full mt-5 h-12 text-base">
            Create a school account <ArrowRight className="ml-2 h-5 w-5" />
          </Button>
          <p className="text-sm text-muted-foreground mt-5">
            Already have an account?{" "}
            <button onClick={onLogin} className="text-primary font-semibold hover:underline">Log in</button>
          </p>
        </motion.div>
      </div>
    </div>
  );
}