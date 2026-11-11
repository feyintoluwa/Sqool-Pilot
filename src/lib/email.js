// Shared email checks used by every place the app collects an email address.
const EMAIL_PATTERN = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

// Domains people mistype most often, including a missing or wrong ending.
const DOMAIN_FIXES = {
  "gma": "gmail.com",
  "gmai": "gmail.com",
  "gmial": "gmail.com",
  "gamil": "gmail.com",
  "gnail": "gmail.com",
  "gmail": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "gmailcom": "gmail.com",
  "yaho": "yahoo.com",
  "yahooo": "yahoo.com",
  "yahoo": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "yahoo.co": "yahoo.com",
  "ymail.co": "ymail.com",
  "hotmai": "hotmail.com",
  "hotmal": "hotmail.com",
  "hotmial": "hotmail.com",
  "homail": "hotmail.com",
  "hotmail": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "outloo": "outlook.com",
  "outlok": "outlook.com",
  "outllok": "outlook.com",
  "outlook": "outlook.com",
  "outlook.con": "outlook.com",
  "iclod": "icloud.com",
  "iclould": "icloud.com",
  "icloud": "icloud.com",
  "icloud.con": "icloud.com",
  "protonmai": "protonmail.com",
};

export function isValidEmail(value) {
  return EMAIL_PATTERN.test(String(value || "").trim());
}

// Returns the full corrected address when the domain is a known slip, otherwise null.
export function suggestEmail(value) {
  const trimmed = String(value || "").trim();
  const at = trimmed.lastIndexOf("@");
  if (at < 1) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1).toLowerCase();
  const fixed = DOMAIN_FIXES[domain];
  if (!fixed) return null;
  const suggestion = `${local}@${fixed}`;
  return suggestion.toLowerCase() === trimmed.toLowerCase() ? null : suggestion;
}

// What to show under the field, if anything.
export function getEmailIssue(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return null;
  const suggestion = suggestEmail(trimmed);
  if (!isValidEmail(trimmed)) {
    return {
      message: suggestion
        ? "This address looks incomplete."
        : "Add the full address, like chukwu@gmail.com.",
      suggestion,
    };
  }
  if (suggestion) return { message: "Check the domain. It looks misspelled.", suggestion };
  return null;
}