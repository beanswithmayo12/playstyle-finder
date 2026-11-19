import { describe, expect, it } from "vitest";
import { PROS } from "@/data/pros";
import { TACTICAL_QUESTIONS, type QuizAnswers } from "@/data/quiz";
import { ANSWER_EFFECTS } from "@/data/quiz-scoring";
import { METRIC_KEYS, type MetricKey, type MetricVector, type PositionGroup } from "./metrics";
import { rankMatches, type ProCandidate } from "./matching";
import { writeMatchReport } from "./match-report";
import { scoreQuiz } from "./quiz-scoring";

const candidates: ProCandidate[] = PROS.map((p) => ({
  id: p.slug,
  slug: p.slug,
  knownAs: p.knownAs,
  positionGroup: p.positionGroup as PositionGroup,
  metrics: p.metrics,
}));

/** Build a quiz submission from an option index per question (written answers left blank). */
function quiz(position: string, picks: Record<string, number>): QuizAnswers {
  const isGk = position === "GK";
  return {
    positionGroup: position,
    preferredFoot: "RIGHT",
    playingLevel: "HIGH_SCHOOL",
    tactical: TACTICAL_QUESTIONS.map((q) => {
      const options = (isGk && q.gkOptions) || q.options || [];
      return { id: q.id, question: q.prompt, answer: q.kind === "text" ? "" : (options[picks[q.id] ?? 0] ?? "") };
    }),
  };
}

const topMetrics = (m: MetricVector, n: number) => [...METRIC_KEYS].sort((a, b) => m[b] - m[a]).slice(0, n);

// A touchline dribbler: takes players on, runs in behind, shoots, quick feet.
const dribbler = quiz("W", {
  "under-pressure": 1, "attacking-movement": 0, shooting: 0, "passing-style": 0,
  tempo: 1, pressing: 3, duels: 2, athleticism: 0, scanning: 2,
});
// A holding midfielder: calm on the ball, holds position, switches play, presses smart.
const anchor = quiz("DM", {
  "under-pressure": 0, "attacking-movement": 3, shooting: 3, "passing-style": 2,
  tempo: 0, pressing: 2, duels: 1, athleticism: 1, scanning: 0,
});

describe("scoring table", () => {
  it("covers every multiple-choice question and every option, in order", () => {
    for (const q of TACTICAL_QUESTIONS.filter((x) => x.kind === "single")) {
      const entry = ANSWER_EFFECTS[q.id];
      expect(entry, `missing scoring for "${q.id}"`).toBeDefined();
      expect(entry.options.length, `${q.id} options`).toBe(q.options?.length);
      if (q.gkOptions) expect(entry.gkOptions?.length, `${q.id} keeper options`).toBe(q.gkOptions.length);
    }
  });

  it("only uses real metric names", () => {
    for (const entry of Object.values(ANSWER_EFFECTS)) {
      for (const effects of [...entry.options, ...(entry.gkOptions ?? [])]) {
        for (const k of Object.keys(effects)) expect(METRIC_KEYS).toContain(k as MetricKey);
      }
    }
  });
});

describe("scoreQuiz", () => {
  it("gives the same ratings for the same answers", () => {
    expect(scoreQuiz(dribbler)).toEqual(scoreQuiz(dribbler));
  });

  it("keeps every rating in range", () => {
    for (const m of [scoreQuiz(dribbler).metrics, scoreQuiz(anchor).metrics]) {
      for (const k of METRIC_KEYS) {
        expect(m[k]).toBeGreaterThanOrEqual(20);
        expect(m[k]).toBeLessThanOrEqual(95);
      }
    }
  });

  it("reads a dribbler as a dribbler", () => {
    const { metrics, scoutNotes } = scoreQuiz(dribbler);
    expect(topMetrics(metrics, 3)).toContain("dribbleDensity");
    expect(topMetrics(metrics, 3)).toContain("explosiveness");
    expect(metrics.dribbleDensity).toBeGreaterThan(metrics.defensivePositioning + 20);
    expect(scoutNotes).toMatch(/^A winger who /);
    expect(scoutNotes).toContain("takes defenders on 1v1");
  });

  it("reads a holding midfielder as a holding midfielder", () => {
    const { metrics } = scoreQuiz(anchor);
    expect(metrics.defensivePositioning).toBeGreaterThan(metrics.finishingInstinct + 25);
    expect(metrics.tempoControl).toBeGreaterThan(metrics.dribbleDensity);
  });

  it("scores keepers on the keeper answers", () => {
    const longBall = scoreQuiz(quiz("GK", { "under-pressure": 2 })).metrics;
    const shortPass = scoreQuiz(quiz("GK", { "under-pressure": 0 })).metrics;
    expect(longBall.passingRange).toBeGreaterThan(shortPass.passingRange);
  });

  it("ignores written answers and unknown options", () => {
    const withText = quiz("W", {});
    const strengths = withText.tactical.find((t) => t.id === "strengths")!;
    strengths.answer = "I shoot every time and live for physical battles";
    withText.tactical.push({ id: "made-up", question: "?", answer: "anything" });
    expect(scoreQuiz(withText).metrics).toEqual(scoreQuiz(quiz("W", {})).metrics);
  });

  it("is more confident about metrics more answers touched", () => {
    const { confidence } = scoreQuiz(dribbler);
    expect(confidence.dribbleDensity!).toBeGreaterThan(confidence.endurance!);
  });
});

describe("end to end against the real roster", () => {
  it("a quiz dribbler matches an attacking wide player", () => {
    const [best] = rankMatches(scoreQuiz(dribbler).metrics, "W", candidates);
    expect(["W", "AM", "ST"]).toContain(best.pro.positionGroup);
  });

  it("writes a report from the real numbers", () => {
    const metrics = scoreQuiz(dribbler).metrics;
    const ranked = rankMatches(metrics, "W", candidates);
    const pro = PROS.find((p) => p.slug === ranked[0].pro.slug)!;
    const report = writeMatchReport({
      athlete: metrics,
      pro,
      deltas: ranked[0].deltas,
      runnersUp: ranked.slice(1).map((r) => r.pro.knownAs),
    });
    expect(report).toContain(`${pro.knownAs} is the pro you play most like`);
    expect(report).not.toContain("..");
    expect(report).toContain("THE GAP:");
    expect(report).toContain(pro.styleSummary);
    expect(report).not.toMatch(/demo/i);
  });

  it("handles a player who is ahead of the pro everywhere", () => {
    const pro = PROS[0];
    const zero = Object.fromEntries(METRIC_KEYS.map((k) => [k, -5])) as MetricVector;
    const report = writeMatchReport({ athlete: pro.metrics, pro, deltas: zero, runnersUp: [] });
    expect(report).toContain("or ahead, on every rating");
  });

  it("leaves tiny gaps out of THE GAP", () => {
    const pro = PROS[0];
    const deltas = Object.fromEntries(METRIC_KEYS.map((k) => [k, 0])) as MetricVector;
    deltas.endurance = 20;
    deltas.scanning = 1;
    const report = writeMatchReport({ athlete: pro.metrics, pro, deltas, runnersUp: [] });
    expect(report).toContain("Engine (−20)");
    expect(report).not.toContain("Scanning (−1)");
  });
});
