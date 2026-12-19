"""LangGraph workflow state definition for the multi-agent IntervuAI pipeline."""

from __future__ import annotations

from typing import List, Optional, TypedDict

from models.schemas import (
    CandidateProfile,
    CategorizedResources,
    EvaluationResult,
    FinalReportContent,
    ImprovementRoadmap,
    TranscriptEntry,
)


class InterviewWorkflowState(TypedDict, total=False):
    """Shared state passed through the post-interview LangGraph pipeline."""

    profile: CandidateProfile
    transcript: List[TranscriptEntry]
    evaluation: Optional[EvaluationResult]
    roadmap: Optional[ImprovementRoadmap]
    resources: Optional[CategorizedResources]
    report_content: Optional[FinalReportContent]
    pdf_bytes: Optional[bytes]
    error: Optional[str]
