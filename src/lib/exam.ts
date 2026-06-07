import { createId } from "./id";
import type { ExamAnswer, ExamConfig, ExamQuestion, ExamSession, Question, QuestionSet } from "./types";

export function createExamQuestions(
  questions: Question[],
  sets: QuestionSet[],
  config: ExamConfig
): ExamQuestion[] {
  const allowedSetIds = new Set(config.setIds);
  const allowedGroups = new Set(config.groupLabels);
  const chapterBySetId = new Map(sets.map((set) => [set.id, set.chapter]));

  const filtered = questions.filter((question) => {
    if (allowedSetIds.size > 0 && !allowedSetIds.has(question.setId)) return false;
    if (allowedGroups.size > 0 && !allowedGroups.has(question.groupLabel || "")) return false;
    if (config.chapter && chapterBySetId.get(question.setId) !== config.chapter) return false;
    return true;
  });

  return shuffle(filtered)
    .slice(0, Math.max(1, config.questionCount))
    .map((question) => ({
      ...question,
      shuffledOptions: shuffle(question.options)
    }));
}

export function buildExamSession(params: {
  setIds: string[];
  groupLabels: string[];
  chapter?: string;
  questions: ExamQuestion[];
  selections: Record<string, string | undefined>;
  timeLimitSec: number;
  timeTakenSec: number;
  createdAt?: Date;
}): ExamSession {
  const answers: ExamAnswer[] = params.questions.map((question) => {
    const selectedOptionId = params.selections[question.id];
    const selected = question.options.find((option) => option.id === selectedOptionId);
    const correct = question.options.find((option) => option.isCorrect) ?? question.options[0];

    return {
      questionId: question.id,
      questionText: question.questionText,
      groupLabel: question.groupLabel,
      selectedOptionId,
      selectedText: selected?.text,
      correctOptionId: correct.id,
      correctText: correct.text,
      isCorrect: selected?.id === correct.id,
      explanation: question.explanation
    };
  });

  return {
    id: createId("exam"),
    setIds: params.setIds,
    groupLabels: params.groupLabels,
    chapter: params.chapter,
    totalQuestions: params.questions.length,
    correctCount: answers.filter((answer) => answer.isCorrect).length,
    timeLimitSec: params.timeLimitSec,
    timeTakenSec: params.timeTakenSec,
    answers,
    createdAt: (params.createdAt ?? new Date()).toISOString()
  };
}

export function examScore(session: Pick<ExamSession, "correctCount" | "totalQuestions">) {
  if (session.totalQuestions === 0) return 0;
  return Math.round((session.correctCount / session.totalQuestions) * 100);
}

export function formatDuration(seconds: number) {
  const safeSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const rest = safeSeconds % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

export function shuffle<T>(items: T[]) {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
  }
  return next;
}
