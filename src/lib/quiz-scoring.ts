/**
 * Scores the quiz without AI (docs/10-quiz-scoring.md): a baseline from the
 * player's position, plus the points each answer adds or subtracts
 * (src/data/quiz-scoring.ts). Deterministic: the same answers always give
 * the same ratings, and it costs nothing to run.
 */

import { ANSWER_EFFECTS } from "@/data/quiz-scoring";
import { POSITION_OPTIONS, TACTICAL_QUESTIONS, type QuizAnswers } from "@/data/quiz";
import { TENDENCIES } from "@/data/tendencies";
import {
  METRIC_KEYS,
  POSITION_WEIGHTS,
  type MetricConfidence,
  type MetricKey,
  type MetricVector,
  type PositionGroup,
} from "@/lib/metrics";
import type { QuestionnaireAnalysis } from "@/lib/ai/questionnaire";
import { METRIC_LABELS } from "@/components/metric-labels";

const BASELINE = 45;
/** Points per unit of position weight above 1: a winger starts ahead on dribbling. */
const POSITION_LEAN = 10;
const MIN = 20;
const MAX = 95;

const clamp = (n: number) => Math.max(MIN, Math.min(MAX, Math.round(n)));
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** "takes defenders on 1v1, explodes into space and looks forward first" */
export function listTendencies(keys: MetricKey[]): string {
  const parts = keys.map((k) => lowerFirst(TENDENCIES[k][0]));
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : (parts[0] ?? "");
}

/** The effects for the answer given to one question, or null if it isn't a scored option. */
function effectsFor(questionId: string, answer: string, isGk: boolean) {
  const question = TACTICAL_QUESTIONS.find((q) => q.id === questionId);
  const table = ANSWER_EFFECTS[questionId];
  if (!question || !table) return null;
  const useGk = isGk && !!question.gkOptions;
  const index = (useGk ? question.gkOptions : question.options)?.indexOf(answer) ?? -1;
  if (index < 0) return null;
  return (useGk ? table.gkOptions : table.options)?.[index] ?? null;
}

export function scoreQuiz(answers: QuizAnswers): QuestionnaireAnalysis {
  const position = answers.positionGroup as PositionGroup;
  const weights = POSITION_WEIGHTS[position];
  const isGk = position === "GK";

  const raw = {} as MetricVector;
  const touches = {} as Record<MetricKey, number>;
  for (const k of METRIC_KEYS) {
    raw[k] = BASELINE + ((weights?.[k] ?? 1) - 1) * POSITION_LEAN;
    touches[k] = 0;
  }
  for (const a of answers.tactical) {
    const effects = effectsFor(a.id, a.answer, isGk);
    if (!effects) continue; // written answers and unknown options aren't scored
    for (const [k, delta] of Object.entries(effects) as [MetricKey, number][]) {
      raw[k] += delta;
      if (delta !== 0) touches[k] += 1;
    }
  }

  const metrics = {} as MetricVector;
  const confidence: MetricConfidence = {};
  for (const k of METRIC_KEYS) {
    metrics[k] = clamp(raw[k]);
    // More answers about a metric → more confidence in it, capped well below film.
    confidence[k] = Math.min(0.75, 0.35 + 0.1 * touches[k]);
  }

  return { metrics, confidence, scoutNotes: quizScoutNotes(position, metrics) };
}

/** Two sentences from the numbers: what stands out, and where to grow. */
function quizScoutNotes(position: PositionGroup, m: MetricVector): string {
  const mean = METRIC_KEYS.reduce((s, k) => s + m[k], 0) / METRIC_KEYS.length;
  const standouts = [...METRIC_KEYS].sort((a, b) => m[b] - mean - (m[a] - mean)).slice(0, 3);
  const weights = POSITION_WEIGHTS[position];
  const signature = METRIC_KEYS.filter((k) => (weights?.[k] ?? 1) > 1);
  const growth = [...signature].sort((a, b) => m[a] - m[b])[0];
  const label = (POSITION_OPTIONS.find((o) => o.value === position)?.label ?? "player").toLowerCase();
  const article = /^[aeiou]/.test(label) ? "An" : "A";
  return (
    `${article} ${label} who ${listTendencies(standouts)}.` +
    (growth ? ` Biggest area to grow for the position: ${METRIC_LABELS[growth].toLowerCase()} (${m[growth]}).` : "")
  );
}
