import { describe, expect, it } from "vitest";
import { parseQuizMarkdown } from "./parser";

describe("parseQuizMarkdown", () => {
  it("parses metadata, groups, answers and explanations", () => {
    const parsed = parseQuizMarkdown(`---
title: "Bộ đề kiểm thử"
subject: "CNXHKH"
chapter: "Chương 1"
tags: ["ôn tập", "thi"]
---

## Nhóm 1: Cơ bản

**Câu 1.** Câu hỏi đầu tiên?
- a. Sai
- b. ✅ Đúng
- c. Sai

> Vì đáp án b đúng.
`);

    expect(parsed.metadata.title).toBe("Bộ đề kiểm thử");
    expect(parsed.metadata.tags).toEqual(["ôn tập", "thi"]);
    expect(parsed.questions).toHaveLength(1);
    expect(parsed.questions[0].groupLabel).toBe("Nhóm 1: Cơ bản");
    expect(parsed.questions[0].options[1].isCorrect).toBe(true);
    expect(parsed.questions[0].explanation).toContain("đáp án b");
    expect(parsed.warnings).toHaveLength(0);
  });

  it("warns when a question has no correct answer", () => {
    const parsed = parseQuizMarkdown(`**Câu 1.** Thiếu đáp án đúng?
- a. Một
- b. Hai`);

    expect(parsed.questions).toHaveLength(1);
    expect(parsed.warnings[0]).toContain("chưa có đáp án đúng");
  });
});
