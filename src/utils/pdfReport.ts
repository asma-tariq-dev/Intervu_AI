import { jsPDF } from 'jspdf';
import type { FullEvaluationBundle, InterviewProfile, ResourceItem } from '../types';

function drawRadarOnPdf(
  doc: jsPDF,
  cx: number,
  cy: number,
  radius: number,
  values: number[],
  labels: string[]
) {
  const count = labels.length;
  const toPoint = (idx: number, ratio: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / count;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  // Concentric pentagon grid
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  [0.25, 0.5, 0.75, 1].forEach((level) => {
    for (let i = 0; i < count; i++) {
      const a = toPoint(i, level);
      const b = toPoint((i + 1) % count, level);
      doc.line(a.x, a.y, b.x, b.y);
    }
  });

  // Spokes and axis labels
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  for (let i = 0; i < count; i++) {
    const edge = toPoint(i, 1);
    doc.line(cx, cy, edge.x, edge.y);
    const labelPt = toPoint(i, 1.2);
    doc.text(`${labels[i]} (${values[i]})`, labelPt.x, labelPt.y, {
      align: 'center',
      baseline: 'middle',
    });
  }

  // Filled data polygon (outline + subtle shading dots)
  doc.setDrawColor(79, 70, 229);
  doc.setFillColor(129, 140, 248);
  doc.setLineWidth(0.7);
  const pts = values.map((v, i) => toPoint(i, Math.max(0.04, Math.min(1, v / 100))));
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % count];
    doc.line(a.x, a.y, b.x, b.y);
  }
  doc.setFillColor(79, 70, 229);
  pts.forEach((p) => {
    doc.circle(p.x, p.y, 1.3, 'F');
  });
}

function addWrappedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight = 5.2
): number {
  const lines = doc.splitTextToSize(text || '', maxWidth) as string[];
  let cursor = y;
  for (const line of lines) {
    if (cursor > 276) {
      doc.addPage();
      cursor = 20;
    }
    doc.text(line, x, cursor);
    cursor += lineHeight;
  }
  return cursor;
}

function renderResourceGroup(
  doc: jsPDF,
  title: string,
  items: ResourceItem[],
  startY: number
): number {
  if (!items || items.length === 0) return startY;
  let y = startY;
  if (y > 258) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(title, 18, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  for (const item of items) {
    if (y > 272) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(15, 23, 42);
    doc.text(`• ${item.name} (${item.platform})`, 20, y);
    y += 4.3;
    doc.setTextColor(79, 70, 229);
    y = addWrappedText(doc, item.url, 23, y, 165, 4);
    doc.setTextColor(71, 85, 105);
    y = addWrappedText(doc, item.whyRecommended, 23, y, 165, 4);
    y += 2;
  }
  return y + 3;
}

export function downloadInterviewPdf(
  profile: InterviewProfile,
  bundle: FullEvaluationBundle
): void {
  const { evaluation, roadmap, resources, reportContent } = bundle;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // ---------------- Page 1: Cover Page ----------------
  doc.setFillColor(9, 13, 28);
  doc.rect(0, 0, pageWidth, 88, 'F');

  doc.setTextColor(129, 140, 248);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('INTERVUAI  ·  CANDIDATE INTERVIEW DOSSIER', 18, 28);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(26);
  const titleLines = doc.splitTextToSize('Interview Performance & 6-Week Career Roadmap', pageWidth - 36);
  doc.text(titleLines, 18, 42);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(
    `${profile.role}  ·  ${profile.difficulty} Difficulty  ·  ${profile.durationMinutes} min session`,
    18,
    70
  );

  let y = 108;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Candidate Summary', 18, y);
  y += 8;

  const summaryRows: Array<[string, string]> = [
    ['Candidate Name', profile.candidateName],
    ['Target Role', profile.role],
    ['Experience Level', profile.experienceLevel],
    ['Interview Type', profile.interviewType],
    ['Difficulty Level', profile.difficulty],
    ['Duration', `${profile.durationMinutes} minutes`],
    ['Overall Score', `${evaluation.overallScore} / 100`],
    ['Recommendation', evaluation.hiringRecommendation],
    ['Evaluated Date', new Date(bundle.evaluatedAt).toLocaleDateString('en-US', { dateStyle: 'long' })],
  ];

  doc.setFontSize(9.5);
  for (const [k, v] of summaryRows) {
    doc.setFillColor(241, 245, 249);
    doc.rect(18, y - 4.5, 52, 8.5, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(18, y - 4.5, 52, 8.5);
    doc.rect(70, y - 4.5, 122, 8.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(k, 21, y + 1);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(v, 73, y + 1);
    y += 8.5;
  }

  y += 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Executive Summary', 18, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(51, 65, 85);
  addWrappedText(doc, reportContent.executiveSummary, 18, y, pageWidth - 36, 5.4);

  // ---------------- Page 2: Score Dashboard & Skill Analysis ----------------
  doc.addPage();
  y = 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Performance Score Dashboard', 18, y);
  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  y = addWrappedText(doc, reportContent.candidateReadinessVerdict, 18, y, pageWidth - 36, 5);

  drawRadarOnPdf(
    doc,
    pageWidth / 2,
    y + 42,
    29,
    [
      evaluation.technicalScore,
      evaluation.problemSolvingScore,
      evaluation.communicationScore,
      evaluation.confidenceScore,
      evaluation.behavioralScore,
    ],
    ['Technical', 'Problem Solving', 'Communication', 'Confidence', 'Behavioral']
  );

  y += 92;
  const scoreTable: Array<[string, number, string]> = [
    ['Technical Competency', evaluation.technicalScore, '30%'],
    ['Problem Solving', evaluation.problemSolvingScore, '25%'],
    ['Communication Clarity', evaluation.communicationScore, '20%'],
    ['Confidence & Flow', evaluation.confidenceScore, '15%'],
    ['Behavioral Ownership', evaluation.behavioralScore, '10%'],
  ];

  doc.setFillColor(79, 70, 229);
  doc.rect(18, y - 5, 174, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.text('Dimension', 22, y + 0.4);
  doc.text('Score', 120, y + 0.4);
  doc.text('Weight', 155, y + 0.4);
  y += 8;

  doc.setFont('helvetica', 'normal');
  scoreTable.forEach(([dim, score, weight], idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(18, y - 4.5, 174, 7.5, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.rect(18, y - 4.5, 174, 7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(dim, 22, y + 0.5);
    doc.text(`${score} / 100`, 120, y + 0.5);
    doc.text(weight, 155, y + 0.5);
    y += 7.5;
  });

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Strengths', 18, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  for (const s of evaluation.strengths) {
    y = addWrappedText(doc, `• ${s}`, 20, y, pageWidth - 40, 4.8);
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Weaknesses & Skill Gaps', 18, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  for (const w of [...evaluation.weaknesses, ...evaluation.skillGaps]) {
    y = addWrappedText(doc, `• ${w}`, 20, y, pageWidth - 40, 4.8);
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Hiring Committee Feedback', 18, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  addWrappedText(doc, evaluation.feedback, 18, y, pageWidth - 36, 4.9);

  // ---------------- Page 3+: 6-Week Roadmap ----------------
  doc.addPage();
  y = 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Personalized 6-Week Improvement Roadmap', 18, y);
  y += 10;

  for (const week of roadmap.weeks) {
    if (y > 220) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(79, 70, 229);
    y = addWrappedText(doc, `Week ${week.week}: ${week.title}`, 18, y, pageWidth - 36, 5.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    if (week.skillsToLearn.length > 0) {
      y = addWrappedText(
        doc,
        `Skills to Learn: ${week.skillsToLearn.join(', ')}`,
        20,
        y,
        pageWidth - 38,
        4.6
      );
    }

    if (week.goals.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.text('Goals:', 20, y);
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      for (const goal of week.goals) {
        y = addWrappedText(doc, `• ${goal}`, 23, y, pageWidth - 42, 4.4);
      }
    }

    if (week.practiceTasks.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.text('Practice Tasks:', 20, y);
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      for (const task of week.practiceTasks) {
        y = addWrappedText(doc, `• ${task}`, 23, y, pageWidth - 42, 4.4);
      }
    }

    if (week.project) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      y = addWrappedText(doc, `Mini-Project: ${week.project}`, 20, y, pageWidth - 38, 4.6);
    }

    if (week.resources && week.resources.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      doc.text('Week Resources:', 20, y);
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      for (const res of week.resources) {
        doc.setTextColor(79, 70, 229);
        const line = `• ${res.name} (${res.platform}) — ${res.url}`;
        y = addWrappedText(doc, line, 23, y, pageWidth - 42, 4.2);
      }
      doc.setFontSize(9);
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(18, y + 1.5, pageWidth - 18, y + 1.5);
    y += 7;
  }

  // ---------------- Final Page: Resources & Career Advice ----------------
  doc.addPage();
  y = 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Learning Resources & Career Advice', 18, y);
  y += 10;

  y = renderResourceGroup(doc, 'Courses', resources.courses, y);
  y = renderResourceGroup(doc, 'Documentation', resources.documentation, y);
  y = renderResourceGroup(doc, 'Books', resources.books, y);
  y = renderResourceGroup(doc, 'YouTube Channels & Talks', resources.youtube, y);
  y = renderResourceGroup(doc, 'Coding & Practice Platforms', resources.codingPlatforms, y);

  if (y > 230) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Strategic Career Advice', 18, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  for (const tip of reportContent.careerAdvice) {
    y = addWrappedText(doc, `• ${tip}`, 20, y, pageWidth - 40, 4.8);
  }
  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Next 30-Day Execution Plan', 18, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  addWrappedText(doc, reportContent.next30DayActionPlan, 18, y, pageWidth - 36, 4.8);

  const safeName = (profile.candidateName || 'candidate').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`IntervuAI_Report_${safeName}.pdf`);
}
