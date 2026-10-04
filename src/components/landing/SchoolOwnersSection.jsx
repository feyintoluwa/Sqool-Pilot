import AttendanceIllustration from "@/components/landing/AttendanceIllustration";

const audience = [
  "Owners living outside Nigeria",
  "Owners who travel frequently",
  "Owners managing other responsibilities",
  "Owners who can't be present daily",
];

export default function SchoolOwnersSection() {
  return (
    <section className="py-20 px-4 sm:px-8 border-t border-border bg-muted/20">
      <div className="max-w-5xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
        <div>
          <p className="text-xs font-medium text-primary mb-3 tracking-[0.15em] uppercase">For school owners</p>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
            Own a school in Nigeria but live abroad? Stay connected from anywhere.
          </h2>
          <p className="mt-5 text-base text-muted-foreground leading-relaxed">
            You shouldn't have to be physically at school to know what's happening. Sqool Pilot gives school owners access to important school operations from their phone, helping them monitor activity, stay informed and keep their school within reach wherever they are in the world.
          </p>
          <p className="mt-4 text-base font-medium">
            Your school is in Nigeria. Your oversight doesn't have to be.
          </p>

          <ul className="mt-6 space-y-2">
            {audience.map((a) => (
              <li key={a} className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                {a}
              </li>
            ))}
          </ul>

          <p className="mt-6 text-xs text-muted-foreground uppercase tracking-wide font-medium">
            Sqool Pilot gives you visibility and access. It does not replace the people running your school day to day.
          </p>
        </div>

        <AttendanceIllustration />
      </div>
    </section>
  );
}