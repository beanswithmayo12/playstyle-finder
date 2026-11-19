/**
 * "Scouted by others": coaches and teammates rate a player, so the report
 * isn't only how the player sees themselves. See docs/11-scouted-by-others.md.
 *
 * The rules that keep the ratings honest:
 *  - a points budget: every rater spreads the same 660 points over 12 bars
 *    (25–95 each), so they can't rate everything 90 and have to pick real
 *    strengths and weaknesses
 *  - anchors on every bar (40 team average, 60 team best, 80 any level), so
 *    different raters' numbers mean the same thing
 *  - one sentence each on the highest and lowest bar, picked by the app
 *  - results only once at least 2 people have rated, and only as a blend,
 *    so no single rating can be picked out; a coach counts double
 *
 * Pure functions only (no database), so the rater page can use them too.
 */

import { METRIC_KEYS, type MetricKey, type MetricVector } from "./metrics";

export const SCOUT_BUDGET = 660; // average 55 per bar
export const SCOUT_MIN = 25;
export const SCOUT_MAX = 95;
export const SCOUT_START = 50; // every bar starts here; 600 spent, 60 left
export const SCOUT_NOTE_MAX = 140;
/** Results stay hidden until this many people have rated. */
export const MIN_RATINGS = 2;
/** A coach's rating counts this many times in the blend. */
export const COACH_WEIGHT = 2;
/** Differences smaller than this are noise, not a hidden strength or blind spot. */
export const GAP_THRESHOLD = 5;
/** Re-rate reminder interval. */
export const RERATE_DAYS = 28;

export type ScoutRole = "COACH" | "TEAMMATE";

/** The anchor a value falls in, shown under each bar while rating. */
export function scoutZone(v: number): string {
  if (v >= 80) return "Stands out at any level";
  if (v >= 60) return "One of the best on the team";
  if (v >= 40) return "Around average for the team";
  return "Still developing";
}

export function startingRating(): MetricVector {
  return Object.fromEntries(METRIC_KEYS.map((k) => [k, SCOUT_START])) as MetricVector;
}

export function pointsLeft(v: MetricVector): number {
  return SCOUT_BUDGET - METRIC_KEYS.reduce((s, k) => s + v[k], 0);
}

/**
 * The bars the rater is asked to explain: their highest and lowest. Ties go
 * to the bar shown first (`order`), and if every bar is equal the "weakness"
 * is simply the next bar, so the two are never the same.
 */
export function pickStrengthAndWeakness(
  v: MetricVector,
  order: readonly MetricKey[] = METRIC_KEYS,
): { strength: MetricKey; weakness: MetricKey } {
  let strength = order[0];
  let weakness = order[0];
  for (const k of order) {
    if (v[k] > v[strength]) strength = k;
    if (v[k] < v[weakness]) weakness = k;
  }
  if (strength === weakness) weakness = order[(order.indexOf(strength) + 1) % order.length];
  return { strength, weakness };
}

// ─────────────────────────── Comment check ───────────────────────────

// A basic, free filter. The plan is an AI check once there's budget for it
// (docs/11); until then this catches the obvious, and the player can report
// anything else. Matched on whole words after undoing common l33t swaps.
const BLOCKED_WORDS = [
  "fuck", "fucking", "fucker", "shit", "shitty", "bitch", "bastard", "cunt", "dick", "dickhead",
  "pussy", "cock", "whore", "slut", "fag", "faggot", "retard", "retarded", "nigger", "nigga",
  "kys", "stfu", "wanker", "twat", "asshole", "dumbass", "jackass",
];
const BLOCKED_PHRASES = ["kill yourself", "kill urself", "go die", "neck yourself"];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/3/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/0/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/7/g, "t")
    .replace(/(.)\1{2,}/g, "$1$1"); // "fuuuuck" → "fuuck"
}

export type CommentCheck = { ok: true } | { ok: false; reason: string };

export function checkComment(text: string): CommentCheck {
  // Links, emails and phone numbers: many players are minors, and a scouting
  // note never needs one.
  if (/https?:\/\/|www\.|\b[\w.-]+\.(com|net|org|io|gg|co)\b/i.test(text)) {
    return { ok: false, reason: "Leave links out. Just say what you see on the field." };
  }
  if (/\S+@\S+\.\S+/.test(text) || /(\d[\s.-]?){9,}/.test(text)) {
    return { ok: false, reason: "Leave contact details out. Just say what you see on the field." };
  }
  const flat = normalize(text);
  const words = new Set(flat.split(/[^a-z]+/).filter(Boolean));
  const squashed = flat.replace(/(.)\1+/g, "$1"); // "fuuck" → "fuck"
  const squashedWords = new Set(squashed.split(/[^a-z]+/).filter(Boolean));
  const spaced = ` ${flat.replace(/[^a-z]+/g, " ")} `;
  if (
    BLOCKED_WORDS.some((w) => words.has(w) || squashedWords.has(w)) ||
    BLOCKED_PHRASES.some((p) => spaced.includes(` ${p} `))
  ) {
    return { ok: false, reason: "Keep it about their game. Write it like a coach would." };
  }
  return { ok: true };
}

// ─────────────────────────── Validation ───────────────────────────

export interface ScoutSubmission {
  role: ScoutRole;
  metrics: MetricVector;
  strengthKey: MetricKey;
  weaknessKey: MetricKey;
  strengthNote: string;
  weaknessNote: string;
}

export type ScoutValidation =
  | { ok: true; value: ScoutSubmission }
  | { ok: false; reason: string };

/**
 * Check a rating from the rater page. The server picks the strength and
 * weakness bars itself from the numbers, so the notes always line up with
 * the bars they explain. `order` must match the order the rater saw.
 */
export function validateScoutRating(body: unknown, order: readonly MetricKey[] = METRIC_KEYS): ScoutValidation {
  if (typeof body !== "object" || body === null) return { ok: false, reason: "Missing rating." };
  const b = body as Record<string, unknown>;

  if (b.role !== "COACH" && b.role !== "TEAMMATE") {
    return { ok: false, reason: "Say whether you're a coach or a teammate." };
  }

  const m = b.metrics;
  if (typeof m !== "object" || m === null) return { ok: false, reason: "Missing ratings." };
  const metrics = {} as MetricVector;
  for (const k of METRIC_KEYS) {
    const n = (m as Record<string, unknown>)[k];
    if (typeof n !== "number" || !Number.isInteger(n) || n < SCOUT_MIN || n > SCOUT_MAX) {
      return { ok: false, reason: `Every rating must be a whole number from ${SCOUT_MIN} to ${SCOUT_MAX}.` };
    }
    metrics[k] = n;
  }
  if (pointsLeft(metrics) < 0) {
    return { ok: false, reason: `The ratings add up to more than the ${SCOUT_BUDGET}-point budget.` };
  }

  const notes: string[] = [];
  for (const field of ["strengthNote", "weaknessNote"] as const) {
    const raw = b[field];
    const note = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
    if (!note) return { ok: false, reason: "Write one sentence for each, so they know what to keep and what to fix." };
    if (note.length > SCOUT_NOTE_MAX) return { ok: false, reason: `Keep each sentence under ${SCOUT_NOTE_MAX} characters.` };
    const check = checkComment(note);
    if (!check.ok) return check;
    notes.push(note);
  }

  const { strength, weakness } = pickStrengthAndWeakness(metrics, order);
  return {
    ok: true,
    value: {
      role: b.role,
      metrics,
      strengthKey: strength,
      weaknessKey: weakness,
      strengthNote: notes[0],
      weaknessNote: notes[1],
    },
  };
}

// ─────────────────────────── Results ───────────────────────────

export interface RatingForBlend {
  role: ScoutRole;
  metrics: MetricVector;
}

export function countRaters(ratings: { role: ScoutRole }[]): { coaches: number; teammates: number } {
  return {
    coaches: ratings.filter((r) => r.role === "COACH").length,
    teammates: ratings.filter((r) => r.role === "TEAMMATE").length,
  };
}

/**
 * The average of everyone's ratings, with each coach counted COACH_WEIGHT
 * times. Null until MIN_RATINGS people have rated (people, not weight: one
 * coach alone is still one person, and their numbers would be on show).
 */
export function blendRatings(ratings: RatingForBlend[]): MetricVector | null {
  if (ratings.length < MIN_RATINGS) return null;
  const weight = (r: RatingForBlend) => (r.role === "COACH" ? COACH_WEIGHT : 1);
  const total = ratings.reduce((s, r) => s + weight(r), 0);
  return Object.fromEntries(
    METRIC_KEYS.map((k) => [k, Math.round(ratings.reduce((s, r) => s + weight(r) * r.metrics[k], 0) / total)]),
  ) as MetricVector;
}

export interface ScoutGap {
  key: MetricKey;
  /** others − self: positive means they rate you higher. */
  gap: number;
}

/**
 * Put the player's self-scout on the same scale as their scouts' ratings
 * before comparing them. Scouts spend a fixed budget (about 55 a bar), but a
 * self-scout has no budget and often averages 70+, so comparing raw numbers
 * would make almost every bar a "blind spot". Shifting the self-scout so its
 * average matches the scouts' compares what each side thinks the player's
 * strengths and weaknesses are, not how high the numbers run overall.
 */
export function onSameScale(self: MetricVector, others: MetricVector): MetricVector {
  const mean = (v: MetricVector) => METRIC_KEYS.reduce((s, k) => s + v[k], 0) / METRIC_KEYS.length;
  const shift = mean(others) - mean(self);
  return Object.fromEntries(
    METRIC_KEYS.map((k) => [k, Math.round(Math.min(99, Math.max(0, self[k] + shift)))]),
  ) as MetricVector;
}

/**
 * The scouted ratings the report shows: the SHAPE comes from the scouts (which
 * bars are high, which are low), the LEVEL from the player's own self-scout.
 * The budget keeps scouts around 55 a bar, so raw scouted numbers would drop a
 * player's OVR by 15+ points for no reason. This is onSameScale the other way
 * round, so the report, the chart and the profile always agree.
 */
export function scoutedAtPlayerLevel(scouted: MetricVector, self: MetricVector): MetricVector {
  return onSameScale(scouted, self);
}

/**
 * Hidden strengths: bars where others rate you GAP_THRESHOLD+ higher than you
 * rate yourself (on the same scale, see onSameScale). Blind spots: bars where
 * you rate yourself that much higher. Each list is sorted biggest gap first.
 */
export function scoutGaps(self: MetricVector, others: MetricVector) {
  const scaled = onSameScale(self, others);
  const rows: ScoutGap[] = METRIC_KEYS.map((key) => ({ key, gap: others[key] - scaled[key] }));
  return {
    hiddenStrengths: rows.filter((r) => r.gap >= GAP_THRESHOLD).sort((a, b) => b.gap - a.gap),
    blindSpots: rows.filter((r) => r.gap <= -GAP_THRESHOLD).sort((a, b) => a.gap - b.gap),
  };
}

/** The two highest bars, for the one-line "you see / they see" summary. */
export function topTwo(v: MetricVector): [MetricKey, MetricKey] {
  const sorted = [...METRIC_KEYS].sort((a, b) => v[b] - v[a]);
  return [sorted[0], sorted[1]];
}

/** "a coach and 2 teammates", "3 teammates" — who has rated, without names. */
export function describeRaters({ coaches, teammates }: { coaches: number; teammates: number }): string {
  const parts = [
    coaches ? (coaches === 1 ? "a coach" : `${coaches} coaches`) : null,
    teammates ? (teammates === 1 ? "1 teammate" : `${teammates} teammates`) : null,
  ].filter(Boolean);
  return parts.join(" and ") || "nobody yet";
}

/** Random, unguessable link token (URL-safe, no look-alike characters). */
export function newScoutToken(length = 12): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
