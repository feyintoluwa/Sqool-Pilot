import { AppButton, Container, Eyebrow } from "./primitives";
import { authLinkProps } from "@/lib/appDomain";

export default function CtaBand({
  title = "Start running your school from one place.",
  body = "Create your school account, add your classes and people, and begin recording attendance, results and fees.",
}) {
  return (
    <section className="bg-band text-band-foreground">
      <Container>
        <div className="grid gap-8 py-16 sm:py-20 md:grid-cols-[1.4fr_1fr] md:items-end">
          <div className="max-w-xl">
            <Eyebrow className="text-white/80">Registration</Eyebrow>
            <h2 className="mt-4 text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.02em] sm:text-[2.125rem]">
              {title}
            </h2>
            <p className="mt-4 text-[1.0625rem] leading-relaxed text-white/85">
              {body}
            </p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row md:flex-col md:items-stretch">
            <AppButton {...authLinkProps("/create-account")} variant="inverse">
              Create an account
            </AppButton>
            <AppButton {...authLinkProps("/signin")} variant="inverseOutline">
              Sign in
            </AppButton>
          </div>
        </div>
      </Container>
    </section>
  );
}