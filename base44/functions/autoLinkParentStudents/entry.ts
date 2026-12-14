import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { syncParentStudentIds } from '../../shared/parentStudentIds.ts';

function normalizePhoneVariants(raw: string): string[] {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return [];
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10) return [];

  const variants = new Set<string>([trimmed]);
  let local11 = '';
  if (digits.startsWith('234') && digits.length === 13) {
    local11 = '0' + digits.slice(3);
  } else if (digits.startsWith('0') && digits.length === 11) {
    local11 = digits;
  } else if (digits.length === 10 && /^[789]/.test(digits)) {
    local11 = '0' + digits;
  }

  if (local11) {
    const intl = '234' + local11.slice(1);
    variants.add(local11);
    variants.add(intl);
    variants.add('+' + intl);
    variants.add(`${local11.slice(0, 4)} ${local11.slice(4, 7)} ${local11.slice(7)}`);
    variants.add(`${local11.slice(0, 4)}-${local11.slice(4, 7)}-${local11.slice(7)}`);
    variants.add(`+234 ${local11.slice(1, 4)} ${local11.slice(4, 7)} ${local11.slice(7)}`);
  } else {
    variants.add(digits);
    variants.add('+' + digits);
  }
  return Array.from(variants);
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    if (user.app_role && user.app_role !== 'parent') {
      return Response.json({ error: 'Only parent accounts can auto-link children.' }, { status: 403 });
    }

    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));

    const userEmail = String(user.email || '').toLowerCase().trim();
    const rawPhone = String(body.phone || user.phone || '').trim();
    const phoneVariants = normalizePhoneVariants(rawPhone);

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

    // 2. Match normalized phone variants against Student.parent_phone and Student.guardian2_phone
    if (phoneVariants.length > 0) {
      const phonePromises: Promise<any[]>[] = [];
      for (const variant of phoneVariants) {
        phonePromises.push(svc.entities.Student.filter({ parent_phone: variant }).catch(() => []));
        phonePromises.push(svc.entities.Student.filter({ guardian2_phone: variant }).catch(() => []));
      }
      const phoneResults = await Promise.all(phonePromises);
      for (const rows of phoneResults) {
        for (const s of rows || []) {
          if (s?.id && s.status !== 'deleted' && !matchedMap.has(s.id)) {
            matchedMap.set(s.id, { student: s, matched_by: 'phone' });
          }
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
