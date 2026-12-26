import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { getTeacherDescriptor } from '../../shared/faceDescriptors.ts';
import { compareDescriptor, euclideanDistance, isValidDescriptor, validateImageUrl } from '../../shared/faceVerification.ts';
import { isR2Key, keyBelongsTo, headObject, presignObject, deleteObject } from '../../shared/r2Storage.ts';
import { notifySchoolAdmins } from '../../shared/webPush.ts';
import { logWorkspaceIntegration } from '../../shared/base44Usage.ts';
import { isRekognitionConfigured, compareFacesWithRekognition } from '../../shared/awsRekognition.ts';

// Records a teacher's clock-in only after the server has verified the capture itself.
//
// A descriptor is computed in the browser, so a bare vector proves nothing: whoever
// holds one can send it again from anywhere. Three server-side controls stand in
// front of it now, and none of them can be produced by the caller alone:
//   1. IDENTITY — the teacher is resolved from the signed-in account, so a teacher
//      can only ever clock in as themselves. The stored template is read here and
//      never returned to the client.
//   2. FRESHNESS — the request must carry a single-use challenge this server issued
//      moments earlier for this teacher (requestClockInChallenge). It is consumed on
//      first use, so a captured request cannot be replayed.
//   3. THE PHOTO ITSELF — the captured frame is uploaded to the teacher's own private
//      folder, and the server compares that frame with the reference photo the school
//      approved, using a vision model. This is the decisive check: a replayed vector
//      is worthless unless the image submitted alongside it really shows the teacher.
//
// Coordinates remain declared by the device — a browser's GPS reading cannot be
// derived server-side — so the campus fence is a deterrent rather than proof, and the
// address the request came from is kept in the audit trail for admins to review.

const LAGOS_TZ = 'Africa/Lagos';
const DEFAULT_RADIUS_METERS = 200;
const MAX_ACCEPTABLE_ACCURACY_METERS = 100;
const MAX_TOLERANCE_BUFFER_METERS = 25;

const lagosNow = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LAGOS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}:${get('second')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
};

const minutesOf = (hhmm?: string | null) => {
  if (!hhmm) return null;
  const [h, m] = String(hhmm).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
};

const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

const sha256Hex = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

const sha256BytesHex = async (bytes: Uint8Array) => {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

// Consumes the single-use challenge this teacher's device was given. The record is
// marked used and read back, so two requests racing on one nonce cannot both win.
const consumeChallenge = async (base44: any, teacherId: string, nonce: unknown): Promise<any> => {
  if (typeof nonce !== 'string' || nonce.length < 32) return { error: 'invalid_challenge' };

  const records = await base44.asServiceRole.entities.ClockInChallenge.filter({
    teacher_id: teacherId,
    nonce_hash: await sha256Hex(nonce),
  });
  const challenge = records?.[0];
  if (!challenge) return { error: 'invalid_challenge' };
  if (challenge.used_at) return { error: 'challenge_replayed' };
  if (!challenge.expires_at || new Date(challenge.expires_at).getTime() < Date.now()) {
    return { error: 'challenge_expired' };
  }

  const consumedAt = new Date().toISOString();
  const updated = await base44.asServiceRole.entities.ClockInChallenge.update(challenge.id, { used_at: consumedAt });
  // The write is the authority: once used_at is set, this nonce never works again.
  if (updated?.used_at !== consumedAt) return { error: 'challenge_replayed' };

  return { challenge: updated };
};

const CHALLENGE_ERRORS: Record<string, { error: string; code: string }> = {
  invalid_challenge: {
    error: 'This clock-in was not started on your device. Please take the photo again.',
    code: 'invalid_challenge',
  },
  challenge_replayed: {
    error: 'This verification has already been used. Please take the photo again.',
    code: 'challenge_replayed',
  },
  challenge_expired: {
    error: 'Verification took too long. Please take the photo again.',
    code: 'challenge_expired',
  },
};

// Mirrors the client's campus fence resolution: supports "primary", "secondary",
// "both" (cross-campus teachers may clock in at either configured campus), and
// automatic single-campus fallback when a school only operates one level.
const resolveFences = (config: any, level: string | null) => {
  if (!config) return [];
  const list: Array<{ campus: string; latitude: number; longitude: number; radius_meters: number }> = [];
  if ((level === 'primary' || level === 'both') && config.primary_latitude != null && config.primary_longitude != null) {
    list.push({
      campus: 'primary',
      latitude: config.primary_latitude,
      longitude: config.primary_longitude,
      radius_meters: config.primary_radius_meters ?? DEFAULT_RADIUS_METERS,
    });
  }
  if ((level === 'secondary' || level === 'both') && config.secondary_latitude != null && config.secondary_longitude != null) {
    list.push({
      campus: 'secondary',
      latitude: config.secondary_latitude,
      longitude: config.secondary_longitude,
      radius_meters: config.secondary_radius_meters ?? DEFAULT_RADIUS_METERS,
    });
  }
  return list;
};

const resolveSchedule = (config: any, level: string | null) => {
  if (!config) return { clock_in_start: '', clock_in_end: '', late_after: '' };
  if (level === 'primary') {
    return {
      clock_in_start: config.primary_clock_in_start || config.clock_in_start || '',
      clock_in_end: config.primary_clock_in_end || config.clock_in_end || '',
      late_after: config.primary_late_after || config.late_after || '',
    };
  }
  if (level === 'secondary') {
    return {
      clock_in_start: config.secondary_clock_in_start || config.clock_in_start || '',
      clock_in_end: config.secondary_clock_in_end || config.clock_in_end || '',
      late_after: config.secondary_late_after || config.late_after || '',
    };
  }
  if (level === 'both') {
    const pStart = config.primary_clock_in_start || config.clock_in_start || '';
    const sStart = config.secondary_clock_in_start || config.clock_in_start || '';
    const pEnd = config.primary_clock_in_end || config.clock_in_end || '';
    const sEnd = config.secondary_clock_in_end || config.clock_in_end || '';
    const pLate = config.primary_late_after || config.late_after || '';
    const sLate = config.secondary_late_after || config.late_after || '';
    return {
      clock_in_start: !pStart ? sStart : !sStart ? pStart : pStart <= sStart ? pStart : sStart,
      clock_in_end: !pEnd ? sEnd : !sEnd ? pEnd : pEnd >= sEnd ? pEnd : sEnd,
      late_after: !pLate ? sLate : !sLate ? pLate : pLate >= sLate ? pLate : sLate,
    };
  }
  return {
    clock_in_start: config.clock_in_start || '',
    clock_in_end: config.clock_in_end || '',
    late_after: config.late_after || '',
  };
};

const resolveLevel = async (base44: any, teacher: any) => {
  if (teacher.level === 'primary' || teacher.level === 'secondary' || teacher.level === 'both') {
    return teacher.level;
  }
  const [classesRes, schoolsRes] = await Promise.all([
    base44.asServiceRole.entities.Class.filter({ school_id: teacher.school_id }).catch(() => []),
    base44.asServiceRole.entities.School.filter({ id: teacher.school_id }).catch(() => []),
  ]);
  const classes = Array.isArray(classesRes) ? classesRes : classesRes?.items || [];
  const levels = new Set(
    classes
      .filter(
        (c: any) =>
          !c.is_archived &&
          (c.teacher_id === teacher.id || (Array.isArray(c.teacher_ids) && c.teacher_ids.includes(teacher.id)))
      )
      .map((c: any) => c.level)
      .filter((lv: any) => lv === 'primary' || lv === 'secondary')
  );
  if (levels.size > 1) return 'both';
  if (levels.size === 1) return [...levels][0] as string;

  // Single-campus fallback so newly hired unassigned staff in a single-level school are never locked out
  const school = (Array.isArray(schoolsRes) ? schoolsRes : schoolsRes?.items || [])[0];
  if (school?.school_type === 'nursery_primary') return 'primary';
  if (school?.school_type === 'secondary') return 'secondary';
  return null;
};

const VISION_PROMPT = `You are a biometric verification service for a school staff attendance system.
You will be shown two photographs:
  PHOTO A: the frame captured on the staff member's device at the moment of clock-in.
  PHOTO B: the reference photograph the school approved for that staff member.

Decide whether both photographs show the same individual. Judge only from the face:
ignore lighting, background, clothing, hairstyle, image quality and camera angle. Never guess.

Rules:
- If either photo does not contain one clearly visible human face, same_person must be false.
- If the two faces could belong to different people, same_person must be false.
- confidence is your certainty that your answer is correct, from 0 to 1.
- reason is one short sentence.`;

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { teacher_id, challenge, capture_key, embedding, clock_in_lat, clock_in_lng, clock_in_accuracy } =
      await req.json().catch(() => ({}));
    if (!teacher_id) return Response.json({ error: 'Missing teacher' }, { status: 400 });

    const teachers = await base44.asServiceRole.entities.Teacher.filter({ id: teacher_id });
    const teacher = teachers[0];
    if (!teacher) return Response.json({ error: 'Teacher not found' }, { status: 404 });

    // Identity binding: the signed-in account must be this teacher.
    if (teacher.user_id !== user.id && teacher.email !== user.email) {
      return Response.json(
        { error: 'You can only clock in for your own teacher account.', code: 'not_your_account' },
        { status: 403 },
      );
    }

    if (teacher.photo_status !== 'approved' || !teacher.reference_photo_url) {
      return Response.json(
        { error: 'Your face recognition setup is not approved yet.', code: 'photo_not_approved' },
        { status: 403 },
      );
    }

    // The template belongs to this teacher and is read here only.
    const descriptor = await getTeacherDescriptor(base44, teacher.id);
    if (!descriptor || !isValidDescriptor(descriptor.embedding)) {
      return Response.json(
        {
          error: 'No face template is on file for your account yet. Please set up face recognition again.',
          code: 'no_template',
        },
        { status: 409 },
      );
    }
    if (descriptor.model && descriptor.model !== 'facenet-v1') {
      return Response.json(
        { error: 'Your face template needs to be set up again.', code: 'template_mismatch' },
        { status: 409 },
      );
    }

    if (!isValidDescriptor(embedding)) {
      return Response.json(
        { error: 'We could not read a face in that photo. Please try again in good lighting.', code: 'bad_capture' },
        { status: 400 },
      );
    }

    // The capture must be a photo this teacher's own folder holds — a key outside it
    // could point at somebody else's picture.
    if (!isR2Key(capture_key) || !keyBelongsTo(capture_key, teacher.school_id, teacher.id)) {
      return Response.json(
        { error: 'Your captured photo was not received. Please take the photo again.', code: 'bad_capture' },
        { status: 400 },
      );
    }

    const now = lagosNow();

    const configs = await base44.asServiceRole.entities.AttendanceConfig.filter({ school_id: teacher.school_id });
    const config = configs?.[0];
    if (!config) {
      return Response.json({ error: 'Attendance is not set up by your school yet.', code: 'no_config' }, { status: 409 });
    }

    const level = await resolveLevel(base44, teacher);
    const schedule = resolveSchedule(config, level);
    const start = minutesOf(schedule.clock_in_start);
    const end = minutesOf(schedule.clock_in_end);
    if ((start !== null && now.minutes < start) || (end !== null && now.minutes > end)) {
      return Response.json({ error: 'The clock-in window has closed.', code: 'window_closed' }, { status: 403 });
    }

    const [existingAttendance, pendingApprovals] = await Promise.all([
      base44.asServiceRole.entities.TeacherAttendance.filter({ teacher_id: teacher.id, date: now.date }),
      base44.asServiceRole.entities.ClockInApproval.filter({ teacher_id: teacher.id, date: now.date, status: 'pending' }),
    ]);
    if (existingAttendance?.[0]) {
      return Response.json({ error: 'You have already clocked in today.', code: 'already_clocked_in' }, { status: 409 });
    }
    if (pendingApprovals?.[0]) {
      return Response.json(
        { error: 'Your clock-in is already waiting for admin approval.', code: 'pending_approval' },
        { status: 409 },
      );
    }

    // Location is checked here too, against the campus fence(s) for this teacher.
    const fences = resolveFences(config, level);
    if (fences.length === 0) {
      return Response.json(
        { error: 'Your school has not set up its location for attendance yet. Contact your admin.', code: 'no_fence' },
        { status: 409 },
      );
    }
    const lat = Number(clock_in_lat);
    const lng = Number(clock_in_lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return Response.json({ error: 'Your location is needed to clock in.', code: 'no_location' }, { status: 400 });
    }
    const rawAcc = clock_in_accuracy != null ? Number(clock_in_accuracy) : NaN;
    if (Number.isFinite(rawAcc) && rawAcc > MAX_ACCEPTABLE_ACCURACY_METERS) {
      return Response.json(
        {
          error: 'GPS signal is too weak to verify your location. Move to an open area and try again.',
          code: 'weak_gps',
        },
        { status: 400 },
      );
    }
    const accuracyBuffer =
      Number.isFinite(rawAcc) && rawAcc > 0 ? Math.min(rawAcc, MAX_TOLERANCE_BUFFER_METERS) : 0;
    const matchedFence = fences.find(
      (f) => haversineMeters(f.latitude, f.longitude, lat, lng) <= f.radius_meters + accuracyBuffer
    );
    if (!matchedFence) {
      return Response.json(
        { error: 'You must be within school premises to clock in.', code: 'outside_fence' },
        { status: 403 },
      );
    }
    const matchedDistance = haversineMeters(matchedFence.latitude, matchedFence.longitude, lat, lng);

    // Freshness: the single-use challenge is spent here, immediately before the
    // verification it authorises, so it cannot be reused by a later request.
    const consumed = await consumeChallenge(base44, teacher.id, challenge);
    if (consumed.error) {
      const failure = CHALLENGE_ERRORS[consumed.error];
      return Response.json(failure, { status: 409 });
    }

    // The captured frame must actually exist in storage before it is judged.
    const head = await headObject(capture_key).catch(() => null);
    if (!head?.exists || head.size === 0) {
      return Response.json(
        { error: 'Your captured photo did not upload. Please take the photo again.', code: 'bad_capture' },
        { status: 400 },
      );
    }

    // …and it must be a photo that has not been used before. A selfie kept on a phone
    // cannot be sent again on another day, so every accepted clock-in needs a new frame.
    const captureUrl = await presignObject(capture_key, 'GET', 300);
    let captureBytes: Uint8Array;
    let captureHash = '';
    try {
      const captureRes = await fetch(captureUrl, { signal: AbortSignal.timeout(8000) });
      if (!captureRes.ok) throw new Error(`capture read failed (${captureRes.status})`);
      captureBytes = new Uint8Array(await captureRes.arrayBuffer());
      captureHash = await sha256BytesHex(captureBytes);
    } catch {
      return Response.json(
        { error: 'Your captured photo could not be read. Please take the photo again.', code: 'bad_capture' },
        { status: 400 },
      );
    }
    const reused = await base44.asServiceRole.entities.ClockInChallenge.filter({
      teacher_id: teacher.id,
      capture_hash: captureHash,
    });
    if (reused?.length) {
      await deleteObject(capture_key);
      return Response.json(
        {
          error: 'This photo has already been used to clock in. Please take a new photo now.',
          code: 'capture_replayed',
        },
        { status: 403 },
      );
    }

    // Does this live capture match this teacher's own face template?
    const result = compareDescriptor(descriptor.embedding, embedding);
    if (!result.matched) {
      await deleteObject(capture_key);
      return Response.json(
        {
          error: 'This face does not match the account you are signed in as. Clock-in denied.',
          code: 'face_mismatch',
        },
        { status: 403 },
      );
    }

    // …and it must not be a better match for a colleague. A face that sits closer
    // to another teacher's template is that teacher's face, so it is refused even
    // when it is also close to this one.
    const schoolDescriptors = await base44.asServiceRole.entities.TeacherFaceDescriptor.filter({
      school_id: teacher.school_id,
    });
    for (const other of schoolDescriptors || []) {
      if (other.teacher_id === teacher.id) continue;
      if (!isValidDescriptor(other.embedding)) continue;
      if (other.model && other.model !== 'facenet-v1') continue;
      const otherDistance = euclideanDistance(other.embedding, embedding);
      if (otherDistance < result.distance) {
        await deleteObject(capture_key);
        return Response.json(
          {
            error: 'This face matches a different teacher on this account list. Clock-in denied — ask your admin to check your face setup.',
            code: 'other_teacher_face',
          },
          { status: 403 },
        );
      }
    }

    // The decisive check, made on the server from the photo itself: is the person in
    // the frame captured now the person in the photo the school approved?
    let referenceUrl: string;
    try {
      if (isR2Key(teacher.reference_photo_url)) {
        referenceUrl = await presignObject(teacher.reference_photo_url, 'GET', 300);
      } else {
        validateImageUrl(teacher.reference_photo_url);
        referenceUrl = teacher.reference_photo_url;
      }
    } catch {
      await deleteObject(capture_key);
      return Response.json(
        {
          error: 'Your approved photo could not be read. Ask your admin to check your face setup.',
          code: 'template_unreadable',
        },
        { status: 409 },
      );
    }

    let samePerson = false;
    let confidence = 0;
    let matchReason = '';
    let verificationProvider = 'base44_vision';
    let rekognitionSimilarity: number | null = null;
    let verifiedByServer = false;

    // Primary check: AWS Rekognition CompareFaces (0 Base44 LLM credits).
    // Automatically falls back to Base44 Vision if unconfigured or AWS is unreachable.
    if (isRekognitionConfigured()) {
      try {
        const refRes = await fetch(referenceUrl, { signal: AbortSignal.timeout(8000) });
        if (!refRes.ok) throw new Error(`reference read failed (${refRes.status})`);
        const referenceBytes = new Uint8Array(await refRes.arrayBuffer());
        const rekRes = await compareFacesWithRekognition(referenceBytes, captureBytes);
        if (rekRes.ok) {
          samePerson = rekRes.samePerson === true;
          confidence = Number(rekRes.confidence ?? 0);
          matchReason = rekRes.reason || '';
          rekognitionSimilarity = typeof rekRes.similarity === 'number' ? rekRes.similarity : null;
          verificationProvider = 'aws_rekognition';
          verifiedByServer = true;
        } else {
          console.warn(`AWS Rekognition fallback triggered: ${rekRes.error}`);
        }
      } catch (e: any) {
        console.warn(`AWS Rekognition attempt failed, falling back to vision model: ${e?.message}`);
      }
    }

    if (!verifiedByServer) {
      let verdict: any;
      try {
        verdict = await base44.asServiceRole.integrations.Core.InvokeLLM({
          prompt: VISION_PROMPT,
          file_urls: [captureUrl, referenceUrl],
          response_json_schema: {
            type: 'object',
            properties: {
              same_person: { type: 'boolean' },
              confidence: { type: 'number' },
              reason: { type: 'string' },
            },
            required: ['same_person', 'confidence', 'reason'],
          },
        });
        await logWorkspaceIntegration(base44.asServiceRole, {
          schoolId: teacher.school_id,
          integrationType: 'invoke_llm',
          feature: 'face_clockin_verify',
          model: 'base44-invoke-llm-vision',
          creditsUsed: 1,
          actorEmail: user?.email,
        });
      } catch {
        // No unverified vector is ever accepted in place of this check: the capture is
        // kept, so it can be handed to an administrator for review exactly as a
        // face-verification timeout is.
        return Response.json(
          {
            error: 'Face verification could not be completed right now. Your capture can be sent to an admin for approval.',
            code: 'verification_unavailable',
          },
          { status: 503 },
        );
      }

      // Some models hand the object back as a JSON string; read either shape.
      let answer = verdict;
      if (typeof answer === 'string') {
        try {
          answer = JSON.parse(answer);
        } catch {
          answer = null;
        }
      }
      samePerson = answer?.same_person === true;
      confidence = Number(answer?.confidence ?? 0);
      matchReason = answer?.reason || '';
      verificationProvider = 'base44_vision';
    }

    if (!samePerson) {
      await deleteObject(capture_key);
      return Response.json(
        {
          error: 'The photo taken now does not match the photo on file for your account. Clock-in denied.',
          code: 'capture_mismatch',
        },
        { status: 403 },
      );
    }

    // Remember which image this challenge was spent on, so it can never be reused.
    if (consumed.challenge?.id) {
      await base44.asServiceRole.entities.ClockInChallenge
        .update(consumed.challenge.id, { capture_hash: captureHash })
        .catch((e: any) => console.warn(`Challenge capture hash not stored: ${e.message}`));
    }

    const lateAfter = minutesOf(schedule.late_after);
    const attendanceStatus = lateAfter !== null && now.minutes > lateAfter ? 'late' : 'on_time';

    const record = await base44.asServiceRole.entities.TeacherAttendance.create({
      teacher_id: teacher.id,
      teacher_name: teacher.full_name,
      school_id: teacher.school_id,
      date: now.date,
      clock_in_time: now.time,
      clock_in_lat: lat,
      clock_in_lng: lng,
      status: attendanceStatus,
      verification_method: 'face_verified',
    });

    const forwarded = req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || '';
    await base44.asServiceRole.entities.AuditLog.create({
      school_id: teacher.school_id,
      actor_id: user.id,
      actor_name: user.full_name || user.email,
      actor_email: user.email,
      action: 'TEACHER_CLOCK_IN_FACE',
      target_type: 'TeacherAttendance',
      target_id: record.id,
      target_name: teacher.full_name,
      details: JSON.stringify({
        date: now.date,
        time: now.time,
        challenge_id: consumed.challenge?.id,
        capture_key,
        descriptor_distance: result.distance,
        verification_provider: verificationProvider,
        ...(rekognitionSimilarity !== null ? { rekognition_similarity: rekognitionSimilarity } : {}),
        photo_match_confidence: confidence,
        photo_match_reason: matchReason,
        declared_location: { lat, lng, distance_meters: Math.round(matchedDistance) },
        request_ip: forwarded.split(',')[0].trim(),
      }),
    }).catch((e: any) => console.warn(`Clock-in audit log failed: ${e.message}`));

    // Notify all school admins immediately (in-app + high-urgency Web Push)
    const statusLabel = attendanceStatus === 'late' ? 'late' : 'on time';
    await notifySchoolAdmins(base44.asServiceRole, {
      schoolId: teacher.school_id,
      type: 'attendance',
      title: `${teacher.full_name} clocked in (${statusLabel})`,
      message: `${teacher.full_name} clocked in at ${now.time.slice(0, 5)} on ${now.date}.`,
      link: '/admin/teacher-attendance',
      refId: record.id,
      tag: `clock-in-${teacher.id}-${now.date}`,
    }).catch((e: any) => console.warn(`Clock-in admin alert failed: ${e.message}`));

    const matchPercent =
      rekognitionSimilarity !== null
        ? Math.round(rekognitionSimilarity * 10) / 10
        : confidence > 0
          ? Math.round((confidence <= 1 ? confidence * 100 : confidence) * 10) / 10
          : null;

    return Response.json({
      status: 'clocked_in',
      record_id: record.id,
      attendance_status: attendanceStatus,
      clock_in_time: now.time,
      match_percent: matchPercent,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}