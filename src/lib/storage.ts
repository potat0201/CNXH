"use client";

import Dexie, { type Table } from "dexie";
import { createId } from "./id";
import { parseQuizMarkdown } from "./parser";
import { createDefaultProgress } from "./srs";
import type {
  AppSnapshot,
  ExamSession,
  Folder,
  ParsedQuestionSet,
  Question,
  QuestionSet,
  SourceType,
  UserProgress
} from "./types";

class QuizMasterDatabase extends Dexie {
  folders!: Table<Folder, string>;
  questionSets!: Table<QuestionSet, string>;
  questions!: Table<Question, string>;
  progress!: Table<UserProgress, string>;
  exams!: Table<ExamSession, string>;

  constructor() {
    super("quizmaster_offline_db");
    this.version(1).stores({
      folders: "id, name, createdAt",
      questionSets: "id, folderId, title, subject, chapter, createdAt",
      questions: "id, setId, groupLabel, orderIndex",
      progress: "id, questionId, status, srNextReview, lastReviewed",
      exams: "id, createdAt"
    });
  }
}

export const db = new QuizMasterDatabase();

export async function loadSnapshot(): Promise<AppSnapshot> {
  await ensureSeedData();

  const [folders, sets, questions, progress, exams] = await Promise.all([
    db.folders.orderBy("createdAt").toArray(),
    db.questionSets.orderBy("createdAt").toArray(),
    db.questions.orderBy("orderIndex").toArray(),
    db.progress.toArray(),
    db.exams.orderBy("createdAt").reverse().toArray()
  ]);

  return { folders, sets, questions, progress, exams };
}

export async function createFolder(name: string, description = "") {
  const folder: Folder = {
    id: createId("folder"),
    name: name.trim(),
    description: description.trim(),
    isPublic: false,
    createdAt: new Date().toISOString()
  };

  await db.folders.add(folder);
  return folder;
}

export async function saveImportedSet(params: {
  parsed: ParsedQuestionSet;
  folderId: string;
  sourceType: SourceType;
  title: string;
  subject?: string;
  chapter?: string;
  tags?: string[];
}) {
  const setId = createId("set");
  const now = new Date().toISOString();
  const set: QuestionSet = {
    id: setId,
    folderId: params.folderId,
    title: params.title.trim() || params.parsed.metadata.title || "Bộ đề mới",
    subject: params.subject?.trim() || params.parsed.metadata.subject,
    chapter: params.chapter?.trim() || params.parsed.metadata.chapter,
    sourceType: params.sourceType,
    tags: params.tags ?? params.parsed.metadata.tags ?? [],
    createdAt: now
  };

  const questions: Question[] = params.parsed.questions.map((question) => {
    const questionId = createId("question");
    return {
      id: questionId,
      setId,
      groupLabel: question.groupLabel,
      questionText: question.questionText,
      options: question.options.map((option, optionIndex) => ({
        ...option,
        id: `${questionId}_${optionIndex}_${option.key}`
      })),
      explanation: question.explanation,
      orderIndex: question.orderIndex
    };
  });

  const progress = questions.map((question) => createDefaultProgress(question.id));

  await db.transaction("rw", db.questionSets, db.questions, db.progress, async () => {
    await db.questionSets.add(set);
    await db.questions.bulkAdd(questions);
    await db.progress.bulkAdd(progress);
  });

  return { set, questions };
}

export async function upsertProgress(progress: UserProgress) {
  await db.progress.put(progress);
}

export async function upsertManyProgress(items: UserProgress[]) {
  await db.progress.bulkPut(items);
}

export async function saveExamSession(session: ExamSession) {
  await db.exams.add(session);
}

export async function deleteQuestionSet(setId: string) {
  const questions = await db.questions.where("setId").equals(setId).toArray();
  const questionIds = questions.map((question) => question.id);

  await db.transaction("rw", db.questionSets, db.questions, db.progress, async () => {
    await db.questionSets.delete(setId);
    await db.questions.where("setId").equals(setId).delete();
    if (questionIds.length > 0) {
      await db.progress.where("questionId").anyOf(questionIds).delete();
    }
  });
}

export async function resetAllData() {
  await db.transaction("rw", [db.folders, db.questionSets, db.questions, db.progress, db.exams], async () => {
    await Promise.all([db.folders.clear(), db.questionSets.clear(), db.questions.clear(), db.progress.clear(), db.exams.clear()]);
  });
}

async function ensureSeedData() {
  const folderCount = await db.folders.count();
  if (folderCount > 0) return;

  const folder: Folder = {
    id: createId("folder"),
    name: "CNXHKH",
    description: "Bộ đề mẫu để thử flashcard, thi tuỳ chỉnh và thống kê.",
    isPublic: false,
    createdAt: new Date().toISOString()
  };

  const parsed = parseQuizMarkdown(seedMarkdown);
  await db.folders.add(folder);
  await saveImportedSet({
    parsed,
    folderId: folder.id,
    sourceType: "manual",
    title: parsed.metadata.title || "CNXHKH - Ôn tập mẫu",
    subject: parsed.metadata.subject,
    chapter: parsed.metadata.chapter,
    tags: ["mẫu", "cnxhkh"]
  });
}

const seedMarkdown = `---
title: "CNXHKH - Ôn tập mẫu"
subject: "Chủ nghĩa xã hội khoa học"
chapter: "Chương 1"
---

## Nhóm 1: Nhập môn

**Câu 1.** Đối tượng nghiên cứu trung tâm của chủ nghĩa xã hội khoa học là gì?
- a. Quy luật vận động của tự nhiên
- b. ✅ Quy luật chính trị xã hội của quá trình chuyển từ chủ nghĩa tư bản lên chủ nghĩa xã hội
- c. Kỹ thuật tổ chức sản xuất công nghiệp
- d. Lịch sử các triều đại phong kiến

> Chủ nghĩa xã hội khoa học tập trung vào điều kiện, con đường và quy luật của quá trình chuyển biến xã hội.

**Câu 2.** Một trong ba bộ phận cấu thành chủ nghĩa Mác - Lênin là gì?
- a. Mỹ học cổ điển
- b. Quản trị học hiện đại
- c. ✅ Chủ nghĩa xã hội khoa học
- d. Địa chính trị học

> Ba bộ phận gồm triết học Mác - Lênin, kinh tế chính trị Mác - Lênin và chủ nghĩa xã hội khoa học.

## Nhóm 2: Sứ mệnh lịch sử

**Câu 3.** Giai cấp nào được chủ nghĩa Mác xác định có sứ mệnh lịch sử xoá bỏ chủ nghĩa tư bản?
- a. Giai cấp địa chủ
- b. Tầng lớp thương nhân
- c. ✅ Giai cấp công nhân
- d. Giai cấp quý tộc

> Sứ mệnh này gắn với vị trí của giai cấp công nhân trong nền sản xuất đại công nghiệp.

**Câu 4.** Nội dung kinh tế của sứ mệnh lịch sử giai cấp công nhân là gì?
- a. Bảo toàn quan hệ sản xuất cũ
- b. ✅ Xây dựng quan hệ sản xuất mới phù hợp với lực lượng sản xuất phát triển
- c. Chỉ cải cách bộ máy hành chính
- d. Thu hẹp sản xuất xã hội

> Nội dung kinh tế luôn gắn với việc thiết lập hình thái kinh tế xã hội mới.
`;
