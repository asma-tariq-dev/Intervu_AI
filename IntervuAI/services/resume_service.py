"""Resume Analyzer service powered by PyMuPDF (fitz) and structured LLM extraction."""

from __future__ import annotations

import fitz  # PyMuPDF
from langchain_core.messages import HumanMessage, SystemMessage

from agents.llm import get_llm
from models.schemas import ResumeAnalysis
from utils.helpers import extract_json_object

RESUME_ANALYZER_PROMPT = """You are an expert technical recruiter analyzing a candidate's resume for IntervuAI.
Extract concise, accurate structured signals strictly from the resume text below.

Return ONLY valid JSON:
{
  "candidate_name": "Detected name or Candidate",
  "summary": "2-sentence summary of background and primary strengths",
  "extracted_skills": ["Skill 1", "Skill 2"],
  "projects": ["Project name + brief impact"],
  "experience_highlights": ["Role/company/impact bullet"]
}
"""


def extract_text_from_pdf(pdf_bytes: bytes) -> str:
    """Extract plain text from uploaded PDF bytes using PyMuPDF (fitz)."""
    if not pdf_bytes:
        return ""
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        pages = [page.get_text("text") for page in doc]
    finally:
        doc.close()
    return "\n".join(pages).strip()


def analyze_resume(file_bytes: bytes, filename: str) -> ResumeAnalysis:
    """Parse a PDF or plain-text resume and analyze it with the configured LLM."""
    lower = (filename or "").lower()
    if lower.endswith(".pdf"):
        raw_text = extract_text_from_pdf(file_bytes)
    else:
        raw_text = file_bytes.decode("utf-8", errors="ignore").strip()

    if not raw_text:
        raise ValueError("Could not extract readable text from the uploaded resume.")

    trimmed = raw_text[:10000]
    llm = get_llm(temperature=0.15, json_mode=True)
    response = llm.invoke(
        [
            SystemMessage(content=RESUME_ANALYZER_PROMPT),
            HumanMessage(content=f"Resume Content:\n\n{trimmed}"),
        ]
    )
    parsed = extract_json_object(str(response.content))
    return ResumeAnalysis(
        candidate_name=str(parsed.get("candidate_name") or "Candidate"),
        summary=str(parsed.get("summary") or ""),
        extracted_skills=[str(s) for s in parsed.get("extracted_skills", [])][:20],
        projects=[str(p) for p in parsed.get("projects", [])][:8],
        experience_highlights=[str(h) for h in parsed.get("experience_highlights", [])][:8],
        raw_text_preview=trimmed[:1200],
    )
