import { base44 } from "@/api/base44Client";

// The API accepts at most 500 records in one bulk call.
const MAX_PER_CALL = 500;

const chunk = (list) => {
  const parts = [];
  for (let i = 0; i < list.length; i += MAX_PER_CALL) parts.push(list.slice(i, i + MAX_PER_CALL));
  return parts;
};

// Save many grade records with a handful of requests instead of one request per record.
export async function bulkUpdateGrades(records) {
  for (const part of chunk(records)) {
    await base44.entities.GradeEntry.bulkUpdate(part);
  }
}

export async function bulkCreateGrades(records) {
  for (const part of chunk(records)) {
    await base44.entities.GradeEntry.bulkCreate(part);
  }
}

export async function bulkDeleteGrades(ids) {
  for (const part of chunk(ids)) {
    await base44.entities.GradeEntry.deleteMany({ id: { $in: part } });
  }
}