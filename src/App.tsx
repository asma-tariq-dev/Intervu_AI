import { useEffect, useState } from 'react';
import { HomeView } from './components/HomeView';
import { SetupView } from './components/SetupView';
import { InterviewRoomView } from './components/InterviewRoomView';
import { EvaluationView } from './components/EvaluationView';
import { RoadmapView } from './components/RoadmapView';
import { ReportView } from './components/ReportView';
import { downloadInterviewPdf } from './utils/pdfReport';
import type {
  AppPage,
  FullEvaluationBundle,
  InterviewProfile,
  InterviewPrompt,
  TranscriptEntry,
} from './types';

const NAV_ITEMS: Array<{ id: AppPage; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'setup', label: 'Interview' },
  { id: 'evaluation', label: 'Evaluation' },
  { id: 'roadmap', label: 'Roadmap' },
];

export default function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [profile, setProfile] = useState<InterviewProfile | null>(null);
  const [currentPrompt, setCurrentPrompt] = useState<InterviewPrompt | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [totalQuestions, setTotalQuestions] = useState<number>(6);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [bundle, setBundle] = useState<FullEvaluationBundle | null>(null);

  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live session timer while inside Interview Room
  useEffect(() => {
    if (page !== 'room' || startedAt === null) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds(Math.max(0, (Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [page, startedAt]);

  async function startInterview(newProfile: InterviewProfile) {
    setIsStarting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/interview/question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: newProfile,
          transcript: [],
          elapsedSeconds: 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start the interview session.');
      }
      setProfile(newProfile);
      setTranscript([]);
      setCurrentPrompt(data.prompt as InterviewPrompt);
      setTotalQuestions(Number(data.totalQuestions) || 6);
      setStartedAt(Date.now());
      setElapsedSeconds(0);
      setBundle(null);
      setPage('room');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start interview.');
    } finally {
      setIsStarting(false);
    }
  }

  async function runEvaluation(activeProfile: InterviewProfile, fullTranscript: TranscriptEntry[]) {
    setIsEvaluating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/interview/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: activeProfile,
          transcript: fullTranscript,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Evaluation failed.');
      }
      setBundle(data as FullEvaluationBundle);
      setStartedAt(null);
      setPage('evaluation');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Evaluation engine encountered an error.');
    } finally {
      setIsEvaluating(false);
    }
  }

  async function handleSubmitAnswer(answerText: string, mode: 'voice' | 'text') {
    if (!profile || !currentPrompt) return;
    const entry: TranscriptEntry = {
      turnNumber: transcript.length + 1,
      stage: currentPrompt.stage,
      focusArea: currentPrompt.focusArea,
      question: currentPrompt.question,
      answer: answerText,
      inputMode: mode,
      elapsedSeconds,
      interviewerReaction: currentPrompt.reaction,
    };
    const nextTranscript = [...transcript, entry];
    setTranscript(nextTranscript);

    const remainingSeconds = profile.durationMinutes * 60 - elapsedSeconds;
    if (nextTranscript.length >= totalQuestions || remainingSeconds <= 0) {
      await runEvaluation(profile, nextTranscript);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/interview/question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile,
          transcript: nextTranscript,
          elapsedSeconds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate the next question.');
      }
      setCurrentPrompt(data.prompt as InterviewPrompt);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to fetch next question.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleFinishEarly(draftAnswer: string, mode: 'voice' | 'text') {
    if (!profile || !currentPrompt) return;
    const nextTranscript = [...transcript];
    if (draftAnswer.trim()) {
      nextTranscript.push({
        turnNumber: nextTranscript.length + 1,
        stage: currentPrompt.stage,
        focusArea: currentPrompt.focusArea,
        question: currentPrompt.question,
        answer: draftAnswer.trim(),
        inputMode: mode,
        elapsedSeconds,
        interviewerReaction: currentPrompt.reaction,
      });
      setTranscript(nextTranscript);
    }
    if (nextTranscript.length === 0) {
      setErrorMsg('Answer at least one question before running evaluation.');
      return;
    }
    await runEvaluation(profile, nextTranscript);
  }

  function handleDownloadPdf() {
    if (!profile || !bundle) return;
    downloadInterviewPdf(profile, bundle);
  }

  function handleHeaderNavigate(target: AppPage) {
    setErrorMsg(null);
    // Return to active room if user clicks Interview while a session is active
    if (target === 'setup' && page !== 'room' && currentPrompt && !bundle) {
      setPage('room');
      return;
    }
    setPage(target);
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 relative overflow-x-hidden">
      <div className="pointer-events-none fixed inset-0 hero-vignette" aria-hidden="true" />

      {/* Top Bar Contract: strictly 3 zones */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060913]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <button
            onClick={() => handleHeaderNavigate('home')}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            IntervuAI
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            {NAV_ITEMS.map((item) => {
              const active =
                page === item.id ||
                (item.id === 'setup' && page === 'room') ||
                (item.id === 'roadmap' && page === 'report');
              return (
                <button
                  key={item.id}
                  onClick={() => handleHeaderNavigate(item.id)}
                  className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-white underline decoration-indigo-400 underline-offset-8'
                      : 'hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {bundle && profile ? (
              <button
                onClick={() => setPage('report')}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white accent-gradient hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                PDF Report
              </button>
            ) : (
              <button
                onClick={() => setPage('setup')}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white accent-gradient hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Interview
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 max-w-7xl mx-auto px-6 pt-10">
        {page === 'home' && <HomeView onNavigate={setPage} />}
        {page === 'setup' && (
          <SetupView
            initialProfile={profile}
            isStarting={isStarting}
            startError={errorMsg}
            onStart={startInterview}
          />
        )}
        {page === 'room' && profile && currentPrompt && (
          <InterviewRoomView
            profile={profile}
            currentPrompt={currentPrompt}
            transcript={transcript}
            totalQuestions={totalQuestions}
            elapsedSeconds={elapsedSeconds}
            isSubmitting={isSubmitting}
            isEvaluating={isEvaluating}
            roomError={errorMsg}
            onSubmitAnswer={handleSubmitAnswer}
            onFinishEarly={handleFinishEarly}
          />
        )}
        {page === 'evaluation' && (
          <EvaluationView
            profile={profile}
            bundle={bundle}
            onNavigate={setPage}
            onDownloadPdf={handleDownloadPdf}
          />
        )}
        {page === 'roadmap' && (
          <RoadmapView profile={profile} bundle={bundle} onNavigate={setPage} />
        )}
        {page === 'report' && (
          <ReportView
            profile={profile}
            bundle={bundle}
            onNavigate={setPage}
            onDownloadPdf={handleDownloadPdf}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-slate-800/70 py-6 mt-8">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between gap-4 text-xs text-slate-500">
          <span>IntervuAI · AI Voice Interview Simulator & Career Improvement Platform</span>
        </div>
      </footer>
    </div>
  );
}
