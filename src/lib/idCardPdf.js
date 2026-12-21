import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { resolveR2Urls } from "@/lib/r2Client";

const CARD_W = 85.6; // Standard CR80 width (mm)
const CARD_H = 54.0; // Standard CR80 height (mm)

async function urlToDataUrl(url) {
  if (!url) return null;
  if (url.startsWith("data:")) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function getInitials(name) {
  const words = String(name || "SP").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function buildVerifyUrl(type, id, origin = "https://sqoolpilot.com") {
  const cleanType = type === "staff" ? "staff" : "student";
  return `${origin}/verify-id/${cleanType}/${id}`;
}

/**
 * Generates a print-ready A4 PDF containing Front + Back CR80 (85.6mm x 54mm)
 * ID cards side-by-side (up to 4 complete double-sided cards per A4 page).
 *
 * Each item in `people`:
 * { id, type: "student"|"staff", full_name, identifier, subtitle, meta, photo_url }
 */
export async function downloadIdCardsPdf({
  people = [],
  school = {},
  sessionName = "",
  appOrigin = "https://sqoolpilot.com",
  fileName = "SqoolPilot_ID_Cards.pdf",
}) {
  if (!people.length) throw new Error("Select at least one person to generate ID cards.");

  // Resolve school logo, signature, and all selected people's R2 photos in one batch
  const keys = [
    school?.logo_url,
    school?.principal_signature_url,
    ...people.map((p) => p.photo_url),
  ].filter(Boolean);

  let resolved = {};
  if (keys.length > 0) {
    try {
      resolved = await resolveR2Urls(keys, { includeData: true });
    } catch {
      resolved = {};
    }
  }

  const [logoData, sigData] = await Promise.all([
    urlToDataUrl(resolved[school?.logo_url] || school?.logo_url),
    urlToDataUrl(resolved[school?.principal_signature_url] || school?.principal_signature_url),
  ]);

  const photoDataMap = {};
  await Promise.all(
    people.map(async (p) => {
      if (!p.photo_url) return;
      photoDataMap[p.id] = await urlToDataUrl(resolved[p.photo_url] || p.photo_url);
    })
  );

  const qrDataMap = {};
  await Promise.all(
    people.map(async (p) => {
      const verifyUrl = buildVerifyUrl(p.type, p.id, appOrigin);
      qrDataMap[p.id] = await QRCode.toDataURL(verifyUrl, {
        width: 240,
        margin: 1,
        color: { dark: "#191B23", light: "#FFFFFF" },
      });
    })
  );

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const gapX = 8;
  const startX = (pageW - (CARD_W * 2 + gapX)) / 2; // centered pair
  const startY = 16;
  const rowPitchY = CARD_H + 10;
  const perPage = 4;

  const schoolName = String(school?.name || "SQOOL PILOT SCHOOL").toUpperCase();
  const schoolPhone = school?.phone || school?.admin_phone || "";
  const schoolAddr = school?.address || "";

  people.forEach((person, idx) => {
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage();
    }
    const rowIdx = idx % perPage;
    const y = startY + rowIdx * rowPitchY;
    const frontX = startX;
    const backX = startX + CARD_W + gapX;

    // ── FRONT CARD ──────────────────────────────────────────────────────────
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(195, 198, 215);
    doc.setLineWidth(0.3);
    doc.rect(frontX, y, CARD_W, CARD_H, "FD");

    // Royal Blue Header Strip
    doc.setFillColor(10, 82, 212);
    doc.rect(frontX, y, CARD_W, 13.5, "F");

    let titleX = frontX + 3.5;
    if (logoData) {
      try {
        const fmt = logoData.includes("image/png") ? "PNG" : "JPEG";
        doc.setFillColor(255, 255, 255);
        doc.rect(frontX + 3, y + 2, 9.5, 9.5, "F");
        doc.addImage(logoData, fmt, frontX + 3.6, y + 2.6, 8.3, 8.3);
        titleX = frontX + 14.5;
      } catch {
        titleX = frontX + 3.5;
      }
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.text(schoolName.slice(0, 32), titleX, y + 6.4);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.8);
    doc.text(
      person.type === "staff" ? "STAFF IDENTITY CARD" : "STUDENT IDENTITY CARD",
      titleX,
      y + 10.6
    );

    // Session tag top-right
    if (sessionName) {
      doc.setFont("courier", "bold");
      doc.setFontSize(5.5);
      doc.text(sessionName.slice(0, 11), frontX + CARD_W - 3, y + 10.6, { align: "right" });
    }

    // Photo Box
    const photoX = frontX + 4;
    const photoY = y + 17;
    const photoW = 21;
    const photoH = 25;
    doc.setFillColor(238, 243, 255);
    doc.setDrawColor(195, 198, 215);
    doc.rect(photoX, photoY, photoW, photoH, "FD");

    const pPhoto = photoDataMap[person.id];
    if (pPhoto) {
      try {
        const fmt = pPhoto.includes("image/png") ? "PNG" : "JPEG";
        doc.addImage(pPhoto, fmt, photoX + 0.4, photoY + 0.4, photoW - 0.8, photoH - 0.8);
      } catch {
        doc.setTextColor(10, 82, 212);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.text(getInitials(person.full_name), photoX + photoW / 2, photoY + photoH / 2 + 2, {
          align: "center",
        });
      }
    } else {
      doc.setTextColor(10, 82, 212);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text(getInitials(person.full_name), photoX + photoW / 2, photoY + photoH / 2 + 2, {
        align: "center",
      });
    }

    // Person Details (Right of photo)
    const infoX = photoX + photoW + 4;
    doc.setTextColor(25, 27, 35);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    const nameLines = doc.splitTextToSize(String(person.full_name || "Name"), CARD_W - (infoX - frontX) - 3);
    doc.text(nameLines.slice(0, 2), infoX, y + 21);

    let detailY = y + 21 + Math.min(2, nameLines.length) * 4.2 + 1.5;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.5);
    doc.setTextColor(91, 95, 112);
    doc.text(person.type === "staff" ? "ROLE / DEPT" : "CLASS", infoX, detailY);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(10, 82, 212);
    doc.text(String(person.subtitle || "—").slice(0, 26), infoX, detailY + 3.4);

    detailY += 7.8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.5);
    doc.setTextColor(91, 95, 112);
    doc.text(person.type === "staff" ? "STAFF ID" : "ADMISSION NO.", infoX, detailY);
    doc.setFont("courier", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(25, 27, 35);
    doc.text(String(person.identifier || "—").slice(0, 22), infoX, detailY + 3.4);

    if (person.meta) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6);
      doc.setTextColor(91, 95, 112);
      doc.text(String(person.meta).slice(0, 32), infoX, y + CARD_H - 6.5);
    }

    // Bottom Accent Bar (Front)
    doc.setFillColor(10, 82, 212);
    doc.rect(frontX, y + CARD_H - 3.2, CARD_W, 3.2, "F");

    // ── BACK CARD ───────────────────────────────────────────────────────────
    doc.setFillColor(248, 250, 254);
    doc.setDrawColor(195, 198, 215);
    doc.setLineWidth(0.3);
    doc.rect(backX, y, CARD_W, CARD_H, "FD");

    // Top thin blue bar
    doc.setFillColor(10, 82, 212);
    doc.rect(backX, y, CARD_W, 3, "F");

    // QR Code on left of back
    const qrSize = 25;
    const qrX = backX + 4.5;
    const qrY = y + 8;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(195, 198, 215);
    doc.rect(qrX - 1, qrY - 1, qrSize + 2, qrSize + 2, "FD");
    if (qrDataMap[person.id]) {
      doc.addImage(qrDataMap[person.id], "PNG", qrX, qrY, qrSize, qrSize);
    }
    doc.setFont("courier", "bold");
    doc.setFontSize(5.2);
    doc.setTextColor(10, 82, 212);
    doc.text("SCAN TO VERIFY", qrX + qrSize / 2, qrY + qrSize + 4.2, { align: "center" });

    // Right column of back: Return instructions + School contact + Signature
    const bx = qrX + qrSize + 5;
    const bw = backX + CARD_W - bx - 3.5;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(25, 27, 35);
    doc.text("PROPERTY OF " + schoolName.slice(0, 22), bx, y + 10);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.6);
    doc.setTextColor(67, 70, 84);
    const noticeLines = doc.splitTextToSize(
      "This card remains the property of the school. Scan the QR code to confirm active status. If found, please return to the school office.",
      bw
    );
    doc.text(noticeLines, bx, y + 14);

    let contactY = y + 27;
    if (schoolPhone) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(5.6);
      doc.setTextColor(25, 27, 35);
      doc.text(`Tel: ${schoolPhone}`.slice(0, 30), bx, contactY);
      contactY += 3.5;
    }
    if (schoolAddr) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(5.3);
      doc.setTextColor(91, 95, 112);
      const addrLines = doc.splitTextToSize(schoolAddr, bw);
      doc.text(addrLines.slice(0, 2), bx, contactY);
    }

    // Principal Signature
    if (sigData) {
      try {
        const fmt = sigData.includes("image/png") ? "PNG" : "JPEG";
        doc.addImage(sigData, fmt, bx, y + CARD_H - 14.5, 20, 7.5);
      } catch {
        // ignore
      }
    }
    doc.setDrawColor(140, 144, 160);
    doc.line(bx, y + CARD_H - 6.5, bx + 28, y + CARD_H - 6.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(5);
    doc.setTextColor(91, 95, 112);
    doc.text("Authorized Signature", bx, y + CARD_H - 4);

    // Subtle footer on back
    doc.setFont("courier", "normal");
    doc.setFontSize(4.8);
    doc.setTextColor(130, 134, 150);
    doc.text("Verified by Sqool Pilot", backX + 4.5, y + CARD_H - 4);
  });

  doc.save(fileName);
}
