import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { ArrowRight, FileDown } from 'lucide-react';
import type { AppPage, FullEvaluationBundle, InterviewProfile } from '../types';

interface EvaluationViewProps {
  profile: InterviewProfile | null;
  bundle: FullEvaluationBundle | null;
  onNavigate: (page: AppPage) => void;
  onDownloadPdf: () => void;
}

function scoreTone(score: number): string {
  if (score >= 80) return 'text-emerald-400';
  if (score >= 65) return 'text-indigo-300';
  if (score >= 50) return 'text-amber-400';
  return 'text-rose-400';
}

function barTone(score: number): string {
  if (score >= 80) return 'bg-emerald-500';
  if (score >= 65) return 'bg-indigo-500';
  if (score >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
}

export function EvaluationView({
  profile,
  bundle,
  onNavigate,
  onDownloadPdf,
}: EvaluationViewProps) {
  if (!bundle || !profile) {
    return (
      <div className="glass-surface rounded-2xl p-12 text-center max-w-2xl mx-auto my-12 space-y-4">
        <h1 className="text-2xl font-semibold text-white">No evaluation yet</h1>
        <p className="text-sm text-slate-400">
          Complete a live interview session to receive real evidence-based scoring, strengths,
          weaknesses, and skill gap analysis.
        </p>
        <button
          onClick={() => onNavigate('setup')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white accent-gradient hover:opacity-95 transition-opacity cursor-pointer"
        >
          Start Interview
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const { evaluation } = bundle;

  const radarData = [
    { dimension: 'Technical', score: evaluation.technicalScore, weight: '30%' },
    { dimension: 'Problem Solving', score: evaluation.problemSolvingScore, weight: '25%' },
    { dimension: 'Communication', score: evaluation.communicationScore, weight: '20%' },
    { dimension: 'Confidence', score: evaluation.confidenceScore, weight: '15%' },
    { dimension: 'Behavioral', score: evaluation.behavioralScore, weight: '10%' },
  ];

  const kpis = [
    { label: 'Overall Score', value: evaluation.overallScore },
    { label: 'Technical', value: evaluation.technicalScore },
    { label: 'Confidence', value: evaluation.confidenceScore },
    { label: 'Communication', value: evaluation.communicationScore },
    { label: 'Behavioral', value: evaluation.behavioralScore },
    { label: 'Problem Solving', value: evaluation.problemSolvingScore },
  ];

  return (
    <div className="space-y-8 pb-20 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs text-slate-400">
            {profile.candidateName} · {profile.role} · {profile.difficulty} difficulty ·{' '}
            {profile.durationMinutes} min
          </p>
          <h1 className="text-3xl font-bold text-white tracking-tight">Evaluation Dashboard</h1>
          <p className="text-sm text-indigo-300 font-medium">
            Hiring Recommendation: {evaluation.hiringRecommendation}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => onNavigate('roadmap')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium text-slate-200 border border-slate-600/80 hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View 6-Week Roadmap
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onDownloadPdf}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold text-white accent-gradient hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            Download PDF Report
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((item) => (
          <div key={item.label} className="glass-surface rounded-xl p-5 space-y-2">
            <p className="text-xs text-slate-400 whitespace-nowrap">{item.label}</p>
            <p className={`text-2xl font-bold font-mono tabular-nums ${scoreTone(item.value)}`}>
              {item.value}
              <span className="text-sm text-slate-500 font-normal">/100</span>
            </p>
          </div>
        ))}
      </div>

      {/* Radar Chart + Progress Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 glass-surface rounded-2xl p-6 flex flex-col">
          <h2 className="text-base font-semibold text-white mb-4">Competency Radar Profile</h2>
          <div className="flex-1 min-h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarData}>
                <PolarGrid stroke="#334155" />
                <PolarAngleAxis
                  dataKey="dimension"
                  tick={{ fill: '#cbd5e1', fontSize: 12 }}
                />
                <PolarRadiusAxis
                  angle={90}
                  domain={[0, 100]}
                  tick={{ fill: '#64748b', fontSize: 10 }}
                />
                <Radar
                  name="Score"
                  dataKey="score"
                  stroke="#60a5fa"
                  fill="#818cf8"
                  fillOpacity={0.34}
                  strokeWidth={2}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1020',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#e2e8f0',
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 glass-surface rounded-2xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <h2 className="text-base font-semibold text-white">Dimension Breakdown</h2>
            {radarData.map((row) => (
              <div key={row.dimension} className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-200 font-medium">
                    {row.dimension}{' '}
                    <span className="text-xs text-slate-500 font-normal">({row.weight})</span>
                  </span>
                  <span className="font-mono tabular-nums text-white font-semibold">
                    {row.score}%
                  </span>
                </div>
                <div className="h-2 bg-slate-800/90 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barTone(row.score)} transition-all duration-500`}
                    style={{ width: `${row.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="pt-4 border-t border-slate-800">
            <h3 className="text-xs font-semibold text-slate-300 mb-1.5">
              Hiring Committee Summary
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">{evaluation.feedback}</p>
          </div>
        </div>
      </div>

      {/* Strengths / Weaknesses / Skill Gaps */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-surface rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-emerald-400">Strengths</h2>
          <ul className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
            {evaluation.strengths.map((s, idx) => (
              <li key={idx} className="flex gap-2.5">
                <span className="text-emerald-400">•</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="glass-surface rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-amber-400">Weaknesses</h2>
          <ul className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
            {evaluation.weaknesses.map((w, idx) => (
              <li key={idx} className="flex gap-2.5">
                <span className="text-amber-400">•</span>
                <span>{w}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="glass-surface rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-indigo-300">Missing Skills & Gaps</h2>
          <ul className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
            {evaluation.skillGaps.map((g, idx) => (
              <li key={idx} className="flex gap-2.5">
                <span className="text-indigo-400">•</span>
                <span>{g}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Question-by-Question Critique */}
      {evaluation.questionFeedback.length > 0 && (
        <section className="glass-surface rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Turn-by-Turn Evaluation Notes</h2>
          <div className="divide-y divide-slate-800/80">
            {evaluation.questionFeedback.map((item) => (
              <div
                key={item.turnNumber}
                className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1 max-w-3xl">
                  <p className="text-xs font-medium text-indigo-300">Turn {item.turnNumber}</p>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.note}</p>
                </div>
                <span
                  className={`font-mono tabular-nums text-sm font-semibold shrink-0 ${scoreTone(
                    item.score
                  )}`}
                >
                  {item.score}/100
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
