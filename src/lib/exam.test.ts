import { describe, expect, it } from "vitest";
import { buildExamSession, createExamQuestions, examScore } from "./exam";
import type { Question, QuestionSet } from "./types";

const sets: QuestionSet[] = [
  {
    id: "set_1",
    folderId: "folder_1",
    title: "Set 1",
    subject: "CNXHKH",
    chapter: "Chương 1",
    sourceType: "manual",
    tags: [],
    createdAt: "2026-06-07T00:00:00.000Z"
  }
];

const questions: Question[] = [
  {
    id: "q1",
    setId: "set_1",
    groupLabel: "Nhóm A",
    questionText: "Câu hỏi 1",
    options: [
      { id: "q1_a", key: "a", text: "Sai", isCorrect: false },
      { id: "q1_b", key: "b", text: "Đúng", isCorrect: true }
    ],
    orderIndex: 0
  },
  {
    id: "q2",
    setId: "set_1",
    groupLabel: "Nhóm B",
    questionText: "Câu hỏi 2",
    options: [
      { id: "q2_a", key: "a", text: "Đúng", isCorrect: true },
      { id: "q2_b", key: "b", text: "Sai", isCorrect: false }
    ],
    orderIndex: 1
  }
];

describe("exam engine", () => {
  it("filters questions by set and group", () => {
    const examQuestions = createExamQuestions(questions, sets, {
      setIds: ["set_1"],
      groupLabels: ["Nhóm A"],
      questionCount: 10,
      timeLimitMin: 15
    });

    expect(examQuestions).toHaveLength(1);
    expect(examQuestions[0].id).toBe("q1");
  });

  it("builds a scored exam session", () => {
    const examQuestions = createExamQuestions(questions, sets, {
      setIds: ["set_1"],
      groupLabels: [],
      questionCount: 1,
      timeLimitMin: 15
    });
    const session = buildExamSession({
      setIds: ["set_1"],
      groupLabels: [],
      questions: examQuestions,
      selections: { [examQuestions[0].id]: examQuestions[0].options.find((option) => option.isCorrect)?.id },
      timeLimitSec: 900,
      timeTakenSec: 120,
      createdAt: new Date("2026-06-07T00:00:00.000Z")
    });

    expect(session.correctCount).toBe(1);
    expect(examScore(session)).toBe(100);
  });
});
