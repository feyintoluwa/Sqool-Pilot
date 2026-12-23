import { createClientFromRequest } from 'npm:@base44/sdk@0.8.60';
import { schoolsShareOwner, normPhone } from '../../shared/referralReward.ts';

// Cap on unconverted referrals per referring school, so one referrer cannot stack fabricated claims.
const MAX_PENDING_REFERRALS = 10;
const CODE_PATTERN = /^SQP-[A-Z0-9]{5}$/;

function unwrap(result) {
  if (Array.isArray(result)) return result;
  return result?.items || [];
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { school_id, referral_code } = await req.json().catch(() => ({}));
    if (!school_id || !referral_code) {
      return Response.json({ error: 'school_id and referral_code are required' }, { status: 400 });
    }

    const code = String(referral_code).trim().toUpperCase();
    if (!CODE_PATTERN.test(code)) return Response.json({ skipped: 'invalid_code' });

    const newSchool = await base44.asServiceRole.entities.School
      .get(school_id)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!newSchool) return Response.json({ error: 'School not found' }, { status: 404 });

    // The caller must actually own the school being credited — proven only by the
    // server-recorded creator. admin_user_id is client-writable, so it is not proof.
    const ownsNewSchool = !!newSchool.created_by_id && newSchool.created_by_id === user.id;
    if (!ownsNewSchool) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const referrer = unwrap(
      await base44.asServiceRole.entities.School.filter({ referral_code: code })
    )[0];
    if (!referrer) return Response.json({ skipped: 'unknown_code' });

    // No self-referral, and no referring the schools of the same owner.
    if (referrer.id === newSchool.id) return Response.json({ skipped: 'self_referral' });
    if (schoolsShareOwner(referrer, newSchool, user)) return Response.json({ skipped: 'related_schools' });

    // Block same normalized admin phone at attribution time
    const refPhone = normPhone(referrer.admin_phone);
    const newPhone = normPhone(newSchool.admin_phone);
    if (refPhone && newPhone && refPhone === newPhone) {
      return Response.json({ skipped: 'same_phone' });
    }

    // Block mutual / circular referrals (A refers B and B refers A)
    const reverseRefs = unwrap(
      await base44.asServiceRole.entities.Referral.filter({
        referrer_school_id: newSchool.id,
        referred_school_id: referrer.id,
      }).catch(() => [])
    );
    if (reverseRefs.some((r) => r.status !== 'rejected')) {
      return Response.json({ skipped: 'mutual_referral' });
    }

    // One referral per referred school.
    const existing = unwrap(
      await base44.asServiceRole.entities.Referral.filter({ referred_school_id: newSchool.id })
    );
    if (existing.length > 0) return Response.json({ skipped: 'already_attributed' });

    const pending = unwrap(
      await base44.asServiceRole.entities.Referral.filter({
        referrer_school_id: referrer.id,
        status: 'pending',
      })
    );
    if (pending.length >= MAX_PENDING_REFERRALS) {
      return Response.json({ skipped: 'referrer_limit_reached' });
    }

    const created = await base44.asServiceRole.entities.Referral.create({
      referrer_school_id: referrer.id,
      referrer_school_name: referrer.name,
      referred_school_id: newSchool.id,
      referred_school_name: newSchool.name,
      referral_code: code,
      status: 'pending',
      date_referred: new Date().toISOString().split('T')[0],
      reward_status: 'none',
      free_months_earned: 0,
    });

    return Response.json({ success: true, referral_id: created.id });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}