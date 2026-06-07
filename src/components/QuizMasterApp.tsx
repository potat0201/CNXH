"use client";

import {
  ArrowClockwise,
  Books,
  Brain,
  ChartLine,
  CheckCircle,
  DownloadSimple,
  FileArrowUp,
  FilePdf,
  FloppyDisk,
  FolderPlus,
  GraduationCap,
  Play,
  Trash,
  WarningCircle
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { buildExamSession, createExamQuestions, examScore, formatDuration } from "@/lib/exam";
import { extractPdfText } from "@/lib/pdf";
import { parseQuizMarkdown } from "@/lib/parser";
import {
  createFolder,
  deleteQuestionSet,
  loadSnapshot,
  resetAllData,
  saveExamSession,
  saveImportedSet,
  upsertManyProgress,
  upsertProgress
} from "@/lib/storage";
import { calculateSetStats, calculateStats, latestExams } from "@/lib/stats";
import { dueLabel, isDue, progressAccuracy, scheduleReview, statusLabel } from "@/lib/srs";
import type {
  AppSnapshot,
  ExamConfig,
  ExamQuestion,
  ExamSession,
  ParsedQuestionSet,
  Question,
  SourceType
} from "@/lib/types";

type TabKey = "library" | "import" | "flashcards" | "exam" | "stats";

type ImportDraft = {
  parsed: ParsedQuestionSet;
  sourceType: SourceType;
  fileName: string;
  title: string;
  subject: string;
  chapter: string;
  tagsInput: string;
  folderId: string;
};

type ActiveExam = {
  config: ExamConfig;
  questions: ExamQuestion[];
  selections: Record<string, string | undefined>;
  startedAt: number;
  timeLimitSec: number;
};

const tabs: Array<{ key: TabKey; label: string; Icon: typeof Books }> = [
  { key: "library", label: "Thư viện", Icon: Books },
  { key: "import", label: "Import", Icon: FileArrowUp },
  { key: "flashcards", label: "Flashcard", Icon: Brain },
  { key: "exam", label: "Thi thử", Icon: GraduationCap },
  { key: "stats", label: "Thống kê", Icon: ChartLine }
];

const EMPTY_SNAPSHOT: AppSnapshot = {
  folders: [],
  sets: [],
  questions: [],
  progress: [],
  exams: []
};

export function QuizMasterApp() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("library");
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setIsLoading(true);
    }
    const nextSnapshot = await loadSnapshot();
    setSnapshot(nextSnapshot);
    if (showLoader) {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  const data = snapshot ?? EMPTY_SNAPSHOT;
  const stats = useMemo(() => calculateStats(data), [data]);
  const progressByQuestion = useMemo(() => new Map(data.progress.map((item) => [item.questionId, item])), [data.progress]);
  const questionsBySet = useMemo(() => {
    const map = new Map<string, Question[]>();
    for (const question of data.questions) {
      const list = map.get(question.setId) ?? [];
      list.push(question);
      map.set(question.setId, list);
    }
    return map;
  }, [data.questions]);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2800);
  }, []);

  const showError = useCallback((message: string) => {
    setError(message);
    window.setTimeout(() => setError(""), 5200);
  }, []);

  return (
    <main className="app-shell min-h-[100dvh] px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
        <header className="flex flex-col gap-4 border-b border-[var(--line)] pb-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-lg bg-[var(--accent)] text-white">
                <GraduationCap size={25} weight="duotone" />
              </div>
              <div>
                <h1 className="text-2xl font-bold leading-tight sm:text-3xl">QuizMaster</h1>
                <p className="max-w-2xl text-sm leading-6 text-[var(--muted)]">
                  Import bộ đề, ôn flashcard theo SM-2, tạo đề thi tuỳ chỉnh và học offline trên cùng một màn hình.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:flex">
            <QuickMetric label="Bộ đề" value={stats.setCount} />
            <QuickMetric label="Câu hỏi" value={stats.questionCount} />
            <QuickMetric label="Đến hạn" value={stats.dueCount} />
            <QuickMetric label="Đã học" value={`${stats.progressPercent}%`} />
          </div>
        </header>

        <nav className="grid grid-cols-5 gap-1 rounded-lg border border-[var(--line)] bg-white p-1 shadow-sm">
          {tabs.map(({ key, label, Icon }) => (
            <button
              key={key}
              className={`focus-ring flex min-h-12 flex-col items-center justify-center gap-1 rounded-md px-1 text-[0.72rem] font-semibold transition sm:min-h-11 sm:flex-row sm:text-sm ${
                activeTab === key
                  ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]"
                  : "text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
              }`}
              onClick={() => setActiveTab(key)}
              type="button"
            >
              <Icon size={19} weight={activeTab === key ? "duotone" : "regular"} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {notice ? <InlineStatus tone="success" message={notice} /> : null}
        {error ? <InlineStatus tone="error" message={error} /> : null}

        {isLoading ? (
          <LoadingState />
        ) : (
          <>
            {activeTab === "library" ? (
              <LibraryView
                data={data}
                questionsBySet={questionsBySet}
                onRefresh={refresh}
                onNotice={showNotice}
                onError={showError}
              />
            ) : null}
            {activeTab === "import" ? (
              <ImportView
                folders={data.folders}
                onSaved={async () => {
                  await refresh(false);
                  showNotice("Đã lưu bộ đề vào thư viện.");
                  setActiveTab("library");
                }}
                onError={showError}
              />
            ) : null}
            {activeTab === "flashcards" ? (
              <FlashcardView
                sets={data.sets}
                questions={data.questions}
                progressByQuestion={progressByQuestion}
                onReviewed={async (questionId, quality) => {
                  const next = scheduleReview(progressByQuestion.get(questionId), questionId, quality);
                  await upsertProgress(next);
                  await refresh(false);
                }}
              />
            ) : null}
            {activeTab === "exam" ? (
              <ExamView
                data={data}
                questionsBySet={questionsBySet}
                progressByQuestion={progressByQuestion}
                onSaved={async () => {
                  await refresh(false);
                  showNotice("Đã lưu lịch sử thi và cập nhật tiến độ.");
                }}
                onError={showError}
              />
            ) : null}
            {activeTab === "stats" ? <StatsView data={data} /> : null}
          </>
        )}
      </div>
    </main>
  );
}

function QuickMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-white px-3 py-2">
      <p className="text-[0.72rem] font-bold uppercase text-[var(--muted)]">{label}</p>
      <p className="font-mono text-lg font-bold text-[var(--ink)]">{value}</p>
    </div>
  );
}

function InlineStatus({ tone, message }: { tone: "success" | "error"; message: string }) {
  return (
    <div
      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
        tone === "success"
          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
          : "border-red-200 bg-red-50 text-red-900"
      }`}
    >
      {tone === "success" ? <CheckCircle className="mt-0.5 shrink-0" size={18} /> : <WarningCircle className="mt-0.5 shrink-0" size={18} />}
      <span>{message}</span>
    </div>
  );
}

function LoadingState() {
  return (
    <section className="grid gap-3 md:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="panel h-36 animate-pulse bg-white" />
      ))}
    </section>
  );
}

function LibraryView({
  data,
  questionsBySet,
  onRefresh,
  onNotice,
  onError
}: {
  data: AppSnapshot;
  questionsBySet: Map<string, Question[]>;
  onRefresh: () => Promise<void>;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [folderName, setFolderName] = useState("");
  const [folderDescription, setFolderDescription] = useState("");

  async function handleCreateFolder() {
    if (!folderName.trim()) {
      onError("Nhập tên folder trước khi tạo.");
      return;
    }

    await createFolder(folderName, folderDescription);
    setFolderName("");
    setFolderDescription("");
    await onRefresh();
    onNotice("Đã tạo folder mới.");
  }

  async function handleDeleteSet(setId: string) {
    await deleteQuestionSet(setId);
    await onRefresh();
    onNotice("Đã xoá bộ đề.");
  }

  async function handleReset() {
    await resetAllData();
    await onRefresh();
    onNotice("Đã reset dữ liệu và tạo lại bộ đề mẫu.");
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-4">
        {data.folders.map((folder) => {
          const sets = data.sets.filter((set) => set.folderId === folder.id);
          return (
            <div key={folder.id} className="panel overflow-hidden">
              <div className="border-b border-[var(--line)] p-4">
                <h2 className="text-lg font-bold">{folder.name}</h2>
                {folder.description ? <p className="mt-1 text-sm text-[var(--muted)]">{folder.description}</p> : null}
              </div>

              {sets.length === 0 ? (
                <EmptyState title="Folder này chưa có bộ đề" body="Chuyển sang tab Import để thêm file Markdown hoặc PDF text-based." />
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {sets.map((set) => {
                    const setQuestions = questionsBySet.get(set.id) ?? [];
                    const setStats = calculateSetStats(setQuestions, data.progress);
                    return (
                      <article key={set.id} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                        <div className="space-y-2">
                          <div>
                            <h3 className="font-bold">{set.title}</h3>
                            <p className="text-sm text-[var(--muted)]">
                              {[set.subject, set.chapter, set.sourceType.replace("imported_", "").toUpperCase()].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2 text-xs font-semibold">
                            <Badge>{setStats.questionCount} câu</Badge>
                            <Badge>{setStats.studied} đã học</Badge>
                            <Badge>{setStats.due} đến hạn</Badge>
                            <Badge>{setStats.accuracy}% đúng</Badge>
                          </div>
                        </div>
                        <button className="button-danger w-full md:w-auto" onClick={() => void handleDeleteSet(set.id)} type="button">
                          <Trash size={18} />
                          Xoá
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <aside className="space-y-4">
        <div className="panel p-4">
          <h2 className="mb-3 text-lg font-bold">Tạo folder</h2>
          <div className="space-y-3">
            <div>
              <label className="label" htmlFor="folder-name">
                Tên folder
              </label>
              <input id="folder-name" className="field" value={folderName} onChange={(event) => setFolderName(event.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="folder-description">
                Mô tả
              </label>
              <textarea
                id="folder-description"
                className="field min-h-24"
                value={folderDescription}
                onChange={(event) => setFolderDescription(event.target.value)}
              />
            </div>
            <button className="button-primary w-full" onClick={() => void handleCreateFolder()} type="button">
              <FolderPlus size={18} />
              Tạo folder
            </button>
          </div>
        </div>

        <div className="panel-muted p-4">
          <h2 className="text-lg font-bold">Dữ liệu offline</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Bộ đề, tiến độ flashcard và lịch sử thi đang được lưu trong IndexedDB trên máy này.
          </p>
          <button className="button-secondary mt-4 w-full" onClick={() => void handleReset()} type="button">
            <ArrowClockwise size={18} />
            Reset dữ liệu mẫu
          </button>
        </div>
      </aside>
    </section>
  );
}

function ImportView({
  folders,
  onSaved,
  onError
}: {
  folders: AppSnapshot["folders"];
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  async function handleFile(file?: File) {
    if (!file) return;
    setIsParsing(true);
    setDraft(null);

    try {
      const extension = file.name.split(".").pop()?.toLowerCase();
      const sourceType: SourceType = extension === "pdf" ? "imported_pdf" : "imported_md";
      const text = extension === "pdf" ? await extractPdfText(file) : await file.text();

      if (extension === "pdf" && text.trim().length < 40) {
        onError("PDF này có vẻ là file scan hoặc không có text layer. Phase 2 chỉ hỗ trợ PDF text-based.");
        return;
      }

      const parsed = parseQuizMarkdown(text);
      setDraft({
        parsed,
        sourceType,
        fileName: file.name,
        title: parsed.metadata.title ?? file.name.replace(/\.[^.]+$/, ""),
        subject: parsed.metadata.subject ?? "",
        chapter: parsed.metadata.chapter ?? "",
        tagsInput: parsed.metadata.tags?.join(", ") ?? "",
        folderId: folders[0]?.id ?? ""
      });
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "Không đọc được file import.");
    } finally {
      setIsParsing(false);
    }
  }

  async function saveDraft() {
    if (!draft) return;
    if (!draft.folderId) {
      onError("Bạn cần có ít nhất một folder trước khi lưu bộ đề.");
      return;
    }

    await saveImportedSet({
      parsed: draft.parsed,
      folderId: draft.folderId,
      sourceType: draft.sourceType,
      title: draft.title,
      subject: draft.subject,
      chapter: draft.chapter,
      tags: draft.tagsInput
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean)
    });

    setDraft(null);
    await onSaved();
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="panel p-4">
        <h2 className="text-lg font-bold">Import câu hỏi</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          Hỗ trợ Markdown theo template chuẩn và PDF có text layer. File được parse ngay trên trình duyệt.
        </p>

        <label className="mt-4 flex min-h-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-[#b9cac0] bg-[var(--surface-muted)] p-5 text-center transition hover:border-[var(--accent)]">
          {isParsing ? <ArrowClockwise className="animate-spin text-[var(--accent)]" size={30} /> : <FileArrowUp className="text-[var(--accent)]" size={34} />}
          <span className="font-bold">{isParsing ? "Đang parse file..." : "Chọn file .md hoặc .pdf"}</span>
          <span className="text-sm text-[var(--muted)]">PDF scan sẽ cần OCR ở phase sau.</span>
          <input
            className="sr-only"
            type="file"
            accept=".md,.markdown,.pdf,text/markdown,application/pdf"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
        </label>

        <a className="button-secondary mt-4 w-full" href="/quizmaster-template.md" download>
          <DownloadSimple size={18} />
          Tải template Markdown
        </a>
      </div>

      <div className="panel overflow-hidden">
        {!draft ? (
          <EmptyState
            title="Chưa có bản preview"
            body="Sau khi chọn file, hệ thống sẽ hiển thị metadata, cảnh báo parse và danh sách câu hỏi để bạn kiểm tra trước khi lưu."
          />
        ) : (
          <>
            <div className="border-b border-[var(--line)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                {draft.sourceType === "imported_pdf" ? <FilePdf size={22} className="text-[var(--danger)]" /> : <FileArrowUp size={22} className="text-[var(--accent)]" />}
                <h2 className="text-lg font-bold">{draft.fileName}</h2>
                <Badge>{draft.parsed.questions.length} câu</Badge>
              </div>
            </div>

            <div className="grid gap-4 p-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
              <div className="space-y-3">
                <div>
                  <label className="label" htmlFor="import-folder">
                    Folder
                  </label>
                  <select
                    id="import-folder"
                    className="field"
                    value={draft.folderId}
                    onChange={(event) => setDraft({ ...draft, folderId: event.target.value })}
                  >
                    {folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name}
                      </option>
                    ))}
                  </select>
                </div>
                <DraftField label="Tên bộ đề" value={draft.title} onChange={(title) => setDraft({ ...draft, title })} />
                <DraftField label="Môn học" value={draft.subject} onChange={(subject) => setDraft({ ...draft, subject })} />
                <DraftField label="Chương" value={draft.chapter} onChange={(chapter) => setDraft({ ...draft, chapter })} />
                <DraftField label="Tags" value={draft.tagsInput} onChange={(tagsInput) => setDraft({ ...draft, tagsInput })} />
                <button className="button-primary w-full" onClick={() => void saveDraft()} type="button">
                  <FloppyDisk size={18} />
                  Lưu vào thư viện
                </button>
              </div>

              <div className="space-y-4">
                {draft.parsed.warnings.length > 0 ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    <p className="font-bold">Cảnh báo parse</p>
                    <ul className="mt-2 list-inside list-disc space-y-1">
                      {draft.parsed.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                    Parser không phát hiện lỗi format.
                  </div>
                )}

                <div className="max-h-[34rem] space-y-3 overflow-auto pr-1 scrollbar-thin">
                  {draft.parsed.questions.map((question, index) => (
                    <article key={`${question.orderIndex}-${question.questionText}`} className="rounded-lg border border-[var(--line)] bg-white p-3">
                      <p className="text-xs font-bold uppercase text-[var(--muted)]">
                        Câu {index + 1} {question.groupLabel ? `· ${question.groupLabel}` : ""}
                      </p>
                      <h3 className="mt-1 font-bold">{question.questionText}</h3>
                      <div className="mt-3 space-y-2">
                        {question.options.map((option) => (
                          <div
                            key={option.id}
                            className={`rounded-md border px-3 py-2 text-sm ${
                              option.isCorrect ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-[var(--line)]"
                            }`}
                          >
                            <span className="font-bold">{option.key}.</span> {option.text}
                          </div>
                        ))}
                      </div>
                      {question.explanation ? <p className="mt-3 text-sm text-[var(--muted)]">{question.explanation}</p> : null}
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function DraftField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = `draft-${label.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="field" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function FlashcardView({
  sets,
  questions,
  progressByQuestion,
  onReviewed
}: {
  sets: AppSnapshot["sets"];
  questions: Question[];
  progressByQuestion: Map<string, AppSnapshot["progress"][number]>;
  onReviewed: (questionId: string, quality: 2 | 4 | 5) => Promise<void>;
}) {
  const [setId, setSetId] = useState("");
  const [group, setGroup] = useState("");
  const [isRevealed, setIsRevealed] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);

  useEffect(() => {
    if (!setId && sets[0]) setSetId(sets[0].id);
  }, [setId, sets]);

  const groups = useMemo(
    () => unique(questions.filter((question) => !setId || question.setId === setId).map((question) => question.groupLabel || "Chưa phân nhóm")),
    [questions, setId]
  );

  const filteredQuestions = useMemo(
    () =>
      questions.filter((question) => {
        if (setId && question.setId !== setId) return false;
        if (group && (question.groupLabel || "Chưa phân nhóm") !== group) return false;
        return true;
      }),
    [group, questions, setId]
  );

  const dueQuestions = filteredQuestions.filter((question) => isDue(progressByQuestion.get(question.id)));
  const queue = dueQuestions.length > 0 ? dueQuestions : filteredQuestions;
  const current = queue.length > 0 ? queue[cardIndex % queue.length] : undefined;
  const progress = current ? progressByQuestion.get(current.id) : undefined;

  async function review(quality: 2 | 4 | 5) {
    if (!current) return;
    await onReviewed(current.id, quality);
    setIsRevealed(false);
    setCardIndex((value) => value + 1);
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <aside className="panel p-4">
        <h2 className="text-lg font-bold">Flashcard SM-2</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Câu khó quay lại sớm, câu đã thuộc được giãn lịch tự động.</p>

        <div className="mt-4 space-y-3">
          <div>
            <label className="label" htmlFor="flash-set">
              Bộ đề
            </label>
            <select id="flash-set" className="field" value={setId} onChange={(event) => setSetId(event.target.value)}>
              {sets.map((set) => (
                <option key={set.id} value={set.id}>
                  {set.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="flash-group">
              Nhóm câu hỏi
            </label>
            <select id="flash-group" className="field" value={group} onChange={(event) => setGroup(event.target.value)}>
              <option value="">Tất cả nhóm</option>
              {groups.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <SmallMetric label="Đang lọc" value={filteredQuestions.length} />
            <SmallMetric label="Đến hạn" value={dueQuestions.length} />
          </div>
        </div>
      </aside>

      <div className="panel min-h-[28rem] p-4">
        {!current ? (
          <EmptyState title="Chưa có câu để ôn" body="Hãy import bộ đề hoặc chọn bộ đề khác trong danh sách." />
        ) : (
          <article className="flex min-h-[26rem] flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <div>
                <p className="text-sm font-bold text-[var(--accent-strong)]">{current.groupLabel || "Chưa phân nhóm"}</p>
                <p className="text-xs text-[var(--muted)]">
                  {statusLabel(progress?.status ?? "new")} · {dueLabel(progress)}
                </p>
              </div>
              <Badge>{progressAccuracy(progress)}% đúng</Badge>
            </div>

            <div className="flex flex-1 flex-col justify-center py-6">
              <h2 className="text-xl font-bold leading-8 sm:text-2xl">{current.questionText}</h2>
              <div className="mt-5 grid gap-2">
                {current.options.map((option) => (
                  <div
                    key={option.id}
                    className={`rounded-lg border px-3 py-3 text-sm sm:text-base ${
                      isRevealed && option.isCorrect ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-[var(--line)] bg-white"
                    }`}
                  >
                    <span className="font-bold">{option.key}.</span> {option.text}
                  </div>
                ))}
              </div>

              {isRevealed ? (
                <div className="mt-5 rounded-lg border border-[var(--line)] bg-[var(--surface-muted)] p-4">
                  <p className="font-bold">Giải thích</p>
                  <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{current.explanation || "Chưa có giải thích cho câu này."}</p>
                </div>
              ) : null}
            </div>

            <div className="grid gap-2 border-t border-[var(--line)] pt-3 sm:grid-cols-4">
              <button className="button-secondary sm:col-span-2" onClick={() => setIsRevealed(true)} type="button" disabled={isRevealed}>
                <CheckCircle size={18} />
                Lật đáp án
              </button>
              <button className="button-danger" onClick={() => void review(2)} type="button" disabled={!isRevealed}>
                Cần ôn lại
              </button>
              <button className="button-secondary" onClick={() => void review(4)} type="button" disabled={!isRevealed}>
                Tạm ổn
              </button>
              <button className="button-primary sm:col-span-4" onClick={() => void review(5)} type="button" disabled={!isRevealed}>
                Đã thuộc
              </button>
            </div>
          </article>
        )}
      </div>
    </section>
  );
}

function ExamView({
  data,
  questionsBySet,
  progressByQuestion,
  onSaved,
  onError
}: {
  data: AppSnapshot;
  questionsBySet: Map<string, Question[]>;
  progressByQuestion: Map<string, AppSnapshot["progress"][number]>;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [config, setConfig] = useState<ExamConfig>({
    setIds: [],
    groupLabels: [],
    chapter: "",
    questionCount: 10,
    timeLimitMin: 15
  });
  const [activeExam, setActiveExam] = useState<ActiveExam | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [result, setResult] = useState<ExamSession | null>(null);

  useEffect(() => {
    if (config.setIds.length === 0 && data.sets.length > 0) {
      setConfig((current) => ({ ...current, setIds: [data.sets[0].id] }));
    }
  }, [config.setIds.length, data.sets]);

  const selectedQuestions = config.setIds.flatMap((setId) => questionsBySet.get(setId) ?? []);
  const groupOptions = unique(selectedQuestions.map((question) => question.groupLabel || "Chưa phân nhóm"));
  const chapterOptions = unique(data.sets.map((set) => set.chapter).filter(Boolean) as string[]);
  const availableQuestionCount = createExamQuestions(data.questions, data.sets, { ...config, questionCount: Number.MAX_SAFE_INTEGER }).length;

  const finishExam = useCallback(async () => {
    if (!activeExam) return;

    const timeTakenSec = Math.min(activeExam.timeLimitSec, Math.max(1, Math.round((Date.now() - activeExam.startedAt) / 1000)));
    const session = buildExamSession({
      setIds: activeExam.config.setIds,
      groupLabels: activeExam.config.groupLabels,
      chapter: activeExam.config.chapter,
      questions: activeExam.questions,
      selections: activeExam.selections,
      timeLimitSec: activeExam.timeLimitSec,
      timeTakenSec
    });

    const nextProgress = session.answers.map((answer) =>
      scheduleReview(progressByQuestion.get(answer.questionId), answer.questionId, answer.isCorrect ? 4 : 2)
    );

    await saveExamSession(session);
    await upsertManyProgress(nextProgress);
    setResult(session);
    setActiveExam(null);
    await onSaved();
  }, [activeExam, onSaved, progressByQuestion]);

  useEffect(() => {
    if (!activeExam) return;

    const timer = window.setInterval(() => {
      const elapsed = Math.round((Date.now() - activeExam.startedAt) / 1000);
      const nextRemaining = Math.max(0, activeExam.timeLimitSec - elapsed);
      setRemainingSec(nextRemaining);
      if (nextRemaining === 0) {
        window.clearInterval(timer);
        void finishExam();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeExam, finishExam]);

  function toggleSet(setId: string) {
    setConfig((current) => {
      const exists = current.setIds.includes(setId);
      const setIds = exists ? current.setIds.filter((id) => id !== setId) : [...current.setIds, setId];
      return { ...current, setIds, groupLabels: [] };
    });
  }

  function toggleGroup(group: string) {
    setConfig((current) => {
      const exists = current.groupLabels.includes(group);
      return {
        ...current,
        groupLabels: exists ? current.groupLabels.filter((item) => item !== group) : [...current.groupLabels, group]
      };
    });
  }

  function startExam() {
    const questions = createExamQuestions(data.questions, data.sets, config);
    if (questions.length === 0) {
      onError("Không có câu hỏi phù hợp với bộ lọc đề thi.");
      return;
    }

    const timeLimitSec = Math.max(1, config.timeLimitMin) * 60;
    setResult(null);
    setRemainingSec(timeLimitSec);
    setActiveExam({
      config,
      questions,
      selections: {},
      startedAt: Date.now(),
      timeLimitSec
    });
  }

  if (activeExam) {
    return (
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="panel divide-y divide-[var(--line)] overflow-hidden">
          {activeExam.questions.map((question, questionIndex) => (
            <article key={question.id} className="p-4">
              <p className="text-sm font-bold text-[var(--accent-strong)]">
                Câu {questionIndex + 1} · {question.groupLabel || "Chưa phân nhóm"}
              </p>
              <h2 className="mt-2 font-bold leading-7">{question.questionText}</h2>
              <div className="mt-4 grid gap-2">
                {question.shuffledOptions.map((option) => {
                  const selected = activeExam.selections[question.id] === option.id;
                  return (
                    <button
                      key={option.id}
                      className={`focus-ring rounded-lg border px-3 py-3 text-left transition ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]"
                          : "border-[var(--line)] bg-white hover:bg-[var(--surface-muted)]"
                      }`}
                      onClick={() =>
                        setActiveExam((current) =>
                          current
                            ? {
                                ...current,
                                selections: { ...current.selections, [question.id]: option.id }
                              }
                            : current
                        )
                      }
                      type="button"
                    >
                      <span className="font-bold">{option.key}.</span> {option.text}
                    </button>
                  );
                })}
              </div>
            </article>
          ))}
        </div>

        <aside className="panel sticky top-4 h-fit p-4">
          <p className="text-sm font-bold text-[var(--muted)]">Thời gian còn lại</p>
          <p className="stat-value mt-1 text-[var(--accent-strong)]">{formatDuration(remainingSec)}</p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Đã chọn {Object.keys(activeExam.selections).length}/{activeExam.questions.length} câu
          </p>
          <button className="button-primary mt-4 w-full" onClick={() => void finishExam()} type="button">
            <CheckCircle size={18} />
            Nộp bài
          </button>
        </aside>
      </section>
    );
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <aside className="panel p-4">
        <h2 className="text-lg font-bold">Tạo đề thi tuỳ chỉnh</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Chọn bộ đề, chương, nhóm câu hỏi, số câu và thời gian.</p>

        <div className="mt-4 space-y-4">
          <div>
            <p className="label">Bộ đề</p>
            <div className="space-y-2">
              {data.sets.map((set) => (
                <label key={set.id} className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white p-3 text-sm">
                  <input checked={config.setIds.includes(set.id)} type="checkbox" onChange={() => toggleSet(set.id)} />
                  <span className="font-semibold">{set.title}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="exam-chapter">
              Chương
            </label>
            <select
              id="exam-chapter"
              className="field"
              value={config.chapter}
              onChange={(event) => setConfig({ ...config, chapter: event.target.value })}
            >
              <option value="">Tất cả chương</option>
              {chapterOptions.map((chapter) => (
                <option key={chapter} value={chapter}>
                  {chapter}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="label">Nhóm câu hỏi</p>
            <div className="max-h-40 space-y-2 overflow-auto pr-1 scrollbar-thin">
              {groupOptions.length === 0 ? (
                <p className="text-sm text-[var(--muted)]">Chưa có nhóm để chọn.</p>
              ) : (
                groupOptions.map((group) => (
                  <label key={group} className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white p-3 text-sm">
                    <input checked={config.groupLabels.includes(group)} type="checkbox" onChange={() => toggleGroup(group)} />
                    <span className="font-semibold">{group}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label="Số câu"
              max={Math.max(1, availableQuestionCount)}
              min={1}
              value={config.questionCount}
              onChange={(questionCount) => setConfig({ ...config, questionCount })}
            />
            <NumberField
              label="Phút"
              max={180}
              min={1}
              value={config.timeLimitMin}
              onChange={(timeLimitMin) => setConfig({ ...config, timeLimitMin })}
            />
          </div>

          <button className="button-primary w-full" onClick={startExam} type="button">
            <Play size={18} />
            Bắt đầu thi
          </button>
        </div>
      </aside>

      <div className="space-y-4">
        <div className="panel p-4">
          <h2 className="text-lg font-bold">Tóm tắt đề thi</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <SmallMetric label="Có thể chọn" value={availableQuestionCount} />
            <SmallMetric label="Số câu thi" value={Math.min(config.questionCount, availableQuestionCount || config.questionCount)} />
            <SmallMetric label="Thời gian" value={`${config.timeLimitMin} phút`} />
          </div>
        </div>

        {result ? <ExamResult session={result} /> : <EmptyState title="Chưa có kết quả mới" body="Sau khi nộp bài, bảng phân tích đúng sai và giải thích từng câu sẽ hiện tại đây." />}
      </div>
    </section>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <label className="label" htmlFor={`number-${label}`}>
        {label}
      </label>
      <input
        id={`number-${label}`}
        className="field"
        max={max}
        min={min}
        type="number"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function ExamResult({ session }: { session: ExamSession }) {
  return (
    <div className="panel overflow-hidden">
      <div className="border-b border-[var(--line)] p-4">
        <p className="text-sm font-bold text-[var(--muted)]">Kết quả bài thi</p>
        <h2 className="mt-1 text-2xl font-bold">
          {session.correctCount}/{session.totalQuestions} câu đúng · {examScore(session)}%
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Thời gian làm bài: {formatDuration(session.timeTakenSec)}</p>
      </div>
      <div className="divide-y divide-[var(--line)]">
        {session.answers.map((answer, index) => (
          <article key={answer.questionId} className="p-4">
            <p className={`text-sm font-bold ${answer.isCorrect ? "text-emerald-700" : "text-red-700"}`}>
              Câu {index + 1}: {answer.isCorrect ? "Đúng" : "Sai"}
            </p>
            <h3 className="mt-2 font-bold">{answer.questionText}</h3>
            <p className="mt-2 text-sm text-[var(--muted)]">Bạn chọn: {answer.selectedText || "Chưa chọn"}</p>
            <p className="mt-1 text-sm text-[var(--muted)]">Đáp án đúng: {answer.correctText}</p>
            {answer.explanation ? <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{answer.explanation}</p> : null}
          </article>
        ))}
      </div>
    </div>
  );
}

function StatsView({ data }: { data: AppSnapshot }) {
  const stats = calculateStats(data);
  const recentExams = latestExams(data.exams);

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Câu hỏi" value={stats.questionCount} body={`${stats.setCount} bộ đề trong ${stats.folderCount} folder`} />
          <StatCard label="Đã học" value={`${stats.progressPercent}%`} body={`${stats.studiedCount} câu đã xem ít nhất một lần`} />
          <StatCard label="Cần ôn" value={stats.dueCount} body={`${stats.masteredCount} câu đang ở trạng thái đã thuộc`} />
          <StatCard label="Điểm thi TB" value={`${stats.averageExamScore}%`} body={`${stats.examCount} lượt thi đã lưu`} />
        </div>

        <div className="panel overflow-hidden">
          <div className="border-b border-[var(--line)] p-4">
            <h2 className="text-lg font-bold">Lịch sử thi</h2>
          </div>
          {recentExams.length === 0 ? (
            <EmptyState title="Chưa có lịch sử thi" body="Tạo một đề thi tuỳ chỉnh để bắt đầu theo dõi tiến bộ." />
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {recentExams.map((exam) => (
                <article key={exam.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div>
                    <h3 className="font-bold">
                      {exam.correctCount}/{exam.totalQuestions} câu đúng · {examScore(exam)}%
                    </h3>
                    <p className="text-sm text-[var(--muted)]">
                      {new Date(exam.createdAt).toLocaleString("vi-VN")} · {formatDuration(exam.timeTakenSec)}
                    </p>
                  </div>
                  <Badge>{exam.groupLabels.length ? exam.groupLabels.join(", ") : "Tất cả nhóm"}</Badge>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      <aside className="panel p-4">
        <h2 className="text-lg font-bold">Tiến độ theo bộ đề</h2>
        <div className="mt-4 space-y-3">
          {data.sets.map((set) => {
            const setQuestions = data.questions.filter((question) => question.setId === set.id);
            const setStats = calculateSetStats(setQuestions, data.progress);
            return (
              <div key={set.id} className="rounded-lg border border-[var(--line)] bg-white p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold">{set.title}</h3>
                    <p className="text-sm text-[var(--muted)]">{set.subject || "Chưa gắn môn học"}</p>
                  </div>
                  <Badge>{setStats.accuracy}%</Badge>
                </div>
                <div className="mt-3 h-2 rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${setStats.questionCount ? Math.round((setStats.studied / setStats.questionCount) * 100) : 0}%` }}
                  />
                </div>
                <p className="mt-2 text-xs font-semibold text-[var(--muted)]">
                  {setStats.studied}/{setStats.questionCount} câu đã học · {setStats.due} đến hạn
                </p>
              </div>
            );
          })}
        </div>
      </aside>
    </section>
  );
}

function StatCard({ label, value, body }: { label: string; value: string | number; body: string }) {
  return (
    <div className="panel p-4">
      <p className="text-sm font-bold text-[var(--muted)]">{label}</p>
      <p className="stat-value mt-2">{value}</p>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{body}</p>
    </div>
  );
}

function SmallMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-white p-3">
      <p className="text-xs font-bold uppercase text-[var(--muted)]">{label}</p>
      <p className="mt-1 font-mono text-lg font-bold">{value}</p>
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center rounded-md bg-[var(--accent-soft)] px-2 py-1 text-xs font-bold text-[var(--accent-strong)]">{children}</span>;
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center px-5 py-8 text-center">
      <Books className="text-[var(--accent)]" size={34} weight="duotone" />
      <h2 className="mt-3 text-lg font-bold">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-[var(--muted)]">{body}</p>
    </div>
  );
}

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}
