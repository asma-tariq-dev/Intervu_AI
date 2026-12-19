import { ArrowRight, FileDown } from 'lucide-react';
import type { AppPage, FullEvaluationBundle, InterviewProfile } from '../types';

interface ReportViewProps {
  profile: InterviewProfile | null;
  bundle: FullEvaluationBundle | null;
  onNavigate: (page: AppPage) => void;
  onDownloadPdf: () => void;
}

export function ReportView({
  profile,
  bundle,
  onNavigate,
  onDownloadPdf,
}: ReportViewProps) {
  if (!bundle || !profile) {
    return (
      <div className="glass-surface rounded-2xl p-12 text-center max-w-2xl mx-auto my-12 space-y-4">
        <h1 className="text-2xl font-semibold text-white">No report ready yet</h1>
        <p className="text-sm text-slate-400">
          Complete an interview session to synthesize your full executive PDF report including cover
          page, score dashboard, 6-week roadmap, and career advice.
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

  const { evaluation, roadmap, reportContent } = bundle;

  return (
    <div className="space-y-8 pb-20 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs text-indigo-300 font-medium">Executive Interview Dossier</p>
          <h1 className="text-3xl font-bold text-white tracking-tight">PDF Interview Report</h1>
          <p className="text-xs text-slate-400">
            Includes cover summary, radar chart, rubric scores, full 6-week roadmap, resources, and career advice.
          </p>
        </div>
        <button
          onClick={onDownloadPdf}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold text-white accent-gradient hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileDown className="w-4 h-4" />
          Download PDF Report
        </button>
      </div>

      {/* Report Preview Sheet */}
      <article className="glass-surface-strong rounded-2xl p-8 md:p-10 space-y-8">
        <header className="border-b border-slate-800 pb-6 space-y-3">
          <p className="text-xs font-medium text-indigo-300">
            IntervuAI · {new Date(bundle.evaluatedAt).toLocaleDateString('en-US', { dateStyle: 'long' })}
          </p>
          <h2 className="text-2xl font-bold text-white">
            {profile.candidateName} — {profile.role}
          </h2>
          <p className="text-sm text-slate-400">
            {profile.experienceLevel} · {profile.interviewType} · {profile.difficulty} Difficulty ·{' '}
            {profile.durationMinutes} min
          </p>
          <div className="flex flex-wrap gap-8 pt-2 text-sm">
            <div>
              <span className="text-xs text-slate-400 block">Overall Score</span>
              <span className="font-mono tabular-nums text-xl font-bold text-white">
                {evaluation.overallScore}/100
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block">Recommendation</span>
              <span className="text-lg font-semibold text-indigo-300">
                {evaluation.hiringRecommendation}
              </span>
            </div>
          </div>
        </header>

        <section className="space-y-2">
          <h3 className="text-base font-semibold text-white">Executive Summary</h3>
          <p className="text-sm text-slate-300 leading-relaxed">{reportContent.executiveSummary}</p>
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-semibold text-white">Readiness Verdict</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            {reportContent.candidateReadinessVerdict}
          </p>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <section className="space-y-2">
            <h3 className="text-base font-semibold text-emerald-400">Key Strengths Analysis</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              {reportContent.keyStrengthsAnalysis}
            </p>
          </section>
          <section className="space-y-2">
            <h3 className="text-base font-semibold text-amber-400">Growth Areas Analysis</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              {reportContent.growthAreasAnalysis}
            </p>
          </section>
        </div>

        <section className="space-y-5 border-t border-slate-800 pt-6">
          <h3 className="text-base font-semibold text-white">
            Personalized 6-Week Improvement Roadmap
          </h3>
          <div className="divide-y divide-slate-800/80">
            {roadmap.weeks.map((week) => (
              <div key={week.week} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <h4 className="text-sm font-semibold text-indigo-300">
                  Week {week.week}: {week.title}
                </h4>
                <p className="text-xs text-slate-300">
                  <span className="font-semibold text-slate-200">Skills:</span>{' '}
                  {week.skillsToLearn.join(', ')}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  <span className="font-semibold text-slate-200">Goals:</span>{' '}
                  {week.goals.join(' · ')}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  <span className="font-semibold text-slate-200">Practice:</span>{' '}
                  {week.practiceTasks.join(' · ')}
                </p>
                <p className="text-xs text-indigo-200">
                  <span className="font-semibold text-slate-200">Project:</span> {week.project}
                </p>
                {week.resources.length > 0 && (
                  <p className="text-xs text-slate-400">
                    <span className="font-semibold text-slate-300">Resources:</span>{' '}
                    {week.resources.map((r) => `${r.name} (${r.platform})`).join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3 border-t border-slate-800 pt-6">
          <h3 className="text-base font-semibold text-white">Strategic Career Advice</h3>
          <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
            {reportContent.careerAdvice.map((tip, idx) => (
              <li key={idx} className="flex gap-2.5">
                <span className="text-indigo-400">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2 border-t border-slate-800 pt-6">
          <h3 className="text-base font-semibold text-white">Next 30-Day Execution Plan</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            {reportContent.next30DayActionPlan}
          </p>
        </section>
      </article>
    </div>
  );
}
