import { base44 } from "@/api/base44Client";

/**
 * Records an admin action in the AuditLog entity.
 * Call fire-and-forget (no await needed in most cases).
 */
export async function logAuditAction({ schoolId, actor, action, targetType, targetId, targetName, details }) {
  await base44.entities.AuditLog.create({
    school_id: schoolId,
    actor_id: actor.id,
    actor_name: actor.full_name || actor.email,
    actor_email: actor.email,
    action,
    target_type: targetType || "",
    target_id: targetId || "",
    target_name: targetName || "",
    details: details ? JSON.stringify(details) : "",
  });
}