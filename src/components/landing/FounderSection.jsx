import { Section, Eyebrow } from "./primitives";

const paragraphs = [
  "My connection to education started long before I ever thought about building software for it. I was born into a family where education has always been at the heart of what we do. The same year I was born, my mum started a school, and over the years I grew up watching the realities of running one firsthand — the dedication it takes to support students, manage teachers, communicate with parents, keep records, and keep an entire school moving.",
  "Being around that environment made me see both the importance of education and the challenges that often come with managing it. As I became more interested in technology, I started thinking about how much easier some of these everyday responsibilities could be if schools had better tools built specifically around the way they actually operate. That idea eventually became Sqool Pilot.",
];

const closing = [
  "From helping schools manage students and staff to simplifying records, attendance, communication and everyday administration, my goal is to build something that genuinely makes running a school easier — not just another piece of software added to the workload.",
  "Sqool Pilot is personal to me because I'm not building for an industry I've only read about. I grew up around it. I've seen the challenges firsthand, and I want to use technology to make things better. This is only the beginning, but I'm excited about what Sqool Pilot can become for schools in Nigeria and eventually across Africa.",
];

export default function FounderSection() {
  return (
    <Section id="founder">
      <Eyebrow className="mb-4">Meet the founder</Eyebrow>

      <div className="grid gap-10 lg:grid-cols-[320px_1fr] lg:gap-14">
        <div className="mx-auto w-full max-w-[320px] lg:mx-0">
          <div className="relative border border-border bg-surface p-2">
            <div className="overflow-hidden bg-surface-sunken">
              <img
                src="https://base44.app/api/apps/69ed7d348e58964da2e6ee34/files/mp/public/69ed7d348e58964da2e6ee34/fb904b7da_founder.png"
                alt="Ibrahim Feyintoluwa Showunmi, founder of Sqool Pilot"
                className="aspect-[4/5] w-full object-cover object-top"
                loading="lazy"
              />
            </div>
          </div>
          <div className="mt-4 border border-border bg-surface px-4 py-3">
            <p className="text-[0.9375rem] font-semibold text-ink">
              Ibrahim Feyintoluwa Showunmi
            </p>
            <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">
              Founder, Sqool Pilot · Information Technology, Bells University of Technology
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.02em] text-ink sm:text-[2.125rem]">
            Hi, I&rsquo;m Ibrahim, the founder of Sqool Pilot.
          </h2>
          <p className="mt-4 text-[0.9375rem] text-muted-foreground">
            A 20-year-old Information Technology student at Bells University of Technology,
            Sango-Ota, Ogun State, Nigeria.
          </p>

          <div className="mt-7 space-y-5 border-l-2 border-primary pl-5">
            {paragraphs.map((text) => (
              <p key={text.slice(0, 24)} className="text-[0.9375rem] leading-[1.75] text-ink/85">
                {text}
              </p>
            ))}
          </div>

          <blockquote className="mt-8 border border-border bg-surface-sunken px-5 py-5 sm:px-6">
            <p className="text-[1.0625rem] leading-relaxed font-medium text-ink sm:text-[1.1875rem]">
              &ldquo;Schools should spend less time fighting with processes and more time
              focusing on education.&rdquo;
            </p>
          </blockquote>

          <div className="mt-7 space-y-5">
            {closing.map((text) => (
              <p key={text.slice(0, 24)} className="text-[0.9375rem] leading-[1.75] text-ink/85">
                {text}
              </p>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}