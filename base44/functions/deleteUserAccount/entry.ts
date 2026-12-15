import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { deleteSchoolAndData } from '../../shared/schoolDeletion.ts';
import { isSchoolOwner } from '../../shared/schoolAdminAccess.ts';

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Verify the deletion code
    const { code } = await req.json().catch(() => ({}));
    if (!code) return Response.json({ error: 'Verification code is required' }, { status: 400 });

    const users = await base44.asServiceRole.entities.User.filter({ id: user.id });
    const fullUser = users[0];

    // Limit guesses so the 6-digit code cannot be brute-forced inside its 10-minute window.
    const MAX_ATTEMPTS = 5;
    const attempts = Number(fullUser?._delete_code_attempts) || 0;
    if (attempts >= MAX_ATTEMPTS) {
      return Response.json(
        { error: 'Too many incorrect attempts. Please request a new verification code.' },
        { status: 429 }
      );
    }

    if (!fullUser?._delete_code || fullUser._delete_code !== String(code)) {
      const nextAttempts = attempts + 1;
      const lockedOut = nextAttempts >= MAX_ATTEMPTS;
      await base44.asServiceRole.entities.User.update(user.id, {
        _delete_code_attempts: nextAttempts,
        ...(lockedOut ? { _delete_code: null, _delete_code_expires: null } : {}),
      });
      return Response.json(
        {
          error: lockedOut
            ? 'Too many incorrect attempts. Please request a new verification code.'
            : 'Invalid verification code',
        },
        { status: lockedOut ? 429 : 400 }
      );
    }
    if (!fullUser._delete_code_expires || new Date() > new Date(fullUser._delete_code_expires)) {
      return Response.json({ error: 'Verification code has expired. Please request a new code.' }, { status: 400 });
    }

    // Clear the code
    await base44.asServiceRole.entities.User.update(user.id, {
      _delete_code: null,
      _delete_code_expires: null,
      _delete_code_attempts: 0,
    });

    const appRole = user?.app_role || user?.data?.app_role;
    const schoolId = user?.school_id || user?.data?.school_id;
    const teacherId = user?.teacher_id || user?.data?.teacher_id;
    const userId = user.id;

    // Admin: only the school owner may delete the whole school and all associated
    // data/accounts. An invited sub-admin may only remove their own account access.
    if (appRole === 'admin' && schoolId) {
      const owner = await isSchoolOwner(base44, user, schoolId);
      if (owner) {
        await deleteSchoolAndData(base44, schoolId, 'account');
        return Response.json({ success: true, deleted: 'school_account' });
      }

      try {
        await base44.asServiceRole.entities.SchoolAdmin.deleteMany({
          school_id: schoolId,
          user_id: userId,
        });
      } catch (_) {}

      try {
        await base44.asServiceRole.entities.User.delete(userId);
      } catch (_) {}

      return Response.json({ success: true, deleted: 'admin_account' });
    }

    // Teacher: delete teacher record, remove class assignments, delete user account
    if (appRole === 'teacher') {
      if (teacherId) {
        try {
          // Remove teacher from any classes they're assigned to
          const classes = await base44.asServiceRole.entities.Class.filter({ teacher_id: teacherId });
          for (const cls of classes) {
            await base44.asServiceRole.entities.Class.update(cls.id, { teacher_id: null });
          }
        } catch (_) {}

        try {
          // Page through every class so teachers on later pages are still cleaned up
          const allClasses: any[] = [];
          let classCursor: string | null = null;
          do {
            const classPage = await base44.asServiceRole.entities.Class.filter({}, {
              sort: 'created_date',
              limit: 100,
              cursor: classCursor,
            });
            allClasses.push(...(classPage?.items || []));
            classCursor = classPage?.has_more ? classPage.next_cursor || null : null;
          } while (classCursor);

          for (const cls of allClasses) {
            if (Array.isArray(cls.teacher_ids) && cls.teacher_ids.includes(teacherId)) {
              const updatedIds = cls.teacher_ids.filter((id) => id !== teacherId);
              await base44.asServiceRole.entities.Class.update(cls.id, { teacher_ids: updatedIds });
            }
          }
        } catch (_) {}

        try {
          await base44.asServiceRole.entities.Teacher.delete(teacherId);
        } catch (_) {}
      }

      try {
        await base44.asServiceRole.entities.User.delete(userId);
      } catch (_) {}

      return Response.json({ success: true, deleted: 'teacher_account' });
    }

    // Parent: delete parent links, delete user account
    if (appRole === 'parent') {
      try {
        const links = await base44.asServiceRole.entities.ParentStudentLink.filter({ parent_email: user.email });
        for (const link of links) {
          await base44.asServiceRole.entities.ParentStudentLink.delete(link.id);
        }
      } catch (_) {}

      try {
        await base44.asServiceRole.entities.User.delete(userId);
      } catch (_) {}

      return Response.json({ success: true, deleted: 'parent_account' });
    }

    // Fallback: just delete the user account
    try {
      await base44.asServiceRole.entities.User.delete(userId);
    } catch (_) {}

    return Response.json({ success: true, deleted: 'user_account' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}