"""Shared utility helpers for JSON extraction, timing, and formatting."""

from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List


def extract_json_object(raw_text: str) -> Dict[str, Any]:
    """Extract and parse a JSON object from an LLM response string.

    Handles raw JSON, markdown fenced ```json blocks, or text containing a JSON object.
    Raises ValueError if no valid JSON object can be parsed.
    """
    if not raw_text or not raw_text.strip():
        raise ValueError("LLM returned an empty response where JSON was expected.")

    cleaned = raw_text.strip()

    # Strip markdown code fences if present
    fence_match = re.search(r"```(?:json)?\s*(\{[\s\S]*\})\s*```", cleaned, flags=re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    # Direct parse attempt
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    # Fallback: locate outermost braces
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        candidate = cleaned[start : end + 1]
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError as exc:
            raise ValueError(f"Failed to parse JSON payload from LLM output: {exc}") from exc

    raise ValueError("No valid JSON object found in LLM output.")


def parse_skills_input(skills_text: str) -> List[str]:
    """Parse comma- or newline-separated skills into a deduplicated list."""
    tokens = re.split(r"[,\n;]+", skills_text or "")
    seen = set()
    skills: List[str] = []
    for token in tokens:
        item = token.strip()
        key = item.lower()
        if item and key not in seen:
            seen.add(key)
            skills.append(item)
    return skills


def format_duration(seconds: float) -> str:
    """Format elapsed seconds as MM:SS."""
    total = max(0, int(round(seconds)))
    minutes, secs = divmod(total, 60)
    return f"{minutes:02d}:{secs:02d}"


def build_transcript_text(entries: List[Any]) -> str:
    """Serialize interview transcript entries into a clean prompt-ready block."""
    if not entries:
        return "No transcript entries recorded."

    blocks: List[str] = []
    for entry in entries:
        turn = getattr(entry, "turn_number", None) or entry.get("turn_number", 0)
        stage = getattr(entry, "stage", None) or entry.get("stage", "technical")
        question = getattr(entry, "question", None) or entry.get("question", "")
        answer = getattr(entry, "answer", None) or entry.get("answer", "")
        mode = getattr(entry, "input_mode", None) or entry.get("input_mode", "text")
        elapsed = getattr(entry, "elapsed_seconds", None) or entry.get("elapsed_seconds", 0.0)
        blocks.append(
            f"[Turn {turn} | Stage: {stage} | Mode: {mode} | Time: {format_duration(elapsed)}]\n"
            f"Interviewer: {question}\n"
            f"Candidate: {answer}"
        )
    return "\n\n".join(blocks)


def safe_filename(name: str, suffix: str = ".pdf") -> str:
    """Convert an arbitrary string into a filesystem-safe filename."""
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", (name or "candidate").strip()).strip("_").lower()
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    return f"intervuai_report_{slug or 'candidate'}_{timestamp}{suffix}"


def save_session_json(data: Dict[str, Any], directory: Path, candidate_name: str) -> Path:
    """Persist an interview session JSON artifact into data/."""
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / safe_filename(candidate_name, suffix=".json")
    path.write_text(json.dumps(data, indent=2, default=str), encoding="utf-8")
    return path
