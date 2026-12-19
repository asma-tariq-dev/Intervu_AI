import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import type { AppPage, FullEvaluationBundle, InterviewProfile, ResourceItem } from '../types';

interface RoadmapViewProps {
  profile: InterviewProfile | null;
  bundle: FullEvaluationBundle | null;
  onNavigate: (page: AppPage) => void;
}

function ResourceList({ title, items }: { title: string; items: ResourceItem[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="glass-surface rounded-xl p-5 space-y-3">
      <h3 className="text-sm font-semibold text-indigo-300">{title}</h3>
      <div className="divide-y divide-slate-800/80">
        {items.map((res, idx) => (
          <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
            <a
              href={res.url.startsWith('http') ? res.url : '#'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-white hover:text-indigo-300 transition-colors"
            >
              <span>{res.name}</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </a>
            <p className="text-xs text-slate-500">{res.platform}</p>
            <p className="text-xs text-slate-400 leading-relaxed">{res.whyRecommended}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RoadmapView({ profile, bundle, onNavigate }: RoadmapViewProps) {
  const [expandedWeek, setExpandedWeek] = useState<number>(1);

  if (!bundle || !profile) {
    return (
      <div className="glass-surface rounded-2xl p-12 text-center max-w-2xl mx-auto my-12 space-y-4">
        <h1 className="text-2xl font-semibold text-white">No roadmap generated yet</h1>
        <p className="text-sm text-slate-400">
          Finish an interview evaluation to unlock your personalized 6-week learning roadmap and
          curated resource library.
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

  const { roadmap, resources, evaluation } = bundle;

  return (
    <div className="space-y-10 pb-20 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs text-slate-400">
            Tailored for {profile.role} · Overall Score {evaluation.overallScore}/100
          </p>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            Personalized 6-Week Improvement Roadmap
          </h1>
        </div>
        <button
          onClick={() => onNavigate('report')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold text-white accent-gradient hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          Open PDF Report
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Expandable 6 Weeks */}
      <div className="space-y-3">
        {roadmap.weeks.map((week) => {
          const isOpen = expandedWeek === week.week;
          return (
            <div key={week.week} className="glass-surface rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandedWeek(isOpen ? 0 : week.week)}
                className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-800/30 transition-colors cursor-pointer"
              >
                <div className="space-y-1">
                  <p className="text-xs text-indigo-300 font-medium">Week {week.week}</p>
                  <h2 className="text-lg font-semibold text-white">{week.title}</h2>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="px-6 pb-6 pt-2 border-t border-slate-800/80 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-300">Skills to Learn</h3>
                      <p className="text-sm text-slate-200 leading-relaxed">
                        {week.skillsToLearn.join(' · ')}
                      </p>
                      <h3 className="text-xs font-semibold text-slate-300 pt-2">Goals</h3>
                      <ul className="space-y-1.5 text-sm text-slate-300">
                        {week.goals.map((g, idx) => (
                          <li key={idx} className="flex gap-2">
                            <span className="text-indigo-400">•</span>
                            <span>{g}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-300">Practice Tasks</h3>
                      <ul className="space-y-1.5 text-sm text-slate-300">
                        {week.practiceTasks.map((t, idx) => (
                          <li key={idx} className="flex gap-2">
                            <span className="text-cyan-400">•</span>
                            <span>{t}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="pt-2">
                        <h3 className="text-xs font-semibold text-slate-300">Weekly Mini-Project</h3>
                        <p className="text-sm text-indigo-200 mt-1">{week.project}</p>
                      </div>
                    </div>
                  </div>

                  {week.resources.length > 0 && (
                    <div className="pt-3 border-t border-slate-800/80 space-y-2">
                      <h3 className="text-xs font-semibold text-slate-300">Week Resources</h3>
                      <div className="flex flex-wrap gap-x-6 gap-y-2">
                        {week.resources.map((r, idx) => (
                          <a
                            key={idx}
                            href={r.url.startsWith('http') ? r.url : '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-indigo-300 hover:text-indigo-200"
                          >
                            <span>
                              {r.name} ({r.platform})
                            </span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Categorized Resource Library */}
      <section className="space-y-5">
        <div className="space-y-1">
          <p className="text-xs font-medium text-indigo-300">Resource Agent Output</p>
          <h2 className="text-2xl font-semibold text-white">Curated Learning Library</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <ResourceList title="Courses" items={resources.courses} />
          <ResourceList title="Documentation" items={resources.documentation} />
          <ResourceList title="Books" items={resources.books} />
          <ResourceList title="YouTube" items={resources.youtube} />
          <ResourceList title="Coding Platforms" items={resources.codingPlatforms} />
        </div>
      </section>
    </div>
  );
}
