import { createClientFromRequest } from 'npm:@base44/sdk@0.8.71';
import { resolveAuthorizationContext } from '../../shared/authorization.ts';

const toList = (res: any): any[] => (Array.isArray(res) ? res : res?.items || []);

const RESERVED_USERNAMES = new Set([
  'admin',
  'sqoolpilot',
  'support',
  'login',
  'app',
  'platform',
  'teacher',
  'parent',
  'student',
]);

const VALID_SCHOOL_TYPES = new Set([
  'nursery_primary',
  'secondary',
  'nursery_primary_secondary',
]);

const REF_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateReferralCode(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += REF_CODE_CHARS[bytes[i] % REF_CODE_CHARS.length];
  }
  return `SQP-${code}`;
}

function normalizeUsername(raw: any): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
}

/**
 * Atomically registers a new School, its Owner SchoolAdmin record, and a
 * server-enforced 7-day free trial Subscription. Prevents client-side tampering
 * with plan tiers, expiry dates, and duplicate school usernames.
 */
export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const allowAdditional = body.allow_additional === true;
    const svc = base44.asServiceRole;

    // 1. Idempotency for normal onboarding (skip when proprietor explicitly registers a 2nd school)
    let school: any = null;
    if (!allowAdditional) {
      const [byCreator, byAdminUser] = await Promise.all([
        svc.entities.School.filter({ created_by_id: user.id }).catch(() => []),
        svc.entities.School.filter({ admin_user_id: user.id }).catch(() => []),
      ]);
      school = toList(byCreator)[0] || toList(byAdminUser)[0] || null;
    }

    if (!school) {
      const name = String(body.name || '').trim().toUpperCase().slice(0, 160);
      const username = normalizeUsername(body.username);
      const schoolType = VALID_SCHOOL_TYPES.has(body.school_type)
        ? body.school_type
        : 'nursery_primary_secondary';
      const state = String(body.state || '').trim().slice(0, 80);
      const city = String(body.city || '').trim().slice(0, 100);
      const adminPhone = String(body.admin_phone || '').trim().slice(0, 40);

      if (!name) {
        return Response.json({ error: 'School name is required.' }, { status: 400 });
      }
      if (!username || username.length < 3 || RESERVED_USERNAMES.has(username)) {
        return Response.json(
          { error: 'Please choose a valid school username (3–30 characters).' },
          { status: 400 }
        );
      }
      if (!state || !city) {
        return Response.json({ error: 'State and LGA are required.' }, { status: 400 });
      }

      // Server-side uniqueness check to prevent username race conditions
      const takenRows = toList(
        await svc.entities.School.filter({ username }).catch(() => [])
      );
      if (takenRows.length > 0) {
        return Response.json(
          {
            error: 'That school username is already taken. Please choose another.',
            code: 'username_taken',
          },
          { status: 409 }
        );
      }

      // Unique referral code
      let referralCode = generateReferralCode();
      for (let i = 0; i < 6; i += 1) {
        const refRows = toList(
          await svc.entities.School.filter({ referral_code: referralCode }).catch(() => [])
        );
        if (refRows.length === 0) break;
        referralCode = generateReferralCode();
      }

      const schoolPayload = {
        name,
        username,
        school_type: schoolType,
        state,
        city,
        admin_email: user.email,
        admin_user_id: user.id,
        admin_phone: adminPhone,
        referral_code: referralCode,
      };

      // Create as signed-in user so Base44 stamps created_by_id = user.id
      try {
        school = await base44.entities.School.create(schoolPayload);
      } catch {
        school = await svc.entities.School.create(schoolPayload);
      }
    }

    // 2. Ensure Owner SchoolAdmin record exists (server-verified)
    const adminRecords = toList(
      await svc.entities.SchoolAdmin.filter({
        school_id: school.id,
        user_id: user.id,
      }).catch(() => [])
    );
    if (adminRecords.length === 0) {
      const adminName = String(body.admin_name || user.full_name || user.email || 'OWNER')
        .trim()
        .toUpperCase()
        .slice(0, 140);
      await svc.entities.SchoolAdmin.create({
        school_id: school.id,
        user_id: user.id,
        full_name: adminName,
        email: user.email,
        created_by: user.id,
        is_owner: true,
        status: 'active',
        can_manage_teachers: true,
        can_manage_students: true,
        can_manage_parents: true,
        can_manage_fees: true,
        can_manage_reports: true,
        can_view_finance: true,
        can_delete_records: true,
        can_manage_admins: true,
      });
    }

    // 3. Ensure server-enforced 7-day free trial Subscription exists
    const subRecords = toList(
      await svc.entities.Subscription.filter({ school_id: school.id }).catch(() => [])
    );
    if (subRecords.length === 0) {
      const now = new Date();
      const today = now.toISOString().split('T')[0];
      const trialExpiry = new Date(now.getTime() + 7 * 86400_000).toISOString().split('T')[0];
      await svc.entities.Subscription.create({
        school_id: school.id,
        current_plan: 'basic',
        subscription_status: 'trial',
        start_date: today,
        expiry_date: trialExpiry,
        billing_mode: 'monthly',
      });
    }

    // 4. Re-resolve authorization immediately pointing to the new school
    try {
      const { patch } = await resolveAuthorizationContext(base44, user, {
        force: true,
        preferredSchoolId: school.id,
      });
      if (patch && Object.keys(patch).length > 0) {
        await svc.entities.User.update(user.id, patch);
      }
    } catch {
      // non-fatal — client also refreshes auth context after setup completes
    }

    return Response.json({ success: true, school });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not register school.' },
      { status: 500 }
    );
  }
}
