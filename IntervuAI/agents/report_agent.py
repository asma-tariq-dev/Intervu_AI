"""Report Agent synthesizing executive prose for the ReportLab PDF report."""

from __future__ import annotations

from langchain_core.messages import HumanMessage, SystemMessage

from agents.llm import get_llm
from models.schemas import CandidateProfile, EvaluationResult, FinalReportContent
from prompts.report_prompt import REPORT_SYSTEM_PROMPT
from utils.helpers import extract_json_object


class ReportAgent:
    """Generates executive report narrative sections for PDF export."""

    def __init__(self, temperature: float = 0.3) -> None:
        self.temperature = temperature

    def generate_report_content(
        self,
        profile: CandidateProfile,
        evaluation: EvaluationResult,
    ) -> FinalReportContent:
        """Synthesize structured executive summary and career advice JSON."""
        llm = get_llm(temperature=self.temperature, json_mode=True)
        system_msg = SystemMessage(
            content=REPORT_SYSTEM_PROMPT.format(
                candidate_name=profile.candidate_name,
                role=profile.role,
                experience_level=profile.experience_level,
                difficulty=profile.difficulty,
                duration_minutes=profile.duration_minutes,
                interview_type=profile.interview_type,
                overall_score=evaluation.overall_score,
                technical_score=evaluation.technical_score,
                confidence_score=evaluation.confidence_score,
                communication_score=evaluation.communication_score,
                behavioral_score=evaluation.behavioral_score,
                problem_solving_score=evaluation.problem_solving_score,
                hiring_recommendation=evaluation.hiring_recommendation,
                strengths="; ".join(evaluation.strengths) or "Clear engagement",
                weaknesses="; ".join(evaluation.weaknesses) or "Needs deeper examples",
                skill_gaps="; ".join(evaluation.skill_gaps) or "System trade-offs",
            )
        )
        response = llm.invoke(
            [system_msg, HumanMessage(content="Return the FinalReportContent JSON object only.")]
        )
        raw = extract_json_object(str(response.content))
        return FinalReportContent(**raw)
