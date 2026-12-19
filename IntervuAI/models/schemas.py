"""Pydantic data models shared across agents, workflow, and services."""

from __future__ import annotations

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


DifficultyLevel = Literal["Easy", "Medium", "Hard"]
InterviewDuration = Literal[10, 15, 20, 30, 45]


class ResumeAnalysis(BaseModel):
    """Structured extraction from a candidate resume parsed via PyMuPDF."""

    candidate_name: str = Field(default="Candidate")
    summary: str = Field(default="")
    extracted_skills: List[str] = Field(default_factory=list)
    projects: List[str] = Field(default_factory=list)
    experience_highlights: List[str] = Field(default_factory=list)
    raw_text_preview: str = Field(default="")


class CandidateProfile(BaseModel):
    """Interview session configuration selected by the candidate."""

    candidate_name: str = Field(default="Candidate", min_length=1)
    role: str = Field(..., min_length=2)
    experience_level: str = Field(...)
    skills: List[str] = Field(default_factory=list)
    interview_type: str = Field(default="Mixed (Technical + Behavioral)")
    difficulty: DifficultyLevel = Field(default="Medium")
    duration_minutes: int = Field(default=15)
    resume_analysis: Optional[ResumeAnalysis] = None


class TranscriptEntry(BaseModel):
    """A single Q&A exchange inside the interview transcript."""

    turn_number: int
    stage: str = Field(description="introduction | technical | behavioral | follow_up | wrap_up")
    question: str
    answer: str
    input_mode: Literal["voice", "text"] = "text"
    elapsed_seconds: float = 0.0
    interviewer_reaction: str = ""


class EvaluationResult(BaseModel):
    """Structured evaluation JSON produced by the Evaluation Agent."""

    overall_score: int = Field(..., ge=0, le=100)
    technical_score: int = Field(..., ge=0, le=100)
    confidence_score: int = Field(..., ge=0, le=100)
    communication_score: int = Field(..., ge=0, le=100)
    behavioral_score: int = Field(..., ge=0, le=100)
    problem_solving_score: int = Field(..., ge=0, le=100)
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    skill_gaps: List[str] = Field(default_factory=list)
    hiring_recommendation: str = Field(default="Consider with Coaching")
    feedback: str = Field(default="")
    question_feedback: List[str] = Field(default_factory=list)


class ResourceItem(BaseModel):
    """A recommended learning resource."""

    name: str
    platform: str
    url: str
    category: str = Field(default="Course")
    why_recommended: str = Field(default="")


class RoadmapWeek(BaseModel):
    """One week in the personalized 6-week improvement roadmap."""

    week: int = Field(..., ge=1, le=6)
    title: str
    skills_to_learn: List[str] = Field(default_factory=list)
    goals: List[str] = Field(default_factory=list)
    resources: List[ResourceItem] = Field(default_factory=list)
    practice_tasks: List[str] = Field(default_factory=list)
    project: str = Field(default="")


class ImprovementRoadmap(BaseModel):
    """Complete 6-week personalized learning plan."""

    weeks: List[RoadmapWeek] = Field(default_factory=list)


class CategorizedResources(BaseModel):
    """Curated resource recommendations organized by category."""

    courses: List[ResourceItem] = Field(default_factory=list)
    documentation: List[ResourceItem] = Field(default_factory=list)
    books: List[ResourceItem] = Field(default_factory=list)
    youtube: List[ResourceItem] = Field(default_factory=list)
    coding_platforms: List[ResourceItem] = Field(default_factory=list)


class FinalReportContent(BaseModel):
    """Narrative report synthesized by the Report Agent for PDF rendering."""

    executive_summary: str
    candidate_readiness_verdict: str
    key_strengths_analysis: str
    growth_areas_analysis: str
    career_advice: List[str] = Field(default_factory=list)
    next_30_day_action_plan: str
