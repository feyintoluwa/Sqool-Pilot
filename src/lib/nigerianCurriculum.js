// Nigerian / NERDC curriculum subjects by education level.
// Based on the Nigerian Educational Research and Development Council (NERDC)
// 9-year Basic Education Curriculum and Senior Secondary Education Curriculum.
//
// These are defaults only — created during new-school registration and fully
// editable by admins afterward. Existing schools are never modified.

const NURSERY_SUBJECTS = [
  "Number Work",
  "Letter Work",
  "Rhymes & Songs",
  "Story Telling",
  "Creative Arts",
  "Physical Education",
  "Health Habits",
  "Religious Studies",
];

const PRIMARY_SUBJECTS = [
  "English Studies",
  "Mathematics",
  "Basic Science",
  "Basic Technology",
  "Computer Studies",
  "Civic Education",
  "Social Studies",
  "Cultural & Creative Arts",
  "Religious Studies (CRS/IRS)",
  "History",
  "Agricultural Science",
  "Home Economics",
  "Physical & Health Education",
  "French",
];

const JSS_SUBJECTS = [
  "English Studies",
  "Mathematics",
  "Basic Science",
  "Basic Technology",
  "Computer Studies",
  "Civic Education",
  "Social Studies",
  "Cultural & Creative Arts (CCA)",
  "Business Studies",
  "French",
  "Religious Studies (CRS/IRS)",
  "Arabic Studies",
  "Agricultural Science",
  "Home Economics",
  "Physical & Health Education",
];

const SS_SUBJECTS = [
  // Core
  "English Language",
  "Mathematics",
  "Civic Education",
  // Science
  "Biology",
  "Chemistry",
  "Physics",
  "Further Mathematics",
  "Agricultural Science",
  "Geography",
  "Computer Science",
  "Physical & Health Education",
  // Arts / Humanities
  "Literature in English",
  "Government",
  "History",
  "Economics",
  "Religious Studies (CRS/IRS)",
  "Visual Arts",
  "French",
  // Commercial
  "Financial Accounting",
  "Commerce",
  "Marketing",
];

/**
 * Returns the full list of Nigerian curriculum subjects for a given class name.
 * @param {string} className - e.g. "Nursery 1", "Primary 3", "JSS 2", "SS 1"
 * @returns {string[]} subject names
 */
export function getSubjectsForClassName(className) {
  if (!className) return [];
  const name = className.toLowerCase().trim();
  if (name.startsWith("nursery")) return [...NURSERY_SUBJECTS];
  if (name.startsWith("primary")) return [...PRIMARY_SUBJECTS];
  if (name.startsWith("jss")) return [...JSS_SUBJECTS];
  if (name.startsWith("ss")) return [...SS_SUBJECTS];
  return [];
}

/**
 * Generates Subject entity records for a list of newly created classes.
 * Each class receives the full curriculum for its level.
 * @param {Array<{id: string, name: string}>} classes - created class records
 * @param {string} schoolId
 * @returns {Array<{name: string, school_id: string, class_id: string}>}
 */
export function generateSubjectRecordsForClasses(classes, schoolId) {
  const records = [];
  for (const cls of classes) {
    const subjects = getSubjectsForClassName(cls.name);
    for (const subject of subjects) {
      records.push({
        name: subject,
        school_id: schoolId,
        class_id: cls.id,
      });
    }
  }
  return records;
}