import type { ParsedMetadata, ParsedQuestion, ParsedQuestionSet, QuestionOption } from "./types";

const FRONTMATTER_RE = /^---\s*[\r\n]+([\s\S]*?)\r?\n---\s*/;
const GROUP_RE = /^##\s+(.+?)\s*$/;
const OPTION_RE = /^[-*]\s*([a-zA-Z])[\.)]\s+(.+)$/;
const QUESTION_RES = [
  /^\*\*\s*C(?:âu|au)\s+(\d+)[\.)]?\s*\*\*\s*(.+)$/i,
  /^C(?:âu|au)\s+(\d+)[\.)]\s+(.+)$/i,
  /^(\d+)[\.)]\s+(.+)$/
];

type MutableQuestion = {
  groupLabel?: string;
  questionText: string;
  options: QuestionOption[];
  explanationLines: string[];
  orderIndex: number;
};

export function parseQuizMarkdown(input: string): ParsedQuestionSet {
  const warnings: string[] = [];
  const withoutComments = input.replace(/<!--[\s\S]*?-->/g, "").replace(/\uFEFF/g, "");
  const { metadata, body } = parseFrontmatter(withoutComments);
  const lines = body.split(/\r?\n/);
  const questions: ParsedQuestion[] = [];
  let currentGroup = "";
  let current: MutableQuestion | undefined;
  let sawOption = false;

  const flush = () => {
    if (!current) return;

    if (current.options.length < 2) {
      warnings.push(`Câu ${current.orderIndex + 1} có ít hơn 2 đáp án.`);
    }

    if (!current.options.some((option) => option.isCorrect)) {
      warnings.push(`Câu ${current.orderIndex + 1} chưa có đáp án đúng.`);
    }

    questions.push({
      groupLabel: current.groupLabel,
      questionText: normalizeText(current.questionText) ?? current.questionText.trim(),
      options: current.options,
      explanation: normalizeText(current.explanationLines.join("\n")),
      orderIndex: current.orderIndex
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const groupMatch = line.match(GROUP_RE);
    if (groupMatch) {
      flush();
      current = undefined;
      sawOption = false;
      currentGroup = groupMatch[1].trim();
      continue;
    }

    const questionMatch = matchQuestionLine(line);
    if (questionMatch) {
      flush();
      current = {
        groupLabel: currentGroup || undefined,
        questionText: questionMatch.text,
        options: [],
        explanationLines: [],
        orderIndex: questions.length
      };
      sawOption = false;
      continue;
    }

    const optionMatch = line.match(OPTION_RE);
    if (optionMatch && current) {
      const parsedOption = parseOption(optionMatch[1], optionMatch[2], current.options.length);
      current.options.push(parsedOption);
      sawOption = true;
      continue;
    }

    if (line.startsWith(">") && current) {
      current.explanationLines.push(line.replace(/^>\s?/, ""));
      continue;
    }

    if (current && !sawOption) {
      current.questionText = `${current.questionText} ${line}`;
    }
  }

  flush();

  if (questions.length === 0) {
    warnings.push("Không tìm thấy câu hỏi hợp lệ. Hãy kiểm tra format **Câu N.** và các dòng đáp án.");
  }

  return { metadata, questions, warnings };
}

function parseFrontmatter(input: string): { metadata: ParsedMetadata; body: string } {
  const match = input.match(FRONTMATTER_RE);
  if (!match) return { metadata: {}, body: input };

  const metadata: ParsedMetadata = {};
  const block = match[1];

  for (const line of block.split(/\r?\n/)) {
    const [rawKey, ...rest] = line.split(":");
    if (!rawKey || rest.length === 0) continue;
    const key = rawKey.trim() as keyof ParsedMetadata;
    const value = rest.join(":").trim().replace(/^["']|["']$/g, "");

    if (key === "tags") {
      metadata.tags = value
        .replace(/^\[|\]$/g, "")
        .split(",")
        .map((tag) => tag.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
      continue;
    }

    if (["title", "subject", "chapter", "author"].includes(key)) {
      metadata[key] = value;
    }
  }

  return { metadata, body: input.slice(match[0].length) };
}

function matchQuestionLine(line: string): { number: number; text: string } | undefined {
  for (const pattern of QUESTION_RES) {
    const match = line.match(pattern);
    if (match) {
      return { number: Number(match[1]), text: match[2].trim() };
    }
  }

  return undefined;
}

function parseOption(key: string, rawText: string, index: number): QuestionOption {
  const correctByMark = /✅|✔|\[x\]|\(đúng\)|\(dung\)|\*\s*đúng\s*\*/i.test(rawText);
  const text = rawText
    .replace(/✅|✔|\[x\]/gi, "")
    .replace(/\s*\((?:đúng|dung)\)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  return {
    id: `option_${index}_${key.toLowerCase()}`,
    key: key.toLowerCase(),
    text,
    isCorrect: correctByMark
  };
}

function normalizeText(value?: string) {
  return value?.replace(/\s+\n/g, "\n").replace(/[ \t]+/g, " ").trim() || undefined;
}
