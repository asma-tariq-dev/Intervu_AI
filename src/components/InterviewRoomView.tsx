import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { InterviewProfile, InterviewPrompt, TranscriptEntry } from '../types';

interface InterviewRoomViewProps {
  profile: InterviewProfile;
  currentPrompt: InterviewPrompt;
  transcript: TranscriptEntry[];
  totalQuestions: number;
  elapsedSeconds: number;
  isSubmitting: boolean;
  isEvaluating: boolean;
  roomError: string | null;
  onSubmitAnswer: (answer: string, mode: 'voice' | 'text') => void;
  onFinishEarly: (draftAnswer: string, mode: 'voice' | 'text') => void;
}

const INTERVIEWER_AVATAR = '/src/assets/images/ai_interviewer_avatar_1797700207350.jpg';

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function InterviewRoomView({
  profile,
  currentPrompt,
  transcript,
  totalQuestions,
  elapsedSeconds,
  isSubmitting,
  isEvaluating,
  roomError,
  onSubmitAnswer,
  onFinishEarly,
}: InterviewRoomViewProps) {
  const [answer, setAnswer] = useState('');
  const [inputMode, setInputMode] = useState<'voice' | 'text'>('text');
  const [isRecording, setIsRecording] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const recognitionRef = useRef<any>(null);

  const turnNumber = transcript.length + 1;
  const totalSeconds = profile.durationMinutes * 60;
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  const progressPct = Math.min(100, Math.round(((turnNumber - 1) / Math.max(1, totalQuestions)) * 100));

  // Auto-read interviewer question when enabled
  useEffect(() => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const spoken = currentPrompt.reaction
      ? `${currentPrompt.reaction} ${currentPrompt.question}`
      : currentPrompt.question;
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.rate = 0.98;
    utterance.pitch = 0.98;
    window.speechSynthesis.speak(utterance);
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [currentPrompt, ttsEnabled]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
    };
  }, []);

  function toggleVoiceRecording() {
    if (isRecording) {
      recognitionRef.current?.stop?.();
      setIsRecording(false);
      return;
    }

    const win = window as any;
    const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setVoiceMessage(
        'Voice recognition is unavailable in this browser. Type your answer in the text box below.'
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'en-US';
      recognition.continuous = true;
      recognition.interimResults = true;

      let finalTranscript = answer ? answer.trim() + ' ' : '';

      recognition.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += piece + ' ';
          } else {
            interim += piece;
          }
        }
        setAnswer((finalTranscript + interim).trimStart());
        setInputMode('voice');
      };

      recognition.onerror = () => {
        setVoiceMessage('Microphone access denied or interrupted. Continue seamlessly with text input.');
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setVoiceMessage('Listening... speak clearly, then click Stop when done.');
      setIsRecording(true);
    } catch {
      setVoiceMessage('Could not start microphone. Please use the text input fallback.');
      setIsRecording(false);
    }
  }

  function handleSend() {
    if (!answer.trim() || isSubmitting || isEvaluating) return;
    if (isRecording) {
      recognitionRef.current?.stop?.();
      setIsRecording(false);
    }
    const modeToSend = inputMode;
    const textToSend = answer.trim();
    setAnswer('');
    setInputMode('text');
    setVoiceMessage(null);
    onSubmitAnswer(textToSend, modeToSend);
  }

  function handleFinish() {
    if (isRecording) {
      recognitionRef.current?.stop?.();
      setIsRecording(false);
    }
    onFinishEarly(answer.trim(), inputMode);
  }

  return (
    <div className="space-y-6 pb-20 max-w-5xl mx-auto">
      {/* Top Session Metrics Strip */}
      <div className="glass-surface rounded-xl p-5 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-0.5">
          <p className="text-xs text-slate-400">
            {profile.role} · {profile.difficulty} difficulty · {profile.interviewType}
          </p>
          <h1 className="text-xl font-semibold text-white">Live Interview Room</h1>
        </div>
        <div className="flex flex-wrap items-center gap-8 text-sm">
          <div>
            <p className="text-xs text-slate-400">Progress</p>
            <p className="font-mono tabular-nums text-white font-semibold">
              {turnNumber} / {totalQuestions}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Elapsed</p>
            <p className="font-mono tabular-nums text-white font-semibold">
              {formatClock(elapsedSeconds)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Remaining</p>
            <p
              className={`font-mono tabular-nums font-semibold ${
                remainingSeconds < 120 ? 'text-amber-400' : 'text-indigo-300'
              }`}
            >
              {formatClock(remainingSeconds)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTtsEnabled((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700/80 text-xs text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
          >
            {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {ttsEnabled ? 'Voice On' : 'Voice Muted'}
          </button>
        </div>
        <div className="w-full h-1.5 bg-slate-800/90 rounded-full overflow-hidden">
          <div
            className="h-full accent-gradient transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Main Split: Interviewer Question + Response Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 glass-surface-strong rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-4">
            <img
              src={INTERVIEWER_AVATAR}
              alt="Senior AI Interviewer"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover border border-indigo-400/30 shrink-0"
            />
            <div>
              <h2 className="text-base font-semibold text-white">Senior Interviewer</h2>
              <p className="text-xs text-indigo-300">
                {currentPrompt.stage.replace('_', ' ')} · {currentPrompt.focusArea}
              </p>
            </div>
          </div>

          {currentPrompt.reaction && (
            <p className="text-sm text-slate-400 italic leading-relaxed border-b border-slate-800 pb-4">
              "{currentPrompt.reaction}"
            </p>
          )}

          <p className="text-base md:text-lg text-white leading-relaxed font-medium">
            {currentPrompt.question}
          </p>
        </div>

        <div className="lg:col-span-7 glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Your Response</h3>
              <p className="text-xs text-slate-400">
                Record with your microphone or type directly as fallback.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleVoiceRecording}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isRecording
                  ? 'bg-rose-600 text-white hover:bg-rose-500'
                  : 'bg-indigo-600/25 border border-indigo-500/40 text-indigo-200 hover:bg-indigo-600/40'
              }`}
            >
              {isRecording ? (
                <>
                  <MicOff className="w-4 h-4" />
                  Stop Recording
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  Voice Input
                </>
              )}
            </button>
          </div>

          {voiceMessage && (
            <p className="text-xs text-indigo-300 bg-indigo-950/35 border border-indigo-500/25 rounded-lg px-3 py-2">
              {voiceMessage}
            </p>
          )}

          <textarea
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value);
              if (!isRecording) setInputMode('text');
            }}
            rows={7}
            placeholder="Structure your answer clearly: state your approach, walk through technical trade-offs, and include concrete production details..."
            className="w-full px-4 py-3 rounded-xl bg-[#080c18] border border-slate-700/80 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 leading-relaxed"
          />

          {(roomError || isEvaluating) && (
            <p
              className={`text-xs rounded-lg px-3 py-2.5 ${
                roomError
                  ? 'text-rose-400 bg-rose-950/40 border border-rose-500/30'
                  : 'text-indigo-200 bg-indigo-950/40 border border-indigo-500/30'
              }`}
            >
              {roomError ||
                'Evaluating your transcript against the rubric, building your 6-week roadmap, and synthesizing your PDF dossier...'}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={isSubmitting || isEvaluating || (transcript.length === 0 && !answer.trim())}
              onClick={handleFinish}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium text-slate-200 border border-slate-600/80 hover:bg-slate-800/70 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isEvaluating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {isEvaluating ? 'Evaluating...' : 'Finish & Evaluate'}
            </button>

            <button
              type="button"
              disabled={isSubmitting || isEvaluating || !answer.trim()}
              onClick={handleSend}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white accent-gradient hover:opacity-95 disabled:opacity-50 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Thinking...
                </>
              ) : (
                <>
                  Submit Answer
                  <Send className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Transcript History */}
      {transcript.length > 0 && (
        <section className="glass-surface rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-semibold text-white">
            Session Transcript ({transcript.length} answered)
          </h3>
          <div className="divide-y divide-slate-800/80">
            {transcript.map((item) => (
              <div key={item.turnNumber} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <p className="text-xs text-slate-400">
                  Turn {item.turnNumber} · {item.stage} · {item.inputMode} input ·{' '}
                  <span className="font-mono tabular-nums">{formatClock(item.elapsedSeconds)}</span>
                </p>
                <p className="text-sm text-indigo-200 font-medium">{item.question}</p>
                <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
