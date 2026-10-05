import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { deleteSchoolAndData } from '../../shared/schoolDeletion.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const { school_id, code, delete_type } = await req.json();

    const schools = await base44.asServiceRole.entities.School.filter({ id: school_id });
    const school = schools[0];
    if (!school) return Response.json({ error: 'School not found' }, { status: 404 });

    // Verify code
    if (!school._delete_code || school._delete_code !== code) {
      return Response.json({ error: 'Invalid verification code' }, { status: 400 });
    }
    if (!school._delete_code_expires || new Date() > new Date(school._delete_code_expires)) {
      return Response.json({ error: 'Verification code has expired' }, { status: 400 });
    }
    if (school._delete_type !== delete_type) {
      return Response.json({ error: 'Code was not issued for this action' }, { status: 400 });
    }

    // Clear the code
    await base44.asServiceRole.entities.School.update(school.id, {
      _delete_code: null,
      _delete_code_expires: null,
      _delete_type: null,
    });

    const result = await deleteSchoolAndData(base44, school_id, delete_type);

    return Response.json({ success: true, delete_type, users_deleted: result.users_deleted });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}