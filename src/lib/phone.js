// Nigerian phone numbers are stored as +234XXXXXXXXXX (leading 0 removed).
export function formatNigerianPhone(value) {
  const raw = String(value ?? "");
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.startsWith("234")) digits = digits.slice(3);
  digits = digits.slice(0, 10);
  return `+234${digits}`;
}

export function isValidNigerianPhone(value) {
  return /^\+234\d{10}$/.test(formatNigerianPhone(value));
}