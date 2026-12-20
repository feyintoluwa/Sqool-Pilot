import { useMemo, useState } from "react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSubscription } from "@/hooks/useSubscription";
import UpgradeModal from "@/components/subscription/UpgradeModal";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_MONO = { fontFamily: "'Spline Sans Mono', monospace" };

function Icon({ name, className = "", style = {} }) {
  return (
    <span
      className={`material-symbols-outlined select-none leading-none ${className}`}
      style={{
        fontVariationSettings: "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24",
        fontSize: "18px",
        ...style,
      }}
    >
      {name}
    </span>
  );
}

export default function EmbedCareersSection({ school, schoolSlug }) {
  const [copiedKey, setCopiedKey] = useState("");
  const [showUpgrade, setShowUpgrade] = useState(false);
  const { subscription, canUse } = useSubscription(school?.id);
  const canEmbed = canUse("embeddableCareersWidget");

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://app.sqoolpilot.com";
  const slug = schoolSlug || "your-school";
  const schoolName = school?.name || "Our School";

  const publicUrl = `${origin}/careers/${slug}`;
  const embedUrl = `${origin}/embed/careers/${slug}`;

  const iframeSnippet = useMemo(
    () =>
      `<iframe\n  id="sqool-pilot-careers-${slug}"\n  src="${embedUrl}"\n  title="${schoolName.replace(/"/g, "&quot;")} Open Vacancies"\n  style="width:100%;border:0;min-height:280px;display:block;"\n  loading="lazy"\n></iframe>\n<script>\n(function () {\n  window.addEventListener("message", function (event) {\n    if (!event.data || event.data.type !== "SQOOL_PILOT_CAREERS_HEIGHT") return;\n    if (event.data.slug && event.data.slug !== "${slug}") return;\n    var frame = document.getElementById("sqool-pilot-careers-${slug}");\n    if (frame && Number(event.data.height) > 0) {\n      frame.style.height = Math.ceil(Number(event.data.height)) + "px";\n    }\n  });\n})();\n</script>`,
    [embedUrl, schoolName, slug]
  );

  const fallbackLinkSnippet = useMemo(
    () =>
      `<a\n  href="${publicUrl}"\n  target="_blank"\n  rel="noopener noreferrer"\n  style="display:inline-block;padding:12px 20px;background:#0A52D4;color:#ffffff;font-family:sans-serif;font-size:14px;font-weight:600;text-decoration:none;"\n>View Open Vacancies at ${schoolName.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</a>`,
    [publicUrl, schoolName]
  );

  const ensureSlugSaved = () => {
    if (school?.id && !school.slug && schoolSlug) {
      base44.entities.School.update(school.id, { slug: schoolSlug }).catch(() => {});
    }
  };

  const handleCopy = async (key, text, label) => {
    if (!canEmbed) {
      setShowUpgrade(true);
      return;
    }
    ensureSlugSaved();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`${label} copied to clipboard`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? "" : prev)), 2000);
    } catch {
      toast.info("Select and copy the snippet manually.");
    }
  };

  return (
    <section className="bg-white dark:bg-[#1D1F27] border-t border-b lg:border border-[#C3C6D7] dark:border-[#434654] px-4 lg:px-6 py-5 flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#C3C6D7]/70 dark:border-[#434654] pb-3.5">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] tracking-[0.6px] font-semibold uppercase text-[#434654] dark:text-[#C3C6D7]">
            PUBLIC CAREERS & WEBSITE WIDGET
          </span>
          <h2 style={FONT_HEADLINE} className="text-[20px] font-bold">
            Embed on your website
          </h2>
          <p className="text-[13px] text-[#434654] dark:text-[#C3C6D7] mt-0.5">
            Share your public careers page directly or embed live open vacancies on your school&apos;s website.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={ensureSlugSaved}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:border-[#0A52D4] hover:text-[#0A52D4] rounded-none"
          >
            <Icon name="open_in_new" style={{ fontSize: "15px" }} />
            <span>Open Careers Page</span>
          </a>
          <button
            type="button"
            onClick={() => handleCopy("url", publicUrl, "Public careers URL")}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#0A52D4] bg-[#0A52D4] text-white text-[12px] font-semibold hover:bg-[#0842B0] rounded-none"
          >
            <Icon name={copiedKey === "url" ? "check" : "link"} style={{ fontSize: "15px" }} />
            <span>{copiedKey === "url" ? "Copied" : "Copy Careers URL"}</span>
          </button>
        </div>
      </div>

      {/* Direct URL Bar */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.6px] text-[#434654] dark:text-[#C3C6D7]">
          Public Careers Page Link
        </span>
        <div className="flex items-center justify-between gap-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC] dark:bg-[#11131B] px-3 py-2">
          <code
            style={FONT_MONO}
            className="text-[12px] text-[#191B23] dark:text-[#E1E2ED] truncate"
          >
            {publicUrl}
          </code>
          <a
            href={embedUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={ensureSlugSaved}
            className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-[#0A52D4] hover:underline"
          >
            Preview embed ↗
          </a>
        </div>
      </div>

      {/* Snippets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Auto-resizing iframe snippet */}
        <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC]/60 dark:bg-[#11131B]/60 p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                1. Auto-resizing iframe embed
              </h3>
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                Paste into your website&apos;s Careers page HTML. Resizes automatically as roles change.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy("iframe", iframeSnippet, "Iframe embed snippet")}
              className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#0A52D4] bg-white dark:bg-[#191B23] text-[#0A52D4] text-[12px] font-semibold hover:bg-[#0A52D4] hover:text-white transition-colors rounded-none"
            >
              <Icon
                name={copiedKey === "iframe" ? "check" : "content_copy"}
                style={{ fontSize: "14px" }}
              />
              <span>{copiedKey === "iframe" ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre
            style={FONT_MONO}
            className="overflow-x-auto border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-3 text-[11px] leading-relaxed text-[#191B23] dark:text-[#E1E2ED] whitespace-pre"
          >
            {iframeSnippet}
          </pre>
        </div>

        {/* 2. Plain link / button fallback snippet */}
        <div className="border border-[#C3C6D7] dark:border-[#434654] bg-[#F4F7FC]/60 dark:bg-[#11131B]/60 p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-[#191B23] dark:text-[#E1E2ED]">
                2. Plain link / button fallback
              </h3>
              <p className="text-[12px] text-[#434654] dark:text-[#C3C6D7]">
                Use this if your website builder does not allow custom iframes or scripts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy("fallback", fallbackLinkSnippet, "Button link snippet")}
              className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#0A52D4] bg-white dark:bg-[#191B23] text-[#0A52D4] text-[12px] font-semibold hover:bg-[#0A52D4] hover:text-white transition-colors rounded-none"
            >
              <Icon
                name={copiedKey === "fallback" ? "check" : "content_copy"}
                style={{ fontSize: "14px" }}
              />
              <span>{copiedKey === "fallback" ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre
            style={FONT_MONO}
            className="overflow-x-auto border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#191B23] p-3 text-[11px] leading-relaxed text-[#191B23] dark:text-[#E1E2ED] whitespace-pre"
          >
            {fallbackLinkSnippet}
          </pre>
        </div>
      </div>
      <UpgradeModal
        open={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        featureKey="embeddableCareersWidget"
        currentPlan={subscription?.current_plan}
      />
    </section>
  );
}
