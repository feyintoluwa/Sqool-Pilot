import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";

/**
 * Returns the current admin's SchoolAdmin record and helpers.
 * - adminRecord: the full SchoolAdmin entity for this user
 * - isOwner: boolean
 * - can(permission): returns true if owner OR has the specific permission
 * - loading: boolean
 */
export function useAdminPermissions(schoolId) {
  const [adminRecord, setAdminRecord] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!schoolId) return;
    const load = async () => {
      const user = await base44.auth.me();
      if (!user) { setLoading(false); return; }
      const records = await base44.entities.SchoolAdmin.filter({
        school_id: schoolId,
        user_id: user.id,
      });
      setAdminRecord(records[0] || null);
      setLoading(false);
    };
    load();
  }, [schoolId]);

  const isOwner = adminRecord?.is_owner === true;

  const adminLevel = adminRecord?.level || "all";

  const can = (permission, level) => {
    if (!adminRecord) return false;
    if (adminRecord.status === "suspended") return false;
    if (isOwner) return true;
    if (!adminRecord[permission]) return false;
    if (!level) return true;
    return adminLevel === "all" || adminLevel === level;
  };

  return { adminRecord, isOwner, can, loading, adminLevel };
}