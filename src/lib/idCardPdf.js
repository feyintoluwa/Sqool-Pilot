import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { resolveR2Urls } from "@/lib/r2Client";

const CARD_W = 85.6; // Standard CR80 width (mm)
const CARD_H = 54.0; // Standard CR80 height (mm)

// 300 DPI offscreen canvas matching exact CR80 aspect ratio (85.6 x 54.0 mm)
const CANVAS_W = 1012;
const CANVAS_H = 638;

function capitalize(str) {
  const s = String(str || "").trim();
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

export function getSchoolInitials(name) {
  const words = String(name || "SP").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function splitCardName(fullName, surnameFirst = false) {
  const words = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { surname: "—", otherNames: "—" };
  if (words.length === 1) return { surname: words[0].toUpperCase(), otherNames: "—" };
  if (surnameFirst) {
    return {
      surname: words[0].toUpperCase(),
      otherNames: words.slice(1).join(" ").toUpperCase(),
    };
  }
  return {
    surname: words[words.length - 1].toUpperCase(),
    otherNames: words.slice(0, -1).join(" ").toUpperCase(),
  };
}

export function formatDob(dob) {
  if (!dob) return "—";
  const str = String(dob).trim().slice(0, 10);
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return str || "—";
}

export function getCardFieldRows(person, surnameFirst = false) {
  if (!person) return [];
  const { surname, otherNames } = splitCardName(person.full_name, surnameFirst);
  if (person.type === "staff") {
    return [
      { label: "Surname", value: surname },
      { label: "Other Names", value: otherNames },
      { label: "Role", value: person.subtitle || "Teaching Staff" },
      { label: "Department", value: person.department_label || "Academic" },
      { label: "Staff ID", value: person.identifier || "—" },
      { label: "Phone", value: person.phone || person.meta || "—" },
    ];
  }
  return [
    { label: "Surname", value: surname },
    { label: "Other Names", value: otherNames },
    { label: "D.O.B", value: formatDob(person.date_of_birth) },
    { label: "Sex", value: person.gender ? capitalize(person.gender) : "—" },
    { label: "Adm. No", value: person.identifier || "—" },
    { label: "Class", value: person.class_label || person.subtitle || "—" },
  ];
}

export function buildVerifyUrl(type, id, origin = "https://sqoolpilot.com") {
  const cleanType = type === "staff" ? "staff" : "student";
  return `${origin}/verify-id/${cleanType}/${id}`;
}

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

function loadImage(src) {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function traceRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSunburst(ctx, cx, cy, outerR, innerR, points = 20) {
  ctx.beginPath();
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h, focusY = 0.22) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = Math.max(0, (img.height - sh) * focusY);
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function fitText(ctx, text, maxWidth) {
  const raw = String(text || "");
  if (ctx.measureText(raw).width <= maxWidth) return raw;
  let out = raw;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trim()}…`;
}

function wrapLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        current = fitText(ctx, [current, ...words.slice(i + 1)].join(" "), maxWidth);
        break;
      }
    }
  }
  lines.push(fitText(ctx, current, maxWidth));
  return lines.slice(0, maxLines);
}

function drawHeaderGuilloche(ctx, maxH) {
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1.25;
  for (let offset = -40; offset <= maxH + 40; offset += 16) {
    ctx.beginPath();
    for (let x = 0; x <= CANVAS_W; x += 24) {
      const y = offset + Math.sin(x * 0.028 + offset * 0.08) * 14 + Math.cos(x * 0.011) * 8;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(180, 206, 255, 0.18)";
  ctx.lineWidth = 1;
  for (let offset = -20; offset <= maxH + 20; offset += 24) {
    ctx.beginPath();
    for (let x = 0; x <= CANVAS_W; x += 24) {
      const y = offset + Math.cos(x * 0.032 - offset * 0.06) * 12;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function renderFrontCardCanvas({
  person,
  school,
  sessionName,
  surnameFirst,
  logoImg,
  photoImg,
}) {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");

  const schoolName = String(school?.name || "SQOOL PILOT SCHOOL").trim();
  const schoolAddr = String(school?.address || "").trim();
  const initials = getSchoolInitials(schoolName);

  // Outer card clip (rounded CR80)
  ctx.save();
  traceRoundedRect(ctx, 1, 1, CANVAS_W - 2, CANVAS_H - 2, 28);
  ctx.clip();

  // Base white surface
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Left/lower-left concentric guilloche arcs
  ctx.save();
  ctx.strokeStyle = "rgba(10, 82, 212, 0.065)";
  ctx.lineWidth = 1.4;
  for (let r = 80; r < 820; r += 16) {
    ctx.beginPath();
    ctx.arc(85, 580, r, -Math.PI * 0.75, 0.15);
    ctx.stroke();
  }
  ctx.restore();

  // Diagonal ice-blue security zone on right (Sqool Pilot tint mirroring reference green wedge)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(270, 110);
  ctx.lineTo(CANVAS_W, 110);
  ctx.lineTo(CANVAS_W, 560);
  ctx.lineTo(655, 560);
  ctx.closePath();
  const secGrad = ctx.createLinearGradient(270, 110, CANVAS_W, 560);
  secGrad.addColorStop(0, "#E4EEFF");
  secGrad.addColorStop(0.55, "#D3E2FF");
  secGrad.addColorStop(1, "#C5D9FF");
  ctx.fillStyle = secGrad;
  ctx.fill();
  ctx.clip();

  // Fine diagonal guilloche waves inside security panel
  ctx.strokeStyle = "rgba(10, 82, 212, 0.08)";
  ctx.lineWidth = 1.1;
  for (let d = -260; d < 1200; d += 14) {
    ctx.beginPath();
    ctx.moveTo(d, 100);
    ctx.bezierCurveTo(d + 120, 260, d + 240, 400, d + 390, 580);
    ctx.stroke();
  }

  // Faint diagonal micro-text security repeat
  ctx.save();
  ctx.translate(640, 340);
  ctx.rotate(-0.14);
  ctx.fillStyle = "rgba(7, 58, 158, 0.085)";
  ctx.font = '700 18px "Helvetica", Arial, sans-serif';
  const microLine = `${schoolName.toUpperCase()}  ·  SQOOL PILOT  ·  `;
  const repeated = microLine.repeat(4);
  for (let ry = -260; ry <= 280; ry += 32) {
    ctx.fillText(repeated, -620, ry);
  }
  ctx.restore();
  ctx.restore();

  // Centered translucent sunburst watermark seal
  ctx.save();
  ctx.translate(540, 336);
  drawSunburst(ctx, 0, 0, 162, 102, 20);
  ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(10, 82, 212, 0.14)";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(10, 82, 212, 0.18)";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "rgba(7, 58, 158, 0.2)";
  ctx.font = '700 40px "Helvetica", Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(initials, 0, 2);
  ctx.restore();

  // ── Curved Royal Blue Arch Header ─────────────────────────────────────────
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(CANVAS_W, 0);
  ctx.lineTo(CANVAS_W, 198);
  ctx.quadraticCurveTo(CANVAS_W / 2, 114, 0, 198);
  ctx.closePath();

  const hdrGrad = ctx.createLinearGradient(0, 0, CANVAS_W, 200);
  hdrGrad.addColorStop(0, "#073A9E");
  hdrGrad.addColorStop(0.5, "#0A52D4");
  hdrGrad.addColorStop(1, "#063693");
  ctx.fillStyle = hdrGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();
  drawHeaderGuilloche(ctx, 210);
  ctx.restore();

  // Crisp arch highlight rim
  ctx.beginPath();
  ctx.moveTo(0, 198);
  ctx.quadraticCurveTo(CANVAS_W / 2, 114, CANVAS_W, 198);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#8FB5FF";
  ctx.stroke();
  ctx.restore();

  // ── Left Sunburst School Emblem Crest ─────────────────────────────────────
  ctx.save();
  const crestX = 114;
  const crestY = 104;
  drawSunburst(ctx, crestX, crestY, 82, 54, 20);
  ctx.fillStyle = "#DCE8FF";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#073A9E";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(crestX, crestY, 47, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#073A9E";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(crestX, crestY, 41, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#1E6BF1";
  ctx.stroke();

  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(crestX, crestY, 39, 0, Math.PI * 2);
    ctx.clip();
    drawCoverImage(ctx, logoImg, crestX - 39, crestY - 39, 78, 78, 0.5);
    ctx.restore();
  } else {
    ctx.fillStyle = "#073A9E";
    ctx.font = '800 30px "Helvetica", Arial, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials, crestX, crestY + 2);
  }
  ctx.restore();

  // ── Top-Right Nigerian Flag ───────────────────────────────────────────────
  const flagX = 838;
  const flagY = 34;
  const flagW = 126;
  const flagH = 66;
  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(flagX - 2, flagY - 2, flagW + 4, flagH + 4);
  ctx.fillStyle = "#008751";
  ctx.fillRect(flagX, flagY, flagW / 3, flagH);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(flagX + flagW / 3, flagY, flagW / 3, flagH);
  ctx.fillStyle = "#008751";
  ctx.fillRect(flagX + (flagW / 3) * 2, flagY, flagW / 3, flagH);
  ctx.strokeStyle = "rgba(7, 58, 158, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(flagX - 2, flagY - 2, flagW + 4, flagH + 4);
  ctx.restore();

  // ── Centered Bold School Name + Card Type Subtitle ────────────────────────
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const titleCenterX = 514;
  const titleMaxW = 590;
  ctx.shadowColor = "rgba(4, 20, 62, 0.65)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = "#FFFFFF";
  const baseFontSize = schoolName.length > 34 ? 29 : schoolName.length > 24 ? 33 : 37;
  ctx.font = `700 ${baseFontSize}px "Georgia", "Times New Roman", serif`;
  const titleLines = wrapLines(ctx, schoolName, titleMaxW, 2);
  const startTitleY = titleLines.length === 1 ? 34 : 18;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, titleCenterX, startTitleY + idx * (baseFontSize + 4));
  });

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  const subtitleText =
    person.type === "staff" ? "STAFF IDENTITY CARD" : "STUDENT IDENTITY CARD";
  ctx.font = '700 15px "Helvetica", Arial, sans-serif';
  ctx.fillStyle = "#DCE8FF";
  const subY = startTitleY + titleLines.length * (baseFontSize + 4) + 6;
  ctx.fillText(subtitleText, titleCenterX, Math.min(subY, 108));
  ctx.restore();

  // ── 6 Structured Data Rows (Right-Aligned Labels + Underlined Values) ─────
  const rows = getCardFieldRows(person, surnameFirst);
  const labelEndX = 216;
  const valueStartX = 236;
  const lineEndX = 688;
  const startRowY = 258;
  const rowPitch = 49;

  rows.forEach((row, idx) => {
    const ry = startRowY + idx * rowPitch;

    // Label (Royal Blue, right-aligned)
    ctx.save();
    ctx.fillStyle = "#073A9E";
    ctx.font = '600 22px "Helvetica", Arial, sans-serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`${row.label} :`, labelEndX, ry);

    // Value (crisp dark ink)
    ctx.fillStyle = "#11131B";
    ctx.font =
      row.label === "Adm. No" || row.label === "Staff ID" || row.label === "D.O.B"
        ? '700 23px "Courier New", monospace'
        : '700 24px "Helvetica", Arial, sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(fitText(ctx, row.value, lineEndX - valueStartX - 4), valueStartX, ry);

    // Crisp horizontal underline rule
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(valueStartX - 2, ry + 8);
    ctx.lineTo(lineEndX, ry + 8);
    ctx.stroke();
    ctx.restore();
  });

  // ── Right-Side Passport Portrait Photo ────────────────────────────────────
  const photoX = 724;
  const photoY = 232;
  const photoW = 246;
  const photoH = 290;

  ctx.save();
  ctx.shadowColor = "rgba(7, 58, 158, 0.16)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(photoX - 6, photoY - 6, photoW + 12, photoH + 12);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "#EEF3FF";
  ctx.fillRect(photoX, photoY, photoW, photoH);
  if (photoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX, photoY, photoW, photoH);
    ctx.clip();
    drawCoverImage(ctx, photoImg, photoX, photoY, photoW, photoH, 0.22);
    ctx.restore();
  } else {
    ctx.fillStyle = "#0A52D4";
    ctx.font = '700 72px "Helvetica", Arial, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(getSchoolInitials(person.full_name), photoX + photoW / 2, photoY + photoH / 2);
  }
  ctx.strokeStyle = "#9BB8F8";
  ctx.lineWidth = 2;
  ctx.strokeRect(photoX - 6, photoY - 6, photoW + 12, photoH + 12);
  ctx.restore();

  // ── Bottom Footer Strip ───────────────────────────────────────────────────
  ctx.save();
  ctx.fillStyle = "#F7F9FF";
  ctx.fillRect(0, 560, CANVAS_W, 78);

  ctx.strokeStyle = "#C3C6D7";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 560);
  ctx.lineTo(CANVAS_W, 560);
  ctx.stroke();

  // Thin Sqool Pilot royal blue bottom accent
  ctx.fillStyle = "#0A52D4";
  ctx.fillRect(0, 628, CANVAS_W, 10);

  const footerText = schoolAddr ? `${schoolName}, ${schoolAddr}` : schoolName;
  ctx.fillStyle = "#11131B";
  ctx.font = '700 22px "Helvetica", Arial, sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const maxFooterW = sessionName ? CANVAS_W - 220 : CANVAS_W - 68;
  ctx.fillText(fitText(ctx, footerText, maxFooterW), 34, 594);

  if (sessionName) {
    ctx.fillStyle = "#0A52D4";
    ctx.font = '700 18px "Courier New", monospace';
    ctx.textAlign = "right";
    ctx.fillText(fitText(ctx, sessionName, 175), CANVAS_W - 34, 594);
  }
  ctx.restore();

  ctx.restore(); // End card clip

  // Outer card hairline border
  traceRoundedRect(ctx, 1, 1, CANVAS_W - 2, CANVAS_H - 2, 28);
  ctx.strokeStyle = "#B5C3DC";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  return canvas;
}

function renderBackCardCanvas({
  school,
  sessionName,
  qrImg,
  sigImg,
}) {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");

  const schoolName = String(school?.name || "SQOOL PILOT SCHOOL").trim().toUpperCase();
  const schoolPhone = String(school?.phone || school?.admin_phone || "").trim();
  const schoolAddr = String(school?.address || "").trim();
  const initials = getSchoolInitials(schoolName);

  ctx.save();
  traceRoundedRect(ctx, 1, 1, CANVAS_W - 2, CANVAS_H - 2, 28);
  ctx.clip();

  ctx.fillStyle = "#F8FAFE";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Subtle diagonal ice-blue tint band
  ctx.beginPath();
  ctx.moveTo(390, 60);
  ctx.lineTo(CANVAS_W, 60);
  ctx.lineTo(CANVAS_W, 560);
  ctx.lineTo(290, 560);
  ctx.closePath();
  ctx.fillStyle = "#EDF3FF";
  ctx.fill();

  // Subtle watermark seal
  ctx.save();
  ctx.translate(710, 325);
  drawSunburst(ctx, 0, 0, 145, 92, 20);
  ctx.fillStyle = "rgba(10, 82, 212, 0.045)";
  ctx.fill();
  ctx.fillStyle = "rgba(7, 58, 158, 0.09)";
  ctx.font = '700 42px "Helvetica", Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(initials, 0, 2);
  ctx.restore();

  // Matching sleek curved Royal Blue top arch band
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(CANVAS_W, 0);
  ctx.lineTo(CANVAS_W, 88);
  ctx.quadraticCurveTo(CANVAS_W / 2, 58, 0, 88);
  ctx.closePath();
  const topGrad = ctx.createLinearGradient(0, 0, CANVAS_W, 90);
  topGrad.addColorStop(0, "#073A9E");
  topGrad.addColorStop(0.5, "#0A52D4");
  topGrad.addColorStop(1, "#063693");
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.save();
  ctx.clip();
  drawHeaderGuilloche(ctx, 96);
  ctx.restore();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 18px "Courier New", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("OFFICIAL SCHOOL IDENTITY PASS  ·  VERIFY ONLINE", CANVAS_W / 2, 38);
  ctx.restore();

  // Left QR Code Box
  const qrBoxX = 56;
  const qrBoxY = 140;
  const qrBoxSize = 296;
  ctx.save();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);
  ctx.strokeStyle = "#B5C3DC";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);
  if (qrImg) {
    ctx.drawImage(qrImg, qrBoxX + 16, qrBoxY + 16, qrBoxSize - 32, qrBoxSize - 32);
  }
  ctx.fillStyle = "#0A52D4";
  ctx.font = '700 20px "Courier New", monospace';
  ctx.textAlign = "center";
  ctx.fillText("SCAN TO VERIFY", qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize + 36);
  ctx.restore();

  // Right Column: Property of, instructions, contact, signature
  const rx = 404;
  const rw = CANVAS_W - rx - 52;

  ctx.fillStyle = "#073A9E";
  ctx.font = '700 24px "Helvetica", Arial, sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const propLines = wrapLines(ctx, `PROPERTY OF ${schoolName}`, rw, 2);
  propLines.forEach((line, i) => ctx.fillText(line, rx, 146 + i * 28));

  let cy = 146 + propLines.length * 28 + 16;
  ctx.fillStyle = "#334155";
  ctx.font = '500 20px "Helvetica", Arial, sans-serif';
  const noticeLines = wrapLines(
    ctx,
    "This card remains the property of the school. Scan the QR code with any phone camera to confirm active status. If found, please return to the school office.",
    rw,
    4
  );
  noticeLines.forEach((line, i) => ctx.fillText(line, rx, cy + i * 27));
  cy += noticeLines.length * 27 + 22;

  if (schoolPhone) {
    ctx.fillStyle = "#11131B";
    ctx.font = '700 20px "Courier New", monospace';
    ctx.fillText(fitText(ctx, `Tel: ${schoolPhone}`, rw), rx, cy);
    cy += 30;
  }
  if (schoolAddr) {
    ctx.fillStyle = "#434654";
    ctx.font = '500 18px "Helvetica", Arial, sans-serif';
    const addrLines = wrapLines(ctx, schoolAddr, rw, 2);
    addrLines.forEach((line, i) => ctx.fillText(line, rx, cy + i * 24));
  }

  // Principal Signature
  const sigLineY = 508;
  if (sigImg) {
    try {
      const maxSigW = 210;
      const maxSigH = 74;
      const ratio = sigImg.width / sigImg.height;
      let sw = maxSigW;
      let sh = sw / ratio;
      if (sh > maxSigH) {
        sh = maxSigH;
        sw = sh * ratio;
      }
      ctx.drawImage(sigImg, rx, sigLineY - sh - 6, sw, sh);
    } catch {
      // ignore
    }
  }
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rx, sigLineY);
  ctx.lineTo(rx + 280, sigLineY);
  ctx.stroke();

  ctx.fillStyle = "#434654";
  ctx.font = '700 17px "Helvetica", Arial, sans-serif';
  ctx.fillText("Authorized Signature", rx, sigLineY + 10);

  // Footer Bar
  ctx.fillStyle = "#EEF3FF";
  ctx.fillRect(0, 566, CANVAS_W, 72);
  ctx.strokeStyle = "#C3C6D7";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 566);
  ctx.lineTo(CANVAS_W, 566);
  ctx.stroke();
  ctx.fillStyle = "#0A52D4";
  ctx.fillRect(0, 628, CANVAS_W, 10);

  ctx.fillStyle = "#434654";
  ctx.font = '600 17px "Courier New", monospace';
  ctx.textBaseline = "middle";
  ctx.fillText("Verified by Sqool Pilot", 56, 597);
  if (sessionName) {
    ctx.fillStyle = "#0A52D4";
    ctx.textAlign = "right";
    ctx.fillText(fitText(ctx, sessionName, 200), CANVAS_W - 52, 597);
  }

  ctx.restore();

  traceRoundedRect(ctx, 1, 1, CANVAS_W - 2, CANVAS_H - 2, 28);
  ctx.strokeStyle = "#B5C3DC";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  return canvas;
}

function drawCropMarks(doc, x, y, w, h) {
  doc.setDrawColor(195, 198, 215);
  doc.setLineWidth(0.18);
  const len = 2.2;
  // Top-left
  doc.line(x - len, y, x - 0.5, y);
  doc.line(x, y - len, x, y - 0.5);
  // Top-right
  doc.line(x + w + 0.5, y, x + w + len, y);
  doc.line(x + w, y - len, x + w, y - 0.5);
  // Bottom-left
  doc.line(x - len, y + h, x - 0.5, y + h);
  doc.line(x, y + h + 0.5, x, y + h + len);
  // Bottom-right
  doc.line(x + w + 0.5, y + h, x + w + len, y + h);
  doc.line(x + w, y + h + 0.5, x + w, y + h + len);
}

/**
 * Generates a print-ready A4 PDF containing 300 DPI Front + Back CR80 (85.6mm x 54mm)
 * ID cards side-by-side (up to 4 complete double-sided cards per A4 page).
 */
export async function downloadIdCardsPdf({
  people = [],
  school = {},
  sessionName = "",
  surnameFirst = false,
  appOrigin = "https://sqoolpilot.com",
  fileName = "SqoolPilot_ID_Cards.pdf",
}) {
  if (!people.length) throw new Error("Select at least one person to generate ID cards.");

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
  const [logoImg, sigImg] = await Promise.all([loadImage(logoData), loadImage(sigData)]);

  const photoImgMap = {};
  await Promise.all(
    people.map(async (p) => {
      if (!p.photo_url) return;
      const dataUrl = await urlToDataUrl(resolved[p.photo_url] || p.photo_url);
      photoImgMap[p.id] = await loadImage(dataUrl);
    })
  );

  const qrImgMap = {};
  await Promise.all(
    people.map(async (p) => {
      const verifyUrl = buildVerifyUrl(p.type, p.id, appOrigin);
      const qrData = await QRCode.toDataURL(verifyUrl, {
        width: 300,
        margin: 1,
        color: { dark: "#11131B", light: "#FFFFFF" },
      });
      qrImgMap[p.id] = await loadImage(qrData);
    })
  );

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const gapX = 9;
  const startX = (pageW - (CARD_W * 2 + gapX)) / 2;
  const startY = 16;
  const rowPitchY = CARD_H + 10.5;
  const perPage = 4;

  people.forEach((person, idx) => {
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage();
    }
    const rowIdx = idx % perPage;
    const y = startY + rowIdx * rowPitchY;
    const frontX = startX;
    const backX = startX + CARD_W + gapX;

    const frontCanvas = renderFrontCardCanvas({
      person,
      school,
      sessionName,
      surnameFirst,
      logoImg,
      photoImg: photoImgMap[person.id] || null,
    });
    const backCanvas = renderBackCardCanvas({
      school,
      sessionName,
      qrImg: qrImgMap[person.id] || null,
      sigImg,
    });

    doc.addImage(frontCanvas.toDataURL("image/png"), "PNG", frontX, y, CARD_W, CARD_H);
    doc.addImage(backCanvas.toDataURL("image/png"), "PNG", backX, y, CARD_W, CARD_H);

    drawCropMarks(doc, frontX, y, CARD_W, CARD_H);
    drawCropMarks(doc, backX, y, CARD_W, CARD_H);
  });

  doc.save(fileName);
}
