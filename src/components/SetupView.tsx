import { useState, type ChangeEvent } from 'react';
import { ArrowRight, CheckCircle2, FileUp, Loader2 } from 'lucide-react';
import type {
  DifficultyLevel,
  InterviewDuration,
  InterviewProfile,
  ResumeAnalysis,
} from '../types';

interface SetupViewProps {
  initialProfile: InterviewProfile | null;
  isStarting: boolean;
  startError: string | null;
  onStart: (profile: InterviewProfile) => void;
}

const ROLE_OPTIONS = [
  'Software Engineer',
  'Python Backend Engineer',
  'AI / ML Engineer',
  'Data Scientist',
  'Full-Stack Engineer',
  'DevOps / Cloud Engineer',
  'Frontend Engineer',
  'System Architect',
  'Custom Role',
];

const EXPERIENCE_OPTIONS = [
  'Intern / Entry Level (0-1 yrs)',
  'Junior Engineer (1-3 yrs)',
  'Mid-Level Engineer (3-5 yrs)',
  'Senior Engineer (5-8 yrs)',
  'Staff / Principal (8+ yrs)',
];

const INTERVIEW_TYPES = [
  'Mixed (Technical + Behavioral)',
  'Technical Deep Dive',
  'System Design & Architecture',
  'Behavioral & Leadership',
  'AI / ML Engineering',
];

const DURATION_CHOICES: InterviewDuration[] = [10, 15, 20, 30, 45];

const DIFFICULTY_OPTIONS: Array<{ level: DifficultyLevel; summary: string; per10Min: number }> = [
  {
    level: 'Easy',
    summary: 'Core fundamentals, clear walkthroughs, and supportive clarifying follow-ups.',
    per10Min: 4,
  },
  {
    level: 'Medium',
    summary: 'Production trade-offs, debugging, performance tuning, and structured behavioral ownership.',
    per10Min: 3,
  },
  {
    level: 'Hard',
    summary: 'Staff-level architecture, failure modes, deep internals, and strict bar-raiser follow-ups.',
    per10Min: 3,
  },
];

export function SetupView({
  initialProfile,
  isStarting,
  startError,
  onStart,
}: SetupViewProps) {
  const [candidateName, setCandidateName] = useState(initialProfile?.candidateName ?? '');
  const [selectedRole, setSelectedRole] = useState(
    initialProfile?.role && ROLE_OPTIONS.includes(initialProfile.role)
      ? initialProfile.role
      : 'Python Backend Engineer'
  );
  const [customRole, setCustomRole] = useState('');
  const [experienceLevel, setExperienceLevel] = useState(
    initialProfile?.experienceLevel ?? EXPERIENCE_OPTIONS[2]
  );
  const [interviewType, setInterviewType] = useState(
    initialProfile?.interviewType ?? INTERVIEW_TYPES[0]
  );
  const [skillsText, setSkillsText] = useState(
    initialProfile?.skills.join(', ') ??
      'Python, FastAPI, PostgreSQL, System Design, Distributed Caching'
  );
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(
    initialProfile?.difficulty ?? 'Medium'
  );
  const [durationMinutes, setDurationMinutes] = useState<InterviewDuration>(
    initialProfile?.durationMinutes ?? 15
  );
  const [resumeAnalysis, setResumeAnalysis] = useState<ResumeAnalysis | null>(
    initialProfile?.resumeAnalysis ?? null
  );
  const [resumeLoading, setResumeLoading] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const activeDiff = DIFFICULTY_OPTIONS.find((d) => d.level === difficulty) ?? DIFFICULTY_OPTIONS[1];
  const plannedQuestions = Math.max(
    3,
    Math.min(Math.round((durationMinutes / 10) * activeDiff.per10Min), 14)
  );

  async function handleResumeUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setResumeError('Please upload a resume smaller than 6 MB.');
      return;
    }
    setResumeLoading(true);
    setResumeError(null);

    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      let payload: Record<string, string>;

      if (isPdf) {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = typeof reader.result === 'string' ? reader.result : '';
            const idx = result.indexOf(',');
            resolve(idx >= 0 ? result.slice(idx + 1) : result);
          };
          reader.onerror = () => reject(new Error('Could not read uploaded PDF file.'));
          reader.readAsDataURL(file);
        });
        payload = { fileName: file.name, mimeType: 'application/pdf', base64Data };
      } else {
        const textContent = await file.text();
        payload = { fileName: file.name, mimeType: 'text/plain', textContent };
      }

      const res = await fetch('/api/resume/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Resume analysis failed.');
      }
      const analysis = data.analysis as ResumeAnalysis;
      setResumeAnalysis(analysis);
      if (!candidateName.trim() && analysis.candidateName && analysis.candidateName !== 'Candidate') {
        setCandidateName(analysis.candidateName);
      }
      if (analysis.extractedSkills.length > 0) {
        setSkillsText(analysis.extractedSkills.slice(0, 10).join(', '));
      }
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Unable to analyze resume.');
    } finally {
      setResumeLoading(false);
    }
  }

  function handleSubmit() {
    const resolvedRole = selectedRole === 'Custom Role' ? customRole.trim() : selectedRole;
    if (!resolvedRole) {
      setFormError('Please specify a target job role.');
      return;
    }
    const parsedSkills = skillsText
      .split(/[,\n;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    setFormError(null);
    onStart({
      candidateName: candidateName.trim() || 'Candidate',
      role: resolvedRole,
      experienceLevel,
      skills: parsedSkills,
      interviewType,
      difficulty,
      durationMinutes,
      resumeAnalysis,
    });
  }

  return (
    <div className="space-y-8 pb-20 max-w-5xl mx-auto">
      <div className="space-y-2">
        <p className="text-xs font-medium text-indigo-300">Interview Setup</p>
        <h1 className="text-3xl font-bold text-white tracking-tight">
          Configure your interview session
        </h1>
        <p className="text-sm text-slate-400">
          Choose your role, difficulty tier, and duration. The AI interviewer and evaluation rubric
          adapt automatically to every parameter below.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Candidate & Role Details */}
        <div className="lg:col-span-7 glass-surface rounded-2xl p-6 md:p-7 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label className="space-y-2 block">
              <span className="text-xs font-medium text-slate-300">Candidate Name</span>
              <input
                type="text"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="e.g. Jordan Lee"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#090d1b] border border-slate-700/80 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </label>

            <label className="space-y-2 block">
              <span className="text-xs font-medium text-slate-300">Target Job Role</span>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#090d1b] border border-slate-700/80 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selectedRole === 'Custom Role' && (
            <label className="space-y-2 block">
              <span className="text-xs font-medium text-slate-300">Custom Role Title</span>
              <input
                type="text"
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value)}
                placeholder="e.g. Staff Security Engineer"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#090d1b] border border-slate-700/80 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </label>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label className="space-y-2 block">
              <span className="text-xs font-medium text-slate-300">Experience Level</span>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#090d1b] border border-slate-700/80 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {EXPERIENCE_OPTIONS.map((exp) => (
                  <option key={exp} value={exp}>
                    {exp}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 block">
              <span className="text-xs font-medium text-slate-300">Interview Type</span>
              <select
                value={interviewType}
                onChange={(e) => setInterviewType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#090d1b] border border-slate-700/80 text-sm text-white focus:outline-none focus:border-indigo-500"
              >
                {INTERVIEW_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="space-y-2 block">
            <span className="text-xs font-medium text-slate-300">
              Skills / Domain (comma-separated)
            </span>
            <textarea
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              rows={3}
              placeholder="Python, Machine Learning, SQL, System Design"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090d1b] border border-slate-700/80 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </label>

          {/* Resume Analyzer Upload */}
          <div className="pt-2 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Resume Analyzer (Optional)</h3>
                <p className="text-xs text-slate-400">
                  Upload a PDF or TXT resume to tailor questions to your real projects and skills.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-slate-100 border border-slate-600/80 bg-slate-900/60 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                {resumeLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileUp className="w-3.5 h-3.5" />
                )}
                {resumeLoading ? 'Analyzing...' : 'Upload Resume'}
                <input
                  type="file"
                  accept=".pdf,.txt,.md"
                  className="hidden"
                  onChange={handleResumeUpload}
                  disabled={resumeLoading}
                />
              </label>
            </div>
            {resumeError && <p className="text-xs text-rose-400">{resumeError}</p>}
            {resumeAnalysis && (
              <div className="p-4 rounded-lg bg-[#0a1022] border border-indigo-500/25 space-y-1.5 text-xs">
                <div className="flex items-center gap-2 text-indigo-300 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Resume analyzed for {resumeAnalysis.candidateName}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{resumeAnalysis.summary}</p>
                <p className="text-slate-400">
                  Detected skills: {resumeAnalysis.extractedSkills.slice(0, 12).join(' · ')}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Difficulty + Duration Controls */}
        <div className="lg:col-span-5 glass-surface-strong rounded-2xl p-6 md:p-7 space-y-6">
          <div className="space-y-3">
            <span className="text-xs font-medium text-slate-300 block">Difficulty Level</span>
            <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-[#070b18] border border-slate-800">
              {DIFFICULTY_OPTIONS.map((opt) => {
                const active = opt.level === difficulty;
                return (
                  <button
                    key={opt.level}
                    type="button"
                    onClick={() => setDifficulty(opt.level)}
                    className={`py-2.5 px-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'accent-gradient text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.level}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{activeDiff.summary}</p>
          </div>

          <div className="space-y-3">
            <span className="text-xs font-medium text-slate-300 block">
              Interview Duration (Minutes)
            </span>
            <div className="grid grid-cols-5 gap-1.5 p-1 rounded-xl bg-[#070b18] border border-slate-800">
              {DURATION_CHOICES.map((dur) => {
                const active = dur === durationMinutes;
                return (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setDurationMinutes(dur)}
                    className={`py-2.5 rounded-lg text-sm font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {dur}m
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-400 tabular-nums">
              Selected: {durationMinutes} minutes · Minimum 10 min up to 45 min deep session
            </p>
          </div>

          <div className="pt-4 border-t border-slate-800/80 space-y-2 text-xs text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-400">Planned Question Budget</span>
              <span className="font-mono tabular-nums text-white">{plannedQuestions} questions</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Evaluation Bar</span>
              <span className="font-medium text-indigo-300">{difficulty} rubric</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Input Modes</span>
              <span>Voice + Text Fallback</span>
            </div>
          </div>

          {(formError || startError) && (
            <p className="text-xs text-rose-400 bg-rose-950/35 border border-rose-500/30 rounded-lg p-3">
              {formError || startError}
            </p>
          )}

          <button
            type="button"
            disabled={isStarting}
            onClick={handleSubmit}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl text-sm font-semibold text-white accent-gradient hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
          >
            {isStarting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Preparing Interviewer...
              </>
            ) : (
              <>
                Launch Interview Room
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
