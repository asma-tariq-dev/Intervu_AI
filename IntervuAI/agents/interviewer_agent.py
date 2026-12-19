"""Interviewer Agent conducting adaptive multi-turn technical & behavioral interviews."""

from __future__ import annotations

from typing import Dict, List

from langchain_core.messages import HumanMessage, SystemMessage

from agents.llm import get_llm
from config.settings import DIFFICULTY_LEVELS, get_settings
from models.schemas import CandidateProfile, TranscriptEntry
from prompts.interviewer_prompt import (
    FIRST_QUESTION_INSTRUCTION,
    INTERVIEWER_SYSTEM_PROMPT,
    NEXT_QUESTION_INSTRUCTION,
)
from utils.helpers import build_transcript_text, extract_json_object


class InterviewerAgent:
    """Conducts realistic senior-level interviews calibrated by difficulty and duration."""

    def __init__(self, temperature: float = 0.45) -> None:
        self.temperature = temperature

    def _build_system_prompt(self, profile: CandidateProfile) -> str:
        settings = get_settings()
        diff_spec = DIFFICULTY_LEVELS.get(profile.difficulty, DIFFICULTY_LEVELS["Medium"])
        total_questions = settings.compute_question_budget(
            profile.duration_minutes, profile.difficulty
        )
        resume_context = "None provided."
        if profile.resume_analysis:
            ra = profile.resume_analysis
            resume_context = (
                f"Summary: {ra.summary} | Skills: {', '.join(ra.extracted_skills[:12])} | "
                f"Projects: {', '.join(ra.projects[:5])}"
            )
        return INTERVIEWER_SYSTEM_PROMPT.format(
            candidate_name=profile.candidate_name,
            role=profile.role,
            experience_level=profile.experience_level,
            skills=", ".join(profile.skills) if profile.skills else "General software engineering",
            interview_type=profile.interview_type,
            difficulty=profile.difficulty,
            difficulty_depth=diff_spec.question_depth,
            follow_up_intensity=diff_spec.follow_up_intensity,
            duration_minutes=profile.duration_minutes,
            total_questions=total_questions,
            resume_context=resume_context,
        )

    def _select_next_stage(self, current_turn: int, total_questions: int, interview_type: str) -> str:
        if current_turn == 1:
            return "introduction"
        if current_turn >= total_questions:
            return "wrap_up"
        if "Behavioral" in interview_type and "Mixed" not in interview_type:
            return "behavioral"
        ratio = current_turn / max(1, total_questions)
        if ratio >= 0.72 and "Technical Deep Dive" not in interview_type:
            return "behavioral"
        return "technical"

    def generate_opening_question(self, profile: CandidateProfile) -> Dict[str, str]:
        """Generate the interviewer's greeting and opening question."""
        llm = get_llm(temperature=self.temperature, json_mode=True)
        system_msg = SystemMessage(content=self._build_system_prompt(profile))
        human_msg = HumanMessage(
            content=FIRST_QUESTION_INSTRUCTION.format(
                candidate_name=profile.candidate_name,
                duration_minutes=profile.duration_minutes,
                difficulty=profile.difficulty,
                interview_type=profile.interview_type,
                role=profile.role,
            )
        )
        response = llm.invoke([system_msg, human_msg])
        data = extract_json_object(str(response.content))
        return {
            "stage": str(data.get("stage", "introduction")),
            "reaction": "",
            "question": str(data.get("question", "")).strip(),
            "focus_area": str(data.get("focus_area", "Introduction")),
        }

    def generate_next_question(
        self,
        profile: CandidateProfile,
        transcript: List[TranscriptEntry],
        elapsed_seconds: float,
    ) -> Dict[str, str]:
        """Generate the next adaptive question or probing follow-up."""
        settings = get_settings()
        total_questions = settings.compute_question_budget(
            profile.duration_minutes, profile.difficulty
        )
        current_turn = len(transcript) + 1
        next_stage = self._select_next_stage(current_turn, total_questions, profile.interview_type)

        llm = get_llm(temperature=self.temperature, json_mode=True)
        system_msg = SystemMessage(content=self._build_system_prompt(profile))
        human_msg = HumanMessage(
            content=NEXT_QUESTION_INSTRUCTION.format(
                current_turn=current_turn,
                total_questions=total_questions,
                elapsed_minutes=elapsed_seconds / 60.0,
                duration_minutes=profile.duration_minutes,
                next_stage=next_stage,
                transcript=build_transcript_text(transcript),
                difficulty=profile.difficulty,
            )
        )
        response = llm.invoke([system_msg, human_msg])
        data = extract_json_object(str(response.content))
        return {
            "stage": str(data.get("stage", next_stage)),
            "reaction": str(data.get("reaction", "")).strip(),
            "question": str(data.get("question", "")).strip(),
            "focus_area": str(data.get("focus_area", next_stage.title())),
        }
