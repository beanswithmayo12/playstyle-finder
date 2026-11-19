/**
 * The scouting report for a match, written from the numbers (no AI). Uses
 * the same four sections as the AI explainer prompt (src/lib/prompts.ts),
 * so a report reads the same way whichever wrote it.
 */

import { METRIC_KEYS, type MetricVector } from "@/lib/metrics";
import { listTendencies } from "@/lib/quiz-scoring";
import { METRIC_LABELS } from "@/components/metric-labels";

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const withArticle = (s: string) => `${/^[aeiou]/i.test(s) ? "an" : "a"} ${lowerFirst(s)}`;
const joinAnd = (parts: string[]) =>
  parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : (parts[0] ?? "");
/** End a sentence without doubling a period ("Vinícius Jr."). */
const period = (s: string) => (s.endsWith(".") ? s : `${s}.`);
/** Gaps smaller than this are noise, not something to train. */
const MIN_GAP = 3;

export function writeMatchReport(args: {
  athlete: MetricVector;
  pro: { knownAs: string; archetype: string; styleSummary: string; metrics: MetricVector };
  /** pro − athlete, per metric */
  deltas: MetricVector;
  runnersUp: string[];
  /** Who the ratings come from when it isn't the player, e.g. "a coach and 2 teammates". */
  ratedBy?: string;
}): string {
  const { athlete, pro, deltas } = args;

  // Shared strengths: where you and the pro are both strongest.
  const shared = [...METRIC_KEYS]
    .sort((a, b) => Math.min(athlete[b], pro.metrics[b]) - Math.min(athlete[a], pro.metrics[a]))
    .slice(0, 3);
  const gaps = METRIC_KEYS.filter((k) => deltas[k] >= MIN_GAP)
    .sort((a, b) => deltas[b] - deltas[a])
    .slice(0, 3);

  const verdict =
    `THE VERDICT: ${args.ratedBy ? `According to ${args.ratedBy}, ` : ""}${pro.knownAs} is the pro you play most like. ` +
    `You profile as ${withArticle(pro.archetype)}, ` +
    `and you both rate highest in ${joinAnd(shared.map((k) => METRIC_LABELS[k]))}.` +
    (args.runnersUp.length ? ` Also close: ${period(joinAnd(args.runnersUp.slice(0, 2)))}` : "");

  const why =
    `THE TACTICAL WHY: ${pro.styleSummary}\n\n` +
    `That's the player ${args.ratedBy ? "your scouts' ratings describe" : "your ratings describe"}: one who ${listTendencies(shared)}.`;

  const gap = gaps.length
    ? `THE GAP: The biggest distances between your game and ${pro.knownAs}'s are ` +
      `${joinAnd(gaps.map((k) => `${METRIC_LABELS[k]} (−${Math.round(deltas[k])})`))}. ` +
      `Those are trainable. That's what an 8-week block is for.`
    : `THE GAP: You're within a couple of points of ${pro.knownAs}, or ahead, on every rating. The next step is doing it every game.`;

  const study =
    "STUDY LIKE A PRO:\n" +
    "- Watch the study clips and track one habit per viewing.\n" +
    "- Steal one pattern per week and use it in your next match.";

  return [verdict, why, gap, study].join("\n\n");
}
