import type { MetricKey } from "@/lib/metrics";

/**
 * Words for the "Scouted by others" flow (src/lib/scouting.ts, docs/11).
 *
 * The rater sees the bars in this order: attacking first, then passing,
 * defending, and physical. Each bar has a plain description so a teammate
 * who has never heard "verticality" still knows what they're rating.
 */
export const SCOUT_BARS: { key: MetricKey; hint: string }[] = [
  { key: "dribbleDensity", hint: "Takes defenders on and beats them 1v1" },
  { key: "explosiveness", hint: "Quick first step, separates from defenders" },
  { key: "verticalProgression", hint: "Plays and carries the ball forward early" },
  { key: "finishingInstinct", hint: "Gets into scoring spots and puts chances away" },
  { key: "spatialCreation", hint: "Finds space and sets up teammates" },
  { key: "passingRange", hint: "Accurate short and long passing" },
  { key: "tempoControl", hint: "Controls the pace of the game on the ball" },
  { key: "pressingIntensity", hint: "Works hard to win the ball back" },
  { key: "defensivePositioning", hint: "Reads danger and holds position" },
  { key: "duelAggression", hint: "Wins physical battles and 50/50s" },
  { key: "endurance", hint: "Keeps running hard all game" },
  { key: "scanning", hint: "Knows what's around before receiving" },
];

/**
 * What to do with each gap between how a player sees themselves and how
 * their scouts see them.
 *  - hidden: they rate you HIGHER than you rate yourself
 *  - blind:  you rate yourself higher than they do
 */
export const SCOUT_TIPS: Record<MetricKey, { hidden: string; blind: string }> = {
  dribbleDensity: {
    hidden: "You beat players more often than you give yourself credit for. Take your defender on when it's on.",
    blind: "Your scouts see you beat players less often than you think. Count your successful take-ons in the next game.",
  },
  explosiveness: {
    hidden: "Your first step separates you more than you feel. Use it: attack the space in behind.",
    blind: "Your first step may not separate you as much as you feel. Film a few sprints and compare.",
  },
  verticalProgression: {
    hidden: "You move the ball forward more than you think. Keep looking for the forward pass first.",
    blind: "You may play forward less than you think. Look for the forward pass or carry before the sideways one.",
  },
  finishingInstinct: {
    hidden: "Others see a real goal threat. Get into the box more and back yourself to shoot.",
    blind: "Others see more rushed shots than you do. Before shooting, ask: is this the best option?",
  },
  spatialCreation: {
    hidden: "You set teammates up more than you give yourself credit for. Keep looking for that pass.",
    blind: "Your scouts see you get stuck in crowded spaces. After every pass, move somewhere new.",
  },
  passingRange: {
    hidden: "Your passing is better than you think. Back yourself to play it more often.",
    blind: "Your scouts see more misplaced passes than you remember. Track how many of your passes find a teammate.",
  },
  tempoControl: {
    hidden: "Others see you control games. Ask for the ball when your team needs to calm things down.",
    blind: "Others see the game speed up around you. Decide 'slow it down' or 'go' before you receive.",
  },
  pressingIntensity: {
    hidden: "Your work rate stands out to the people around you. It's a strength coaches look for.",
    blind: "Your scouts see you switch off after losing the ball. Sprint at it for five seconds first.",
  },
  defensivePositioning: {
    hidden: "You read danger better than you think. Trust your positioning and talk to the players around you.",
    blind: "Others see you get caught out of position. When the ball is far away, check your shape.",
  },
  duelAggression: {
    hidden: "You win more battles than you think. Go into 50/50s expecting to come out with the ball.",
    blind: "Your scouts see you lose more 50/50s than you remember. Get your body in first.",
  },
  endurance: {
    hidden: "Others see you still running when they're tired. That engine is a real weapon.",
    blind: "Others notice you fade late in games. Watch your last 15 minutes as closely as your first.",
  },
  scanning: {
    hidden: "You know what's around you more than you think. Play quicker: you've already seen it.",
    blind: "Your scouts see you surprised by pressure. Check your shoulder twice before every pass arrives.",
  },
};
