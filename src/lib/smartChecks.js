/**
 * Smart record checks — conservative helpers that flag likely mistakes
 * before a record is saved. Designed to avoid blocking legitimate entries.
 */

/**
 * Find potential duplicate students based on exact-match signals.
 * Only flags when a strong identifier matches (full name, parent email,
 * parent phone, or admission number) — never on partial name overlap.
 *
 * @param {Object} formData  - The data being submitted
 * @param {Array}  existingStudents
 * @param {String} excludeId - Student ID to skip (edit mode)
 * @returns {Array<{student, reasons: string[]}>}
 */
export function findSimilarStudents(formData, existingStudents = [], excludeId = null) {
  const firstName = (formData.first_name || "").trim().toLowerCase();
  const surname = (formData.surname || "").trim().toLowerCase();
  const fullName = `${firstName} ${surname}`.trim();
  const parentEmail = (formData.parent_email || "").trim().toLowerCase();
  const parentPhone = (formData.parent_phone || "").trim().replace(/\s+/g, "");
  const admissionNumber = (formData.admission_number || "").trim();

  if (!fullName && !parentEmail && !parentPhone && !admissionNumber) return [];

  const matches = [];

  for (const student of existingStudents) {
    if (excludeId && student.id === excludeId) continue;

    const reasons = [];

    const existingName = (student.full_name || "").trim().toLowerCase();
    if (fullName && existingName && existingName === fullName) {
      reasons.push("Same full name");
    }

    if (parentEmail && student.parent_email) {
      const existingEmail = student.parent_email.trim().toLowerCase();
      if (existingEmail === parentEmail) reasons.push("Same parent email");
    }

    if (parentPhone && student.parent_phone) {
      const existingPhone = student.parent_phone.trim().replace(/\s+/g, "");
      if (existingPhone === parentPhone) reasons.push("Same parent phone");
    }

    if (admissionNumber && student.admission_number) {
      const existingAdm = student.admission_number.trim();
      if (existingAdm === admissionNumber) reasons.push("Same admission number");
    }

    if (reasons.length > 0) matches.push({ student, reasons });
  }

  return matches;
}

/**
 * Detect if a class name suggests a different level than the one selected.
 * Nigerian class-name conventions:
 *   Secondary: JSS, SSS, SS
 *   Primary:   Primary, Nursery, KG, Kindergarten
 *
 * @param {String} name
 * @param {String} level - "primary" or "secondary"
 * @returns {{detectedLevel, message} | null}
 */
export function detectClassLevelMismatch(name, level) {
  const upper = (name || "").toUpperCase().trim();
  if (!upper) return null;

  const isSecondaryName = /\b(JSS|SSS|SS)\b/.test(upper);
  const isPrimaryName = /\b(PRIMARY|NURSERY|KG|KINDERGARTEN)\b/.test(upper);

  if (level === "primary" && isSecondaryName) {
    return {
      detectedLevel: "secondary",
      message: `"${name}" looks like a Secondary class, but you selected Primary level.`,
    };
  }

  if (level === "secondary" && isPrimaryName) {
    return {
      detectedLevel: "primary",
      message: `"${name}" looks like a Primary class, but you selected Secondary level.`,
    };
  }

  return null;
}