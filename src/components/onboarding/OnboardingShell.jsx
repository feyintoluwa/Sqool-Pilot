import { ArrowLeft } from "@/lib/icons";
import AppHeaderLogo from "@/components/layout/AppHeaderLogo";

export default function OnboardingShell({ title, subtitle, children, onBack, footer, notice }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED]">
      <header className="w-full bg-[#0A52D4] border-b border-[#003CA4]">
        <div className="h-16 flex items-center justify-center px-4">
          <div className="bg-white px-3 py-1.5 rounded-none border border-white/20">
            <AppHeaderLogo className="w-[42vw] max-w-48 h-auto" />
          </div>
        </div>
      </header>
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[480px]">
          {onBack && (
            <button
              onClick={onBack}
              className="mb-4 inline-flex items-center gap-1.5 h-8 px-2.5 rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] text-xs font-semibold uppercase tracking-[0.5px] text-[#434654] dark:text-[#C3C6D7] hover:border-[#0A52D4] hover:text-[#0A52D4] transition-colors duration-100 ease-out"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
          )}
          {notice}
          <div className="rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-white dark:bg-[#1D1F27] p-6">
            {title && (
              <div className="mb-6 pb-4 border-b border-[#C3C6D7] dark:border-[#434654]">
                <h1 className="font-['Red_Hat_Text',sans-serif] text-[22px] sm:text-[24px] leading-[28px] sm:leading-[30px] font-bold tracking-[-0.25px] text-[#191B23] dark:text-[#E1E2ED]">{title}</h1>
                {subtitle && <p className="text-[#434654] dark:text-[#C3C6D7] mt-1.5 text-sm">{subtitle}</p>}
              </div>
            )}
            {children}
          </div>
          {footer && <div className="mt-4 text-center text-sm text-[#434654] dark:text-[#C3C6D7]">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
