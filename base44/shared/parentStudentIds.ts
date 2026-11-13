// student_ids on a User is trusted by access rules (a parent's Grade, FeeRecord
// and Attendance reads), so it must never be written by the account holder.
// It is rebuilt from ParentStudentLink records the school has APPROVED and
// written with the service role.
//
// A link is approved only when its status says so. Records created before the
// approval workflow existed carry no status and count as approved; a self-claim
// starts as 'pending' and grants nothing until a school administrator approves it.

export function isApprovedLink(link: any): boolean {
  if (!link) return false;
  return !link.status || link.status === 'approved';
}

export async function syncParentStudentIds(base44: any, parent: { id?: string; email?: string } | string): Promise<string[]> {
  const email = String(typeof parent === 'string' ? parent : parent?.email || '')
    .toLowerCase()
    .trim();
  if (!email) return [];

  const svc = base44.asServiceRole;
  let target = null;

  const id = typeof parent === 'string' ? '' : parent?.id;
  if (id) {
    const byId = await svc.entities.User.filter({ id });
    target = (byId || [])[0] || null;
  }
  if (!target) {
    const byEmail = await svc.entities.User.filter({ email });
    target = (byEmail || [])[0] || null;
  }
  if (!target) return [];

  const links = await svc.entities.ParentStudentLink.filter({ parent_email: email });
  const ids = Array.from(
    new Set(
      (links || [])
        .filter(isApprovedLink)
        .map((link: any) => link.student_id)
        .filter(Boolean)
    )
  );

  const current = Array.isArray(target.student_ids) ? target.student_ids : [];
  const unchanged = current.length === ids.length && ids.every((item) => current.includes(item));
  if (!unchanged) {
    await svc.entities.User.update(target.id, { student_ids: ids });
  }
  return ids;
}