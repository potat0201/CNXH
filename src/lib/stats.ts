import { examScore } from "./exam";
import { isDue } from "./srs";
import type { AppSnapshot, ExamSession, Question, UserProgress } from "./types";

export function calculateStats(snapshot: AppSnapshot) {
  const progressByQuestion = new Map(snapshot.progress.map((item) => [item.questionId, item]));
  const studiedCount = snapshot.questions.filter((question) => {
    const progress = progressByQuestion.get(question.id);
    return progress && progress.timesSeen > 0;
  }).length;
  const dueCount = snapshot.questions.filter((question) => isDue(progressByQuestion.get(question.id))).length;
  const masteredCount = snapshot.progress.filter((progress) => progress.status === "mastered").length;
  const accuracy = calculateProgressAccuracy(snapshot.progress);
  const averageExamScore = average(snapshot.exams.map(examScore));

  return {
    folderCount: snapshot.folders.length,
    setCount: snapshot.sets.length,
    questionCount: snapshot.questions.length,
    studiedCount,
    dueCount,
    masteredCount,
    progressPercent: snapshot.questions.length ? Math.round((studiedCount / snapshot.questions.length) * 100) : 0,
    accuracy,
    averageExamScore,
    examCount: snapshot.exams.length
  };
}

export function calculateSetStats(questions: Question[], progress: UserProgress[]) {
  const progressByQuestion = new Map(progress.map((item) => [item.questionId, item]));
  const studied = questions.filter((question) => (progressByQuestion.get(question.id)?.timesSeen ?? 0) > 0).length;
  const correct = questions.reduce((sum, question) => sum + (progressByQuestion.get(question.id)?.timesCorrect ?? 0), 0);
  const seen = questions.reduce((sum, question) => sum + (progressByQuestion.get(question.id)?.timesSeen ?? 0), 0);

  return {
    questionCount: questions.length,
    studied,
    due: questions.filter((question) => isDue(progressByQuestion.get(question.id))).length,
    accuracy: seen ? Math.round((correct / seen) * 100) : 0
  };
}

export function latestExams(exams: ExamSession[], count = 6) {
  return [...exams]
    .sort((first, second) => new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime())
    .slice(0, count);
}

function calculateProgressAccuracy(progress: UserProgress[]) {
  const seen = progress.reduce((sum, item) => sum + item.timesSeen, 0);
  if (!seen) return 0;
  const correct = progress.reduce((sum, item) => sum + item.timesCorrect, 0);
  return Math.round((correct / seen) * 100);
}

function average(values: number[]) {
  if (values.length === 0) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}
