function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function openPrintDocument(title, school, subtitle, bodyHtml) {
  const schoolName = escapeHtml(school?.report_school_name || school?.name || "Sqool Pilot School");
  const schoolAddress = escapeHtml(school?.address || "");
  const logoHtml = school?.logo_url
    ? `<img src="${escapeHtml(school.logo_url)}" alt="Logo" style="width:52px;height:52px;object-fit:contain;" />`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; padding: 24px; line-height: 1.5; font-size: 13px; }
  .header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #0A52D4; padding-bottom: 12px; margin-bottom: 18px; }
  .school-name { font-size: 18px; font-weight: 800; color: #0A52D4; text-transform: uppercase; margin: 0; }
  .school-meta { font-size: 11px; color: #4B5563; margin: 2px 0 0; }
  .doc-title { font-size: 16px; font-weight: 700; margin: 0 0 4px; }
  .doc-sub { font-size: 12px; color: #374151; margin: 0 0 16px; }
  h3 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #0A52D4; border-bottom: 1px solid #C3C6D7; padding-bottom: 3px; margin: 16px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 12px; }
  th, td { border: 1px solid #9CA3AF; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #F3F4F6; font-weight: 700; }
  .box { border: 1px solid #C3C6D7; background: #F9FAFB; padding: 10px 12px; margin: 8px 0; }
  .q { margin: 10px 0; page-break-inside: avoid; }
  .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; margin: 4px 0 0 16px; }
  .ans { margin: 4px 0 0 16px; color: #14532D; font-size: 12px; }
  .pre { white-space: pre-wrap; }
  ul, ol { margin: 4px 0 8px 18px; padding: 0; }
  li { margin-bottom: 3px; }
  @media print {
    body { padding: 12px; }
    .no-print { display: none !important; }
  }
</style>
</head>
<body>
  <div class="no-print" style="margin-bottom:14px;text-align:right;">
    <button onclick="window.print()" style="background:#0A52D4;color:#fff;border:0;padding:8px 14px;font-weight:700;cursor:pointer;">Print / Save as PDF</button>
  </div>
  <div class="header">
    ${logoHtml}
    <div>
      <p class="school-name">${schoolName}</p>
      ${schoolAddress ? `<p class="school-meta">${schoolAddress}</p>` : ""}
    </div>
  </div>
  <h2 class="doc-title">${escapeHtml(title)}</h2>
  <p class="doc-sub">${escapeHtml(subtitle)}</p>
  ${bodyHtml}
</body>
</html>`;

  const w = window.open("", "_blank", "width=850,height=900");
  if (!w) {
    alert("Please allow pop-ups to print or save as PDF.");
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

export function printLessonNote(note, meta, school) {
  const termName =
    meta.term === "term_2" ? "Second Term" : meta.term === "term_3" ? "Third Term" : "First Term";

  const infoTable = `<table>
    <tr><th>Class</th><td>${escapeHtml(meta.classLevel)}</td><th>Subject</th><td>${escapeHtml(meta.subjectName)}</td></tr>
    <tr><th>Term / Week</th><td>${escapeHtml(termName)} · Week ${escapeHtml(note.week || meta.week || 1)}</td><th>Duration</th><td>${escapeHtml(note.duration || "40 minutes")}</td></tr>
    <tr><th>Topic</th><td colspan="3"><strong>${escapeHtml(note.topic || meta.topic)}</strong>${note.subtopic ? ` — ${escapeHtml(note.subtopic)}` : ""}</td></tr>
  </table>`;

  const objHtml = (note.behavioral_objectives || [])
    .map((o) => `<li>${escapeHtml(o)}</li>`)
    .join("");
  const matHtml = (note.instructional_materials || [])
    .map((m) => `<li>${escapeHtml(m)}</li>`)
    .join("");
  const stepsHtml = (note.presentation_steps || [])
    .map(
      (s) =>
        `<tr><td><strong>${escapeHtml(s.step)}</strong>${s.timing ? `<br/><small>${escapeHtml(s.timing)}</small>` : ""}</td><td>${escapeHtml(s.teacher_activity)}</td><td>${escapeHtml(s.student_activity)}</td></tr>`
    )
    .join("");
  const evalHtml = (note.evaluation_questions || [])
    .map((q) => `<li>${escapeHtml(q)}</li>`)
    .join("");

  const body = `
    ${infoTable}
    <h3>Behavioral / Learning Objectives</h3>
    <p>At the end of the lesson, students should be able to:</p>
    <ol>${objHtml}</ol>
    ${matHtml ? `<h3>Instructional Materials</h3><ul>${matHtml}</ul>` : ""}
    ${note.previous_knowledge ? `<h3>Previous Knowledge</h3><p>${escapeHtml(note.previous_knowledge)}</p>` : ""}
    ${note.introduction ? `<h3>Introduction</h3><p>${escapeHtml(note.introduction)}</p>` : ""}
    <h3>Presentation</h3>
    <table>
      <tr><th style="width:18%;">Step</th><th style="width:41%;">Teacher's Activities</th><th style="width:41%;">Students' Activities</th></tr>
      ${stepsHtml}
    </table>
    <h3>Lesson Content / Chalkboard Note</h3>
    <div class="box pre">${escapeHtml(note.board_note || "")}</div>
    <h3>Evaluation</h3>
    <ol>${evalHtml}</ol>
    ${note.conclusion ? `<h3>Conclusion</h3><p>${escapeHtml(note.conclusion)}</p>` : ""}
    <h3>Assignment</h3>
    <div class="box pre">${escapeHtml(note.assignment || "")}</div>
    ${note.reference_note ? `<p style="font-size:11px;color:#4B5563;"><strong>Reference:</strong> ${escapeHtml(note.reference_note)}</p>` : ""}
  `;

  openPrintDocument(
    `Lesson Note — ${note.topic || meta.topic}`,
    school,
    `${meta.classLevel} · ${meta.subjectName} · ${termName}`,
    body
  );
}

export function printTextbookGuide(guide, meta, school) {
  const termsHtml = (guide.key_terms || [])
    .map((k) => `<tr><th style="width:28%;">${escapeHtml(k.term)}</th><td>${escapeHtml(k.definition)}</td></tr>`)
    .join("");

  const sectionsHtml = (guide.sections || [])
    .map(
      (s) =>
        `<h3>${escapeHtml(s.heading)}</h3><p class="pre">${escapeHtml(s.explanation)}</p>${
          Array.isArray(s.key_points) && s.key_points.length
            ? `<ul>${s.key_points.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>`
            : ""
        }`
    )
    .join("");

  const examplesHtml = (guide.worked_examples || [])
    .map(
      (ex) =>
        `<div class="box"><strong>${escapeHtml(ex.title)}</strong><p>${escapeHtml(ex.problem)}</p>${
          Array.isArray(ex.steps) && ex.steps.length
            ? `<ol>${ex.steps.map((st) => `<li>${escapeHtml(st)}</li>`).join("")}</ol>`
            : ""
        }<p><strong>Answer:</strong> ${escapeHtml(ex.answer)}</p></div>`
    )
    .join("");

  const pitfallsHtml = (guide.exam_pitfalls || [])
    .map((p) => `<li>${escapeHtml(p)}</li>`)
    .join("");
  const summaryHtml = (guide.summary || [])
    .map((s) => `<li>${escapeHtml(s)}</li>`)
    .join("");
  const checksHtml = (guide.practice_checks || [])
    .map(
      (c, i) =>
        `<div class="q"><strong>${i + 1}. ${escapeHtml(c.question)}</strong><div class="ans"><em>Answer:</em> ${escapeHtml(c.answer)}</div></div>`
    )
    .join("");

  const body = `
    <div class="box">${escapeHtml(guide.overview || "")}</div>
    ${termsHtml ? `<h3>Key Terms &amp; Definitions</h3><table>${termsHtml}</table>` : ""}
    ${sectionsHtml}
    ${examplesHtml ? `<h3>Worked Examples</h3>${examplesHtml}` : ""}
    ${guide.board_diagram_guide ? `<h3>Board Diagram / Illustration Guide</h3><div class="box pre">${escapeHtml(guide.board_diagram_guide)}</div>` : ""}
    ${pitfallsHtml ? `<h3>Common Exam Pitfalls</h3><ul>${pitfallsHtml}</ul>` : ""}
    ${summaryHtml ? `<h3>Chapter Summary</h3><ul>${summaryHtml}</ul>` : ""}
    ${checksHtml ? `<h3>Quick Practice Checks</h3>${checksHtml}` : ""}
  `;

  openPrintDocument(
    guide.title || meta.topic,
    school,
    `${meta.classLevel} · ${meta.subjectName} — Textbook Study Guide`,
    body
  );
}

export function printQuestionPaper(qset, meta, school, includeAnswers = false) {
  const objList = Array.isArray(qset.objective) ? qset.objective : [];
  const fillList = Array.isArray(qset.fill_in_blank) ? qset.fill_in_blank : [];
  const theoryList = Array.isArray(qset.theory) ? qset.theory : [];

  const objHtml = objList
    .map((q, i) => {
      const opts = q.options || {};
      return `<div class="q">
        <div><strong>${i + 1}.</strong> ${escapeHtml(q.question)}</div>
        <div class="opts">
          <div>A. ${escapeHtml(opts.A || "")}</div>
          <div>B. ${escapeHtml(opts.B || "")}</div>
          <div>C. ${escapeHtml(opts.C || "")}</div>
          <div>D. ${escapeHtml(opts.D || "")}</div>
        </div>
        ${
          includeAnswers
            ? `<div class="ans"><strong>Answer: ${escapeHtml(q.correct_option || "")}</strong>${
                q.explanation ? ` — ${escapeHtml(q.explanation)}` : ""
              }</div>`
            : ""
        }
      </div>`;
    })
    .join("");

  const fillHtml = fillList
    .map(
      (q, i) =>
        `<div class="q"><strong>${i + 1}.</strong> ${escapeHtml(q.question)}${
          includeAnswers ? `<div class="ans"><strong>Answer:</strong> ${escapeHtml(q.answer)}</div>` : ""
        }</div>`
    )
    .join("");

  const theoryHtml = theoryList
    .map(
      (q, i) =>
        `<div class="q"><strong>${i + 1}.</strong> ${escapeHtml(q.question)}${
          q.marks ? ` <em>(${escapeHtml(q.marks)} marks)</em>` : ""
        }${
          includeAnswers
            ? `<div class="ans"><strong>Model Answer:</strong> <span class="pre">${escapeHtml(q.model_answer || "")}</span>${
                Array.isArray(q.marking_points) && q.marking_points.length
                  ? `<ul>${q.marking_points.map((pt) => `<li>${escapeHtml(pt)}</li>`).join("")}</ul>`
                  : ""
              }</div>`
            : ""
        }</div>`
    )
    .join("");

  const studentLine = includeAnswers
    ? ""
    : `<div class="box" style="display:flex;justify-content:space-between;gap:16px;">
        <span>Name: ____________________________</span>
        <span>Class: ${escapeHtml(meta.classLevel)}</span>
        <span>Date: ____________</span>
      </div>`;

  const body = `
    ${studentLine}
    ${qset.instructions ? `<p><strong>Instructions:</strong> ${escapeHtml(qset.instructions)}</p>` : ""}
    ${objHtml ? `<h3>Section A: Objective Questions</h3>${objHtml}` : ""}
    ${fillHtml ? `<h3>Section B: Fill in the Blank</h3>${fillHtml}` : ""}
    ${theoryHtml ? `<h3>Section C: Theory Questions</h3>${theoryHtml}` : ""}
  `;

  openPrintDocument(
    `${qset.title || meta.topic}${includeAnswers ? " — Marking Scheme" : ""}`,
    school,
    `${meta.classLevel} · ${meta.subjectName}${qset.total_marks ? ` · Total: ${qset.total_marks} marks` : ""}`,
    body
  );
}
