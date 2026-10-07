import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Copy, MessageCircle, Check, Gift, Users } from "@/lib/icons";
import { buildReferralLink, buildReferralWhatsAppUrl, generateReferralCode } from "@/lib/referral";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { toast } from "sonner";

export default function ReferASchool() {
  const { school } = useSchoolContext();
  const [copied, setCopied] = useState(false);
  const [ensuringCode, setEnsuringCode] = useState(false);
  const [localCode, setLocalCode] = useState("");

  // Ensure the school has a referral code
  useEffect(() => {
    const ensureCode = async () => {
      if (!school?.id || school.referral_code || localCode) return;
      setEnsuringCode(true);
      try {
        let code = generateReferralCode();
        // Check uniqueness
        let existing = await base44.entities.School.filter({ referral_code: code });
        while ((existing?.items || existing || []).length > 0) {
          code = generateReferralCode();
          existing = await base44.entities.School.filter({ referral_code: code });
        }
        await base44.entities.School.update(school.id, { referral_code: code });
        setLocalCode(code);
      } catch (err) {
        // Non-critical
      }
      setEnsuringCode(false);
    };
    ensureCode();
  }, [school?.id, school?.referral_code, localCode]);

  // Load referral stats
  const { data: referralStats, isLoading } = useQuery({
    queryKey: ["referral-stats", school?.id],
    queryFn: async () => {
      if (!school?.id) return { successful: 0, rewarded: 0, total: 0 };
      const res = await base44.entities.Referral.filter({ referrer_school_id: school.id }, { limit: 200 });
      const items = res.items || res;
      const successful = items.filter((r) => r.status === "successful" || r.status === "pending").length;
      const rewarded = items.filter((r) => r.reward_status === "applied").length;
      const freeMonths = items.reduce((sum, r) => sum + (r.free_months_earned || 0), 0);
      return { successful, rewarded, freeMonths, total: items.length };
    },
    enabled: !!school?.id && !!school?.referral_code,
  });

  const referralCode = school?.referral_code || localCode || "";
  const referralLink = referralCode ? buildReferralLink(referralCode) : "";

  const handleCopy = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    toast.success("Referral link copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsAppShare = () => {
    const url = buildReferralWhatsAppUrl(referralLink, school?.name);
    window.open(url, "_blank");
  };

  if (ensuringCode) {
    return (
      <Card className="p-6">
        <div className="animate-pulse space-y-3">
          <div className="h-4 bg-muted rounded w-1/3"></div>
          <div className="h-10 bg-muted rounded"></div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Refer a School</h2>
        <p className="text-sm text-muted-foreground mt-1">Share Sqool Pilot with other schools. Earn 1 free month for every school that subscribes.</p>
      </div>

      {/* Referral code & link */}
      <Card className="p-5 space-y-4">
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Your Referral Code</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 font-mono text-lg font-bold tracking-wider bg-muted/50 rounded-lg px-4 py-2.5 border border-border">{referralCode || "Generating…"}</code>
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                navigator.clipboard.writeText(referralCode);
                toast.success("Code copied!");
              }}
              disabled={!referralCode}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Your Referral Link</p>
          <div className="flex items-center gap-2">
            <Input readOnly value={referralLink} className="font-mono text-xs h-10 rounded-lg" />
            <Button onClick={handleCopy} disabled={!referralLink} size="icon">
              {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        </div>
        <Button onClick={handleWhatsAppShare} disabled={!referralLink} className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg">
          <MessageCircle className="h-4 w-4" />Share on WhatsApp
        </Button>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-1">
            <Users className="h-4 w-4 text-primary" />
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Referrals</p>
          </div>
          <p className="text-2xl font-bold">{referralStats?.successful || 0}</p>
          <p className="text-xs text-muted-foreground mt-0.5">schools referred</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-1">
            <Gift className="h-4 w-4 text-success" />
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Free Months</p>
          </div>
          <p className="text-2xl font-bold">{referralStats?.freeMonths || 0}</p>
          <p className="text-xs text-muted-foreground mt-0.5">months earned</p>
        </Card>
      </div>
    </div>
  );
}