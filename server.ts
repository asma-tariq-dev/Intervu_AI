import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const PYTHON_ROOT = path.resolve(process.cwd(), 'IntervuAI');

app.use(express.json({ limit: '10mb' }));

// Shared server-side Gemini client (API key stays strictly on the server)
function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Server AI key is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const DifficultySchema = z.enum(['Easy', 'Medium', 'Hard']);
const DurationSchema = z.union([
  z.literal(10),
  z.literal(15),
  z.literal(20),
  z.literal(30),
  z.literal(45),
]);

const ResumeAnalysisSchema = z.object({
  candidateName: z.string(),
  summary: z.string(),
  extractedSkills: z.array(z.string()),
  projects: z.array(z.string()),
  experienceHighlights: z.array(z.string()),
});

const ProfileSchema = z.object({
  candidateName: z.string().min(1).max(120),
  role: z.string().min(2).max(120),
  experienceLevel: z.string().min(2).max(120),
  skills: z.array(z.string().max(60)).max(30),
  interviewType: z.string().min(2).max(120),
  difficulty: DifficultySchema,
  durationMinutes: DurationSchema,
  resumeAnalysis: ResumeAnalysisSchema.nullable().optional(),
});

const TranscriptEntrySchema = z.object({
  turnNumber: z.number().int().min(1),
  stage: z.string().max(40),
  focusArea: z.string().max(80).optional().default(''),
  question: z.string().min(1).max(4000),
  answer: z.string().min(1).max(8000),
  inputMode: z.enum(['voice', 'text']),
  elapsedSeconds: z.number().min(0),
  interviewerReaction: z.string().max(2000).optional().default(''),
});

const DIFFICULTY_CALIBRATION: Record<
  'Easy' | 'Medium' | 'Hard',
  { depth: string; followUp: string; rubric: string; per10Min: number }
> = {
  Easy: {
    depth: 'Core fundamentals, practical syntax, clear definitions, and guided walkthroughs.',
    followUp: 'Supportive clarifying follow-ups helping candidates complete their reasoning.',
    rubric: 'Fair foundational rubric rewarding clear reasoning, honesty, and core understanding.',
    per10Min: 4,
  },
  Medium: {
    depth: 'Applied engineering trade-offs, debugging production issues, performance optimization, and clean architecture.',
    followUp: 'Targeted probing follow-ups exploring edge cases, trade-offs, and production impact.',
    rubric: 'Industry mid-to-senior bar evaluating conceptual accuracy, structure, and real-world judgment.',
    per10Min: 3,
  },
  Hard: {
    depth: 'Staff-level architecture, distributed failure modes, deep runtime internals, scale bottlenecks, and strict trade-off defense.',
    followUp: 'Sharp, rigorous follow-ups challenging vague claims, hidden assumptions, and failure paths.',
    rubric: 'Strict top-tier hiring committee bar penalizing vague buzzwords, missing trade-offs, or hand-waving.',
    per10Min: 3,
  },
};

function computeQuestionBudget(durationMinutes: number, difficulty: 'Easy' | 'Medium' | 'Hard'): number {
  const raw = Math.round((durationMinutes / 10) * DIFFICULTY_CALIBRATION[difficulty].per10Min);
  return Math.max(3, Math.min(raw, 14));
}

function formatTranscript(entries: z.infer<typeof TranscriptEntrySchema>[]): string {
  return entries
    .map(
      (e) =>
        `[Turn ${e.turnNumber} | Stage: ${e.stage} | Mode: ${e.inputMode} | Elapsed: ${Math.round(e.elapsedSeconds)}s]\n` +
        `Interviewer: ${e.question}\nCandidate: ${e.answer}`
    )
    .join('\n\n');
}

function sanitizeJsonParse<T>(raw: string | undefined, context: string): T {
  if (!raw || !raw.trim()) {
    throw new Error(`Empty response received from AI engine during ${context}.`);
  }
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    }
    throw new Error(`Failed to parse structured JSON for ${context}.`);
  }
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
}

function extractApiError(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
    return {
      status: 400,
      message: 'Please check your API key configuration in Settings > Secrets.',
    };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached on the AI service. Please wait briefly and try again.',
    };
  }
  return { status: 500, message };
}

// ---------------------------------------------------------------------------
// 1. Resume Analyzer Endpoint (supports PDF via Gemini multimodal or plain text)
// ---------------------------------------------------------------------------
const ResumeUploadSchema = z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.string().max(100).optional(),
  base64Data: z.string().optional(),
  textContent: z.string().max(30000).optional(),
});

app.post('/api/resume/analyze', async (req, res) => {
  try {
    const parsed = ResumeUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid resume upload payload.' });
      return;
    }
    const { mimeType, base64Data, textContent } = parsed.data;
    const ai = getAiClient();

    const promptInstruction =
      'You are an expert technical recruiter analyzing a candidate resume for IntervuAI. Extract accurate, grounded details strictly from the provided resume without fabricating skills or projects.';

    const input =
      base64Data && mimeType === 'application/pdf'
        ? [
            {
              type: 'document' as const,
              mime_type: 'application/pdf',
              data: base64Data,
            },
            { type: 'text' as const, text: promptInstruction },
          ]
        : [
            {
              type: 'text' as const,
              text: `${promptInstruction}\n\nResume Content:\n${(textContent || '').slice(0, 20000)}`,
            },
          ];

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            candidateName: { type: 'string' },
            summary: { type: 'string' },
            extractedSkills: { type: 'array', items: { type: 'string' } },
            projects: { type: 'array', items: { type: 'string' } },
            experienceHighlights: { type: 'array', items: { type: 'string' } },
          },
          required: ['candidateName', 'summary', 'extractedSkills', 'projects', 'experienceHighlights'],
        },
      },
    });

    const result = sanitizeJsonParse<z.infer<typeof ResumeAnalysisSchema>>(
      interaction.output_text,
      'resume analysis'
    );
    res.json({ analysis: result });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 2. Interviewer Agent Endpoint (adaptive by Difficulty + Duration + Transcript)
// ---------------------------------------------------------------------------
const QuestionRequestSchema = z.object({
  profile: ProfileSchema,
  transcript: z.array(TranscriptEntrySchema).max(40).default([]),
  elapsedSeconds: z.number().min(0).default(0),
});

app.post('/api/interview/question', async (req, res) => {
  try {
    const parsed = QuestionRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid interview question request.' });
      return;
    }
    const { profile, transcript, elapsedSeconds } = parsed.data;
    const cal = DIFFICULTY_CALIBRATION[profile.difficulty];
    const totalQuestions = computeQuestionBudget(profile.durationMinutes, profile.difficulty);
    const currentTurn = transcript.length + 1;

    let targetStage: string = 'technical';
    if (currentTurn === 1) targetStage = 'introduction';
    else if (currentTurn >= totalQuestions) targetStage = 'wrap_up';
    else if (profile.interviewType.includes('Behavioral') && !profile.interviewType.includes('Mixed')) {
      targetStage = 'behavioral';
    } else if (currentTurn / totalQuestions >= 0.7 && !profile.interviewType.includes('Deep Dive')) {
      targetStage = 'behavioral';
    }

    const resumeSummary = profile.resumeAnalysis
      ? `Summary: ${profile.resumeAnalysis.summary} | Skills: ${profile.resumeAnalysis.extractedSkills.slice(0, 12).join(', ')} | Projects: ${profile.resumeAnalysis.projects.slice(0, 4).join('; ')}`
      : 'None provided.';

    const systemInstruction = `You are a Principal/Staff-level senior interviewer at a top global technology company conducting a realistic live interview for IntervuAI.

Profile:
- Candidate: ${profile.candidateName}
- Target Role: ${profile.role}
- Experience: ${profile.experienceLevel}
- Skills: ${profile.skills.join(', ') || 'General software engineering'}
- Interview Type: ${profile.interviewType}
- Difficulty Level: ${profile.difficulty} — ${cal.depth}
- Follow-up Style: ${cal.followUp}
- Total Duration: ${profile.durationMinutes} minutes (~${totalQuestions} questions)
- Resume Context: ${resumeSummary}

Rules:
1. NEVER ask trivial textbook definitions like "What is Python?". Ask realistic, practical, scenario-driven questions matching ${profile.difficulty} difficulty.
2. On turn 1, greet ${profile.candidateName} concisely and ask an engaging opening question tied to their role and skills/resume.
3. On subsequent turns, write a brief natural 1-sentence reaction acknowledging their previous answer (do NOT reveal scores), then ask ONE focused next question.
4. If the previous answer was vague, superficial, or incomplete, set stage to "follow_up" and probe deeper on that exact point.
5. Keep your tone sharp, respectful, and authentically human.`;

    const inputText =
      transcript.length === 0
        ? `Start the ${profile.durationMinutes}-minute ${profile.difficulty} ${profile.interviewType} interview for ${profile.role}.`
        : `Turn ${currentTurn} of ${totalQuestions}. Elapsed: ${(elapsedSeconds / 60).toFixed(1)} / ${profile.durationMinutes} minutes. Target stage: ${targetStage}.\n\nTranscript so far:\n${formatTranscript(transcript)}\n\nAsk the next question.`;

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: inputText,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            stage: {
              type: 'string',
              enum: ['introduction', 'technical', 'behavioral', 'follow_up', 'wrap_up'],
            },
            reaction: { type: 'string' },
            question: { type: 'string' },
            focusArea: { type: 'string' },
          },
          required: ['stage', 'reaction', 'question', 'focusArea'],
        },
      },
    });

    const promptObj = sanitizeJsonParse<{
      stage: 'introduction' | 'technical' | 'behavioral' | 'follow_up' | 'wrap_up';
      reaction: string;
      question: string;
      focusArea: string;
    }>(interaction.output_text, 'interview question generation');

    res.json({ prompt: promptObj, totalQuestions });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 3. Real Evaluation + 6-Week Roadmap + Resources + Report Endpoint
// ---------------------------------------------------------------------------
const EvaluateRequestSchema = z.object({
  profile: ProfileSchema,
  transcript: z.array(TranscriptEntrySchema).min(1).max(40),
});

app.post('/api/interview/evaluate', async (req, res) => {
  try {
    const parsed = EvaluateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please answer at least one question before evaluating.' });
      return;
    }
    const { profile, transcript } = parsed.data;
    const cal = DIFFICULTY_CALIBRATION[profile.difficulty];
    const transcriptText = formatTranscript(transcript);
    const ai = getAiClient();

    // Step A: Strict evidence-based Evaluation Engine
    const evalInteraction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You are a strict Hiring Committee Bar Raiser evaluating an interview transcript for IntervuAI.

Scoring Strictness (${profile.difficulty} Level):
${cal.rubric}

Candidate Profile:
- Name: ${profile.candidateName}
- Role: ${profile.role}
- Experience: ${profile.experienceLevel}
- Skills: ${profile.skills.join(', ') || 'General engineering'}
- Interview Type: ${profile.interviewType}
- Duration: ${profile.durationMinutes} minutes

Scoring Rules (0-100 integer):
- Ground EVERY score strictly in what the candidate actually wrote or said.
- NEVER inflate weak answers: short, vague, evasive, or "I don't know" responses MUST receive low scores (15-45).
- Thorough, accurate, trade-off-aware answers earn 72-95.
- Cite specific quotes or concepts from the transcript in strengths, weaknesses, and questionFeedback.
- Allowed hiringRecommendation values: "Strong Hire", "Hire", "Lean Hire", "Lean No Hire", "No Hire".`,
      input: `Evaluate this complete interview transcript strictly:\n\n${transcriptText}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            overallScore: { type: 'integer' },
            technicalScore: { type: 'integer' },
            confidenceScore: { type: 'integer' },
            communicationScore: { type: 'integer' },
            behavioralScore: { type: 'integer' },
            problemSolvingScore: { type: 'integer' },
            strengths: { type: 'array', items: { type: 'string' } },
            weaknesses: { type: 'array', items: { type: 'string' } },
            skillGaps: { type: 'array', items: { type: 'string' } },
            hiringRecommendation: { type: 'string' },
            feedback: { type: 'string' },
            questionFeedback: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  turnNumber: { type: 'integer' },
                  score: { type: 'integer' },
                  note: { type: 'string' },
                },
                required: ['turnNumber', 'score', 'note'],
              },
            },
          },
          required: [
            'overallScore',
            'technicalScore',
            'confidenceScore',
            'communicationScore',
            'behavioralScore',
            'problemSolvingScore',
            'strengths',
            'weaknesses',
            'skillGaps',
            'hiringRecommendation',
            'feedback',
            'questionFeedback',
          ],
        },
      },
    });

    const rawEval = sanitizeJsonParse<any>(evalInteraction.output_text, 'evaluation');

    const technicalScore = clampScore(rawEval.technicalScore);
    const problemSolvingScore = clampScore(rawEval.problemSolvingScore);
    const communicationScore = clampScore(rawEval.communicationScore);
    const confidenceScore = clampScore(rawEval.confidenceScore);
    const behavioralScore = clampScore(rawEval.behavioralScore);

    // Deterministic weighted overall score calibration (matches Python NumPy scoring_service.py)
    const weightedOverall =
      technicalScore * 0.3 +
      problemSolvingScore * 0.25 +
      communicationScore * 0.2 +
      confidenceScore * 0.15 +
      behavioralScore * 0.1;
    const calibratedOverall = clampScore(weightedOverall * 0.75 + clampScore(rawEval.overallScore) * 0.25);

    const evaluation = {
      overallScore: calibratedOverall,
      technicalScore,
      confidenceScore,
      communicationScore,
      behavioralScore,
      problemSolvingScore,
      strengths: Array.isArray(rawEval.strengths) ? rawEval.strengths.slice(0, 6) : [],
      weaknesses: Array.isArray(rawEval.weaknesses) ? rawEval.weaknesses.slice(0, 6) : [],
      skillGaps: Array.isArray(rawEval.skillGaps) ? rawEval.skillGaps.slice(0, 6) : [],
      hiringRecommendation: String(rawEval.hiringRecommendation || 'Lean Hire'),
      feedback: String(rawEval.feedback || ''),
      questionFeedback: Array.isArray(rawEval.questionFeedback) ? rawEval.questionFeedback : [],
    };

    const resourceItemSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        platform: { type: 'string' },
        url: { type: 'string' },
        category: { type: 'string' },
        whyRecommended: { type: 'string' },
      },
      required: ['name', 'platform', 'url', 'category', 'whyRecommended'],
    };

    // Step B: Generate Roadmap + Categorized Resources + Report Narrative in parallel
    const [roadmapRes, resourcesRes, reportRes] = await Promise.all([
      ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are a principal engineering mentor building a realistic, progressive 6-week improvement roadmap. Use real well-known resources and valid https:// URLs only.`,
        input: `Target Role: ${profile.role} (${profile.experienceLevel})
Difficulty Tested: ${profile.difficulty}
Overall Score: ${evaluation.overallScore}/100
Weaknesses: ${evaluation.weaknesses.join('; ')}
Skill Gaps: ${evaluation.skillGaps.join('; ')}
Skills: ${profile.skills.join(', ')}

Generate EXACTLY 6 progressive weeks (1 through 6) targeting the weakest dimensions first, with specific practice tasks, real URLs, and one realistic project per week.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              weeks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    week: { type: 'integer' },
                    title: { type: 'string' },
                    skillsToLearn: { type: 'array', items: { type: 'string' } },
                    goals: { type: 'array', items: { type: 'string' } },
                    resources: { type: 'array', items: resourceItemSchema },
                    practiceTasks: { type: 'array', items: { type: 'string' } },
                    project: { type: 'string' },
                  },
                  required: [
                    'week',
                    'title',
                    'skillsToLearn',
                    'goals',
                    'resources',
                    'practiceTasks',
                    'project',
                  ],
                },
              },
            },
            required: ['weeks'],
          },
        },
      }),
      ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are a technical learning curator. Recommend 2-3 high-signal, real resources with valid https:// URLs in each of the 5 categories: courses, documentation, books, youtube, codingPlatforms.`,
        input: `Role: ${profile.role}\nSkills: ${profile.skills.join(', ')}\nSkill Gaps: ${evaluation.skillGaps.join('; ')}\nWeaknesses: ${evaluation.weaknesses.join('; ')}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              courses: { type: 'array', items: resourceItemSchema },
              documentation: { type: 'array', items: resourceItemSchema },
              books: { type: 'array', items: resourceItemSchema },
              youtube: { type: 'array', items: resourceItemSchema },
              codingPlatforms: { type: 'array', items: resourceItemSchema },
            },
            required: ['courses', 'documentation', 'books', 'youtube', 'codingPlatforms'],
          },
        },
      }),
      ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are an executive career advisor writing concise, authoritative report prose for a formal PDF dossier.`,
        input: `Candidate: ${profile.candidateName}
Role: ${profile.role} (${profile.experienceLevel})
Difficulty: ${profile.difficulty} | Duration: ${profile.durationMinutes} min | Type: ${profile.interviewType}
Scores: Overall ${evaluation.overallScore}, Technical ${evaluation.technicalScore}, Confidence ${evaluation.confidenceScore}, Communication ${evaluation.communicationScore}, Behavioral ${evaluation.behavioralScore}, Problem Solving ${evaluation.problemSolvingScore}
Recommendation: ${evaluation.hiringRecommendation}
Strengths: ${evaluation.strengths.join('; ')}
Weaknesses: ${evaluation.weaknesses.join('; ')}
Skill Gaps: ${evaluation.skillGaps.join('; ')}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              executiveSummary: { type: 'string' },
              candidateReadinessVerdict: { type: 'string' },
              keyStrengthsAnalysis: { type: 'string' },
              growthAreasAnalysis: { type: 'string' },
              careerAdvice: { type: 'array', items: { type: 'string' } },
              next30DayActionPlan: { type: 'string' },
            },
            required: [
              'executiveSummary',
              'candidateReadinessVerdict',
              'keyStrengthsAnalysis',
              'growthAreasAnalysis',
              'careerAdvice',
              'next30DayActionPlan',
            ],
          },
        },
      }),
    ]);

    const roadmap = sanitizeJsonParse<{ weeks: any[] }>(roadmapRes.output_text, 'roadmap');
    roadmap.weeks.sort((a, b) => a.week - b.week);
    const resources = sanitizeJsonParse<any>(resourcesRes.output_text, 'resources');
    const reportContent = sanitizeJsonParse<any>(reportRes.output_text, 'report narrative');

    res.json({
      evaluation,
      roadmap,
      resources,
      reportContent,
      evaluatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// 4. Python Source Explorer & One-Click ZIP Download Endpoints
// ---------------------------------------------------------------------------
function collectPythonFiles(dir: string, root: string): Array<{ path: string; size: number }> {
  const results: Array<{ path: string; size: number }> = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectPythonFiles(fullPath, root));
    } else if (entry.isFile()) {
      const rel = path.relative(root, fullPath).replace(/\\/g, '/');
      results.push({ path: rel, size: fs.statSync(fullPath).size });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

app.get('/api/python-project/files', (_req, res) => {
  try {
    const files = collectPythonFiles(PYTHON_ROOT, PYTHON_ROOT);
    res.json({ rootName: 'IntervuAI', files });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to list files.' });
  }
});

app.get('/api/python-project/file', (req, res) => {
  try {
    const requested = typeof req.query.path === 'string' ? req.query.path : '';
    if (!requested) {
      res.status(400).json({ error: 'Missing file path parameter.' });
      return;
    }
    const resolved = path.resolve(PYTHON_ROOT, requested);
    if (!resolved.startsWith(PYTHON_ROOT + path.sep) || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.status(404).json({ error: 'Requested file not found.' });
      return;
    }
    const content = fs.readFileSync(resolved, 'utf-8');
    res.json({ path: path.relative(PYTHON_ROOT, resolved).replace(/\\/g, '/'), content });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to read file.' });
  }
});

app.get('/api/python-project/zip', async (_req, res) => {
  try {
    const zip = new JSZip();
    const folder = zip.folder('IntervuAI');
    if (!folder) {
      throw new Error('Failed to initialize ZIP archive.');
    }
    const files = collectPythonFiles(PYTHON_ROOT, PYTHON_ROOT);
    for (const file of files) {
      const fullPath = path.resolve(PYTHON_ROOT, file.path);
      if (fullPath.startsWith(PYTHON_ROOT + path.sep)) {
        folder.file(file.path, fs.readFileSync(fullPath));
      }
    }
    const archiveBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="IntervuAI-Python-Streamlit.zip"');
    res.send(archiveBuffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to build ZIP archive.' });
  }
});

// Exact preview app source export (strictly excludes .env secrets, node_modules, dist, .git, .aistudio)
const EXACT_APP_ROOT_FILES = new Set([
  '.env.example',
  '.gitignore',
  'index.html',
  'metadata.json',
  'package.json',
  'README.md',
  'server.ts',
  'tsconfig.json',
  'vite.config.ts',
]);

function collectExactAppDir(dir: string, root: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectExactAppDir(fullPath, root));
    } else if (entry.isFile()) {
      results.push(path.relative(root, fullPath).replace(/\\/g, '/'));
    }
  }
  return results;
}

app.get('/api/export/app-zip', async (_req, res) => {
  try {
    const appRoot = path.resolve(process.cwd());
    const zip = new JSZip();
    const folder = zip.folder('IntervuAI-App');
    if (!folder) {
      throw new Error('Failed to initialize ZIP archive.');
    }

    for (const fileName of EXACT_APP_ROOT_FILES) {
      const fullPath = path.resolve(appRoot, fileName);
      if (fullPath.startsWith(appRoot + path.sep) && fs.existsSync(fullPath)) {
        folder.file(fileName, fs.readFileSync(fullPath));
      }
    }

    const srcDir = path.resolve(appRoot, 'src');
    for (const relPath of collectExactAppDir(srcDir, appRoot)) {
      const fullPath = path.resolve(appRoot, relPath);
      if (fullPath.startsWith(srcDir + path.sep) && fs.existsSync(fullPath)) {
        folder.file(relPath, fs.readFileSync(fullPath));
      }
    }

    const archiveBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="IntervuAI-Exact-App.zip"');
    res.send(archiveBuffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to export app ZIP.' });
  }
});

// ---------------------------------------------------------------------------
// Mount Vite in dev, or static dist/ in production
// ---------------------------------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IntervuAI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start IntervuAI server:', err);
  process.exit(1);
});
