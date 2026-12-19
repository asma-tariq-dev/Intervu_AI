"""Resource Agent recommending high-signal courses, docs, books, YouTube, and practice platforms."""

from __future__ import annotations

from langchain_core.messages import HumanMessage, SystemMessage

from agents.llm import get_llm
from models.schemas import CandidateProfile, CategorizedResources, EvaluationResult
from utils.helpers import extract_json_object

RESOURCE_PROMPT = """You are a senior technical learning curator for IntervuAI.
Recommend verified, high-quality learning resources for:
- Role: {role}
- Skills: {skills}
- Skill Gaps: {skill_gaps}
- Weaknesses: {weaknesses}

Provide 2-3 resources in EACH of the five categories:
courses, documentation, books, youtube, coding_platforms.

Use real, well-known resources and official URLs (e.g., Python docs, Scikit-learn docs,
Hugging Face Course, DeepLearning.AI, Automate The Boring Stuff, HackerRank, LeetCode,
System Design Primer, Designing Data-Intensive Applications).

Return ONLY valid JSON:
{{
  "courses": [{{"name": "", "platform": "", "url": "https://...", "category": "Course", "why_recommended": ""}}],
  "documentation": [{{"name": "", "platform": "", "url": "https://...", "category": "Documentation", "why_recommended": ""}}],
  "books": [{{"name": "", "platform": "", "url": "https://...", "category": "Book", "why_recommended": ""}}],
  "youtube": [{{"name": "", "platform": "YouTube", "url": "https://...", "category": "YouTube", "why_recommended": ""}}],
  "coding_platforms": [{{"name": "", "platform": "", "url": "https://...", "category": "Practice", "why_recommended": ""}}]
}}
"""


class ResourceAgent:
    """Curates multi-category learning resources mapped directly to detected skill gaps."""

    def __init__(self, temperature: float = 0.25) -> None:
        self.temperature = temperature

    def recommend(
        self,
        profile: CandidateProfile,
        evaluation: EvaluationResult,
    ) -> CategorizedResources:
        """Return categorized learning resources tailored to the candidate."""
        llm = get_llm(temperature=self.temperature, json_mode=True)
        system_msg = SystemMessage(
            content=RESOURCE_PROMPT.format(
                role=profile.role,
                skills=", ".join(profile.skills) or profile.role,
                skill_gaps=", ".join(evaluation.skill_gaps) or "Core engineering fundamentals",
                weaknesses=", ".join(evaluation.weaknesses) or "Interview storytelling and depth",
            )
        )
        response = llm.invoke([system_msg, HumanMessage(content="Return the categorized resources JSON.")])
        raw = extract_json_object(str(response.content))
        return CategorizedResources(**raw)
