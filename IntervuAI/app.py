"""IntervuAI — AI Voice Interview Simulator & Career Improvement Platform.

Pure Python & Streamlit application matching the exact 4-page layout:
  Home | Interview | Evaluation | Roadmap  (+ PDF Report view)

Zero HTML/JS/React files required. Run with:
    python -m streamlit run app.py
"""

from __future__ import annotations

import base64
import html
import time
from pathlib import Path
from typing import List

import streamlit as st
from audio_recorder_streamlit import audio_recorder

from agents.interviewer_agent import InterviewerAgent
from agents.llm import LLMConfigurationError
from config.settings import (
    ALLOWED_DURATIONS,
    DEFAULT_ROLES,
    DIFFICULTY_LEVELS,
    EXPERIENCE_LEVELS,
    INTERVIEW_TYPES,
    get_settings,
)
from models.schemas import CandidateProfile, TranscriptEntry
from services.resume_service import analyze_resume
from services.scoring_service import render_radar_chart_png
from services.voice_service import synthesize_speech_mp3, transcribe_audio_bytes
from utils.helpers import (
    format_duration,
    parse_skills_input,
    safe_filename,
    save_session_json,
)
from workflow.graph import run_evaluation_pipeline

BASE_DIR = Path(__file__).resolve().parent
HERO_IMG_PATH = BASE_DIR / "assets" / "hero_studio.jpg"
AVATAR_IMG_PATH = BASE_DIR / "assets" / "interviewer_avatar.jpg"

st.set_page_config(
    page_title="IntervuAI — AI Voice Interview Simulator",
    page_icon="🎙️",
    layout="wide",
    initial_sidebar_state="collapsed",
)


def _img_data_uri(path: Path) -> str:
    """Encode a local asset image as a base64 URI for Streamlit styling."""
    if not path.exists():
        return ""
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:image/jpeg;base64,{encoded}"


def _esc(text: object) -> str:
    return html.escape(str(text or ""))


def _score_color(score: int) -> str:
    if score >= 80:
        return "#34D399"
    if score >= 65:
        return "#A5B4FC"
    if score >= 50:
        return "#FBBF24"
    return "#FB7185"


def _bar_color(score: int) -> str:
    if score >= 80:
        return "#10B981"
    if score >= 65:
        return "#6366F1"
    if score >= 50:
        return "#F59E0B"
    return "#F43F5E"


def _inject_theme() -> None:
    st.markdown(
        """
        <style>
          @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap');

          /* Hide default Streamlit chrome so layout matches the 3-zone top bar cleanly */
          [data-testid="stSidebar"], [data-testid="collapsedControl"],
          header[data-testid="stHeader"], #MainMenu, footer {
            display: none !important;
          }

          .stApp {
            background:
              radial-gradient(ellipse 68% 55% at 50% 0%, rgba(59,130,246,0.18), rgba(124,58,237,0.08) 45%, transparent 78%),
              #060913;
            color: #EEF2FF;
            font-family: 'DM Sans', system-ui, sans-serif;
          }

          .block-container {
            max-width: 1240px !important;
            padding-top: 1.15rem !important;
            padding-bottom: 3rem !important;
          }

          h1, h2, h3, h4, h5 {
            font-family: 'Plus Jakarta Sans', system-ui, sans-serif !important;
            color: #FFFFFF;
          }

          .glass-card {
            background: linear-gradient(145deg, rgba(17,25,45,0.74), rgba(11,16,31,0.66));
            border: 1px solid rgba(148,163,184,0.16);
            border-radius: 16px;
            padding: 1.5rem;
            backdrop-filter: blur(16px);
          }

          .glass-card-strong {
            background: linear-gradient(155deg, rgba(20,30,56,0.88), rgba(10,15,29,0.84));
            border: 1px solid rgba(129,140,248,0.24);
            border-radius: 16px;
            padding: 1.6rem;
            backdrop-filter: blur(20px);
          }

          .hero-shell {
            position: relative;
            border-radius: 18px;
            overflow: hidden;
            border: 1px solid rgba(100,116,139,0.38);
            min-height: 440px;
            display: flex;
            align-items: center;
            background-color: #060913;
            background-size: cover;
            background-position: center;
            margin-bottom: 2.5rem;
          }

          .hero-scrim {
            background: linear-gradient(90deg, rgba(6,9,19,0.96) 0%, rgba(6,9,19,0.82) 56%, rgba(6,9,19,0.44) 100%);
            width: 100%;
            height: 100%;
            padding: 3.75rem 3.5rem;
          }

          .accent-text {
            background: linear-gradient(135deg, #60A5FA 0%, #818CF8 50%, #C084FC 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
          }

          .brand-wordmark {
            font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
            font-size: 1.2rem;
            font-weight: 700;
            color: #FFFFFF;
            letter-spacing: -0.02em;
            padding-top: 0.35rem;
          }

          .stButton > button, .stDownloadButton > button {
            border-radius: 10px !important;
            font-weight: 600 !important;
            font-size: 0.86rem !important;
            transition: opacity 0.15s ease, border-color 0.15s ease !important;
            white-space: nowrap !important;
          }

          .stButton > button[kind="primary"], .stDownloadButton > button[kind="primary"] {
            background: linear-gradient(135deg, #3B82F6 0%, #6366F1 55%, #8B5CF6 100%) !important;
            border: none !important;
            color: #FFFFFF !important;
          }

          .stButton > button[kind="secondary"] {
            background: rgba(15,23,42,0.6) !important;
            border: 1px solid rgba(71,85,105,0.75) !important;
            color: #E2E8F0 !important;
          }

          .nav-wrap .stButton > button[kind="secondary"] {
            background: transparent !important;
            border: none !important;
            color: #94A3B8 !important;
            font-weight: 500 !important;
            padding: 0.35rem 0.65rem !important;
          }

          .nav-wrap-active .stButton > button[kind="secondary"] {
            background: transparent !important;
            border: none !important;
            border-bottom: 2px solid #818CF8 !important;
            border-radius: 0 !important;
            color: #FFFFFF !important;
            font-weight: 600 !important;
            padding: 0.35rem 0.65rem !important;
          }

          .mono-num {
            font-family: 'JetBrains Mono', ui-monospace, monospace;
            font-variant-numeric: tabular-nums;
          }

          .kpi-box {
            background: linear-gradient(145deg, rgba(17,25,45,0.74), rgba(11,16,31,0.66));
            border: 1px solid rgba(148,163,184,0.16);
            border-radius: 12px;
            padding: 1.05rem 1.15rem;
          }

          .progress-track {
            width: 100%;
            height: 7px;
            background: rgba(30,41,59,0.92);
            border-radius: 999px;
            overflow: hidden;
          }

          .progress-fill {
            height: 100%;
            border-radius: 999px;
          }

          .top-divider {
            border-bottom: 1px solid rgba(30,41,59,0.85);
            margin: 0.65rem 0 2rem 0;
          }

          .app-footer {
            border-top: 1px solid rgba(30,41,59,0.75);
            margin-top: 3.5rem;
            padding-top: 1.35rem;
            color: #64748B;
            font-size: 0.78rem;
          }
        </style>
        """,
        unsafe_allow_html=True,
    )


def _init_state() -> None:
    defaults = {
        "page": "Home",
        "profile": None,
        "transcript": [],
        "current_prompt": None,
        "interview_started_at": None,
        "total_questions": 6,
        "result_bundle": None,
        "resume_analysis": None,
        "last_tts_bytes": None,
        "tts_enabled": True,
        "setup_difficulty": "Medium",
        "setup_duration": 15,
    }
    for k, v in defaults.items():
        if k not in st.session_state:
            st.session_state[k] = v


def _navigate(target: str) -> None:
    if (
        target == "Interview"
        and st.session_state.page != "Interview Room"
        and st.session_state.current_prompt
        and not st.session_state.result_bundle
    ):
        st.session_state.page = "Interview Room"
    else:
        st.session_state.page = target
    st.rerun()


def _render_top_bar() -> None:
    """Exact 3-zone top navigation bar: Wordmark | 4 Links | 1 Primary CTA."""
    active_page = st.session_state.page
    brand_col, nav_col, cta_col = st.columns([2.2, 5.6, 2.2], vertical_alignment="center")

    with brand_col:
        st.markdown('<div class="brand-wordmark">IntervuAI</div>', unsafe_allow_html=True)

    with nav_col:
        nav_cols = st.columns(4)
        nav_items = [
            ("Home", active_page == "Home"),
            ("Interview", active_page in ("Interview", "Interview Room")),
            ("Evaluation", active_page == "Evaluation"),
            ("Roadmap", active_page in ("Roadmap", "Report")),
        ]
        for idx, (label, is_active) in enumerate(nav_items):
            with nav_cols[idx]:
                cls = "nav-wrap-active" if is_active else "nav-wrap"
                st.markdown(f'<div class="{cls}">', unsafe_allow_html=True)
                if st.button(label, key=f"nav_{label}", use_container_width=True):
                    _navigate(label)
                st.markdown("</div>", unsafe_allow_html=True)

    with cta_col:
        if st.session_state.result_bundle and st.session_state.profile:
            if st.button("PDF Report", key="top_cta_pdf", type="primary", use_container_width=True):
                st.session_state.page = "Report"
                st.rerun()
        else:
            if st.button("Start Interview", key="top_cta_start", type="primary", use_container_width=True):
                st.session_state.page = "Interview"
                st.rerun()

    st.markdown('<div class="top-divider"></div>', unsafe_allow_html=True)


def _complete_and_evaluate(
    profile: CandidateProfile,
    transcript: List[TranscriptEntry],
    settings,
) -> None:
    try:
        with st.spinner(
            "Evaluating your transcript against the rubric, building your 6-week roadmap, and synthesizing your PDF dossier..."
        ):
            bundle = run_evaluation_pipeline({"profile": profile, "transcript": transcript})
            st.session_state.result_bundle = bundle
            st.session_state.interview_started_at = None
            save_session_json(
                {
                    "profile": profile.model_dump(),
                    "transcript": [t.model_dump() for t in transcript],
                    "evaluation": bundle["evaluation"].model_dump(),
                    "roadmap": bundle["roadmap"].model_dump(),
                },
                settings.data_dir,
                profile.candidate_name,
            )
            st.session_state.page = "Evaluation"
            st.rerun()
    except Exception as exc:
        st.error(f"Evaluation pipeline failed: {exc}")


# ---------------------------------------------------------------------------
# 1. Home Page (Exact match: Hero + How It Works, zero Tech Stack or extras)
# ---------------------------------------------------------------------------
def page_home() -> None:
    hero_uri = _img_data_uri(HERO_IMG_PATH)
    bg_style = f"background-image: url('{hero_uri}');" if hero_uri else ""
    st.markdown(
        f"""
        <div class="hero-shell" style="{bg_style}">
          <div class="hero-scrim">
            <p style="font-size:0.78rem;font-weight:500;color:#A5B4FC;margin-bottom:1.1rem;">
              AI Voice Interview Simulator · Career Improvement Platform
            </p>
            <h1 style="font-size:3.1rem;line-height:1.08;font-weight:700;max-width:660px;margin:0 0 1.25rem 0;letter-spacing:-0.025em;">
              Practice realistic interviews built for <span class="accent-text">senior hiring bars</span>
            </h1>
            <p style="font-size:1.05rem;line-height:1.65;color:#CBD5E1;max-width:560px;margin:0 0 1.5rem 0;">
              Run adaptive 10 to 45 minute voice interviews across Easy, Medium, and Hard difficulty
              tiers. Powered by strict rubric scoring, resume context, a personalized 6-week roadmap,
              and downloadable PDF reports.
            </p>
            <p style="font-size:0.78rem;color:#94A3B8;margin:0;">
              Durations: 10 · 15 · 20 · 30 · 45 min &nbsp;/&nbsp; Difficulty: Easy · Medium · Hard
            </p>
          </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    cta_left, _ = st.columns([2.1, 7.9])
    with cta_left:
        if st.button("Start Interview →", key="hero_start_btn", type="primary", use_container_width=True):
            st.session_state.page = "Interview"
            st.rerun()

    st.markdown("<div style='height:2.4rem;'></div>", unsafe_allow_html=True)
    st.markdown(
        """
        <p style="font-size:0.78rem;font-weight:500;color:#A5B4FC;margin-bottom:0.3rem;">How It Works</p>
        <h2 style="font-size:1.85rem;font-weight:600;margin:0 0 1.35rem 0;letter-spacing:-0.02em;">
          From resume upload to PDF career dossier
        </h2>
        """,
        unsafe_allow_html=True,
    )

    steps = [
        (
            "01. Calibrate & Resume",
            "Select role, experience, Easy / Medium / Hard difficulty, duration (10 to 45 min), and optional resume.",
        ),
        (
            "02. Voice or Text Interview",
            "Answer a realistic senior interviewer using microphone speech-to-text or seamless text fallback.",
        ),
        (
            "03. Real Rubric Evaluation",
            "Receive evidence-backed scores across Technical, Problem Solving, Communication, Confidence, and Behavioral.",
        ),
        (
            "04. 6-Week Roadmap & PDF",
            "Get a targeted weekly study plan, verified resources, and a downloadable multi-page PDF report.",
        ),
    ]
    cols = st.columns(4)
    for col, (title, desc) in zip(cols, steps):
        with col:
            st.markdown(
                f"""
                <div class="glass-card" style="min-height:170px;">
                  <h3 style="font-size:1rem;font-weight:600;margin:0 0 0.65rem 0;">{_esc(title)}</h3>
                  <p style="font-size:0.86rem;line-height:1.6;color:#94A3B8;margin:0;">{_esc(desc)}</p>
                </div>
                """,
                unsafe_allow_html=True,
            )


# ---------------------------------------------------------------------------
# 2. Interview Setup Page
# ---------------------------------------------------------------------------
def page_setup(settings) -> None:
    st.markdown(
        """
        <p style="font-size:0.78rem;font-weight:500;color:#A5B4FC;margin-bottom:0.25rem;">Interview Setup</p>
        <h1 style="font-size:2rem;font-weight:700;margin:0 0 0.35rem 0;">Configure your interview session</h1>
        <p style="font-size:0.9rem;color:#94A3B8;margin-bottom:1.75rem;">
          Choose your role, difficulty tier, and duration. The AI interviewer and evaluation rubric
          adapt automatically to every parameter below.
        </p>
        """,
        unsafe_allow_html=True,
    )

    left, right = st.columns([1.35, 1], gap="large")

    with left:
        with st.container(border=True):
            c1, c2 = st.columns(2)
            with c1:
                candidate_name = st.text_input("Candidate Name", value="", placeholder="e.g. Jordan Lee")
            with c2:
                selected_role = st.selectbox("Target Job Role", DEFAULT_ROLES + ["Custom Role"], index=1)

            custom_role = ""
            if selected_role == "Custom Role":
                custom_role = st.text_input("Custom Role Title", placeholder="e.g. Staff Security Engineer")

            c3, c4 = st.columns(2)
            with c3:
                experience_level = st.selectbox("Experience Level", EXPERIENCE_LEVELS, index=2)
            with c4:
                interview_type = st.selectbox("Interview Type", INTERVIEW_TYPES, index=0)

            skills_text = st.text_area(
                "Skills / Domain (comma-separated)",
                value="Python, FastAPI, PostgreSQL, System Design, Distributed Caching",
                height=100,
            )

            st.markdown("#### Resume Analyzer (Optional)")
            st.caption("Upload a PDF or TXT resume to tailor questions to your real projects and skills.")
            uploaded = st.file_uploader(
                "Upload Resume", type=["pdf", "txt", "md"], label_visibility="collapsed"
            )
            if uploaded is not None:
                if st.button("Analyze Resume with PyMuPDF", key="analyze_resume_btn"):
                    with st.spinner("Extracting resume skills and projects..."):
                        try:
                            ra = analyze_resume(uploaded.getvalue(), uploaded.name)
                            st.session_state.resume_analysis = ra
                            st.success(f"Resume analyzed for {ra.candidate_name}")
                        except Exception as exc:
                            st.error(f"Resume analysis failed: {exc}")

            if st.session_state.resume_analysis:
                ra = st.session_state.resume_analysis
                st.info(
                    f"**{ra.candidate_name}** — {ra.summary}\n\n"
                    f"Detected skills: {' · '.join(ra.extracted_skills[:12])}"
                )

    with right:
        with st.container(border=True):
            st.markdown("**Difficulty Level**")
            d_cols = st.columns(3)
            for idx, lvl in enumerate(["Easy", "Medium", "Hard"]):
                with d_cols[idx]:
                    is_active = st.session_state.setup_difficulty == lvl
                    if st.button(
                        lvl,
                        key=f"diff_{lvl}",
                        type="primary" if is_active else "secondary",
                        use_container_width=True,
                    ):
                        st.session_state.setup_difficulty = lvl
                        st.rerun()
            difficulty = st.session_state.setup_difficulty
            st.caption(DIFFICULTY_LEVELS[difficulty].description)

            st.markdown("<div style='height:0.65rem;'></div>", unsafe_allow_html=True)
            st.markdown("**Interview Duration (Minutes)**")
            dur_cols = st.columns(5)
            for idx, dur in enumerate(ALLOWED_DURATIONS):
                with dur_cols[idx]:
                    is_active = st.session_state.setup_duration == dur
                    if st.button(
                        f"{dur}m",
                        key=f"dur_{dur}",
                        type="primary" if is_active else "secondary",
                        use_container_width=True,
                    ):
                        st.session_state.setup_duration = dur
                        st.rerun()
            duration_minutes = st.session_state.setup_duration
            planned_q = settings.compute_question_budget(duration_minutes, difficulty)
            st.caption(f"Selected: {duration_minutes} minutes · Minimum 10 min up to 45 min deep session")

            st.divider()
            st.markdown(
                f"""
                <div style="font-size:0.82rem;color:#CBD5E1;line-height:2;">
                  <div style="display:flex;justify-content:space-between;">
                    <span style="color:#94A3B8;">Planned Question Budget</span>
                    <span class="mono-num">{planned_q} questions</span>
                  </div>
                  <div style="display:flex;justify-content:space-between;">
                    <span style="color:#94A3B8;">Evaluation Bar</span>
                    <span style="color:#A5B4FC;font-weight:500;">{_esc(difficulty)} rubric</span>
                  </div>
                  <div style="display:flex;justify-content:space-between;">
                    <span style="color:#94A3B8;">Input Modes</span>
                    <span>Voice + Text Fallback</span>
                  </div>
                </div>
                """,
                unsafe_allow_html=True,
            )

            st.markdown("<div style='height:0.85rem;'></div>", unsafe_allow_html=True)
            if not settings.has_active_key():
                st.warning("Add GROQ_API_KEY, OPENAI_API_KEY, or GROK_API_KEY in `.env` before launching.")

            if st.button("Launch Interview Room →", key="launch_room_btn", type="primary", use_container_width=True):
                resolved_role = custom_role.strip() if selected_role == "Custom Role" else selected_role
                if not resolved_role:
                    st.error("Please specify a target job role.")
                    return
                profile = CandidateProfile(
                    candidate_name=candidate_name.strip() or "Candidate",
                    role=resolved_role,
                    experience_level=experience_level,
                    skills=parse_skills_input(skills_text),
                    interview_type=interview_type,
                    difficulty=difficulty,
                    duration_minutes=duration_minutes,
                    resume_analysis=st.session_state.resume_analysis,
                )
                try:
                    with st.spinner("Preparing senior AI interviewer..."):
                        opening = InterviewerAgent().generate_opening_question(profile)
                        tts = (
                            synthesize_speech_mp3(opening["question"])
                            if settings.enable_tts_audio and st.session_state.tts_enabled
                            else None
                        )
                except LLMConfigurationError as exc:
                    st.error(str(exc))
                    return
                except Exception as exc:
                    st.error(f"Could not start interview: {exc}")
                    return

                st.session_state.profile = profile
                st.session_state.transcript = []
                st.session_state.current_prompt = opening
                st.session_state.interview_started_at = time.time()
                st.session_state.total_questions = planned_q
                st.session_state.result_bundle = None
                st.session_state.last_tts_bytes = tts
                st.session_state.page = "Interview Room"
                st.rerun()


# ---------------------------------------------------------------------------
# 3. Live Interview Room Page
# ---------------------------------------------------------------------------
def page_interview_room(settings) -> None:
    profile: CandidateProfile | None = st.session_state.profile
    prompt = st.session_state.current_prompt
    if not profile or not prompt:
        st.warning("Configure your session in Interview first.")
        if st.button("Go to Interview Setup", type="primary"):
            st.session_state.page = "Interview"
            st.rerun()
        return

    elapsed = max(0.0, time.time() - (st.session_state.interview_started_at or time.time()))
    remaining = max(0.0, profile.duration_minutes * 60 - elapsed)
    turn_num = len(st.session_state.transcript) + 1
    total_q = st.session_state.total_questions
    pct = min(100, round(((turn_num - 1) / max(1, total_q)) * 100))

    rem_color = "#FBBF24" if remaining < 120 else "#A5B4FC"
    st.markdown(
        f"""
        <div class="glass-card" style="margin-bottom:1.4rem;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:1.5rem;margin-bottom:1rem;">
            <div>
              <p style="font-size:0.78rem;color:#94A3B8;margin:0 0 0.2rem 0;">
                {_esc(profile.role)} · {_esc(profile.difficulty)} difficulty · {_esc(profile.interview_type)}
              </p>
              <h2 style="font-size:1.3rem;font-weight:600;margin:0;">Live Interview Room</h2>
            </div>
            <div style="display:flex;gap:2.2rem;">
              <div><div style="font-size:0.72rem;color:#94A3B8;">Progress</div><div class="mono-num" style="font-size:0.95rem;font-weight:600;">{turn_num} / {total_q}</div></div>
              <div><div style="font-size:0.72rem;color:#94A3B8;">Elapsed</div><div class="mono-num" style="font-size:0.95rem;font-weight:600;">{format_duration(elapsed)}</div></div>
              <div><div style="font-size:0.72rem;color:#94A3B8;">Remaining</div><div class="mono-num" style="font-size:0.95rem;font-weight:600;color:{rem_color};">{format_duration(remaining)}</div></div>
            </div>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:{pct}%;background:linear-gradient(90deg,#3B82F6,#8B5CF6);"></div>
          </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    left, right = st.columns([1, 1.35], gap="large")
    avatar_uri = _img_data_uri(AVATAR_IMG_PATH)
    avatar_html = (
        f'<img src="{avatar_uri}" style="width:64px;height:64px;border-radius:12px;object-fit:cover;border:1px solid rgba(129,140,248,0.35);" />'
        if avatar_uri
        else ""
    )

    with left:
        reaction_html = (
            f'<p style="font-size:0.86rem;color:#94A3B8;font-style:italic;border-bottom:1px solid #1E293B;padding-bottom:0.9rem;margin-bottom:0.9rem;">"{_esc(prompt["reaction"])}"</p>'
            if prompt.get("reaction")
            else ""
        )
        st.markdown(
            f"""
            <div class="glass-card-strong">
              <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.15rem;">
                {avatar_html}
                <div>
                  <div style="font-size:1rem;font-weight:600;color:#FFFFFF;">Senior Interviewer</div>
                  <div style="font-size:0.78rem;color:#A5B4FC;">{_esc(prompt.get("stage", "technical").replace("_", " "))} · {_esc(prompt.get("focus_area", ""))}</div>
                </div>
              </div>
              {reaction_html}
              <p style="font-size:1.05rem;line-height:1.65;color:#FFFFFF;font-weight:500;margin:0;">{_esc(prompt["question"])}</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        if st.session_state.last_tts_bytes and st.session_state.tts_enabled:
            st.audio(st.session_state.last_tts_bytes, format="audio/mp3")

    with right:
        with st.container(border=True):
            v_head, v_btn = st.columns([2, 1], vertical_alignment="center")
            with v_head:
                st.markdown("**Your Response**")
                st.caption("Record with your microphone or type directly as fallback.")
            with v_btn:
                st.session_state.tts_enabled = st.toggle("Voice On", value=st.session_state.tts_enabled)

            audio_bytes = audio_recorder(text="Voice Input", icon_size="2x")
            voice_text = ""
            if audio_bytes:
                with st.spinner("Transcribing voice response..."):
                    tr_text, err = transcribe_audio_bytes(audio_bytes, language=settings.speech_language)
                    if tr_text:
                        voice_text = tr_text
                        st.success("Voice transcribed into the response box.")
                    elif err:
                        st.warning(err)

            answer_text = st.text_area(
                "Response Text",
                value=voice_text,
                height=190,
                key=f"answer_box_{turn_num}",
                placeholder="Structure your answer clearly: state your approach, walk through technical trade-offs, and include concrete production details...",
                label_visibility="collapsed",
            )
            mode = "voice" if voice_text and voice_text == answer_text.strip() else "text"

            b1, b2 = st.columns(2)
            with b1:
                if st.button("Finish & Evaluate", key="finish_eval_btn", use_container_width=True):
                    if answer_text.strip():
                        st.session_state.transcript.append(
                            TranscriptEntry(
                                turn_number=turn_num,
                                stage=prompt.get("stage", "technical"),
                                question=prompt["question"],
                                answer=answer_text.strip(),
                                input_mode=mode,
                                elapsed_seconds=elapsed,
                                interviewer_reaction=prompt.get("reaction", ""),
                            )
                        )
                    if not st.session_state.transcript:
                        st.warning("Answer at least one question before evaluating.")
                        return
                    _complete_and_evaluate(profile, st.session_state.transcript, settings)

            with b2:
                if st.button("Submit Answer →", key="submit_answer_btn", type="primary", use_container_width=True):
                    if not answer_text.strip():
                        st.warning("Please record or type your answer before submitting.")
                        return
                    st.session_state.transcript.append(
                        TranscriptEntry(
                            turn_number=turn_num,
                            stage=prompt.get("stage", "technical"),
                            question=prompt["question"],
                            answer=answer_text.strip(),
                            input_mode=mode,
                            elapsed_seconds=elapsed,
                            interviewer_reaction=prompt.get("reaction", ""),
                        )
                    )
                    if len(st.session_state.transcript) >= total_q or remaining <= 0:
                        _complete_and_evaluate(profile, st.session_state.transcript, settings)
                    else:
                        try:
                            with st.spinner("AI interviewer is thinking..."):
                                nxt = InterviewerAgent().generate_next_question(
                                    profile, st.session_state.transcript, elapsed
                                )
                                st.session_state.current_prompt = nxt
                                st.session_state.last_tts_bytes = (
                                    synthesize_speech_mp3(nxt["question"])
                                    if settings.enable_tts_audio and st.session_state.tts_enabled
                                    else None
                                )
                        except Exception as exc:
                            st.error(f"Could not generate next question: {exc}")
                            return
                        st.rerun()

    if st.session_state.transcript:
        st.markdown("<div style='height:1.25rem;'></div>", unsafe_allow_html=True)
        with st.container(border=True):
            st.markdown(f"**Session Transcript ({len(st.session_state.transcript)} answered)**")
            for item in st.session_state.transcript:
                st.markdown(
                    f"""
                    <div style="border-top:1px solid #1E293B;padding:0.85rem 0;">
                      <p style="font-size:0.75rem;color:#94A3B8;margin:0 0 0.25rem 0;">
                        Turn {item.turn_number} · {_esc(item.stage)} · {_esc(item.input_mode)} input ·
                        <span class="mono-num">{format_duration(item.elapsed_seconds)}</span>
                      </p>
                      <p style="font-size:0.88rem;color:#C7D2FE;font-weight:500;margin:0 0 0.3rem 0;">{_esc(item.question)}</p>
                      <p style="font-size:0.86rem;color:#CBD5E1;line-height:1.55;margin:0;">{_esc(item.answer)}</p>
                    </div>
                    """,
                    unsafe_allow_html=True,
                )


# ---------------------------------------------------------------------------
# 4. Evaluation Dashboard Page
# ---------------------------------------------------------------------------
def page_evaluation() -> None:
    bundle = st.session_state.result_bundle
    profile: CandidateProfile | None = st.session_state.profile
    if not bundle or not profile:
        st.markdown(
            """
            <div class="glass-card" style="text-align:center;max-width:600px;margin:3rem auto;padding:3rem;">
              <h2 style="margin:0 0 0.6rem 0;">No evaluation yet</h2>
              <p style="color:#94A3B8;font-size:0.9rem;margin:0;">
                Complete a live interview session to receive real evidence-based scoring, strengths,
                weaknesses, and skill gap analysis.
              </p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        _, mid, _ = st.columns([4, 2, 4])
        with mid:
            if st.button("Start Interview →", type="primary", use_container_width=True):
                st.session_state.page = "Interview"
                st.rerun()
        return

    ev = bundle["evaluation"]
    head_l, head_r1, head_r2 = st.columns([5.6, 2.2, 2.2], vertical_alignment="bottom")
    with head_l:
        st.markdown(
            f"""
            <p style="font-size:0.78rem;color:#94A3B8;margin:0 0 0.25rem 0;">
              {_esc(profile.candidate_name)} · {_esc(profile.role)} · {_esc(profile.difficulty)} difficulty · {profile.duration_minutes} min
            </p>
            <h1 style="font-size:2rem;font-weight:700;margin:0 0 0.25rem 0;">Evaluation Dashboard</h1>
            <p style="font-size:0.9rem;color:#A5B4FC;font-weight:500;margin:0;">
              Hiring Recommendation: {_esc(ev.hiring_recommendation)}
            </p>
            """,
            unsafe_allow_html=True,
        )
    with head_r1:
        if st.button("View 6-Week Roadmap →", use_container_width=True):
            st.session_state.page = "Roadmap"
            st.rerun()
    with head_r2:
        st.download_button(
            "Download PDF Report",
            data=bundle["pdf_bytes"],
            file_name=safe_filename(profile.candidate_name, ".pdf"),
            mime="application/pdf",
            type="primary",
            use_container_width=True,
        )

    st.markdown("<div style='height:1.2rem;'></div>", unsafe_allow_html=True)
    kpis = [
        ("Overall Score", ev.overall_score),
        ("Technical", ev.technical_score),
        ("Confidence", ev.confidence_score),
        ("Communication", ev.communication_score),
        ("Behavioral", ev.behavioral_score),
        ("Problem Solving", ev.problem_solving_score),
    ]
    k_cols = st.columns(6)
    for col, (label, val) in zip(k_cols, kpis):
        with col:
            st.markdown(
                f"""
                <div class="kpi-box">
                  <div style="font-size:0.73rem;color:#94A3B8;margin-bottom:0.45rem;">{_esc(label)}</div>
                  <div class="mono-num" style="font-size:1.55rem;font-weight:700;color:{_score_color(val)};">
                    {val}<span style="font-size:0.85rem;color:#64748B;font-weight:400;">/100</span>
                  </div>
                </div>
                """,
                unsafe_allow_html=True,
            )

    st.markdown("<div style='height:1.2rem;'></div>", unsafe_allow_html=True)
    left, right = st.columns([1, 1], gap="large")
    with left:
        with st.container(border=True):
            st.markdown("**Competency Radar Profile**")
            st.image(render_radar_chart_png(ev, dark_mode=True), use_container_width=True)

    with right:
        rows = [
            ("Technical", ev.technical_score, "30%"),
            ("Problem Solving", ev.problem_solving_score, "25%"),
            ("Communication", ev.communication_score, "20%"),
            ("Confidence", ev.confidence_score, "15%"),
            ("Behavioral", ev.behavioral_score, "10%"),
        ]
        bars_html = ""
        for name, score, wt in rows:
            bars_html += f"""
            <div style="margin-bottom:1.05rem;">
              <div style="display:flex;justify-content:space-between;font-size:0.86rem;margin-bottom:0.35rem;">
                <span style="color:#E2E8F0;font-weight:500;">{name} <span style="color:#64748B;font-size:0.75rem;">({wt})</span></span>
                <span class="mono-num" style="color:#FFFFFF;font-weight:600;">{score}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:{score}%;background:{_bar_color(score)};"></div>
              </div>
            </div>
            """
        st.markdown(
            f"""
            <div class="glass-card" style="height:100%;">
              <h3 style="font-size:1rem;font-weight:600;margin:0 0 1.2rem 0;">Dimension Breakdown</h3>
              {bars_html}
              <div style="border-top:1px solid #1E293B;padding-top:1rem;margin-top:0.75rem;">
                <div style="font-size:0.78rem;font-weight:600;color:#CBD5E1;margin-bottom:0.35rem;">Hiring Committee Summary</div>
                <p style="font-size:0.86rem;line-height:1.6;color:#CBD5E1;margin:0;">{_esc(ev.feedback)}</p>
              </div>
            </div>
            """,
            unsafe_allow_html=True,
        )

    st.markdown("<div style='height:1.2rem;'></div>", unsafe_allow_html=True)
    c1, c2, c3 = st.columns(3)
    for col, title, color, items in [
        (c1, "Strengths", "#34D399", ev.strengths),
        (c2, "Weaknesses", "#FBBF24", ev.weaknesses),
        (c3, "Missing Skills & Gaps", "#A5B4FC", ev.skill_gaps),
    ]:
        with col:
            li = "".join(
                f'<li style="margin-bottom:0.5rem;">{_esc(item)}</li>' for item in (items or ["None noted."])
            )
            st.markdown(
                f"""
                <div class="glass-card" style="height:100%;">
                  <h3 style="font-size:1rem;font-weight:600;color:{color};margin:0 0 0.75rem 0;">{title}</h3>
                  <ul style="font-size:0.86rem;color:#CBD5E1;line-height:1.55;padding-left:1.15rem;margin:0;">{li}</ul>
                </div>
                """,
                unsafe_allow_html=True,
            )

    if ev.question_feedback:
        st.markdown("<div style='height:1.2rem;'></div>", unsafe_allow_html=True)
        with st.container(border=True):
            st.markdown("**Turn-by-Turn Evaluation Notes**")
            for note in ev.question_feedback:
                st.write(f"• {note}")


# ---------------------------------------------------------------------------
# 5. Roadmap & Resources Page
# ---------------------------------------------------------------------------
def page_roadmap() -> None:
    bundle = st.session_state.result_bundle
    profile: CandidateProfile | None = st.session_state.profile
    if not bundle or not profile:
        st.markdown(
            """
            <div class="glass-card" style="text-align:center;max-width:600px;margin:3rem auto;padding:3rem;">
              <h2 style="margin:0 0 0.6rem 0;">No roadmap generated yet</h2>
              <p style="color:#94A3B8;font-size:0.9rem;margin:0;">
                Finish an interview evaluation to unlock your personalized 6-week learning roadmap and curated resource library.
              </p>
            </div>
            """,
            unsafe_allow_html=True,
        )
        _, mid, _ = st.columns([4, 2, 4])
        with mid:
            if st.button("Start Interview →", type="primary", use_container_width=True):
                st.session_state.page = "Interview"
                st.rerun()
        return

    roadmap = bundle["roadmap"]
    resources = bundle["resources"]
    ev = bundle["evaluation"]

    hl, hr = st.columns([7.5, 2.5], vertical_alignment="bottom")
    with hl:
        st.markdown(
            f"""
            <p style="font-size:0.78rem;color:#94A3B8;margin:0 0 0.25rem 0;">
              Tailored for {_esc(profile.role)} · Overall Score {ev.overall_score}/100
            </p>
            <h1 style="font-size:2rem;font-weight:700;margin:0;">Personalized 6-Week Improvement Roadmap</h1>
            """,
            unsafe_allow_html=True,
        )
    with hr:
        if st.button("Open PDF Report →", type="primary", use_container_width=True):
            st.session_state.page = "Report"
            st.rerun()

    st.markdown("<div style='height:1.1rem;'></div>", unsafe_allow_html=True)
    for week in roadmap.weeks:
        with st.expander(f"Week {week.week}: {week.title}", expanded=(week.week == 1)):
            c1, c2 = st.columns(2)
            with c1:
                st.markdown(f"**Skills to Learn:** {' · '.join(week.skills_to_learn)}")
                st.markdown("**Goals**")
                for g in week.goals:
                    st.write(f"• {g}")
            with c2:
                st.markdown("**Practice Tasks**")
                for t in week.practice_tasks:
                    st.write(f"• {t}")
                st.markdown(f"**Weekly Mini-Project:** {week.project}")
            if week.resources:
                st.markdown("**Week Resources**")
                for r in week.resources:
                    st.markdown(f"• [{r.name}]({r.url}) ({r.platform})")

    st.markdown("<div style='height:1.6rem;'></div>", unsafe_allow_html=True)
    st.markdown(
        """
        <p style="font-size:0.78rem;color:#A5B4FC;font-weight:500;margin-bottom:0.2rem;">Curated Resources</p>
        <h2 style="font-size:1.5rem;font-weight:600;margin:0 0 1rem 0;">Curated Learning Library</h2>
        """,
        unsafe_allow_html=True,
    )
    groups = [
        ("Courses", resources.courses),
        ("Documentation", resources.documentation),
        ("Books", resources.books),
        ("YouTube", resources.youtube),
        ("Coding Platforms", resources.coding_platforms),
    ]
    g_cols = st.columns(3)
    for idx, (title, items) in enumerate(groups):
        if not items:
            continue
        with g_cols[idx % 3]:
            with st.container(border=True):
                st.markdown(f"**{title}**")
                for item in items:
                    st.markdown(f"[{item.name}]({item.url})  \n*{item.platform}* — {item.why_recommended}")


# ---------------------------------------------------------------------------
# 6. Full PDF Interview Report Page (includes all 6 roadmap weeks!)
# ---------------------------------------------------------------------------
def page_report() -> None:
    bundle = st.session_state.result_bundle
    profile: CandidateProfile | None = st.session_state.profile
    if not bundle or not profile:
        st.info("Finish an interview session first to generate and download your PDF report.")
        return

    ev = bundle["evaluation"]
    roadmap = bundle["roadmap"]
    report = bundle["report_content"]

    hl, hr = st.columns([7.2, 2.8], vertical_alignment="bottom")
    with hl:
        st.markdown(
            """
            <p style="font-size:0.78rem;color:#A5B4FC;font-weight:500;margin-bottom:0.25rem;">Executive Interview Dossier</p>
            <h1 style="font-size:2rem;font-weight:700;margin:0 0 0.25rem 0;">PDF Interview Report</h1>
            <p style="font-size:0.82rem;color:#94A3B8;margin:0;">
              Includes cover summary, radar chart, rubric scores, full 6-week roadmap, resources, and career advice.
            </p>
            """,
            unsafe_allow_html=True,
        )
    with hr:
        st.download_button(
            "Download PDF Report",
            data=bundle["pdf_bytes"],
            file_name=safe_filename(profile.candidate_name, ".pdf"),
            mime="application/pdf",
            type="primary",
            use_container_width=True,
        )

    st.markdown("<div style='height:1.1rem;'></div>", unsafe_allow_html=True)
    roadmap_html = ""
    for week in roadmap.weeks:
        res_text = " · ".join(f"{r.name} ({r.platform})" for r in week.resources) if week.resources else ""
        res_block = (
            f'<p style="font-size:0.78rem;color:#94A3B8;margin:0.2rem 0 0 0;"><b>Resources:</b> {_esc(res_text)}</p>'
            if res_text
            else ""
        )
        roadmap_html += f"""
        <div style="border-top:1px solid #1E293B;padding:0.9rem 0;">
          <div style="font-size:0.92rem;font-weight:600;color:#A5B4FC;margin-bottom:0.35rem;">Week {week.week}: {_esc(week.title)}</div>
          <p style="font-size:0.82rem;color:#CBD5E1;margin:0 0 0.2rem 0;"><b>Skills:</b> {_esc(', '.join(week.skills_to_learn))}</p>
          <p style="font-size:0.82rem;color:#CBD5E1;margin:0 0 0.2rem 0;"><b>Goals:</b> {_esc(' · '.join(week.goals))}</p>
          <p style="font-size:0.82rem;color:#CBD5E1;margin:0 0 0.2rem 0;"><b>Practice:</b> {_esc(' · '.join(week.practice_tasks))}</p>
          <p style="font-size:0.82rem;color:#C7D2FE;margin:0;"><b>Project:</b> {_esc(week.project)}</p>
          {res_block}
        </div>
        """

    advice_html = "".join(f'<li style="margin-bottom:0.35rem;">{_esc(tip)}</li>' for tip in report.career_advice)
    st.markdown(
        f"""
        <div class="glass-card-strong">
          <div style="border-bottom:1px solid #1E293B;padding-bottom:1.25rem;margin-bottom:1.35rem;">
            <h2 style="font-size:1.55rem;margin:0 0 0.35rem 0;">{_esc(profile.candidate_name)} — {_esc(profile.role)}</h2>
            <p style="font-size:0.85rem;color:#94A3B8;margin:0 0 0.9rem 0;">
              {_esc(profile.experience_level)} · {_esc(profile.interview_type)} · {_esc(profile.difficulty)} Difficulty · {profile.duration_minutes} min
            </p>
            <div style="display:flex;gap:2.5rem;">
              <div><div style="font-size:0.72rem;color:#94A3B8;">Overall Score</div><div class="mono-num" style="font-size:1.35rem;font-weight:700;">{ev.overall_score}/100</div></div>
              <div><div style="font-size:0.72rem;color:#94A3B8;">Recommendation</div><div style="font-size:1.2rem;font-weight:600;color:#A5B4FC;">{_esc(ev.hiring_recommendation)}</div></div>
            </div>
          </div>

          <h3 style="font-size:1rem;margin:0 0 0.4rem 0;">Executive Summary</h3>
          <p style="font-size:0.88rem;color:#CBD5E1;line-height:1.65;">{_esc(report.executive_summary)}</p>

          <h3 style="font-size:1rem;margin:1.2rem 0 0.4rem 0;">Readiness Verdict</h3>
          <p style="font-size:0.88rem;color:#CBD5E1;line-height:1.65;">{_esc(report.candidate_readiness_verdict)}</p>

          <h3 style="font-size:1rem;margin:1.4rem 0 0.5rem 0;">Personalized 6-Week Improvement Roadmap</h3>
          {roadmap_html}

          <h3 style="font-size:1rem;margin:1.4rem 0 0.5rem 0;">Strategic Career Advice</h3>
          <ul style="font-size:0.88rem;color:#CBD5E1;line-height:1.6;padding-left:1.2rem;">{advice_html}</ul>

          <h3 style="font-size:1rem;margin:1.2rem 0 0.4rem 0;">Next 30-Day Execution Plan</h3>
          <p style="font-size:0.88rem;color:#CBD5E1;line-height:1.65;margin:0;">{_esc(report.next_30_day_action_plan)}</p>
        </div>
        """,
        unsafe_allow_html=True,
    )


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------
_inject_theme()
_init_state()
settings = get_settings()
_render_top_bar()

PAGES = {
    "Home": page_home,
    "Interview": lambda: page_setup(settings),
    "Interview Room": lambda: page_interview_room(settings),
    "Evaluation": page_evaluation,
    "Roadmap": page_roadmap,
    "Report": page_report,
}
PAGES.get(st.session_state.page, page_home)()

st.markdown(
    '<div class="app-footer">IntervuAI · AI Voice Interview Simulator & Career Improvement Platform</div>',
    unsafe_allow_html=True,
)
