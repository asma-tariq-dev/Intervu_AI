"""Evaluation Agent producing strict, evidence-backed JSON scores."""

from __future__ import annotations

from typing import List

from langchain_core.messages import HumanMessage, SystemMessage

from agents.llm import get_llm
from config.settings import DIFFICULTY_LEVELS
from models.schemas import CandidateProfile, EvaluationResult, TranscriptEntry
from prompts.evaluation_prompt import EVALUATION_SYSTEM_PROMPT, EVALUATION_USER_PROMPT
from services.scoring_service import calibrate_overall_score
from utils.helpers import build_transcript_text, extract_json_object


class EvaluatorAgent:
    """Analyzes the full interview transcript and returns structured EvaluationResult."""

    def __init__(self, temperature: float = 0.1) -> None:
        self.temperature = temperature

    def evaluate(
        self,
        profile: CandidateProfile,
        transcript: List[TranscriptEntry],
    ) -> EvaluationResult:
        """Execute LLM evaluation across all 5 dimensions plus overall hiring recommendation."""
        if not transcript:
            raise ValueError("Cannot evaluate an empty interview transcript.")

        diff_spec = DIFFICULTY_LEVELS.get(profile.difficulty, DIFFICULTY_LEVELS["Medium"])
        llm = get_llm(temperature=self.temperature, json_mode=True)

        system_msg = SystemMessage(
            content=EVALUATION_SYSTEM_PROMPT.format(
                difficulty=profile.difficulty,
                scoring_strictness=diff_spec.scoring_strictness,
                role=profile.role,
                experience_level=profile.experience_level,
                skills=", ".join(profile.skills) if profile.skills else "General engineering",
                interview_type=profile.interview_type,
                duration_minutes=profile.duration_minutes,
            )
        )
        human_msg = HumanMessage(
            content=EVALUATION_USER_PROMPT.format(transcript=build_transcript_text(transcript))
        )

        response = llm.invoke([system_msg, human_msg])
        raw = extract_json_object(str(response.content))

        result = EvaluationResult(**raw)
        # Re-verify weighted overall score numerically via NumPy scoring service
        calibrated = calibrate_overall_score(result)
        result.overall_score = calibrated
        return result
