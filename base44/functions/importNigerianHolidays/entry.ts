import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { logWorkspaceIntegration } from '../../shared/base44Usage.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { year, school_id } = await req.json();
    if (!year || !school_id) {
      return Response.json({ error: 'Missing year or school_id' }, { status: 400 });
    }

    // Verify the caller belongs to this school (admin or teacher)
    const userSchoolId = user.data?.school_id || user.school_id;
    if (userSchoolId !== school_id && user.role !== 'admin') {
      return Response.json({ error: 'You can only import holidays for your own school' }, { status: 403 });
    }

    // Use LLM with web search to get the latest officially announced Nigerian public holidays
    const llmResponse = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `List ALL Nigerian public holidays for the year ${year}. 

Include:
- Fixed holidays: New Year's Day (Jan 1), Workers' Day (May 1), Democracy Day (June 12), Independence Day (Oct 1), Christmas Day (Dec 25), Boxing Day (Dec 26)
- Variable religious holidays: Eid-ul-Fitr, Eid-ul-Adha, Eid-ul-Mawlud, Good Friday, Easter Monday
- Any other officially declared public holidays by the Nigerian government for ${year}

For each holiday provide:
- name: the holiday name
- date: exact date in YYYY-MM-DD format
- category: "fixed" for same-date-every-year holidays, "religious" for Islamic/Christian variable dates, "secular_variable" for government-declared
- is_religious: true for Islamic/Christian holidays, false for secular

Return the complete list as a JSON array inside the "holidays" key.`,
      add_context_from_internet: true,
      model: "gemini_3_8_flash",
      response_json_schema: {
        type: "object",
        properties: {
          holidays: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                date: { type: "string" },
                category: { type: "string", enum: ["fixed", "religious", "secular_variable"] },
                is_religious: { type: "boolean" }
              },
              required: ["name", "date", "category", "is_religious"]
            }
          }
        },
        required: ["holidays"]
      }
    });

    await logWorkspaceIntegration(base44.asServiceRole, {
      schoolId: school_id,
      integrationType: 'invoke_llm',
      feature: 'holidays_import',
      model: 'gemini_3_8_flash',
      creditsUsed: 1,
      actorEmail: user?.email,
    });

    const holidays = llmResponse?.holidays || [];

    // Fetch existing holidays for this school (service role bypasses RLS for this admin operation)
    const existingRes = await base44.asServiceRole.entities.PublicHoliday.filter({ school_id });
    const existing = Array.isArray(existingRes) ? existingRes : (existingRes.items || []);

    let created = 0;
    let updated = 0;
    let skipped = 0;
    const results = [];

    for (const holiday of holidays) {
      // Skip invalid dates
      if (!holiday.date || !/^\d{4}-\d{2}-\d{2}$/.test(holiday.date)) {
        skipped++;
        continue;
      }

      const existingHoliday = existing.find((h) => h.date === holiday.date);
      if (existingHoliday) {
        // Don't overwrite admin-edited holidays
        if (existingHoliday.is_edited) {
          skipped++;
          results.push({ ...holiday, action: "skipped (admin-edited)" });
        } else {
          await base44.asServiceRole.entities.PublicHoliday.update(existingHoliday.id, {
            name: holiday.name,
            category: holiday.category,
            is_religious: holiday.is_religious,
            source: "imported",
            year_label: String(year),
          });
          updated++;
          results.push({ ...holiday, action: "updated" });
        }
      } else {
        await base44.asServiceRole.entities.PublicHoliday.create({
          school_id,
          name: holiday.name,
          date: holiday.date,
          category: holiday.category,
          is_religious: holiday.is_religious,
          source: "imported",
          year_label: String(year),
        });
        created++;
        results.push({ ...holiday, action: "created" });
      }
    }

    return Response.json({
      success: true,
      year: String(year),
      total: holidays.length,
      created,
      updated,
      skipped,
      holidays: results,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}