import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

export default function FinalCTA() {
  const navigate = useNavigate();
  const start = () => navigate("/login?returnTo=/setup");
  const login = () => navigate("/login");

  return (
    <section className="py-20 px-4 sm:px-8 border-t border-border bg-muted/20">
      <div className="max-w-3xl mx-auto text-center">
        <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">Registration</p>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
          Start running your school from one place.
        </h2>
        <p className="mt-4 text-base text-muted-foreground leading-relaxed">
          Create your school account, add your classes and people, and begin recording attendance, results and fees.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <Button size="lg" onClick={start} className="rounded-none h-12 px-8 text-base">
            Register your school
          </Button>
          <Button size="lg" variant="outline" onClick={login} className="rounded-none h-12 px-8 text-base">
            Login
          </Button>
        </div>
      </div>
    </section>
  );
}