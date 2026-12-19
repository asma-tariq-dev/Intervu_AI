# IntervuAI — AI Voice Interview Simulator & Career Improvement Platform

Exact runnable source code matching the live preview application—including every screen, layout, button placement, voice/text interview workflow, real rubric evaluation engine, radar chart, 6-week improvement roadmap, and downloadable PDF report.

## Folder Structure

```text
IntervuAI-App/
├── .env.example
├── .gitignore
├── index.html
├── metadata.json
├── package.json
├── README.md
├── server.ts
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── types.ts
    ├── assets/
    │   └── images/
    │       ├── ai_interviewer_avatar_1797700207350.jpg
    │       └── intervuai_hero_studio_1797700207944.jpg
    ├── components/
    │   ├── EvaluationView.tsx
    │   ├── HomeView.tsx
    │   ├── InterviewRoomView.tsx
    │   ├── ReportView.tsx
    │   ├── RoadmapView.tsx
    │   └── SetupView.tsx
    └── utils/
        └── pdfReport.ts
```

## Quick Start

1. Install Node.js 20+ and dependencies:

```bash
npm install
```

2. Create a local environment file from `.env.example` and enter your API key:

```bash
cp .env.example .env
```

Set inside `.env`:

```env
GEMINI_API_KEY="your_api_key_here"
```

3. Start the full-stack app (Express API + Vite frontend on port 3000):

```bash
npm run dev
```

4. Open `http://localhost:3000` in your browser.

## Production Build

```bash
npm run build
npm start
```
