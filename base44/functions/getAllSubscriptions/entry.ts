import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Platform admin only' }, { status: 403 });
    }

    // Use service role to bypass school-scoped RLS
    const subscriptions = await base44.asServiceRole.entities.Subscription.list('-created_date', 200);
    const schools = await base44.asServiceRole.entities.School.list('-created_date', 200);

    // Join school name into each subscription
    const schoolMap = {};
    for (const s of schools) schoolMap[s.id] = s;

    const enriched = subscriptions.map((sub) => ({
      ...sub,
      school_name: schoolMap[sub.school_id]?.name || 'Unknown School',
      school_username: schoolMap[sub.school_id]?.username || '',
      admin_email: schoolMap[sub.school_id]?.admin_email || '',
    }));

    return Response.json({ subscriptions: enriched });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});