export type SourceType = "manual" | "imported_md" | "imported_pdf" | "ai_generated";

export type Folder = {
  id: string;
  name: string;
  description?: string;
  isPublic: boolean;
  createdAt: string;
};

export type QuestionSet = {
  id: string;
  folderId: string;
  title: string;
  subject?: string;
  chapter?: string;
  sourceType: SourceType;
  tags: string[];
  createdAt: string;
};

export type QuestionOption = {
  id: string;
  key: string;
  text: string;
  isCorrect: boolean;
};

export type Question = {
  id: string;
  setId: string;
  groupLabel?: string;
  questionText: string;
  options: QuestionOption[];
  explanation?: string;
  orderIndex: number;
};

export type ParsedMetadata = {
  title?: string;
  subject?: string;
  chapter?: string;
  author?: string;
  tags?: string[];
};

export type ParsedQuestion = Omit<Question, "id" | "setId">;

export type ParsedQuestionSet = {
  metadata: ParsedMetadata;
  questions: ParsedQuestion[];
  warnings: string[];
};

export type ProgressStatus = "new" | "learning" | "mastered" | "needs_review";

export type UserProgress = {
  id: string;
  questionId: string;
  timesSeen: number;
  timesCorrect: number;
  lapses: number;
  srEaseFactor: number;
  srInterval: number;
  srRepetitions: number;
  srNextReview?: string;
  lastReviewed?: string;
  status: ProgressStatus;
};

export type ExamAnswer = {
  questionId: string;
  questionText: string;
  groupLabel?: string;
  selectedOptionId?: string;
  selectedText?: string;
  correctOptionId: string;
  correctText: string;
  isCorrect: boolean;
  explanation?: string;
};

export type ExamSession = {
  id: string;
  setIds: string[];
  groupLabels: string[];
  chapter?: string;
  totalQuestions: number;
  correctCount: number;
  timeLimitSec: number;
  timeTakenSec: number;
  answers: ExamAnswer[];
  createdAt: string;
};

export type ExamQuestion = Question & {
  shuffledOptions: QuestionOption[];
};

export type ExamConfig = {
  setIds: string[];
  groupLabels: string[];
  chapter?: string;
  questionCount: number;
  timeLimitMin: number;
};

export type AppSnapshot = {
  folders: Folder[];
  sets: QuestionSet[];
  questions: Question[];
  progress: UserProgress[];
  exams: ExamSession[];
};
