import { ArrowRight, Mic, FileText, Compass, BarChart3 } from 'lucide-react';
import type { AppPage } from '../types';

interface HomeViewProps {
  onNavigate: (page: AppPage) => void;
}

const HERO_IMAGE = '/src/assets/images/intervuai_hero_studio_1797700207944.jpg';

const WORKFLOW_STEPS = [
  {
    icon: FileText,
    step: '01. Calibrate & Resume',
    desc: 'Select role, experience, Easy / Medium / Hard difficulty, duration (10 to 45 min), and optional resume.',
  },
  {
    icon: Mic,
    step: '02. Voice or Text Interview',
    desc: 'Answer a realistic senior interviewer using microphone speech-to-text or seamless text fallback.',
  },
  {
    icon: BarChart3,
    step: '03. Real Rubric Evaluation',
    desc: 'Receive evidence-backed scores across Technical, Problem Solving, Communication, Confidence, and Behavioral.',
  },
  {
    icon: Compass,
    step: '04. 6-Week Roadmap & PDF',
    desc: 'Get a targeted weekly study plan, verified resources, and a downloadable multi-page PDF report.',
  },
];

export function HomeView({ onNavigate }: HomeViewProps) {
  return (
    <div className="space-y-20 pb-20">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-700/40 min-h-[460px] flex items-center">
        <img
          src={HERO_IMAGE}
          alt="IntervuAI smoked glass studio backdrop"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/82 to-[#060913]/45"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-2xl px-8 py-16 md:px-14 md:py-20 space-y-6">
          <p className="text-xs font-medium text-indigo-300 tracking-wide">
            AI Voice Interview Simulator · Career Improvement Platform
          </p>
          <h1 className="text-4xl md:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-white">
            Practice realistic interviews built for{' '}
            <span className="accent-text">senior hiring bars</span>
          </h1>
          <p className="text-base md:text-lg text-slate-300 leading-relaxed max-w-xl">
            Run adaptive 10 to 45 minute voice interviews across Easy, Medium, and Hard difficulty
            tiers. Powered by strict rubric scoring, resume context, a personalized 6-week roadmap,
            and downloadable PDF reports.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              onClick={() => onNavigate('setup')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold text-white accent-gradient hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Interview
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-3 text-xs text-slate-400">
            <span>Durations: 10 · 15 · 20 · 30 · 45 min</span>
            <span aria-hidden="true">/</span>
            <span>Difficulty: Easy · Medium · Hard</span>
          </div>
        </div>
      </section>

      {/* Workflow Overview */}
      <section className="space-y-8">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-indigo-300">How It Works</p>
          <h2 className="text-2xl md:text-3xl font-semibold text-white tracking-tight">
            From resume upload to PDF career dossier
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {WORKFLOW_STEPS.map(({ icon: Icon, step, desc }) => (
            <div key={step} className="glass-surface rounded-xl p-6 space-y-3">
              <Icon className="w-5 h-5 text-indigo-400" />
              <h3 className="text-base font-semibold text-white">{step}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
