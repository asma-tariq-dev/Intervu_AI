"""Roadmap Agent generating a personalized 6-week learning plan."""

from __future__ import annotations

from langchain_core.messages import HumanMessage, SystemMessage

from agents.llm import get_llm
from models.schemas import CandidateProfile, EvaluationResult, ImprovementRoadmap
from prompts.roadmap_prompt import ROADMAP_SYSTEM_PROMPT
from utils.helpers import extract_json_object


class RoadmapAgent:
    """Generates a 6-week structured improvement roadmap driven by evaluation gaps."""

    def __init__(self, temperature: float = 0.35) -> None:
        self.temperature = temperature

    def generate_roadmap(
        self,
        profile: CandidateProfile,
        evaluation: EvaluationResult,
    ) -> ImprovementRoadmap:
        """Build a 6-week learning roadmap tailored to weaknesses and target role."""
        llm = get_llm(temperature=self.temperature, json_mode=True)
        system_msg = SystemMessage(
            content=ROADMAP_SYSTEM_PROMPT.format(
                role=profile.role,
                experience_level=profile.experience_level,
                difficulty=profile.difficulty,
                overall_score=evaluation.overall_score,
                weaknesses="; ".join(evaluation.weaknesses) or "General depth optimization",
                skill_gaps="; ".join(evaluation.skill_gaps) or "System trade-offs and clarity",
                skills=", ".join(profile.skills) or profile.role,
            )
        )
        human_msg = HumanMessage(
            content="Generate the exact 6-week personalized roadmap JSON now."
        )
        response = llm.invoke([system_msg, human_msg])
        raw = extract_json_object(str(response.content))
        roadmap = ImprovementRoadmap(**raw)
        roadmap.weeks.sort(key=lambda w: w.week)
        return roadmap
