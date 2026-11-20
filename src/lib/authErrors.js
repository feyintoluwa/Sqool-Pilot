// Shared wording for the moment someone tries to sign up with an email that
// already has an account. The platform refuses the duplicate, and the person
// needs to know their account is safe and how to get back into setup.

const TAKEN_PATTERNS = [
  /already\s+(?:been\s+)?(?:registered|taken|exists|in use|used)/i,
  /user\s+(?:already\s+)?exists/i,
  /account\s+(?:already\s+)?exists/i,
  /email\s+(?:is\s+)?(?:already\s+)?(?:registered|taken|in use)/i,
  /duplicate/i,
];

export const EMAIL_TAKEN_MESSAGE =
  "This email already has an account. Log in with it to continue your school setup.";

export function isEmailAlreadyRegistered(error) {
  if (!error) return false;
  const payload = error?.response?.data;
  const text = [
    error?.message,
    typeof payload === "string" ? payload : payload?.message,
    payload?.detail,
    payload?.error,
  ]
    .filter((part) => typeof part === "string" && part.trim())
    .join(" ");

  if (!text) return false;
  return TAKEN_PATTERNS.some((pattern) => pattern.test(text));
}