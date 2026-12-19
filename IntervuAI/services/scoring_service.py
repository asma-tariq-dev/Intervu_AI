"""Scoring analytics service using NumPy, Pandas, and Matplotlib."""

from __future__ import annotations

import io
from typing import Dict

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from models.schemas import EvaluationResult

DIMENSION_WEIGHTS: Dict[str, float] = {
    "technical_score": 0.30,
    "problem_solving_score": 0.25,
    "communication_score": 0.20,
    "confidence_score": 0.15,
    "behavioral_score": 0.10,
}


def calibrate_overall_score(evaluation: EvaluationResult) -> int:
    """Compute a deterministic weighted overall score using NumPy."""
    scores = np.array(
        [
            evaluation.technical_score,
            evaluation.problem_solving_score,
            evaluation.communication_score,
            evaluation.confidence_score,
            evaluation.behavioral_score,
        ],
        dtype=float,
    )
    weights = np.array(
        [
            DIMENSION_WEIGHTS["technical_score"],
            DIMENSION_WEIGHTS["problem_solving_score"],
            DIMENSION_WEIGHTS["communication_score"],
            DIMENSION_WEIGHTS["confidence_score"],
            DIMENSION_WEIGHTS["behavioral_score"],
        ],
        dtype=float,
    )
    weighted = float(np.dot(scores, weights))
    # Blend slightly with holistic LLM judgment while clamping strictly to [0, 100]
    blended = 0.75 * weighted + 0.25 * float(evaluation.overall_score)
    return int(np.clip(round(blended), 0, 100))


def scores_to_dataframe(evaluation: EvaluationResult) -> pd.DataFrame:
    """Build a Pandas DataFrame summarizing dimension scores and weights."""
    rows = [
        {"Dimension": "Technical", "Score": evaluation.technical_score, "Weight": "30%"},
        {"Dimension": "Problem Solving", "Score": evaluation.problem_solving_score, "Weight": "25%"},
        {"Dimension": "Communication", "Score": evaluation.communication_score, "Weight": "20%"},
        {"Dimension": "Confidence", "Score": evaluation.confidence_score, "Weight": "15%"},
        {"Dimension": "Behavioral", "Score": evaluation.behavioral_score, "Weight": "10%"},
    ]
    df = pd.DataFrame(rows)
    df["Tier"] = pd.cut(
        df["Score"],
        bins=[-1, 49, 69, 84, 100],
        labels=["Needs Focus", "Developing", "Proficient", "Strong"],
    )
    return df


def compute_score_statistics(evaluation: EvaluationResult) -> Dict[str, float]:
    """Return basic NumPy summary statistics across the 5 interview competencies."""
    values = np.array(
        [
            evaluation.technical_score,
            evaluation.problem_solving_score,
            evaluation.communication_score,
            evaluation.confidence_score,
            evaluation.behavioral_score,
        ],
        dtype=float,
    )
    return {
        "mean": round(float(np.mean(values)), 1),
        "std": round(float(np.std(values)), 1),
        "min": float(np.min(values)),
        "max": float(np.max(values)),
    }


def render_radar_chart_png(evaluation: EvaluationResult, dark_mode: bool = True) -> bytes:
    """Render a crisp 5-axis radar chart as PNG bytes for Streamlit and ReportLab PDF."""
    labels = ["Technical", "Problem Solving", "Communication", "Confidence", "Behavioral"]
    values = [
        evaluation.technical_score,
        evaluation.problem_solving_score,
        evaluation.communication_score,
        evaluation.confidence_score,
        evaluation.behavioral_score,
    ]
    angles = np.linspace(0, 2 * np.pi, len(labels), endpoint=False).tolist()
    values_closed = values + values[:1]
    angles_closed = angles + angles[:1]

    bg = "#0B1020" if dark_mode else "#FFFFFF"
    fg = "#E2E8F0" if dark_mode else "#0F172A"
    grid = "#334155" if dark_mode else "#CBD5E1"
    line_color = "#60A5FA" if dark_mode else "#4F46E5"
    fill_color = "#818CF8" if dark_mode else "#6366F1"

    fig, ax = plt.subplots(figsize=(5.4, 4.6), subplot_kw=dict(polar=True))
    fig.patch.set_facecolor(bg)
    ax.set_facecolor(bg)

    ax.set_theta_offset(np.pi / 2)
    ax.set_theta_direction(-1)
    ax.set_xticks(angles)
    ax.set_xticklabels(labels, color=fg, fontsize=10, fontweight="bold")
    ax.set_ylim(0, 100)
    ax.set_yticks([25, 50, 75, 100])
    ax.set_yticklabels(["25", "50", "75", "100"], color=grid, fontsize=8)
    ax.grid(color=grid, linestyle="--", linewidth=0.7, alpha=0.7)
    ax.spines["polar"].set_color(grid)

    ax.plot(angles_closed, values_closed, color=line_color, linewidth=2.2)
    ax.fill(angles_closed, values_closed, color=fill_color, alpha=0.28)
    ax.scatter(angles, values, color=line_color, s=36, zorder=4)

    buf = io.BytesIO()
    fig.tight_layout(pad=1.2)
    fig.savefig(buf, format="png", dpi=180, facecolor=bg)
    plt.close(fig)
    buf.seek(0)
    return buf.read()
