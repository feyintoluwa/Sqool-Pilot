import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isPlatformAdmin } from '../../shared/platform.ts';

// Saves each registered school into the connected Google Contacts account as a
// contact named after the school, carrying its phone number and admin email.
//
// The Google resource name returned for each contact is kept on the school
// record, so a later sync updates that same contact instead of creating a
// second one for the same school.

const PEOPLE = 'https://people.googleapis.com/v1';
const PERSON_FIELDS = 'names,emailAddresses,phoneNumbers,organizations';
const MAX_SCHOOLS = 2000;
const BATCH_SIZE = 3;

const asList = (result) =>
  Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];

const signatureOf = (school) =>
  [school?.name || '', school?.admin_phone || '', school?.admin_email || ''].join('|');

function contactPayload(school) {
  const payload = {
    names: [{ unstructuredName: school.name }],
    organizations: [{ name: school.name, type: 'work' }],
  };
  if (school.admin_email) payload.emailAddresses = [{ value: school.admin_email, type: 'work' }];
  if (school.admin_phone) payload.phoneNumbers = [{ value: school.admin_phone, type: 'work' }];
  return payload;
}

async function people(token, path, init = {}) {
  const response = await fetch(`${PEOPLE}${path}`, {
    method: init.method || 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: init.body,
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return {
    ok: response.ok,
    status: response.status,
    data,
    message: data?.error?.message || (text || '').slice(0, 240),
  };
}

// A 401, or a 403 that names scope or permission, means the Google connection
// was authorised without permission to write contacts. Retrying cannot fix it,
// so the run stops and asks for the connection to be re-authorised.
function isPermissionFailure(result) {
  if (result.status === 401) return true;
  if (result.status !== 403) return false;
  return /scope|permission|insufficient|ACCESS_TOKEN_SCOPE/i.test(
    `${result.data?.error?.status || ''} ${result.message}`,
  );
}

function permissionError(result) {
  const error = new Error('Google Contacts write access is required');
  error.permission = true;
  error.detail = result.message;
  return error;
}

async function syncOne(token, school) {
  const payload = contactPayload(school);
  let resourceName = school.google_contact_name || '';

  // A school saved before its contact was recorded may already be in the
  // address book, so match on the admin email before creating a new contact.
  if (!resourceName && school.admin_email) {
    const found = await people(
      token,
      `/people:searchContacts?query=${encodeURIComponent(school.admin_email)}&readMask=names,emailAddresses`,
    );
    if (isPermissionFailure(found)) throw permissionError(found);
    if (found.ok) {
      const match = (found.data?.results || [])
        .map((row) => row.person)
        .find((person) =>
          (person?.emailAddresses || []).some(
            (email) => String(email.value || '').toLowerCase() === school.admin_email.toLowerCase(),
          ),
        );
      if (match?.resourceName) resourceName = match.resourceName;
    }
  }

  if (resourceName) {
    // updateContact needs the contact's current etag, so re-read it first.
    const current = await people(
      token,
      `/${resourceName}?personFields=${PERSON_FIELDS}&sources=READ_SOURCE_TYPE_CONTACT`,
    );
    if (isPermissionFailure(current)) throw permissionError(current);

    if (current.ok && current.data?.etag) {
      const patched = await people(
        token,
        `/${resourceName}:updateContact?updatePersonFields=${PERSON_FIELDS}`,
        { method: 'PATCH', body: JSON.stringify({ ...payload, etag: current.data.etag }) },
      );
      if (isPermissionFailure(patched)) throw permissionError(patched);
      if (!patched.ok) throw new Error(patched.message || 'Google rejected the contact update');
      return { status: 'updated', resourceName: patched.data?.resourceName || resourceName };
    }
    if (current.status !== 404) {
      throw new Error(current.message || 'The saved Google contact could not be read');
    }
    resourceName = '';
  }

  const created = await people(token, `/people:createContact?personFields=${PERSON_FIELDS}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (isPermissionFailure(created)) throw permissionError(created);
  if (!created.ok) throw new Error(created.message || 'Google rejected the new contact');
  return { status: 'created', resourceName: created.data?.resourceName || '' };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isPlatformAdmin(user)) {
      return Response.json({ error: 'Forbidden: platform administrators only' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const schoolId = body.school_id ? String(body.school_id) : '';
    const force = body.force === true;
    const svc = base44.asServiceRole;

    let schools = [];
    if (schoolId) {
      const school = await svc.entities.School.get(schoolId).catch((e) =>
        e.status === 404 ? null : Promise.reject(e),
      );
      if (!school) return Response.json({ error: 'School not found' }, { status: 404 });
      schools = [school];
    } else {
      let cursor = null;
      for (let page = 0; page < 25; page += 1) {
        const result = await svc.entities.School.filter({}, { sort: 'created_date', limit: 100, cursor });
        schools.push(...asList(result));
        cursor = result?.next_cursor || null;
        if (!result?.has_more || !cursor || schools.length >= MAX_SCHOOLS) break;
      }
    }

    const connection = await base44.asServiceRole.connectors.getConnection('google_contacts');
    const accessToken = connection?.accessToken;
    if (!accessToken) {
      return Response.json(
        { error: 'Google Contacts is not connected. Connect it, then run the sync again.' },
        { status: 400 },
      );
    }

    const summary = {
      total: schools.length,
      created: 0,
      updated: 0,
      unchanged: 0,
      failed: [],
      needs_reconnect: false,
    };

    const pending = [];
    for (const school of schools) {
      const alreadySaved =
        !force && school.google_contact_name && school.google_contact_signature === signatureOf(school);
      if (alreadySaved) summary.unchanged += 1;
      else pending.push(school);
    }

    for (let index = 0; index < pending.length; index += BATCH_SIZE) {
      if (summary.needs_reconnect) break;
      const batch = pending.slice(index, index + BATCH_SIZE);
      const outcomes = await Promise.allSettled(batch.map((school) => syncOne(accessToken, school)));

      for (let position = 0; position < batch.length; position += 1) {
        const school = batch[position];
        const outcome = outcomes[position];

        if (outcome.status === 'fulfilled') {
          if (outcome.value.status === 'created') summary.created += 1;
          else summary.updated += 1;
          await svc.entities.School.update(school.id, {
            google_contact_name: outcome.value.resourceName || school.google_contact_name || '',
            google_contact_signature: signatureOf(school),
            google_contact_synced_at: new Date().toISOString(),
          }).catch(() => {});
        } else {
          const reason = outcome.reason || {};
          if (reason.permission) {
            summary.needs_reconnect = true;
            summary.failed.push({ school: school.name, reason: 'Google Contacts write access is missing' });
          } else {
            summary.failed.push({
              school: school.name,
              reason: String(reason.message || 'Could not be saved').slice(0, 200),
            });
          }
        }
      }

      if (index + BATCH_SIZE < pending.length && !summary.needs_reconnect) {
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }

    const synced = summary.created + summary.updated;
    return Response.json({
      ...summary,
      synced,
      message: summary.needs_reconnect
        ? 'Google Contacts write access is needed before schools can be saved.'
        : `${synced} school${synced === 1 ? '' : 's'} saved to Google Contacts.`,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}