import type { MetricKey } from "@/lib/metrics";

/**
 * Each metric read as an on-pitch habit: a short line and a one-sentence
 * detail. Shared by the "Where you play" tendencies and the quiz scouting
 * report, so both describe a player the same way.
 */
export const TENDENCIES: Record<MetricKey, [text: string, detail: string]> = {
  dribbleDensity: ["Takes defenders on 1v1", "Goes at the defender instead of recycling the ball."],
  explosiveness: ["Explodes into space with a quick first step", "Sprints in behind before the defender can react."],
  verticalProgression: ["Looks forward first", "Plays and carries the ball toward goal early."],
  finishingInstinct: ["Gets into the box to finish", "Arrives in scoring spots and takes the shot."],
  spatialCreation: ["Finds pockets between the lines", "Drifts inside to receive where defenders can't reach."],
  passingRange: ["Switches play with longer passes", "Moves the ball across the pitch in one pass."],
  tempoControl: ["Sets the tempo on the ball", "Keeps it moving with quick, short combinations."],
  scanning: ["Checks shoulders before receiving", "Knows the next move before the ball arrives."],
  pressingIntensity: ["Presses high to win it back", "Sprints at the ball carrier the moment it's lost."],
  defensivePositioning: ["Holds shape and reads danger early", "Gets back into position and cuts out passes."],
  duelAggression: ["Goes looking for duels", "Steps in and contests every loose ball."],
  endurance: ["Covers ground box to box", "Still running hard late in the game."],
};
