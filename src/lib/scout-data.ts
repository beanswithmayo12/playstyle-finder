/**
 * Database side of "Scouted by others" (rules live in src/lib/scouting.ts).
 * Everything here runs on the server only.
 */

import { prisma } from "@/lib/db";
import type { MetricKey, MetricVector, PositionGroup } from "@/lib/metrics";
import { displayMatchPercent, rankMatches, type MatchScore, type ProCandidate } from "@/lib/matching";
import { loadProCandidates } from "@/lib/pros";
import {
  blendRatings,
  countRaters,
  newScoutToken,
  onSameScale,
  scoutGaps,
  scoutedAtPlayerLevel,
  topTwo,
  type ScoutRole,
} from "@/lib/scouting";
import { SCOUT_BARS, SCOUT_TIPS } from "@/data/scouting";
import { PRACTICE_HABITS } from "@/data/practice-habits";
import { METRIC_LABELS } from "@/components/metric-labels";

/** The player's scouting link, created the first time they need one. */
export async function ensureScoutLink(userId: string) {
  const existing = await prisma.scoutLink.findUnique({ where: { userId } });
  if (existing) return existing;
  // Tokens are random; a clash is astronomically unlikely, but retry anyway.
  for (let i = 0; i < 3; i++) {
    try {
      return await prisma.scoutLink.create({ data: { userId, token: newScoutToken() } });
    } catch (err) {
      const again = await prisma.scoutLink.findUnique({ where: { userId } });
      if (again) return again; // created by a parallel request
      if (i === 2) throw err;
    }
  }
  throw new Error("unreachable");
}

export interface VisibleRating {
  id: string;
  role: ScoutRole;
  metrics: MetricVector;
  strengthKey: string;
  strengthNote: string;
  weaknessKey: string;
  weaknessNote: string;
  updatedAt: Date;
}

/** Ratings that count: everything the player hasn't reported. Newest first. */
export async function loadVisibleRatings(linkId: string): Promise<VisibleRating[]> {
  const rows = await prisma.scoutRating.findMany({
    where: { linkId, hidden: false },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    metrics: r.metrics as MetricVector,
    strengthKey: r.strengthKey,
    strengthNote: r.strengthNote,
    weaknessKey: r.weaknessKey,
    weaknessNote: r.weaknessNote,
    updatedAt: r.updatedAt,
  }));
}

export interface ScoutedMatch {
  /** Everyone's ratings blended, as the scouts gave them (about 55 a bar). */
  blended: MetricVector;
  /** The scouts' shape at the player's own level: what the report shows. */
  metrics: MetricVector;
  counts: { coaches: number; teammates: number };
  /** Best matches for the scouted ratings, best first (empty only if no pros). */
  ranked: MatchScore[];
  ratings: VisibleRating[];
  showCoachComments: boolean;
}

/**
 * The player's scouted match, or null until MIN_RATINGS people have rated.
 * Every page that shows a scouted match (dashboard, recruiting profile,
 * share page, programs) goes through here, so they always agree.
 */
export async function loadScoutedMatch(args: {
  userId: string;
  self: MetricVector;
  position: PositionGroup;
  candidates?: ProCandidate[];
}): Promise<ScoutedMatch | null> {
  const link = await prisma.scoutLink.findUnique({ where: { userId: args.userId } });
  if (!link) return null;
  const ratings = await loadVisibleRatings(link.id);
  const blended = blendRatings(ratings);
  if (!blended) return null;
  const metrics = scoutedAtPlayerLevel(blended, args.self);
  return {
    blended,
    metrics,
    counts: countRaters(ratings),
    ranked: rankMatches(metrics, args.position, args.candidates ?? (await loadProCandidates())),
    ratings,
    showCoachComments: link.showCoachComments,
  };
}

/** The approved coach quote for the recruiting profile, if the player opted in. */
export function coachQuote(scouted: ScoutedMatch): { key: string; text: string } | null {
  if (!scouted.showCoachComments) return null;
  const coach = scouted.ratings.find((r) => r.role === "COACH");
  return coach ? { key: coach.strengthKey, text: coach.strengthNote } : null;
}

// ─────────────────────── The "What others see" tab ───────────────────────

export interface ScoutComment {
  ratingId: string;
  kind: "Strength" | "To work on";
  label: string;
  text: string;
}

export interface ScoutedPanelData {
  link: string;
  counts: { coaches: number; teammates: number };
  total: number;
  unlocked: boolean;
  selfLabel: string;
  /** True when the self-scout row is shifted onto the scouts' points budget. */
  selfScaled: boolean;
  rows: { key: MetricKey; label: string; self: number; others: number | null }[];
  insight: string | null;
  hiddenStrengths: { label: string; gap: number; tip: string }[];
  blindSpots: { label: string; gap: number; tip: string }[];
  teammateComments: ScoutComment[];
  coachComments: ScoutComment[];
  showCoachComments: boolean;
  practice: { metricLabel: string; title: string; detail: string } | null;
  reminders: { on: boolean; next: string | null; due: boolean };
  scoutedMatch: { knownAs: string; archetype: string; matchPercent: number } | null;
  selfMatch: { knownAs: string; matchPercent: number };
}

const joinAnd = (a: string, b: string) => `${a} and ${b}`;

export async function buildScoutedPanel(args: {
  userId: string;
  appUrl: string;
  self: MetricVector;
  selfIsFilm: boolean;
  position: PositionGroup;
  selfMatch: { knownAs: string; matchPercent: number };
  /** From loadScoutedMatch, so the tab and the scoreboard name the same pro. */
  scouted: ScoutedMatch | null;
}): Promise<ScoutedPanelData> {
  const link = await ensureScoutLink(args.userId);
  const ratings = args.scouted?.ratings ?? (await loadVisibleRatings(link.id));
  const counts = countRaters(ratings);
  const others = args.scouted?.blended ?? null;
  // Once there are ratings, show the self-scout on the scouts' scale so the
  // chart and the gap numbers agree (see onSameScale).
  const self = others ? onSameScale(args.self, others) : args.self;

  const rows = SCOUT_BARS.map(({ key }) => ({
    key,
    label: METRIC_LABELS[key],
    self: Math.round(self[key]),
    others: others ? others[key] : null,
  }));

  let insight: string | null = null;
  let hiddenStrengths: ScoutedPanelData["hiddenStrengths"] = [];
  let blindSpots: ScoutedPanelData["blindSpots"] = [];
  let practice: ScoutedPanelData["practice"] = null;
  let scoutedMatch: ScoutedPanelData["scoutedMatch"] = null;

  if (others) {
    const mine = topTwo(args.self);
    const theirs = topTwo(others);
    const l = (k: MetricKey) => METRIC_LABELS[k];
    insight =
      new Set([...mine, ...theirs]).size === 2
        ? `You and your scouts agree: ${joinAnd(l(theirs[0]), l(theirs[1]))} are your best.`
        : `You rate yourself highest in ${joinAnd(l(mine[0]), l(mine[1]))}. Your scouts rate you highest in ${joinAnd(l(theirs[0]), l(theirs[1]))}.`;

    const gaps = scoutGaps(args.self, others);
    hiddenStrengths = gaps.hiddenStrengths.map((g) => ({ label: l(g.key), gap: g.gap, tip: SCOUT_TIPS[g.key].hidden }));
    blindSpots = gaps.blindSpots.map((g) => ({ label: l(g.key), gap: g.gap, tip: SCOUT_TIPS[g.key].blind }));

    const worst = gaps.blindSpots[0]?.key;
    if (worst) practice = { metricLabel: l(worst), ...PRACTICE_HABITS[worst][0] };

    const best = args.scouted?.ranked[0];
    if (best) {
      const pro = await prisma.proPlayer.findUnique({ where: { id: best.pro.id }, select: { archetype: true } });
      scoutedMatch = {
        knownAs: best.pro.knownAs,
        archetype: pro?.archetype ?? "",
        matchPercent: displayMatchPercent(best.similarity),
      };
    }
  }

  // Comments only once results unlock, so a single rater can't be singled out.
  const comments = (role: ScoutRole) =>
    others
      ? ratings
          .filter((r) => r.role === role)
          .flatMap((r): ScoutComment[] => [
            { ratingId: r.id, kind: "Strength", label: METRIC_LABELS[r.strengthKey as MetricKey], text: r.strengthNote },
            { ratingId: r.id, kind: "To work on", label: METRIC_LABELS[r.weaknessKey as MetricKey], text: r.weaknessNote },
          ])
      : [];

  return {
    link: `${args.appUrl}/rate/${link.token}`,
    counts,
    total: ratings.length,
    unlocked: !!others,
    selfScaled: !!others,
    selfLabel: args.selfIsFilm ? "Your film" : "Your self-scout",
    rows,
    insight,
    hiddenStrengths,
    blindSpots,
    teammateComments: comments("TEAMMATE"),
    coachComments: comments("COACH"),
    showCoachComments: link.showCoachComments,
    practice,
    reminders: {
      on: link.remindRerate,
      next: link.rerateAt
        ? link.rerateAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : null,
      due: link.remindRerate && !!link.rerateAt && link.rerateAt.getTime() <= Date.now(),
    },
    scoutedMatch,
    selfMatch: args.selfMatch,
  };
}
