import { describe, expect, it } from "vitest";
import { METRIC_KEYS, type MetricVector } from "./metrics";
import { SCOUT_BARS, SCOUT_TIPS } from "@/data/scouting";
import { buildOverall } from "./build";
import { writeMatchReport } from "./match-report";
import {
  SCOUT_BUDGET,
  SCOUT_MAX,
  SCOUT_MIN,
  blendRatings,
  checkComment,
  countRaters,
  describeRaters,
  newScoutToken,
  onSameScale,
  pickStrengthAndWeakness,
  scoutedAtPlayerLevel,
  topTwo,
  pointsLeft,
  scoutGaps,
  scoutZone,
  startingRating,
  validateScoutRating,
} from "./scouting";

const ORDER = SCOUT_BARS.map((b) => b.key);

function vec(n: number, overrides: Partial<MetricVector> = {}): MetricVector {
  return { ...(Object.fromEntries(METRIC_KEYS.map((k) => [k, n])) as MetricVector), ...overrides };
}

function submission(overrides: Record<string, unknown> = {}) {
  return {
    role: "TEAMMATE",
    metrics: vec(55),
    strengthNote: "Nobody on our team can stop them 1v1.",
    weaknessNote: "Fades in the second half of games.",
    ...overrides,
  };
}

describe("scouting words", () => {
  it("has a bar description and both tips for every metric", () => {
    expect(new Set(ORDER)).toEqual(new Set(METRIC_KEYS));
    expect(ORDER).toHaveLength(METRIC_KEYS.length);
    for (const k of METRIC_KEYS) {
      expect(SCOUT_TIPS[k].hidden.length).toBeGreaterThan(20);
      expect(SCOUT_TIPS[k].blind.length).toBeGreaterThan(20);
    }
  });

  it("labels values with the anchors the rater sees", () => {
    expect(scoutZone(25)).toBe("Still developing");
    expect(scoutZone(40)).toBe("Around average for the team");
    expect(scoutZone(60)).toBe("One of the best on the team");
    expect(scoutZone(80)).toBe("Stands out at any level");
  });
});

describe("points budget", () => {
  it("starts every bar at 50 with 60 points left", () => {
    expect(pointsLeft(startingRating())).toBe(60);
  });

  it("allows spending exactly the budget, and less", () => {
    expect(validateScoutRating(submission({ metrics: vec(55) })).ok).toBe(true); // 660
    expect(validateScoutRating(submission({ metrics: vec(40) })).ok).toBe(true);
  });

  it("rejects going over the budget", () => {
    const r = validateScoutRating(submission({ metrics: vec(55, { dribbleDensity: 56 }) }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain(String(SCOUT_BUDGET));
  });

  it("rejects values outside 25–95 and non-integers", () => {
    expect(validateScoutRating(submission({ metrics: vec(50, { scanning: SCOUT_MIN - 1 }) })).ok).toBe(false);
    expect(validateScoutRating(submission({ metrics: vec(40, { scanning: SCOUT_MAX + 1 }) })).ok).toBe(false);
    expect(validateScoutRating(submission({ metrics: vec(50, { scanning: 50.5 }) })).ok).toBe(false);
    const missing = vec(50) as Partial<MetricVector>;
    delete missing.endurance;
    expect(validateScoutRating(submission({ metrics: missing })).ok).toBe(false);
  });

  it("rejects an unknown role", () => {
    expect(validateScoutRating(submission({ role: "PARENT" })).ok).toBe(false);
  });
});

describe("strength and weakness", () => {
  it("picks the highest and lowest bar", () => {
    const v = vec(55, { finishingInstinct: 85, endurance: 30 });
    expect(pickStrengthAndWeakness(v, ORDER)).toEqual({ strength: "finishingInstinct", weakness: "endurance" });
  });

  it("breaks ties by the order the rater saw", () => {
    const v = vec(50, { scanning: 80, dribbleDensity: 80 });
    expect(pickStrengthAndWeakness(v, ORDER).strength).toBe("dribbleDensity"); // first bar shown
  });

  it("never asks about the same bar twice", () => {
    const { strength, weakness } = pickStrengthAndWeakness(vec(50), ORDER);
    expect(strength).not.toBe(weakness);
  });

  it("is picked by the server, ignoring what the client sent", () => {
    const r = validateScoutRating(
      submission({ metrics: vec(55, { passingRange: 75, duelAggression: 35 }), strengthKey: "scanning" }),
      ORDER,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.strengthKey).toBe("passingRange");
      expect(r.value.weaknessKey).toBe("duelAggression");
    }
  });
});

describe("the two sentences", () => {
  it("requires both, trimmed, under 140 characters", () => {
    expect(validateScoutRating(submission({ strengthNote: "   " })).ok).toBe(false);
    expect(validateScoutRating(submission({ weaknessNote: undefined })).ok).toBe(false);
    expect(validateScoutRating(submission({ weaknessNote: "x".repeat(141) })).ok).toBe(false);
    const r = validateScoutRating(submission({ strengthNote: "  Quick   feet.  " }));
    expect(r.ok && r.value.strengthNote).toBe("Quick feet.");
  });

  it("lets normal soccer talk through", () => {
    for (const t of [
      "Nobody on our team can stop them 1v1.",
      "Scored 12 goals in 2025 and kills defenders on the counter.",
      "Shoots from everywhere instead of picking the right moment!",
      "Their first touch is class.",
    ]) {
      expect(checkComment(t)).toEqual({ ok: true });
    }
  });

  it("blocks swearing, including spelled-around versions", () => {
    for (const t of ["you're shit", "fuuuuck off", "sh1t passer", "kys", "just kill yourself"]) {
      expect(checkComment(t).ok).toBe(false);
    }
  });

  it("blocks links and contact details", () => {
    expect(checkComment("watch my vids at youtube.com/me").ok).toBe(false);
    expect(checkComment("text me 555 123 4567").ok).toBe(false);
    expect(checkComment("email me at a@b.com").ok).toBe(false);
  });
});

describe("blend", () => {
  const teammateA = { role: "TEAMMATE" as const, metrics: vec(50) };
  const teammateB = { role: "TEAMMATE" as const, metrics: vec(60) };
  const coach = { role: "COACH" as const, metrics: vec(80) };

  it("stays hidden until 2 people have rated, even if one is a coach", () => {
    expect(blendRatings([])).toBeNull();
    expect(blendRatings([coach])).toBeNull();
  });

  it("averages teammates equally", () => {
    expect(blendRatings([teammateA, teammateB])!.scanning).toBe(55);
  });

  it("counts a coach double", () => {
    // (50 + 60 + 2×80) / 4 = 67.5 → 68
    expect(blendRatings([teammateA, teammateB, coach])!.scanning).toBe(68);
  });

  it("counts who rated", () => {
    const counts = countRaters([teammateA, teammateB, coach]);
    expect(counts).toEqual({ coaches: 1, teammates: 2 });
    expect(describeRaters(counts)).toBe("a coach and 2 teammates");
    expect(describeRaters({ coaches: 0, teammates: 1 })).toBe("1 teammate");
  });
});

describe("hidden strengths and blind spots", () => {
  it("lists gaps of 5 or more, biggest first", () => {
    const self = vec(60, { finishingInstinct: 80, passingRange: 45, scanning: 63 });
    const others = vec(60, { finishingInstinct: 50, passingRange: 70, dribbleDensity: 70, scanning: 60 });
    const { hiddenStrengths, blindSpots } = scoutGaps(self, others);
    expect(hiddenStrengths.map((g) => g.key)).toEqual(["passingRange", "dribbleDensity"]);
    expect(hiddenStrengths[0].gap).toBe(25);
    expect(blindSpots).toEqual([{ key: "finishingInstinct", gap: -30 }]); // scanning −3 is noise
  });
});

describe("same scale", () => {
  it("doesn't call everything a blind spot just because a self-scout runs high", () => {
    // Scouts spend a 660 budget (55 a bar); this self-scout averages 70 with the same shape.
    const others = vec(55, { finishingInstinct: 75, endurance: 35 });
    const self = vec(70, { finishingInstinct: 90, endurance: 50 });
    const { hiddenStrengths, blindSpots } = scoutGaps(self, others);
    expect(hiddenStrengths).toEqual([]);
    expect(blindSpots).toEqual([]);
    expect(onSameScale(self, others)).toEqual(others);
  });

  it("still finds real differences in what each side thinks is strongest", () => {
    const others = vec(55, { passingRange: 75, finishingInstinct: 35 });
    const self = vec(70, { finishingInstinct: 90, passingRange: 50 });
    const { hiddenStrengths, blindSpots } = scoutGaps(self, others);
    expect(hiddenStrengths[0].key).toBe("passingRange");
    expect(blindSpots[0].key).toBe("finishingInstinct");
  });
});

describe("scouted ratings at the player's level", () => {
  it("keeps the scouts' shape but the self-scout's level, so the OVR doesn't drop", () => {
    const self = vec(70, { explosiveness: 95, passingRange: 45 }); // self-scouts run high
    const scouts = vec(55, { passingRange: 80, explosiveness: 45 }); // budget: ~55 a bar
    const shown = scoutedAtPlayerLevel(scouts, self);
    const mean = (v: MetricVector) => METRIC_KEYS.reduce((t, k) => t + v[k], 0) / METRIC_KEYS.length;
    expect(Math.abs(mean(shown) - mean(self))).toBeLessThan(1);
    expect(buildOverall(shown, "W")).toBeGreaterThan(buildOverall(scouts, "W") + 10);
    // the scouts' strongest bar is still the strongest
    expect(topTwo(shown)[0]).toBe("passingRange");
  });

  it("never goes past 99", () => {
    const shown = scoutedAtPlayerLevel(vec(50, { scanning: 95 }), vec(90));
    expect(Math.max(...METRIC_KEYS.map((k) => shown[k]))).toBeLessThanOrEqual(99);
  });

  it("says who rated in the written report", () => {
    const pro = { knownAs: "Bukayo Saka", archetype: "Two-way creative winger", styleSummary: "Saka does it all.", metrics: vec(80) };
    const report = writeMatchReport({ athlete: vec(70), pro, deltas: vec(10), runnersUp: [], ratedBy: "a coach and 2 teammates" });
    expect(report).toContain("THE VERDICT: According to a coach and 2 teammates, Bukayo Saka is the pro you play most like.");
    expect(report).toContain("your scouts' ratings describe");
  });
});

describe("link token", () => {
  it("is long, URL-safe and different every time", () => {
    const a = newScoutToken();
    expect(a).toMatch(/^[a-z2-9]{12}$/);
    expect(newScoutToken()).not.toBe(a);
  });
});
