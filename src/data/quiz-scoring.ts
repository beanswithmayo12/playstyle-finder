import type { MetricVector } from "@/lib/metrics";

/**
 * How each quiz answer moves the 12 ratings (docs/10-quiz-scoring.md).
 *
 * Every player starts from a baseline set by their position; each answer
 * then adds or subtracts points. Entries line up one-to-one with the
 * options in src/data/quiz.ts (same order), and a test fails if a question
 * or option is added there without an entry here. Tune freely: these
 * numbers are the whole scoring model when the quiz runs without AI.
 */
export type AnswerEffects = Partial<MetricVector>;

export const QUIZ_SCORING_VERSION = "rules-1";

export const ANSWER_EFFECTS: Record<string, { options: AnswerEffects[]; gkOptions?: AnswerEffects[] }> = {
  "under-pressure": {
    options: [
      // Shield it, stay calm, and recycle possession safely
      { tempoControl: 15, duelAggression: 6, verticalProgression: -6 },
      // Take them on — pressure is an invitation to dribble
      { dribbleDensity: 22, explosiveness: 6 },
      // Play forward immediately, even if it's risky
      { verticalProgression: 20, passingRange: 5, tempoControl: -5 },
      // One-touch it to a teammate and move into space
      { scanning: 10, spatialCreation: 8, passingRange: 6 },
    ],
    gkOptions: [
      // Take a touch, look up, and pick a calm short pass
      { tempoControl: 15, scanning: 6 },
      // Beat the presser with a touch around them
      { dribbleDensity: 12, explosiveness: 4 },
      // Hit it long early toward our forwards
      { passingRange: 15, verticalProgression: 12 },
      // One-touch clear to safety, no risks
      { defensivePositioning: 6, tempoControl: -6 },
    ],
  },
  "attacking-movement": {
    options: [
      // Sprinting into space behind the last defender
      { verticalProgression: 12, explosiveness: 12, finishingInstinct: 8 },
      // Drifting into pockets between the opponent's lines
      { spatialCreation: 20, scanning: 10 },
      // Staying wide to stretch the pitch
      { dribbleDensity: 8, explosiveness: 6, spatialCreation: 4 },
      // Holding my position so we're safe if we lose it
      { defensivePositioning: 16, tempoControl: 5, finishingInstinct: -6 },
    ],
    gkOptions: [
      // High outside my box, acting as a spare defender
      { defensivePositioning: 10, passingRange: 6, pressingIntensity: 6 },
      // On the edge of my box, ready to sweep
      { defensivePositioning: 12, explosiveness: 6 },
      // Talking constantly, organizing the back line
      { scanning: 12, defensivePositioning: 8 },
      // On my line, focused on my goal
      { defensivePositioning: 4 },
    ],
  },
  shooting: {
    options: [
      // I shoot. Every time. No hesitation
      { finishingInstinct: 22 },
      // I shoot if it's clearly the best option
      { finishingInstinct: 10, scanning: 5 },
      // I usually look for a better-placed teammate
      { spatialCreation: 12, passingRange: 6, finishingInstinct: -4 },
      // I'm rarely in that position — it's not my game
      { finishingInstinct: -12, defensivePositioning: 4 },
    ],
    gkOptions: [
      // Love it — I'm up there if we need a goal
      { finishingInstinct: 8, duelAggression: 6 },
      // Only in desperate moments
      {},
      // I stay back — that's not my job
      { defensivePositioning: 4 },
      // My coach would never allow it
      {},
    ],
  },
  "passing-style": {
    options: [
      // Quick one-twos and short combinations
      { spatialCreation: 10, tempoControl: 8 },
      // The threaded through-ball that splits the defense
      { passingRange: 14, spatialCreation: 14 },
      // The big switch of play to the far side
      { passingRange: 22, tempoControl: 6 },
      // The simple, safe pass — keep it moving
      { tempoControl: 8, defensivePositioning: 4, verticalProgression: -6 },
    ],
  },
  tempo: {
    options: [
      // I deliberately slow it down and take control
      { tempoControl: 22, scanning: 6 },
      // I inject speed — I want the game frantic
      { verticalProgression: 14, explosiveness: 8, tempoControl: -6 },
      // I read what the team needs and adapt
      { tempoControl: 10, scanning: 8 },
      // Honestly, I don't think about tempo
      { tempoControl: -10 },
    ],
  },
  pressing: {
    options: [
      // Sprint at the ball-carrier to win it back immediately
      { pressingIntensity: 22, endurance: 6 },
      // Press if they're close, otherwise recover
      { pressingIntensity: 10, defensivePositioning: 4 },
      // Drop into defensive shape first
      { defensivePositioning: 14, pressingIntensity: -4 },
      // Stay high — I'm the out-ball for the counter
      { finishingInstinct: 6, explosiveness: 4, pressingIntensity: -10 },
    ],
  },
  duels: {
    options: [
      // I live for them. Physical battles are my game
      { duelAggression: 22 },
      // I take them on when needed and win my share
      { duelAggression: 10 },
      // I'd rather win with brains and skill than body
      { scanning: 10, duelAggression: -8 },
      // I actively avoid them — not my strength
      { duelAggression: -16 },
    ],
  },
  athleticism: {
    options: [
      // Explosive first step — I create separation instantly
      { explosiveness: 22 },
      // Engine — I run hard for 90 minutes without dropping off
      { endurance: 22 },
      // Strength — I'm hard to knock off the ball
      { duelAggression: 14, endurance: 4 },
      // Agility and balance — quick feet, sharp turns
      { dribbleDensity: 12, explosiveness: 8 },
    ],
  },
  scanning: {
    options: [
      // Constantly — I always know what's around me
      { scanning: 22 },
      // Usually, especially in tight areas
      { scanning: 12 },
      // Sometimes, when I remember
      {},
      // Rarely — I figure it out after my first touch
      { scanning: -12 },
    ],
  },
};
