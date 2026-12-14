import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { syncParentStudentIds } from '../../shared/parentStudentIds.ts';

// Auto-linking may only ever trust an identifier the platform has verified on
// the signed-in account. The account email is verified at sign-up (email OTP or
// Google), so an email match is proof of contact. A phone number typed into a
// request body is not: matching one would let anyone who knows a guardian's
// number attach an arbitrary child to their own account. Phone-based
// auto-linking is therefore not supported here — a parent whose child's record
// only carries a phone number links through the invite-code or school-approved
// claim flow on /parent-connect, which stays pending until the school approves.
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    if (user.app_role && user.app_role !== 'parent') {
      return Response.json({ error: 'Only parent accounts can auto-link children.' }, { status: 403 });
    }

    const svc = base44.asServiceRole;

    const userEmail = String(user.email || '').toLowerCase().trim();
    if (!userEmail) {
      return Response.json({ linked_students: [] });
    }

    const matchedMap = new Map<string, { student: any; matched_by: string }>();

    // 1. Match verified parent email against Student.parent_email and Student.guardian2_email
    if (userEmail) {
      const emailQueries = [
        svc.entities.Student.filter({ parent_email: userEmail }).catch(() => []),
        svc.entities.Student.filter({ guardian2_email: userEmail }).catch(() => []),
      ];
      const [primaryMatches, secondaryMatches] = await Promise.all(emailQueries);
      for (const s of [...(primaryMatches || []), ...(secondaryMatches || [])]) {
        if (s?.id && s.status !== 'deleted') {
          matchedMap.set(s.id, { student: s, matched_by: 'email' });
        }
      }
    }

    if (matchedMap.size === 0) {
      return Response.json({ linked_students: [] });
    }

    // Fetch existing links for this parent email to avoid duplicates or overriding rejections
    const existingLinks = await svc.entities.ParentStudentLink.filter({ parent_email: userEmail }).catch(() => []);
    const existingByStudentId = new Map<string, any>();
    for (const l of existingLinks || []) {
      if (l?.student_id) existingByStudentId.set(l.student_id, l);
    }

    const now = new Date().toISOString();
    const linkedEntries: { student: any; matched_by: string; already_linked: boolean }[] = [];

    for (const { student, matched_by } of matchedMap.values()) {
      const existing = existingByStudentId.get(student.id);
      if (existing) {
        if (existing.status === 'rejected') {
          // Respect an explicit admin rejection
          continue;
        }
        if (existing.status === 'pending') {
          await svc.entities.ParentStudentLink.update(existing.id, {
            status: 'approved',
            approved_by: `auto-matched-${matched_by}`,
            approved_at: now,
            link_method: 'auto_match',
          });
          linkedEntries.push({ student, matched_by, already_linked: false });
        } else {
          linkedEntries.push({ student, matched_by, already_linked: true });
        }
      } else {
        await svc.entities.ParentStudentLink.create({
          school_id: student.school_id,
          parent_id: user.id,
          parent_email: userEmail,
          student_id: student.id,
          student_name: student.full_name || '',
          relationship: 'Guardian',
          status: 'approved',
          claimed_self: false,
          approved_by: `auto-matched-${matched_by}`,
          approved_at: now,
          link_method: 'auto_match',
        });
        linkedEntries.push({ student, matched_by, already_linked: false });
      }
    }

    if (linkedEntries.length === 0) {
      return Response.json({ linked_students: [] });
    }

    // Ensure user has app_role='parent' and school_id set
    const firstSchoolId = linkedEntries[0].student.school_id;
    const userPatch: Record<string, any> = {};
    if (!user.app_role) userPatch.app_role = 'parent';
    if (!user.school_id && firstSchoolId) userPatch.school_id = firstSchoolId;
    if (Object.keys(userPatch).length > 0) {
      await svc.entities.User.update(user.id, userPatch);
    }

    // Rebuild user.student_ids from all approved ParentStudentLink records
    await syncParentStudentIds(base44, { id: user.id, email: userEmail });

    // Resolve school names for display
    const uniqueSchoolIds = Array.from(new Set(linkedEntries.map((e) => e.student.school_id).filter(Boolean)));
    const schoolMap = new Map<string, string>();
    await Promise.all(
      uniqueSchoolIds.map(async (sid) => {
        const rows = await svc.entities.School.filter({ id: sid }).catch(() => []);
        if (rows?.[0]?.name) schoolMap.set(sid, rows[0].name);
      })
    );

    const linked_students = linkedEntries.map(({ student, matched_by, already_linked }) => ({
      id: student.id,
      full_name: student.full_name || 'Student',
      admission_number: student.admission_number || '',
      school_id: student.school_id,
      school_name: schoolMap.get(student.school_id) || '',
      matched_by,
      already_linked,
    }));

    return Response.json({ linked_students });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'Auto-linking failed.' }, { status: 500 });
  }
}