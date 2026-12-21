import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import Icon from "@/components/ui/icon";

const FONT_HEADLINE = { fontFamily: '"Red Hat Text", var(--font-inter), sans-serif' };
const FONT_BODY = { fontFamily: '"Instrument Sans", var(--font-inter), sans-serif' };
const FONT_MONO = { fontFamily: '"Spline Sans Mono", var(--font-mono), monospace' };

function getInitials(name) {
  const words = String(name || "SP").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export default function VerifyIdCard() {
  const { type, id } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    base44.functions
      .invoke("verifyIdCard", { type, id })
      .then((res) => {
        if (!active) return;
        const payload = res?.data ?? res;
        if (payload?.error) {
          setError(payload.error);
          return;
        }
        setData(payload);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.response?.data?.error || err?.message || "Could not verify ID card.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [type, id]);

  return (
    <div style={FONT_BODY} className="min-h-screen bg-[#F4F7FC] text-[#191B23] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md border border-[#C3C6D7] bg-white">
        {loading ? (
          <div className="p-10 text-center space-y-2">
            <Icon name="progress_activity" className="h-7 w-7 animate-spin text-[#0A52D4] mx-auto" />
            <p className="text-[13px] text-[#434654]">Verifying school ID card…</p>
          </div>
        ) : error || !data ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 mx-auto bg-[#FFDAD6] text-[#93000A] flex items-center justify-center">
              <Icon name="gpp_bad" style={{ fontSize: "26px" }} />
            </div>
            <h1 style={FONT_HEADLINE} className="text-[20px] font-bold">
              ID Card Not Found
            </h1>
            <p className="text-[13px] text-[#434654]">{error || "This QR code is not linked to an active school record."}</p>
            <Link to="/" className="inline-flex px-4 py-2 bg-[#0A52D4] text-white text-[12.5px] font-semibold">
              Sqool Pilot Home
            </Link>
          </div>
        ) : (
          <>
            {/* Status Banner */}
            <div
              className={`px-5 py-4 flex items-center justify-between gap-2 ${
                data.valid ? "bg-[#15803D] text-white" : "bg-[#BA1A1A] text-white"
              }`}
            >
              <div className="flex items-center gap-2">
                <Icon name={data.valid ? "verified" : "cancel"} style={{ fontSize: "22px" }} />
                <div>
                  <p style={FONT_MONO} className="text-[10px] uppercase tracking-[0.1em] text-white/85">
                    {data.type === "staff" ? "STAFF ID VERIFICATION" : "STUDENT ID VERIFICATION"}
                  </p>
                  <p style={FONT_HEADLINE} className="text-[16px] font-bold leading-tight">
                    {data.valid ? "Verified Active Member" : `Inactive (${data.status})`}
                  </p>
                </div>
              </div>
            </div>

            {/* School Strip */}
            <div className="px-5 py-3.5 border-b border-[#C3C6D7] bg-[#F3F3FE] flex items-center gap-3">
              <div className="w-10 h-10 bg-white border border-[#C3C6D7] flex items-center justify-center shrink-0 overflow-hidden">
                {data.school?.logo_url ? (
                  <img src={data.school.logo_url} alt={data.school.name} className="w-full h-full object-contain p-0.5" />
                ) : (
                  <span className="text-[13px] font-bold text-[#0A52D4]">{getInitials(data.school?.name)}</span>
                )}
              </div>
              <div className="min-w-0">
                <p style={FONT_HEADLINE} className="text-[14px] font-bold truncate">
                  {data.school?.name}
                </p>
                {data.school?.address && (
                  <p className="text-[11.5px] text-[#434654] truncate">{data.school.address}</p>
                )}
              </div>
            </div>

            {/* Identity Card Details */}
            <div className="p-5 flex items-start gap-4">
              <div className="w-20 h-24 bg-[#DBE1FF] border border-[#C3C6D7] flex items-center justify-center shrink-0 overflow-hidden">
                {data.photo_url ? (
                  <img src={data.photo_url} alt={data.full_name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-[20px] font-bold text-[#0A52D4]">{getInitials(data.full_name)}</span>
                )}
              </div>
              <div className="min-w-0 space-y-2 flex-1">
                <div>
                  <span style={FONT_MONO} className="text-[10px] uppercase text-[#5B5F70] block">
                    FULL NAME
                  </span>
                  <p style={FONT_HEADLINE} className="text-[18px] font-bold leading-tight">
                    {data.full_name}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span style={FONT_MONO} className="text-[10px] uppercase text-[#5B5F70] block">
                      {data.type === "staff" ? "ROLE" : "CLASS"}
                    </span>
                    <p className="text-[13px] font-semibold text-[#0A52D4]">{data.subtitle}</p>
                  </div>
                  <div>
                    <span style={FONT_MONO} className="text-[10px] uppercase text-[#5B5F70] block">
                      {data.type === "staff" ? "STAFF ID" : "ADM. NO."}
                    </span>
                    <p style={FONT_MONO} className="text-[12.5px] font-semibold">{data.identifier}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Emergency / Office Phone */}
            {data.school?.phone && (
              <div className="px-5 py-3 border-t border-[#C3C6D7] bg-[#F4F7FC] flex items-center justify-between text-[12px]">
                <span className="text-[#434654]">School Office / Emergency</span>
                <a href={`tel:${data.school.phone}`} className="font-semibold text-[#0A52D4] hover:underline">
                  {data.school.phone}
                </a>
              </div>
            )}

            <div className="px-5 py-2.5 border-t border-[#E3E6F0] text-center text-[11px] text-[#5B5F70]">
              Verified live by{" "}
              <a href="https://sqoolpilot.com" className="font-semibold text-[#0A52D4] hover:underline">
                Sqool Pilot
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
