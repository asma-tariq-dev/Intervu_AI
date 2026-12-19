"""Professional multi-page PDF report generator powered by ReportLab."""

from __future__ import annotations

import io
from datetime import datetime
from typing import List

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from models.schemas import (
    CandidateProfile,
    CategorizedResources,
    EvaluationResult,
    FinalReportContent,
    ImprovementRoadmap,
    ResourceItem,
)
from services.scoring_service import render_radar_chart_png, scores_to_dataframe


def _build_styles():
    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="CoverTitle",
            fontName="Helvetica-Bold",
            fontSize=30,
            leading=36,
            textColor=colors.HexColor("#0F172A"),
            spaceAfter=10,
        )
    )
    styles.add(
        ParagraphStyle(
            name="CoverSubtitle",
            fontName="Helvetica",
            fontSize=13,
            leading=18,
            textColor=colors.HexColor("#4F46E5"),
            spaceAfter=22,
        )
    )
    styles.add(
        ParagraphStyle(
            name="SectionHeading",
            fontName="Helvetica-Bold",
            fontSize=15,
            leading=20,
            textColor=colors.HexColor("#1E293B"),
            spaceBefore=14,
            spaceAfter=8,
        )
    )
    styles.add(
        ParagraphStyle(
            name="BodyDark",
            fontName="Helvetica",
            fontSize=9.8,
            leading=14.5,
            textColor=colors.HexColor("#334155"),
            spaceAfter=6,
        )
    )
    return styles


def _bullet_paragraphs(items: List[str], style: ParagraphStyle) -> List[Paragraph]:
    if not items:
        return [Paragraph("• None noted.", style)]
    return [Paragraph(f"• {item}", style) for item in items]


def _resource_table(items: List[ResourceItem]) -> Table:
    rows = [["Title", "Platform", "URL"]]
    for item in items:
        rows.append([item.name, item.platform, item.url])
    table = Table(rows, colWidths=[2.1 * inch, 1.3 * inch, 3.2 * inch])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return table


def generate_interview_pdf(
    profile: CandidateProfile,
    evaluation: EvaluationResult,
    roadmap: ImprovementRoadmap,
    resources: CategorizedResources,
    report: FinalReportContent,
) -> bytes:
    """Build and return a complete ReportLab PDF dossier as bytes."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=0.65 * inch,
        leftMargin=0.65 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
        title=f"IntervuAI Report - {profile.candidate_name}",
    )
    styles = _build_styles()
    story = []

    # 1. Cover Page
    story.append(Spacer(1, 1.4 * inch))
    story.append(Paragraph("INTERVUAI", styles["CoverSubtitle"]))
    story.append(Paragraph("Interview Performance & Career Roadmap Report", styles["CoverTitle"]))
    story.append(Spacer(1, 0.25 * inch))

    meta_rows = [
        ["Candidate", profile.candidate_name],
        ["Target Role", profile.role],
        ["Experience Level", profile.experience_level],
        ["Interview Type", profile.interview_type],
        ["Difficulty Level", profile.difficulty],
        ["Duration", f"{profile.duration_minutes} minutes"],
        ["Overall Score", f"{evaluation.overall_score} / 100"],
        ["Recommendation", evaluation.hiring_recommendation],
        ["Generated On", datetime.now().strftime("%B %d, %Y")],
    ]
    meta_table = Table(meta_rows, colWidths=[2.0 * inch, 4.4 * inch])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F1F5F9")),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 0.5 * inch))
    story.append(Paragraph(report.executive_summary, styles["BodyDark"]))
    story.append(PageBreak())

    # 2. Score Dashboard + Radar Chart
    story.append(Paragraph("Performance Score Dashboard", styles["SectionHeading"]))
    story.append(Paragraph(report.candidate_readiness_verdict, styles["BodyDark"]))

    radar_bytes = render_radar_chart_png(evaluation, dark_mode=False)
    radar_img = Image(io.BytesIO(radar_bytes), width=4.3 * inch, height=3.6 * inch)
    story.append(radar_img)
    story.append(Spacer(1, 0.15 * inch))

    df = scores_to_dataframe(evaluation)
    score_rows = [["Competency Dimension", "Score", "Weight", "Tier"]]
    for _, row in df.iterrows():
        score_rows.append([str(row["Dimension"]), f"{int(row['Score'])}/100", str(row["Weight"]), str(row["Tier"])])
    score_table = Table(score_rows, colWidths=[2.3 * inch, 1.1 * inch, 1.1 * inch, 1.9 * inch])
    score_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4F46E5")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(score_table)

    # 3. Skill Analysis, Strengths, Weaknesses
    story.append(Paragraph("Strengths", styles["SectionHeading"]))
    story.append(Paragraph(report.key_strengths_analysis, styles["BodyDark"]))
    story.extend(_bullet_paragraphs(evaluation.strengths, styles["BodyDark"]))

    story.append(Paragraph("Weaknesses & Skill Gaps", styles["SectionHeading"]))
    story.append(Paragraph(report.growth_areas_analysis, styles["BodyDark"]))
    story.extend(_bullet_paragraphs(evaluation.weaknesses + evaluation.skill_gaps, styles["BodyDark"]))

    story.append(Paragraph("Hiring Committee Feedback", styles["SectionHeading"]))
    story.append(Paragraph(evaluation.feedback, styles["BodyDark"]))
    story.append(PageBreak())

    # 4. 6-Week Personalized Roadmap
    story.append(Paragraph("Personalized 6-Week Improvement Roadmap", styles["SectionHeading"]))
    for week in roadmap.weeks:
        story.append(Paragraph(f"Week {week.week}: {week.title}", styles["SectionHeading"]))
        story.append(Paragraph(f"<b>Skills:</b> {', '.join(week.skills_to_learn)}", styles["BodyDark"]))
        story.append(Paragraph(f"<b>Goals:</b> {'; '.join(week.goals)}", styles["BodyDark"]))
        story.append(Paragraph(f"<b>Practice:</b> {'; '.join(week.practice_tasks)}", styles["BodyDark"]))
        story.append(Paragraph(f"<b>Mini-Project:</b> {week.project}", styles["BodyDark"]))
        if week.resources:
            res_lines = [f"{r.name} ({r.platform}) — {r.url}" for r in week.resources]
            story.append(Paragraph(f"<b>Resources:</b> {'; '.join(res_lines)}", styles["BodyDark"]))
        story.append(Spacer(1, 0.08 * inch))

    story.append(PageBreak())

    # 5. Learning Resources & Career Advice
    story.append(Paragraph("Curated Learning Resources", styles["SectionHeading"]))
    for label, items in [
        ("Courses", resources.courses),
        ("Documentation", resources.documentation),
        ("Books", resources.books),
        ("YouTube Channels & Talks", resources.youtube),
        ("Coding & Practice Platforms", resources.coding_platforms),
    ]:
        if items:
            story.append(Paragraph(label, styles["SectionHeading"]))
            story.append(_resource_table(items))

    story.append(Spacer(1, 0.2 * inch))
    story.append(Paragraph("Strategic Career Advice", styles["SectionHeading"]))
    story.extend(_bullet_paragraphs(report.career_advice, styles["BodyDark"]))
    story.append(Paragraph("Next 30-Day Execution Plan", styles["SectionHeading"]))
    story.append(Paragraph(report.next_30_day_action_plan, styles["BodyDark"]))

    doc.build(story)
    buffer.seek(0)
    return buffer.read()
