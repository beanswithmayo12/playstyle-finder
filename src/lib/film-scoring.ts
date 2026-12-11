/**
 * Turns a film event log into ratings without AI (docs/12-concierge-film.md).
 *
 * The film pipeline has two jobs: (1) watch the frames and log each action
 * (take-on, shot, pass...), and (2) turn that log into the 12 ratings. In
 * concierge mode, job 1 is done by hand in a Claude session; this file does
 * job 2 with fixed rules, so every player is scored the same way and it costs
 * nothing. Same idea as the quiz scoring table (src/lib/quiz-scoring.ts).
 *
 * Each rating = position baseline
 *             + volume: how much evidence the film shows (diminishing returns)
 *             + quality: how often those actions worked, once there are enough
 * Confidence grows with evidence. Film can't judge some things (a 3-minute
 * reel says nothing about stamina), so those stay low-confidence and the
 * quiz's answer wins when the two are merged.
 */

import {
  METRIC_KEYS,
  POSITION_WEIGHTS,
  type MetricConfidence,
  type MetricKey,
  type MetricVector,
  type PositionGroup,
} from "@/lib/metrics";
import type { VideoEvent } from "@/lib/ai/video";
import type { QuestionnaireAnalysis } from "@/lib/ai/questionnaire";
import { computeFilmStats, statLine } from "@/lib/film-stats";
import { METRIC_LABELS } from "@/components/metric-labels";

export const FILM_SCORING_VERSION = "film-rules-1";

const BASELINE = 45;
const POSITION_LEAN = 10; // same lean as the quiz, so the two start level
const MIN = 20;
const MAX = 95;
/** Most a rating can gain from volume alone. */
const VOLUME_MAX = 22;
/** Evidence at which volume has given ~63% of VOLUME_MAX. */
const VOLUME_SCALE = 4;
/** Points for a 100% (or lost for a 0%) success rate. */
const QUALITY = 10;
/** Weighted judged attempts needed before the success rate counts. */
const MIN_JUDGED = 1.5;
/** Volume is counted per this many seconds of reel, so long reels don't win by length. */
const PER_SECONDS = 120;

/** Which actions are evidence for each rating, and how strongly. */
export const FILM_EVIDENCE: Record<MetricKey, Partial<Record<string, number>>> = {
  dribbleDensity: { take_on: 1 },
  explosiveness: { burst: 1, off_ball_run: 0.6, take_on: 0.3 },
  verticalProgression: { progressive_action: 1, off_ball_run: 0.5, take_on: 0.3 },
  finishingInstinct: { shot: 1 },
  spatialCreation: { creative_pass: 1, off_ball_run: 0.6 },
  passingRange: { creative_pass: 0.8, progressive_action: 0.4 },
  tempoControl: { retention_action: 1, creative_pass: 0.3 },
  pressingIntensity: { defensive_action: 0.8 },
  defensivePositioning: { defensive_action: 1 },
  duelAggression: { aerial_or_physical_duel: 1, defensive_action: 0.4 },
  endurance: {}, // a highlight reel can't show stamina
  scanning: { scan: 1 },
};

/** Ratings the film can only partly see, so their confidence is capped lower. */
const CONFIDENCE_CAP: Partial<Record<MetricKey, number>> = { scanning: 0.5, endurance: 0.1 };

const clamp = (n: number) => Math.max(MIN, Math.min(MAX, Math.round(n)));
const round2 = (n: number) => Math.round(n * 100) / 100;

export function scoreFilm(
  events: VideoEvent[],
  position: PositionGroup,
  reelDurationSec: number,
): QuestionnaireAnalysis {
  const weights = POSITION_WEIGHTS[position];
  const lengthFactor = PER_SECONDS / Math.max(60, reelDurationSec);

  const metrics = {} as MetricVector;
  const confidence: MetricConfidence = {};
  const lift = {} as Record<MetricKey, number>;

  for (const k of METRIC_KEYS) {
    const base = BASELINE + ((weights?.[k] ?? 1) - 1) * POSITION_LEAN;
    let volume = 0;
    let judged = 0;
    let made = 0;
    for (const e of events) {
      const w = FILM_EVIDENCE[k][e.type];
      if (!w) continue;
      volume += w;
      if (e.outcome === "success" || e.outcome === "fail") {
        judged += w;
        if (e.outcome === "success") made += w;
      }
    }
    const scaled = volume * lengthFactor;
    const volumePts = VOLUME_MAX * (1 - Math.exp(-scaled / VOLUME_SCALE));
    const qualityPts = judged >= MIN_JUDGED ? QUALITY * ((made / judged - 0.5) * 2) : 0;

    metrics[k] = clamp(base + volumePts + qualityPts);
    lift[k] = metrics[k] - base;
    const cap = CONFIDENCE_CAP[k] ?? 0.85;
    confidence[k] = round2(volume > 0 ? Math.min(cap, 0.3 + 0.12 * volume) : Math.min(cap, 0.1));
  }

  return { metrics, confidence, scoutNotes: filmScoutNotes(events, lift, reelDurationSec) };
}

/** Two sentences from the log: what the film shows, and what stood out. */
function filmScoutNotes(events: VideoEvent[], lift: Record<MetricKey, number>, reelDurationSec: number): string {
  const minutes = Math.max(1, Math.round(reelDurationSec / 60));
  const line = statLine(computeFilmStats(events), 3);
  const standouts = [...METRIC_KEYS]
    .filter((k) => lift[k] > 5)
    .sort((a, b) => lift[b] - lift[a])
    .slice(0, 2)
    .map((k) => METRIC_LABELS[k]);
  const first = `From ${events.length} action${events.length === 1 ? "" : "s"} in ${minutes} minute${minutes === 1 ? "" : "s"} of film${line ? `: ${line}` : ""}.`;
  const second = standouts.length
    ? ` What stands out on film: ${standouts.join(" and ")}.`
    : " The film doesn't show enough of any one thing to stand out yet.";
  return first + second;
}
