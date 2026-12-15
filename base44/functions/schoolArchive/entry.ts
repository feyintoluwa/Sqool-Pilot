import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const toArray = (res: any) => (Array.isArray(res) ? res : res?.items || []);

async function verifySchoolAdmin(svc: any, user: any, requestedSchoolId?: string) {
  if (!user) return { ok: false, status: 401, error: 'Unauthorized' };
  if (user.app_role && user.app_role !== 'admin') {
    return { ok: false, status: 403, error: 'School Archive is restricted to School Administrators.' };
  }

  const schoolId = String(requestedSchoolId || user.school_id || '').trim();
  if (!schoolId) return { ok: false, status: 400, error: 'school_id is required' };

  const schools = toArray(await svc.entities.School.filter({ id: schoolId }).catch(() => []));
  const school = schools[0] || null;
  if (!school) return { ok: false, status: 404, error: 'School not found' };

  const isOwner = Boolean(school.created_by_id && school.created_by_id === user.id);
  if (isOwner) return { ok: true, school, isOwner: true };

  const grants = toArray(
    await svc.entities.SchoolAdmin.filter({ school_id: school.id, status: 'active' }).catch(() => [])
  );
  const matchedGrant = grants.find(
    (g: any) =>
      (g.user_id === user.id ||
        String(g.email || '').toLowerCase() === String(user.email || '').toLowerCase()) &&
      (!school.created_by_id || g.created_by_id === school.created_by_id)
  );
  if (matchedGrant) return { ok: true, school, isOwner: false, grant: matchedGrant };

  return { ok: false, status: 403, error: 'Only School Administrators can access School Archive.' };
}

function getEntityForType(svc: any, recordType: string) {
  switch (recordType) {
    case 'student':
      return svc.entities.Student;
    case 'teacher':
      return svc.entities.Teacher;
    case 'document':
      return svc.entities.OnboardingChecklistItem;
    case 'notice':
      return svc.entities.Notice;
    case 'academic_year':
      return svc.entities.AcademicYear;
    default:
      return null;
  }
}

async function computeRestoreConflicts(svc: any, schoolId: string, recordType: string, record: any) {
  const conflicts: { code: string; severity: 'error' | 'warning'; message: string }[] = [];

  if (recordType === 'student') {
    const [allStudents, allClasses] = await Promise.all([
      svc.entities.Student.filter({ school_id: schoolId }).then(toArray).catch(() => []),
      svc.entities.Class.filter({ school_id: schoolId }).then(toArray).catch(() => []),
    ]);
    const activeStudents = allStudents.filter((s: any) => s.id !== record.id && !s.is_archived);
    const adm = String(record.admission_number || '').trim().toLowerCase();
    if (adm) {
      const dupAdm = activeStudents.find(
        (s: any) => String(s.admission_number || '').trim().toLowerCase() === adm
      );
      if (dupAdm) {
        conflicts.push({
          code: 'duplicate_admission_number',
          severity: 'error',
          message: `An active student (${dupAdm.full_name}) already uses admission number ${record.admission_number}.`,
        });
      }
    }
    const nameKey = String(record.full_name || '').trim().toLowerCase();
    const dob = String(record.date_of_birth || '').trim();
    if (nameKey) {
      const dupName = activeStudents.find(
        (s: any) =>
          String(s.full_name || '').trim().toLowerCase() === nameKey &&
          (!dob || !s.date_of_birth || String(s.date_of_birth).trim() === dob)
      );
      if (dupName) {
        conflicts.push({
          code: 'duplicate_student_identity',
          severity: 'warning',
          message: `An active student with the same name (${dupName.full_name}) already exists in the directory.`,
        });
      }
    }
    if (record.class_id) {
      const classExists = allClasses.some((c: any) => c.id === record.class_id);
      if (!classExists) {
        conflicts.push({
          code: 'missing_class',
          severity: 'warning',
          message: 'The student’s previous class no longer exists. Choose a current class before restoring.',
        });
      }
    }
    return { conflicts, classes: allClasses };
  }

  if (recordType === 'teacher') {
    const allTeachers = toArray(await svc.entities.Teacher.filter({ school_id: schoolId }).catch(() => []));
    const activeTeachers = allTeachers.filter((t: any) => t.id !== record.id && !t.is_archived);
    const email = String(record.email || '').trim().toLowerCase();
    if (email) {
      const dupEmail = activeTeachers.find(
        (t: any) => String(t.email || '').trim().toLowerCase() === email
      );
      if (dupEmail) {
        conflicts.push({
          code: 'duplicate_staff_email',
          severity: 'error',
          message: `An active staff member (${dupEmail.full_name}) already uses email ${record.email}.`,
        });
      }
    }
    const staffId = String(record.staff_id || '').trim().toLowerCase();
    if (staffId) {
      const dupId = activeTeachers.find(
        (t: any) => String(t.staff_id || '').trim().toLowerCase() === staffId
      );
      if (dupId) {
        conflicts.push({
          code: 'duplicate_staff_id',
          severity: 'error',
          message: `An active staff member (${dupId.full_name}) already uses Staff ID ${record.staff_id}.`,
        });
      }
    }
    return { conflicts };
  }

  if (recordType === 'document') {
    if (record.staff_id) {
      const staffRows = toArray(
        await svc.entities.Teacher.filter({ id: record.staff_id, school_id: schoolId }).catch(() => [])
      );
      const staff = staffRows[0];
      if (!staff) {
        conflicts.push({
          code: 'missing_staff',
          severity: 'warning',
          message: 'The staff member linked to this document no longer exists in the directory.',
        });
      } else if (staff.is_archived) {
        conflicts.push({
          code: 'archived_staff',
          severity: 'warning',
          message: `${staff.full_name} is currently archived. Restoring this document will not automatically restore the staff record.`,
        });
      }
    }
    return { conflicts };
  }

  if (recordType === 'academic_year') {
    const years = toArray(await svc.entities.AcademicYear.filter({ school_id: schoolId }).catch(() => []));
    const dupYear = years.find(
      (y: any) =>
        y.id !== record.id &&
        !y.is_archived &&
        String(y.name || '').trim().toLowerCase() === String(record.name || '').trim().toLowerCase()
    );
    if (dupYear) {
      conflicts.push({
        code: 'duplicate_academic_year',
        severity: 'error',
        message: `An active academic year named "${record.name}" already exists.`,
      });
    }
    return { conflicts };
  }

  return { conflicts };
}

function csvEscape(val: any): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e: any) => (e?.status === 401 ? null : Promise.reject(e)));
    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));

    const auth = await verifySchoolAdmin(svc, user, body.school_id);
    if (!auth.ok) {
      return Response.json({ error: auth.error }, { status: auth.status });
    }

    const school = auth.school;
    const schoolId = school.id;
    const action = String(body.action || 'list').trim();
    const actorLabel = user.full_name ? `${user.full_name} (${user.email})` : user.email;

    if (action === 'list') {
      const [students, teachers, docs, notices, years, classes, grades, fees] = await Promise.all([
        svc.entities.Student.filter({ school_id: schoolId }).then(toArray).catch(() => []),
        svc.entities.Teacher.filter({ school_id: schoolId }).then(toArray).catch(() => []),
        svc.entities.OnboardingChecklistItem.filter({ school_id: schoolId }).then(toArray).catch(() => []),
        svc.entities.Notice.filter({ school_id: schoolId }).then(toArray).catch(() => []),
        svc.entities.AcademicYear.filter({ school_id: schoolId }).then(toArray).catch(() => []),
        svc.entities.Class.filter({ school_id: schoolId }).then(toArray).catch(() => []),
        svc.entities.GradeEntry.filter({ school_id: schoolId }).then(toArray).catch(() => []),
        svc.entities.FeeRecord.filter({ school_id: schoolId }).then(toArray).catch(() => []),
      ]);

      const classMap = new Map(classes.map((c: any) => [c.id, c.name || '']));
      const teacherMap = new Map(teachers.map((t: any) => [t.id, t]));

      const gradesByStudent = new Map<string, number>();
      const gradesByYear = new Map<string, number>();
      for (const g of grades) {
        if (g.student_id) gradesByStudent.set(g.student_id, (gradesByStudent.get(g.student_id) || 0) + 1);
        if (g.academic_year_id) gradesByYear.set(g.academic_year_id, (gradesByYear.get(g.academic_year_id) || 0) + 1);
      }

      const feesByStudent = new Map<string, number>();
      for (const f of fees) {
        if (f.student_id) feesByStudent.set(f.student_id, (feesByStudent.get(f.student_id) || 0) + 1);
      }

      const archivedStudents = students
        .filter((s: any) => s.is_archived === true)
        .map((s: any) => ({
          id: s.id,
          record_type: 'student',
          title: s.full_name || 'Student',
          subtitle: [s.admission_number, classMap.get(s.class_id), s.department].filter(Boolean).join(' · '),
          class_id: s.class_id || '',
          class_name: classMap.get(s.class_id) || '',
          previous_status: s.archived_previous_status || s.status || 'active',
          archived_at: s.archived_at || s.updated_date || s.created_date || '',
          archived_by: s.archived_by || 'School Admin',
          archived_reason: s.archived_reason || '',
          academic_year: s.archived_academic_year || '',
          related_summary: `${gradesByStudent.get(s.id) || 0} grades · ${feesByStudent.get(s.id) || 0} fee records preserved`,
          raw: {
            full_name: s.full_name,
            admission_number: s.admission_number,
            parent_name: s.parent_name,
            parent_email: s.parent_email,
            parent_phone: s.parent_phone,
          },
        }));

      const archivedStaff = teachers
        .filter((t: any) => t.is_archived === true)
        .map((t: any) => ({
          id: t.id,
          record_type: 'teacher',
          title: t.full_name || 'Staff Member',
          subtitle: [t.staff_id, t.subject || t.department, t.email].filter(Boolean).join(' · '),
          previous_status: t.archived_previous_status || t.status || 'active',
          archived_at: t.archived_at || t.updated_date || t.created_date || '',
          archived_by: t.archived_by || 'School Admin',
          archived_reason: t.archived_reason || '',
          academic_year: t.archived_academic_year || '',
          related_summary: [t.qualification, t.employment_type].filter(Boolean).join(' · ') || 'Staff record preserved',
          raw: {
            full_name: t.full_name,
            email: t.email,
            phone: t.phone,
            staff_id: t.staff_id,
          },
        }));

      const archivedDocs = [
        ...docs
          .filter((d: any) => d.is_archived === true)
          .map((d: any) => {
            const staff = teacherMap.get(d.staff_id);
            return {
              id: d.id,
              record_type: 'document',
              title: d.item_name || d.file_name || 'Staff Document',
              subtitle: [staff?.full_name, d.file_name].filter(Boolean).join(' · '),
              file_url: d.file_url || '',
              previous_status: d.archived_previous_status || d.status || 'approved',
              archived_at: d.archived_at || d.updated_date || d.created_date || '',
              archived_by: d.archived_by || 'School Admin',
              archived_reason: d.archived_reason || '',
              academic_year: d.archived_academic_year || '',
              related_summary: d.file_url ? 'Attached document preserved' : 'Checklist record preserved',
            };
          }),
        ...notices
          .filter((n: any) => n.is_archived === true)
          .map((n: any) => ({
            id: n.id,
            record_type: 'notice',
            title: n.title || 'School Notice',
            subtitle: `Notice · Audience: ${n.target_audience || 'all'}`,
            previous_status: 'active',
            archived_at: n.archived_at || n.updated_date || n.created_date || '',
            archived_by: n.archived_by || 'School Admin',
            archived_reason: n.archived_reason || '',
            academic_year: n.archived_academic_year || '',
            related_summary: (n.content || '').slice(0, 90),
          })),
      ];

      const archivedYears = years
        .filter((y: any) => y.is_archived === true || !y.is_current)
        .map((y: any) => ({
          id: y.id,
          record_type: 'academic_year',
          title: y.name || 'Academic Year',
          subtitle: y.is_archived ? 'Archived school year' : 'Past school year (historical)',
          is_explicitly_archived: y.is_archived === true,
          archived_at: y.archived_at || y.updated_date || y.created_date || '',
          archived_by: y.archived_by || (y.is_archived ? 'School Admin' : 'Historical session'),
          archived_reason: y.archived_reason || '',
          academic_year: y.name || '',
          related_summary: `${gradesByYear.get(y.id) || 0} grade records · ${(y.terms || []).length} term(s)`,
        }));

      const allRecords = [
        ...archivedStudents,
        ...archivedStaff,
        ...archivedDocs,
        ...archivedYears,
      ].sort((a, b) => String(b.archived_at || '').localeCompare(String(a.archived_at || '')));

      return Response.json({
        records: allRecords,
        counts: {
          all: allRecords.length,
          student: archivedStudents.length,
          teacher: archivedStaff.length,
          document: archivedDocs.length,
          academic_year: archivedYears.length,
        },
        academic_years: years.map((y: any) => ({ id: y.id, name: y.name, is_current: !!y.is_current, is_archived: !!y.is_archived })),
        classes: classes.map((c: any) => ({ id: c.id, name: c.name })),
      });
    }

    if (action === 'archive') {
      const recordType = String(body.record_type || '').trim();
      const recordIds: string[] = Array.isArray(body.record_ids)
        ? body.record_ids.map((id: any) => String(id).trim()).filter(Boolean)
        : body.record_id
        ? [String(body.record_id).trim()]
        : [];
      const reason = String(body.reason || '').trim().slice(0, 500);

      if (!recordType || recordIds.length === 0) {
        return Response.json({ error: 'record_type and record_ids are required' }, { status: 400 });
      }

      const entity = getEntityForType(svc, recordType);
      if (!entity) {
        return Response.json({ error: `Unsupported record_type: ${recordType}` }, { status: 400 });
      }

      // Determine current academic year label if not supplied
      let academicYearLabel = String(body.academic_year || '').trim();
      if (!academicYearLabel) {
        const years = toArray(await svc.entities.AcademicYear.filter({ school_id: schoolId }).catch(() => []));
        const current = years.find((y: any) => y.is_current) || years[0];
        academicYearLabel = current?.name || `${new Date().getFullYear()}`;
      }

      const now = new Date().toISOString();
      let archivedCount = 0;
      const skipped: { id: string; reason: string }[] = [];

      for (const id of recordIds) {
        const rows = toArray(await entity.filter({ id, school_id: schoolId }).catch(() => []));
        const rec = rows[0];
        if (!rec) {
          skipped.push({ id, reason: 'Record not found in this school' });
          continue;
        }
        if (recordType === 'academic_year' && rec.is_current) {
          skipped.push({ id, reason: 'Cannot archive the currently active academic year' });
          continue;
        }
        if (rec.is_archived) {
          skipped.push({ id, reason: 'Already archived' });
          continue;
        }

        const patch: Record<string, any> = {
          is_archived: true,
          archived_at: now,
          archived_by: actorLabel,
          archived_reason: reason,
        };
        if (recordType !== 'academic_year') {
          patch.archived_academic_year = academicYearLabel;
        }
        if (rec.status && recordType !== 'academic_year' && recordType !== 'notice') {
          patch.archived_previous_status = rec.status;
        }

        await entity.update(rec.id, patch);
        archivedCount += 1;
      }

      if (archivedCount > 0) {
        await svc.entities.AuditLog.create({
          school_id: schoolId,
          actor_email: user.email || '',
          action: `archive_${recordType}`,
          entity_type: recordType,
          details: `Archived ${archivedCount} ${recordType} record(s)${reason ? ` — Reason: ${reason}` : ''}`,
        }).catch(() => {});
      }

      return Response.json({ success: true, archived_count: archivedCount, skipped });
    }

    if (action === 'check_restore') {
      const recordType = String(body.record_type || '').trim();
      const recordId = String(body.record_id || '').trim();
      const entity = getEntityForType(svc, recordType);
      if (!entity || !recordId) {
        return Response.json({ error: 'record_type and record_id are required' }, { status: 400 });
      }

      const rows = toArray(await entity.filter({ id: recordId, school_id: schoolId }).catch(() => []));
      const record = rows[0];
      if (!record) return Response.json({ error: 'Archived record not found' }, { status: 404 });

      const result = await computeRestoreConflicts(svc, schoolId, recordType, record);
      const hasBlockingError = result.conflicts.some((c) => c.severity === 'error');
      return Response.json({
        ok: !hasBlockingError,
        conflicts: result.conflicts,
        classes: result.classes || [],
        record: {
          id: record.id,
          name: record.full_name || record.item_name || record.title || record.name || 'Record',
          class_id: record.class_id || '',
        },
      });
    }

    if (action === 'restore') {
      const recordType = String(body.record_type || '').trim();
      const recordId = String(body.record_id || '').trim();
      const targetClassId = String(body.target_class_id || '').trim();
      const entity = getEntityForType(svc, recordType);
      if (!entity || !recordId) {
        return Response.json({ error: 'record_type and record_id are required' }, { status: 400 });
      }

      const rows = toArray(await entity.filter({ id: recordId, school_id: schoolId }).catch(() => []));
      const record = rows[0];
      if (!record) return Response.json({ error: 'Archived record not found' }, { status: 404 });

      const { conflicts } = await computeRestoreConflicts(svc, schoolId, recordType, record);
      const blocking = conflicts.filter((c) => c.severity === 'error');
      if (blocking.length > 0) {
        return Response.json(
          { error: blocking[0].message, conflicts },
          { status: 409 }
        );
      }

      const patch: Record<string, any> = {
        is_archived: false,
        archived_at: '',
        archived_by: '',
        archived_reason: '',
      };
      if (record.archived_previous_status && recordType !== 'academic_year' && recordType !== 'notice') {
        patch.status = record.archived_previous_status;
      }
      if (recordType === 'student' && targetClassId) {
        patch.class_id = targetClassId;
      }

      await entity.update(record.id, patch);

      await svc.entities.AuditLog.create({
        school_id: schoolId,
        actor_email: user.email || '',
        action: `restore_${recordType}`,
        entity_type: recordType,
        entity_id: record.id,
        details: `Restored ${recordType} record (${record.full_name || record.item_name || record.title || record.name || record.id}) from School Archive`,
      }).catch(() => {});

      return Response.json({ success: true, restored_id: record.id });
    }

    if (action === 'export') {
      const rows = Array.isArray(body.records) ? body.records : [];
      const header = ['Record Type', 'Title', 'Details', 'School Year', 'Archived Date', 'Archived By', 'Reason'];
      const lines = [
        header.map(csvEscape).join(','),
        ...rows.map((r: any) =>
          [
            r.record_type,
            r.title,
            r.subtitle,
            r.academic_year,
            r.archived_at,
            r.archived_by,
            r.archived_reason,
          ]
            .map(csvEscape)
            .join(',')
        ),
      ];
      return Response.json({
        success: true,
        filename: `school-archive-${new Date().toISOString().slice(0, 10)}.csv`,
        csv: lines.join('\n'),
      });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'School Archive request failed.' }, { status: 500 });
  }
}
