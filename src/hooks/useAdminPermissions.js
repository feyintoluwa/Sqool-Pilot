import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { isTrustedAdminRecord, resolveIsSchoolOwner } from "@/lib/adminPermissions";

/**
 * Returns the current admin's SchoolAdmin record and helpers.
 * - adminRecord: the school owner's grant record for this user, or null
 * - isOwner: true when this user created the school
 * - can(permission, level): owner, or the specific granted permission
 * - loading: boolean
 */
export function useAdminPermissions(school) {
  const [adminRecord, setAdminRecord] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const schoolId = school?.id;
  const ownerId = school?.admin_user_id;

  useEffect(() => {
    let cancelled = false;
    if (!schoolId) { setLoading(false); return; }

    const load = async () => {
      setLoading(true);
      const me = await base44.auth.me();
      if (!me) {
        if (!cancelled) setLoading(false);
        return;
      }

      const all = await base44.entities.SchoolAdmin.filter({ school_id: schoolId });
      const list = all?.items || all || [];
      const myEmail = (me.email || "").toLowerCase();
      const mine =
        list.find((r) => r.user_id === me.id) ||
        list.find((r) => (r.email || "").toLowerCase() === myEmail) ||
        null;

      // A freshly invited sub-admin still carries an email placeholder — link the
      // account to the record the owner created for it.
      if (mine && mine.user_id !== me.id) {
        base44.functions.invoke("manageSchoolAdmin", { action: "link_self" }).catch(() => {});
      }

      if (cancelled) return;
      setUser(me);
      setAdminRecord(isTrustedAdminRecord(mine, school));
      setLoading(false);
    };

    load();
    return () => { cancelled = true; };
  }, [schoolId, ownerId]);

  const isOwner = resolveIsSchoolOwner(school, adminRecord, user);

  const adminLevel = adminRecord?.level || "all";

  const can = (permission, level) => {
    if (isOwner) return true;
    if (!adminRecord) return false;
    if (adminRecord.status === "suspended") return false;
    if (!adminRecord[permission]) return false;
    if (!level) return true;
    return adminLevel === "all" || adminLevel === level;
  };

  return { adminRecord, isOwner, can, loading, adminLevel };
}