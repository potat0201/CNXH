import { describe, expect, it } from "vitest";
import { scheduleReview } from "./srs";

describe("scheduleReview", () => {
  it("starts a successful card with a one day interval", () => {
    const reviewed = scheduleReview(undefined, "q1", 5, new Date("2026-06-07T00:00:00.000Z"));

    expect(reviewed.timesSeen).toBe(1);
    expect(reviewed.timesCorrect).toBe(1);
    expect(reviewed.srInterval).toBe(1);
    expect(reviewed.status).toBe("learning");
  });

  it("resets repetitions when the card is difficult", () => {
    const first = scheduleReview(undefined, "q1", 5, new Date("2026-06-07T00:00:00.000Z"));
    const second = scheduleReview(first, "q1", 2, new Date("2026-06-08T00:00:00.000Z"));

    expect(second.srRepetitions).toBe(0);
    expect(second.lapses).toBe(1);
    expect(second.status).toBe("needs_review");
  });
});
