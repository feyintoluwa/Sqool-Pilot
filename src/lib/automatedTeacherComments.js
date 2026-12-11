/**
 * Generates personalized, grade-driven automated Teacher's Comment suggestions
 * for a particular student based on their recorded subject scores.
 *
 * Always returns at least 3 (4 distinct) options when at least one subject score exists,
 * so the teacher can adopt an automated comment with one click or overwrite it.
 */

function extractFirstName(fullName) {
  const cleaned = String(fullName || "").trim();
  if (!cleaned) return "This student";
  const first = cleaned.split(/\s+/)[0];
  return first || "This student";
}

function formatSubjectList(items, withScores = false) {
  if (!items || items.length === 0) return "";
  const formatted = items.map((item) =>
    withScores ? `${item.subject} (${Math.round(item.total)}%)` : item.subject
  );
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(", ")}, and ${formatted[formatted.length - 1]}`;
}

export function generateAutomatedTeacherComments({
  studentName = "",
  subjectScores = [],
  weights = { ca1: 20, ca2: 20, exam: 60 },
}) {
  const validScores = (subjectScores || [])
    .filter(
      (s) =>
        s &&
        s.subject &&
        s.total !== "" &&
        s.total !== null &&
        s.total !== undefined &&
        !Number.isNaN(Number(s.total))
    )
    .map((s) => ({
      subject: String(s.subject).trim(),
      ca1: Number(s.ca1) || 0,
      ca2: Number(s.ca2) || 0,
      exam: Number(s.exam) || 0,
      total: Math.round((Number(s.total) || 0) * 10) / 10,
      grade: s.grade || "",
    }));

  if (validScores.length === 0) {
    return [];
  }

  const firstName = extractFirstName(studentName);
  const count = validScores.length;
  const subjectWord = count === 1 ? "subject" : "subjects";
  const totalSum = validScores.reduce((acc, s) => acc + s.total, 0);
  const average = Math.round((totalSum / count) * 10) / 10;

  const sortedDesc = [...validScores].sort((a, b) => b.total - a.total);
  const sortedAsc = [...validScores].sort((a, b) => a.total - b.total);

  const topSubjects = sortedDesc.slice(0, Math.min(2, count));
  const topWithScores = formatSubjectList(topSubjects, true);
  const topNamesOnly = formatSubjectList(topSubjects, false);

  // Identify genuinely weak subjects (< 50), or lower-performing subjects (< 65) when multiple subjects exist
  const weakBelow50 = sortedAsc.filter((s) => s.total < 50).slice(0, 2);
  const relativeLower =
    weakBelow50.length > 0
      ? weakBelow50
      : count >= 2
        ? sortedAsc
            .filter((s) => s.total < 68 && !topSubjects.some((t) => t.subject === s.subject))
            .slice(0, 2)
        : [];
  const weakNames = formatSubjectList(relativeLower, false);
  const weakWithScores = formatSubjectList(relativeLower, true);

  const distinctionCount = validScores.filter((s) => s.total >= 75).length;
  const creditOrAboveCount = validScores.filter((s) => s.total >= 50).length;

  // Analyze Continuous Assessment vs Exam balance
  const caMax = Math.max(1, (Number(weights?.ca1) || 20) + (Number(weights?.ca2) || 20));
  const examMax = Math.max(1, Number(weights?.exam) || 60);
  const avgCaPct =
    (validScores.reduce((acc, s) => acc + s.ca1 + s.ca2, 0) / (count * caMax)) * 100;
  const avgExamPct =
    (validScores.reduce((acc, s) => acc + s.exam, 0) / (count * examMax)) * 100;

  // ── Option 1: Detailed Strengths & Growth Area ─────────────────────────────
  let option1 = "";
  if (average >= 75) {
    if (relativeLower.length > 0) {
      option1 = `${firstName} achieved an outstanding ${average}% average across ${count} ${subjectWord}, excelling in ${topWithScores}. With a bit more attention in ${weakNames}, an all-distinction result is well within reach.`;
    } else {
      option1 = `${firstName} recorded an exceptional ${average}% average across ${count} ${subjectWord}, demonstrating mastery in ${topWithScores}. Keep up this brilliant academic standard!`;
    }
  } else if (average >= 65) {
    if (weakBelow50.length > 0) {
      option1 = `${firstName} turned in a very good overall performance (${average}% average) led by ${topWithScores}, though targeted revision is needed in ${weakWithScores} next term.`;
    } else if (relativeLower.length > 0) {
      option1 = `${firstName} maintained a very good academic standard (${average}% average), performing strongly in ${topWithScores}. Extra focus on ${weakNames} will lift overall results into distinction.`;
    } else {
      option1 = `${firstName} delivered a very good and consistent performance (${average}% average) across ${count} ${subjectWord}, highlighted by ${topWithScores}. Continue striving for excellence.`;
    }
  } else if (average >= 50) {
    if (weakBelow50.length > 0) {
      option1 = `${firstName} achieved a creditable ${average}% average with encouraging results in ${topWithScores}, but urgent practice and closer study are needed in ${weakWithScores}.`;
    } else {
      option1 = `${firstName} posted a steady ${average}% average across ${count} ${subjectWord}, doing best in ${topNamesOnly}. Greater study consistency will raise scores further next term.`;
    }
  } else if (average >= 40) {
    if (topSubjects[0]?.total >= 55) {
      option1 = `${firstName} recorded a fair ${average}% average and showed capability in ${topWithScores}, but low marks in ${weakNames || "several subjects"} weighed down the result. Daily revision is advised.`;
    } else {
      option1 = `${firstName} had a fair attempt this term (${average}% average), with ${weakNames || topNamesOnly} requiring much stronger study habits and regular practice next term.`;
    }
  } else {
    if (topSubjects[0]?.total >= 50) {
      option1 = `${firstName}'s overall average (${average}%) is below expectation despite a fair effort in ${topWithScores}. Intensive remedial work and close supervision are needed in ${weakNames || "core subjects"}.`;
    } else {
      option1 = `${firstName}'s performance (${average}% average) is below expectation across ${count} ${subjectWord}, especially in ${weakNames || topNamesOnly}. Close academic supervision and structured daily study are required.`;
    }
  }

  // ── Option 2: Encouraging & Motivational ───────────────────────────────────
  let option2 = "";
  if (average >= 75) {
    option2 = `An exemplary term from ${firstName}! Earning distinction in ${distinctionCount} of ${count} ${subjectWord} reflects admirable diligence, focus, and a love for learning—keep aiming high.`;
  } else if (average >= 65) {
    option2 = `A commendable effort by ${firstName} this term, securing ${creditOrAboveCount} of ${count} ${subjectWord} at credit level or above. Maintain this positive momentum and push for top honours next term.`;
  } else if (average >= 50) {
    option2 = `${firstName} has shown solid academic potential this term, particularly in ${topNamesOnly}. With stronger preparation and active class participation, ${firstName} is capable of even higher grades.`;
  } else if (average >= 40) {
    option2 = `${firstName} made a fair effort this term and has clear room to grow. Completing assignments promptly, asking questions in class, and steady practice in ${weakNames || topNamesOnly} will bring visible progress.`;
  } else {
    option2 = `${firstName} found several subjects challenging this term, but meaningful improvement is achievable next term through guided extra lessons, daily revision timetables, and strong support from home.`;
  }

  // ── Option 3: Concise Official Report Remark ───────────────────────────────
  let option3 = "";
  if (average >= 75) {
    option3 = `An outstanding performance (${average}% average). Diligent, attentive, and exemplary across assessments—keep up the excellent academic standard.`;
  } else if (average >= 65) {
    option3 = `A very good termly result (${average}% average). Maintain your focus and strive for even greater academic heights next term.`;
  } else if (average >= 50) {
    option3 = `A creditable performance (${average}% average). Put in extra effort in ${weakNames || "weaker areas"} next term to achieve stronger overall grades.`;
  } else if (average >= 40) {
    option3 = `A fair performance (${average}% average), though much more dedication, revision, and focus are needed next term.`;
  } else {
    option3 = `Performance (${average}% average) is below the expected standard. Consistent study habits and close supervision are urgently required next term.`;
  }

  // ── Option 4: Assessment Pattern & Next-Term Study Plan ────────────────────
  let option4 = "";
  if (avgCaPct - avgExamPct >= 14) {
    option4 = `${firstName} performed noticeably better in continuous assessment tests than in final examinations (${average}% overall). Thorough past-question practice and early exam revision will help convert good coursework into top final grades.`;
  } else if (avgExamPct - avgCaPct >= 14) {
    option4 = `${firstName} finished strongly in final examinations (${average}% overall) after a slower start in continuous assessment tests. Maintaining steady effort from the first week of term will boost next term's cumulative score.`;
  } else if (average >= 70) {
    option4 = `${firstName} demonstrated balanced consistency across both continuous assessments and final examinations (${average}% average), led by ${topNamesOnly}. Continue challenging yourself next term.`;
  } else if (relativeLower.length > 0) {
    option4 = `To improve on this term's ${average}% average, ${firstName} should dedicate extra weekly study sessions to ${weakNames} while building on strengths in ${topNamesOnly}.`;
  } else {
    option4 = `${firstName} showed steady balance between continuous assessments and examinations (${average}% average). Setting higher weekly study targets will drive stronger results next term.`;
  }

  return [
    {
      id: "strengths_focus",
      label: "Strengths & Focus",
      text: option1,
    },
    {
      id: "encouraging",
      label: "Encouraging & Growth",
      text: option2,
    },
    {
      id: "official_concise",
      label: "Concise Report Remark",
      text: option3,
    },
    {
      id: "study_insight",
      label: "Assessment & Action Plan",
      text: option4,
    },
  ];
}
