import { createId } from "./id";
import type { ProgressStatus, UserProgress } from "./types";

export type ReviewQuality = 0 | 1 | 2 | 3 | 4 | 5;

const DAY_MS = 24 * 60 * 60 * 1000;

export function createDefaultProgress(questionId: string): UserProgress {
  return {
    id: createId("progress"),
    questionId,
    timesSeen: 0,
    timesCorrect: 0,
    lapses: 0,
    srEaseFactor: 2.5,
    srInterval: 0,
    srRepetitions: 0,
    status: "new"
  };
}

export function scheduleReview(
  progress: UserProgress | undefined,
  questionId: string,
  quality: ReviewQuality,
  now = new Date()
): UserProgress {
  const base = progress ?? createDefaultProgress(questionId);
  const isCorrect = quality >= 3;
  const next: UserProgress = {
    ...base,
    timesSeen: base.timesSeen + 1,
    timesCorrect: base.timesCorrect + (isCorrect ? 1 : 0),
    lapses: base.lapses + (quality < 3 ? 1 : 0),
    lastReviewed: now.toISOString()
  };

  if (quality < 3) {
    next.srRepetitions = 0;
    next.srInterval = quality <= 1 ? 0 : 1;
    next.srEaseFactor = Math.max(1.3, base.srEaseFactor - 0.2);
    next.status = "needs_review";
  } else {
    const repetitions = base.srRepetitions + 1;
    next.srRepetitions = repetitions;
    next.srEaseFactor = calculateEaseFactor(base.srEaseFactor, quality);
    next.srInterval = calculateInterval(repetitions, base.srInterval, next.srEaseFactor);
    next.status = next.srInterval >= 21 ? "mastered" : "learning";
  }

  next.srNextReview = new Date(now.getTime() + next.srInterval * DAY_MS).toISOString();
  return next;
}

export function isDue(progress?: UserProgress, now = new Date()) {
  if (!progress?.srNextReview) return true;
  return new Date(progress.srNextReview).getTime() <= now.getTime();
}

export function dueLabel(progress?: UserProgress, now = new Date()) {
  if (!progress?.srNextReview) return "Mới";
  const diff = new Date(progress.srNextReview).getTime() - now.getTime();
  if (diff <= 0) return "Đến hạn";
  const days = Math.ceil(diff / DAY_MS);
  return `${days} ngày nữa`;
}

function calculateEaseFactor(current: number, quality: ReviewQuality) {
  const adjusted = current + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  return Math.max(1.3, Number(adjusted.toFixed(2)));
}

function calculateInterval(repetitions: number, previousInterval: number, easeFactor: number) {
  if (repetitions <= 1) return 1;
  if (repetitions === 2) return 6;
  return Math.max(1, Math.round(previousInterval * easeFactor));
}

export function progressAccuracy(progress?: UserProgress) {
  if (!progress || progress.timesSeen === 0) return 0;
  return Math.round((progress.timesCorrect / progress.timesSeen) * 100);
}

export function statusLabel(status: ProgressStatus) {
  const labels: Record<ProgressStatus, string> = {
    new: "Mới",
    learning: "Đang học",
    mastered: "Đã thuộc",
    needs_review: "Cần ôn lại"
  };

  return labels[status];
}
