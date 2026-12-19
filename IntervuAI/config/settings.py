"""Configuration and runtime settings for IntervuAI."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

# Load local .env if present (never hardcode API keys)
load_dotenv(dotenv_path=BASE_DIR / ".env", override=False)


@dataclass(frozen=True)
class DifficultySpec:
    """Calibration parameters for interview difficulty levels."""

    label: str
    question_depth: str
    follow_up_intensity: str
    scoring_strictness: str
    target_questions_per_10min: int
    description: str


DIFFICULTY_LEVELS: Dict[str, DifficultySpec] = {
    "Easy": DifficultySpec(
        label="Easy",
        question_depth="Core fundamentals, practical syntax, clear definitions, and structured walkthroughs.",
        follow_up_intensity="Light, supportive clarifying follow-ups to encourage complete answers.",
        scoring_strictness="Fair foundational rubric rewarding clear reasoning and solid basics.",
        target_questions_per_10min=4,
        description="Foundational concepts, guided behavioral prompts, and practical day-to-day scenarios.",
    ),
    "Medium": DifficultySpec(
        label="Medium",
        question_depth="Applied engineering trade-offs, debugging, performance optimization, and system behavior.",
        follow_up_intensity="Targeted probing follow-ups asking 'why', edge cases, and production impact.",
        scoring_strictness="Industry-standard mid-to-senior bar evaluating depth, clarity, and structure.",
        target_questions_per_10min=3,
        description="Real-world trade-offs, architecture reasoning, debugging, and ownership-focused behavioral depth.",
    ),
    "Hard": DifficultySpec(
        label="Hard",
        question_depth="Staff-level architecture, distributed failure modes, algorithmic complexity, and scale limits.",
        follow_up_intensity="Relentless adversarial follow-ups testing bottleneck analysis and decision justification.",
        scoring_strictness="Strict top-tier bar penalizing vague buzzwords, hand-waving, or missing trade-offs.",
        target_questions_per_10min=3,
        description="High-bar deep dives into scale, internals, fault tolerance, ambiguity, and executive communication.",
    ),
}

# Candidate-selectable interview durations (minutes)
ALLOWED_DURATIONS: List[int] = [10, 15, 20, 30, 45]

INTERVIEW_TYPES: List[str] = [
    "Mixed (Technical + Behavioral)",
    "Technical Deep Dive",
    "System Design & Architecture",
    "Behavioral & Leadership",
    "AI / ML Engineering",
]

EXPERIENCE_LEVELS: List[str] = [
    "Intern / Entry Level (0-1 yrs)",
    "Junior Engineer (1-3 yrs)",
    "Mid-Level Engineer (3-5 yrs)",
    "Senior Engineer (5-8 yrs)",
    "Staff / Principal (8+ yrs)",
]

DEFAULT_ROLES: List[str] = [
    "Software Engineer",
    "Python Backend Engineer",
    "AI / ML Engineer",
    "Data Scientist",
    "Full-Stack Engineer",
    "DevOps / Cloud Engineer",
    "Frontend Engineer",
    "System Architect",
]


@dataclass
class Settings:
    """Environment-backed runtime configuration."""

    app_name: str = "IntervuAI"
    tagline: str = "AI Voice Interview Simulator & Career Improvement Platform"
    llm_provider: str = field(default_factory=lambda: os.getenv("LLM_PROVIDER", "groq").strip().lower())
    groq_api_key: str = field(default_factory=lambda: os.getenv("GROQ_API_KEY", "").strip())
    openai_api_key: str = field(default_factory=lambda: os.getenv("OPENAI_API_KEY", "").strip())
    grok_api_key: str = field(default_factory=lambda: os.getenv("GROK_API_KEY", "").strip())
    grok_base_url: str = field(default_factory=lambda: os.getenv("GROK_BASE_URL", "https://api.x.ai/v1").strip())
    groq_model: str = field(default_factory=lambda: os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip())
    openai_model: str = field(default_factory=lambda: os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip())
    grok_model: str = field(default_factory=lambda: os.getenv("GROK_MODEL", "grok-2-latest").strip())
    speech_language: str = field(default_factory=lambda: os.getenv("SPEECH_LANGUAGE", "en-US").strip())
    enable_tts_audio: bool = field(
        default_factory=lambda: os.getenv("ENABLE_TTS_AUDIO", "true").strip().lower() == "true"
    )
    allowed_durations: List[int] = field(default_factory=lambda: list(ALLOWED_DURATIONS))
    data_dir: Path = DATA_DIR

    def has_active_key(self) -> bool:
        """Return True when at least one configured LLM API key is populated."""
        return bool(self.groq_api_key or self.openai_api_key or self.grok_api_key)

    def resolved_provider(self) -> str:
        """Determine the best available provider based on configured env keys."""
        if self.llm_provider == "groq" and self.groq_api_key:
            return "groq"
        if self.llm_provider == "openai" and self.openai_api_key:
            return "openai"
        if self.llm_provider == "grok" and self.grok_api_key:
            return "grok"
        if self.groq_api_key:
            return "groq"
        if self.openai_api_key:
            return "openai"
        if self.grok_api_key:
            return "grok"
        return self.llm_provider or "groq"

    def compute_question_budget(self, duration_minutes: int, difficulty: str) -> int:
        """Calculate the total interview question budget from duration and difficulty."""
        spec = DIFFICULTY_LEVELS.get(difficulty, DIFFICULTY_LEVELS["Medium"])
        raw = round((duration_minutes / 10.0) * spec.target_questions_per_10min)
        return max(3, min(raw, 18))


def get_settings() -> Settings:
    """Return a freshly loaded Settings object reflecting current environment."""
    load_dotenv(dotenv_path=BASE_DIR / ".env", override=False)
    return Settings()
