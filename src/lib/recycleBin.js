// Recycle Bin helpers — soft-archive school data before deletion so admins can
// recover it. Every supported delete path routes through `archiveAndDelete`
// instead of a hard delete. The original record is hard-deleted (so it disappears
// from all active queries) but a full snapshot is stored in the RecycleBin entity
// for later restoration.

import { base44 } from "@/api/base44Client";

// System fields to strip from a snapshot before recreating a record on restore
const SYSTEM_FIELDS = ["id", "created_date", "updated_date", "created_by_id"];

function getDisplayName(entityType, record) {
  if (!record) return "Unknown";
  switch (entityType) {
    case "Class": return record.name || "Unnamed Class";
    case "Subject": return record.name || "Unnamed Subject";
    case "Student": return record.full_name || "Unnamed Student";
    case "Teacher": return record.full_name || "Unnamed Teacher";
    case "ParentStudentLink": return record.parent_email || "Unknown Parent";
    case "SchoolAdmin": return record.full_name || record.email || "Unknown Admin";
    case "Notice": return record.title || "Untitled Notice";
    case "Fee": return record.name || "Unnamed Fee";
    case "AcademicYear": return record.name || "Unnamed Year";
    case "CalendarEvent": return record.title || "Untitled Event";
    case "CalendarOverride": return record.date || "Unknown Date";
    case "InvitationCode": return record.code || "Unknown Code";
    case "Department": return record.name || "Unnamed Department";
    case "Vacancy": return record.title || "Untitled Vacancy";
    case "TimetableVersion": return record.name || "Untitled Timetable";
    default: return record.name || record.full_name || record.title || "Unknown";
  }
}

function getSecondaryInfo(entityType, record) {
  if (!record) return "";
  switch (entityType) {
    case "Student": return record.admission_number ? `Adm: ${record.admission_number}` : "";
    case "Teacher": return record.email || "";
    case "ParentStudentLink": return record.student_name || "";
    case "SchoolAdmin": return record.title || record.email || "";
    case "Fee": return record.term || "";
    case "CalendarEvent": return record.date || "";
    case "CalendarOverride": return record.operating_status || "";
    case "InvitationCode": return record.label || record.teacher_name || "";
    case "Department": return record.code || "";
    case "Vacancy": return [record.subject, record.employment_type].filter(Boolean).join(" · ");
    case "TimetableVersion": return record.term || "";
    default: return "";
  }
}

/**
 * Archives a record to the Recycle Bin and then hard-deletes the original.
 * @param {string} entityName - SDK entity name e.g. "Student", "Class"
 * @param {object} record - the full record to archive and delete (must include id and school_id)
 * @param {{id: string, name?: string, email?: string, app_role?: string}} user - current user
 */
export async function archiveAndDelete(entityName, record, user) {
  if (!record?.id || !record?.school_id) {
    throw new Error("Cannot archive: record missing id or school_id");
  }

  await base44.entities.RecycleBin.create({
    school_id: record.school_id,
    entity_type: entityName,
    original_id: record.id,
    snapshot: record,
    display_name: getDisplayName(entityName, record),
    secondary_info: getSecondaryInfo(entityName, record),
    archived_by: user?.id || "",
    archived_by_name: user?.full_name || user?.name || user?.email || "Unknown",
    archived_by_role: user?.app_role === "admin" ? "admin" : "teacher",
    archived_at: new Date().toISOString(),
    status: "archived",
  });

  await base44.entities[entityName].delete(record.id);
}

/**
 * Restores a record from the Recycle Bin by recreating it from the snapshot.
 * Relationship fields (e.g. class_id) are preserved only if the referenced
 * record still exists; otherwise they are cleared so the restored record
 * doesn't point to a dangling reference.
 * @param {string} binId - RecycleBin record id
 */
export async function restoreFromBin(binId) {
  const bin = await base44.entities.RecycleBin.get(binId);
  if (!bin) throw new Error("Recycle Bin entry not found");

  const snapshot = { ...bin.snapshot };
  const archivedClassIds = Array.isArray(snapshot._archived_class_ids)
    ? snapshot._archived_class_ids.filter(Boolean)
    : [];
  delete snapshot._archived_class_ids;
  // Strip system fields so the database generates fresh ones
  for (const field of SYSTEM_FIELDS) {
    delete snapshot[field];
  }

  // Preserve class_id only if the referenced class still exists
  if (snapshot.class_id && bin.entity_type !== "Class") {
    try {
      const res = await base44.entities.Class.filter({ id: snapshot.class_id });
      const exists = res?.items?.length > 0 || res?.length > 0;
      if (!exists) snapshot.class_id = "";
    } catch {
      snapshot.class_id = "";
    }
  }

  // Preserve teacher_id only if the referenced teacher still exists
  if (snapshot.teacher_id && bin.entity_type !== "Teacher") {
    try {
      const res = await base44.entities.Teacher.filter({ id: snapshot.teacher_id });
      const exists = res?.items?.length > 0 || res?.length > 0;
      if (!exists) snapshot.teacher_id = "";
    } catch {
      snapshot.teacher_id = "";
    }
  }

  // Preserve teacher_ids array — filter out deleted teachers
  if (Array.isArray(snapshot.teacher_ids) && bin.entity_type !== "Teacher") {
    const valid = [];
    for (const tid of snapshot.teacher_ids) {
      try {
        const res = await base44.entities.Teacher.filter({ id: tid });
        if (res?.items?.length > 0 || res?.length > 0) valid.push(tid);
      } catch { /* skip deleted */ }
    }
    snapshot.teacher_ids = valid;
    // Keep teacher_id (primary) in sync
    snapshot.teacher_id = valid[0] || "";
  }

  const restored = await base44.entities[bin.entity_type].create(snapshot);

  // Best-effort auto-relinking: since recreated records receive a new ID,
  // update related school records that still reference `bin.original_id`.
  let relinkedCount = 0;
  if (bin.original_id && restored?.id && restored.id !== bin.original_id && bin.school_id) {
    const relinkEntity = async (entityName, filterField) => {
      try {
        const res = await base44.entities[entityName].filter({
          school_id: bin.school_id,
          [filterField]: bin.original_id,
        });
        const rows = res?.items || res || [];
        for (const row of rows) {
          await base44.entities[entityName]
            .update(row.id, { [filterField]: restored.id })
            .then(() => { relinkedCount++; })
            .catch(() => {});
        }
      } catch {
        // Non-fatal: continue restoring even if one related entity cannot be updated
      }
    };

    if (bin.entity_type === "Student") {
      await Promise.all([
        relinkEntity("ParentStudentLink", "student_id"),
        relinkEntity("GradeEntry", "student_id"),
        relinkEntity("Attendance", "student_id"),
        relinkEntity("FeeRecord", "student_id"),
      ]);
    } else if (bin.entity_type === "Class") {
      await relinkEntity("Student", "class_id");
    } else if (bin.entity_type === "Fee") {
      for (const classId of archivedClassIds) {
        try {
          const res = await base44.entities.Class.filter({ id: classId });
          const exists = res?.items?.length > 0 || res?.length > 0;
          if (exists) {
            await base44.entities.FeeClassMapping.create({
              fee_id: restored.id,
              class_id: classId,
              school_id: bin.school_id,
            }).catch(() => {});
          }
        } catch {
          // Skip deleted class
        }
      }
      if (restored.is_published) {
        await base44.functions
          .invoke("feeOperations", {
            action: "sync_fee_records",
            school_id: bin.school_id,
            fee_id: restored.id,
            notify_parents: false,
          })
          .catch(() => {});
      }
    }
  }

  await base44.entities.RecycleBin.update(binId, {
    status: "restored",
    restored_at: new Date().toISOString(),
  });
  return { ...restored, _relinkedCount: relinkedCount };
}

/**
 * Automatically purges archived Recycle Bin entries older than `retentionDays` (default 30).
 * Safe to invoke on Recycle Bin page mount; returns number of purged records.
 */
export async function purgeExpiredFromBin(schoolId, retentionDays = 30) {
  if (!schoolId) return 0;
  const cutoffMs = Date.now() - retentionDays * 86400_000;
  const res = await base44.entities.RecycleBin.filter({
    school_id: schoolId,
    status: "archived",
  }).catch(() => []);
  const items = res?.items || res || [];
  let purged = 0;
  for (const item of items) {
    const ts = item.archived_at ? Date.parse(item.archived_at) : NaN;
    if (!Number.isNaN(ts) && ts <= cutoffMs) {
      await base44.entities.RecycleBin.delete(item.id).then(() => { purged++; }).catch(() => {});
    }
  }
  return purged;
}

/**
 * Permanently deletes a Recycle Bin entry (the snapshot is gone for good).
 * @param {string} binId
 */
export async function permanentlyDeleteFromBin(binId) {
  await base44.entities.RecycleBin.delete(binId);
}

/**
 * Permanently deletes all archived entries of a given entity type for a school.
 * @param {string} schoolId
 * @param {string} entityType
 */
export async function permanentlyDeleteAllOfType(schoolId, entityType) {
  const res = await base44.entities.RecycleBin.filter({
    school_id: schoolId,
    entity_type: entityType,
    status: "archived",
  });
  const items = res?.items || res || [];
  for (const item of items) {
    await base44.entities.RecycleBin.delete(item.id);
  }
  return items.length;
}

/**
 * Restores all archived entries of a given entity type for a school.
 * @param {string} schoolId
 * @param {string} entityType
 */
export async function restoreAllOfType(schoolId, entityType) {
  const res = await base44.entities.RecycleBin.filter({
    school_id: schoolId,
    entity_type: entityType,
    status: "archived",
  });
  const items = res?.items || res || [];
  for (const item of items) {
    await restoreFromBin(item.id);
  }
  return items.length;
}