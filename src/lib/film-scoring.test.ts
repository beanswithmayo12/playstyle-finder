import { describe, expect, it } from "vitest";
import { METRIC_KEYS } from "./metrics";
import { FILM_EVIDENCE, scoreFilm } from "./film-scoring";
import { STAT_DEFS } from "./film-stats";
import type { VideoEvent } from "./ai/video";

let t = 0;
function ev(type: string, outcome: VideoEvent["outcome"] = "success"): VideoEvent {
  t += 4;
  return { type, tStart: t, tEnd: t + 2, description: type, outcome, confidence: 0.8 };
}
const many = (n: number, type: string, outcome: VideoEvent["outcome"] = "success") =>
  Array.from({ length: n }, () => ev(type, outcome));

describe("film scoring", () => {
  it("covers every rating and only uses event types the app knows", () => {
    expect(Object.keys(FILM_EVIDENCE).sort()).toEqual([...METRIC_KEYS].sort());
    const known = new Set(STAT_DEFS.map((d) => d.type));
    for (const k of METRIC_KEYS) for (const type of Object.keys(FILM_EVIDENCE[k])) expect(known.has(type)).toBe(true);
  });

  it("is deterministic and stays within 20–95", () => {
    const log = [...many(30, "take_on"), ...many(20, "shot")];
    const a = scoreFilm(log, "W", 120);
    expect(scoreFilm(log, "W", 120)).toEqual(a);
    for (const k of METRIC_KEYS) {
      expect(a.metrics[k]).toBeGreaterThanOrEqual(20);
      expect(a.metrics[k]).toBeLessThanOrEqual(95);
    }
  });

  it("rates a dribbler's reel highest on dribbling", () => {
    const log = [...many(8, "take_on"), ...many(3, "burst"), ...many(2, "shot", "fail")];
    const { metrics } = scoreFilm(log, "W", 120);
    const top = [...METRIC_KEYS].sort((a, b) => metrics[b] - metrics[a])[0];
    expect(top).toBe("dribbleDensity");
  });

  it("rewards actions that work over actions that don't", () => {
    const good = scoreFilm(many(6, "take_on", "success"), "W", 120).metrics.dribbleDensity;
    const bad = scoreFilm(many(6, "take_on", "fail"), "W", 120).metrics.dribbleDensity;
    expect(good - bad).toBe(20);
  });

  it("counts per two minutes, so a longer reel doesn't win by length", () => {
    const short = scoreFilm(many(4, "shot"), "ST", 120).metrics.finishingInstinct;
    const long = scoreFilm(many(8, "shot"), "ST", 240).metrics.finishingInstinct;
    expect(short).toBe(long);
  });

  it("is confident only where the film shows something", () => {
    const { confidence } = scoreFilm(many(6, "take_on"), "W", 120);
    expect(confidence.dribbleDensity).toBeGreaterThan(0.75);
    expect(confidence.endurance).toBe(0.1); // a reel can't show stamina
    expect(confidence.finishingInstinct).toBe(0.1);
    expect(scoreFilm(many(10, "scan"), "CM", 120).confidence.scanning).toBe(0.5);
  });

  it("writes scout notes from the log", () => {
    const { scoutNotes } = scoreFilm([...many(6, "take_on"), ...many(2, "shot")], "W", 90);
    expect(scoutNotes).toMatch(/^From 8 actions in 2 minutes of film: 6 take-ons/);
    expect(scoutNotes).toContain("What stands out on film: Dribbling");
  });
});
