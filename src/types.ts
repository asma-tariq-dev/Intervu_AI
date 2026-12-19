export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';
export type InterviewDuration = 10 | 15 | 20 | 30 | 45;

export type AppPage =
  | 'home'
  | 'setup'
  | 'room'
  | 'evaluation'
  | 'roadmap'
  | 'report';

export interface ResumeAnalysis {
  candidateName: string;
  summary: string;
  extractedSkills: string[];
  projects: string[];
  experienceHighlights: string[];
}

export interface InterviewProfile {
  candidateName: string;
  role: string;
  experienceLevel: string;
  skills: string[];
  interviewType: string;
  difficulty: DifficultyLevel;
  durationMinutes: InterviewDuration;
  resumeAnalysis?: ResumeAnalysis | null;
}

export interface InterviewPrompt {
  stage: 'introduction' | 'technical' | 'behavioral' | 'follow_up' | 'wrap_up';
  reaction: string;
  question: string;
  focusArea: string;
}

export interface TranscriptEntry {
  turnNumber: number;
  stage: string;
  focusArea: string;
  question: string;
  answer: string;
  inputMode: 'voice' | 'text';
  elapsedSeconds: number;
  interviewerReaction: string;
}

export interface QuestionCritique {
  turnNumber: number;
  score: number;
  note: string;
}

export interface EvaluationResult {
  overallScore: number;
  technicalScore: number;
  confidenceScore: number;
  communicationScore: number;
  behavioralScore: number;
  problemSolvingScore: number;
  strengths: string[];
  weaknesses: string[];
  skillGaps: string[];
  hiringRecommendation: string;
  feedback: string;
  questionFeedback: QuestionCritique[];
}

export interface ResourceItem {
  name: string;
  platform: string;
  url: string;
  category: string;
  whyRecommended: string;
}

export interface RoadmapWeek {
  week: number;
  title: string;
  skillsToLearn: string[];
  goals: string[];
  resources: ResourceItem[];
  practiceTasks: string[];
  project: string;
}

export interface ImprovementRoadmap {
  weeks: RoadmapWeek[];
}

export interface CategorizedResources {
  courses: ResourceItem[];
  documentation: ResourceItem[];
  books: ResourceItem[];
  youtube: ResourceItem[];
  codingPlatforms: ResourceItem[];
}

export interface FinalReportContent {
  executiveSummary: string;
  candidateReadinessVerdict: string;
  keyStrengthsAnalysis: string;
  growthAreasAnalysis: string;
  careerAdvice: string[];
  next30DayActionPlan: string;
}

export interface FullEvaluationBundle {
  evaluation: EvaluationResult;
  roadmap: ImprovementRoadmap;
  resources: CategorizedResources;
  reportContent: FinalReportContent;
  evaluatedAt: string;
}
