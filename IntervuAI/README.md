# IntervuAI — AI Voice Interview Simulator & Career Improvement Platform

IntervuAI is a production-quality Python & Streamlit multi-agent interview platform powered by LangGraph, Groq LLM, OpenAI / xAI Grok compatible models, PyMuPDF resume analysis, ReportLab PDF report generation, Pandas, NumPy, Matplotlib, and voice input/output.

## Features

- **Adaptive Multi-Agent Interviewer**: Conducts realistic senior-level interviews tailored to target role, experience level, skills, resume highlights, **difficulty level (`Easy`, `Medium`, `Hard`)**, and **selected duration (`10`, `15`, `20`, `30`, or `45` minutes)**.
- **Resume Analyzer (PyMuPDF)**: Extracts skills, projects, and experience highlights directly from uploaded PDF or TXT resumes.
- **Voice + Text Fallback**: Record voice responses via `audio-recorder-streamlit` + `SpeechRecognition`, hear AI interviewer speech via `gTTS`, or switch seamlessly to text input.
- **Real Structured Evaluation Engine**: Strict, evidence-backed scoring across Technical, Confidence, Communication, Behavioral, Problem Solving, and Overall readiness using NumPy weighted calibration.
- **6-Week Personalized Roadmap & Resources**: Generates progressive weekly goals, practice tasks, mini-projects, and verified courses, documentation, books, YouTube channels, and coding platforms.
- **Professional ReportLab PDF Report**: Generates a multi-page PDF dossier featuring a cover page, candidate summary, Matplotlib radar chart, competency score table, strengths/weaknesses, 6-week roadmap, resources, and career advice.

## Architecture

```
IntervuAI/
├── app.py                     # Multi-page Streamlit application
├── requirements.txt           # Python dependencies
├── .env.example               # Environment variables (keys left blank)
├── config/settings.py         # Difficulty specs, durations, env settings
├── agents/
│   ├── llm.py                 # Groq / OpenAI / Grok LLM factory
│   ├── interviewer_agent.py   # Senior interviewer agent
│   ├── evaluator_agent.py     # Strict JSON evaluator agent
│   ├── roadmap_agent.py       # 6-week roadmap agent
│   ├── resource_agent.py      # Categorized resource curator
│   └── report_agent.py        # Executive PDF narrative generator
├── workflow/
│   ├── state.py               # LangGraph shared state
│   └── graph.py               # Compiled multi-agent pipeline
├── prompts/                   # Dedicated system & task prompts
├── services/
│   ├── resume_service.py      # PyMuPDF resume analyzer
│   ├── voice_service.py       # Speech-to-text & TTS service
│   ├── scoring_service.py     # NumPy/Pandas scoring & radar chart
│   └── pdf_service.py         # ReportLab PDF builder
├── models/schemas.py          # Pydantic schemas
├── utils/helpers.py           # JSON extraction & transcript helpers
└── data/                      # Local session archive directory
```

## Installation

```bash
cd IntervuAI
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## Environment Setup

Copy `.env.example` to `.env` and fill in your API key (keys are intentionally left blank in `.env.example`):

```bash
cp .env.example .env
```

Edit `.env`:

```env
GROQ_API_KEY="your_groq_key_here"
# or
OPENAI_API_KEY="your_openai_key_here"
# or
GROK_API_KEY="your_grok_key_here"
```

## Running the Application

```bash
streamlit run app.py
```

## Future Improvements

- Real-time WebRTC streaming voice loop with Whisper low-latency transcription
- Historical session comparison dashboard powered by SQLite/PostgreSQL
- Live collaborative system-design whiteboard integrated with vision feedback
