/**
 * One version of the player report: either the self-scout (quiz or film) or
 * the scouted view (coach + teammate ratings, docs/11). The dashboard builds
 * both and the Scouted / Self-scout switch picks which one every tab shows.
 */

import { METRIC_KEYS, type MetricVector, type PositionGroup } from "@/lib/metrics";
import { buildOverall } from "@/lib/build";
import { buildFilmHeatMap, buildHeatMap, type Foot, type HeatMap } from "@/lib/heatmap";
import type { VideoEvent } from "@/lib/ai/video";
import { displayMatchPercent } from "@/lib/matching";
import { FLAIR } from "@/lib/flair";
import { PRO_SIDES } from "@/data/pro-sides";
import { weeklyPracticeFocus } from "@/data/practice-habits";
import { METRIC_LABELS } from "@/components/metric-labels";

export interface StudyClip {
  title: string;
  youtubeQuery: string;
  focusPoint: string;
}

export interface ReportView {
  kind: "self" | "scouted";
  athleteOvr: number;
  proOvr: number;
  matchPercent: number;
  pro: {
    knownAs: string;
    archetype: string;
    tagline: string;
    styleSummary: string;
    studyClips: StudyClip[];
  };
  athleteMetrics: MetricVector;
  proMetrics: MetricVector;
  explanation: string;
  heat: HeatMap;
  proHeat: { name: string; heat: HeatMap } | null;
  gaps: { label: string; delta: number }[];
  runnersUp: { knownAs: string; matchPercent: number }[];
  shareUrl: string;
  practiceFocus: { metricLabel: string | null; title: string; detail: string }[];
}

/** The fields of a ProPlayer row the report needs. */
export interface ReportPro {
  slug: string;
  knownAs: string;
  archetype: string;
  tagline: string;
  styleSummary: string;
  studyClips: unknown;
  metrics: unknown;
  positionGroup: string;
  preferredFoot: Foot;
}

export function buildReportView(args: {
  kind: ReportView["kind"];
  athlete: MetricVector;
  position: PositionGroup;
  foot: Foot;
  pro: ReportPro;
  similarity: number;
  /** pro − athlete, per metric */
  deltas: MetricVector;
  runnersUp: { knownAs: string; similarity: number }[];
  explanation: string;
  shareUrl: string;
  /** The latest film log: its pitch locations make the heat map real. */
  filmEvents?: VideoEvent[];
}): ReportView {
  const proMetrics = args.pro.metrics as MetricVector;
  const proPosition = args.pro.positionGroup as PositionGroup;
  const { deltas } = args;

  // Top 3 metrics where the pro is furthest ahead → the upsell bridge.
  const gaps = METRIC_KEYS.map((k) => ({ label: METRIC_LABELS[k], delta: deltas[k] }))
    .filter((g) => g.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 3);

  // Free team-practice card: habits for the biggest gaps vs the matched pro
  // (sorted by gap so there are always three, even for a near-perfect match).
  const practiceFocus = weeklyPracticeFocus([...METRIC_KEYS].sort((a, b) => deltas[b] - deltas[a])).map(
    ({ metric, habit }) => ({ metricLabel: metric ? METRIC_LABELS[metric] : null, ...habit }),
  );

  return {
    kind: args.kind,
    athleteOvr: buildOverall(args.athlete, args.position),
    proOvr: buildOverall(proMetrics, proPosition),
    matchPercent: displayMatchPercent(args.similarity),
    pro: {
      knownAs: args.pro.knownAs,
      archetype: args.pro.archetype,
      tagline: args.pro.tagline,
      styleSummary: args.pro.styleSummary,
      studyClips: (args.pro.studyClips as StudyClip[] | null) ?? [],
    },
    athleteMetrics: args.athlete,
    proMetrics,
    explanation: args.explanation,
    heat:
      buildFilmHeatMap(args.filmEvents ?? [], args.athlete) ??
      buildHeatMap(args.position, args.foot, args.athlete),
    proHeat: FLAIR.proHeatMap
      ? {
          name: args.pro.knownAs,
          heat: buildHeatMap(proPosition, args.pro.preferredFoot, proMetrics, PRO_SIDES[args.pro.slug]),
        }
      : null,
    gaps,
    runnersUp: args.runnersUp.map((r) => ({ knownAs: r.knownAs, matchPercent: displayMatchPercent(r.similarity) })),
    shareUrl: args.shareUrl,
    practiceFocus,
  };
}
