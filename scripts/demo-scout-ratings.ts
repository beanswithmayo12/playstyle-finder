/**
 * DEV ONLY: add fake coach + teammate ratings to your own account, so you can
 * see the "What others see" tab and the recruiting profile without asking
 * real people to rate you.
 *
 *   npm run scout:demo            add 1 coach + 2 teammates (replaces earlier fakes)
 *   npm run scout:demo -- --due   same, and show the 4-week re-rate banner now
 *   npm run scout:demo -- --clear remove the fake ratings again
 *   npm run scout:demo -- --email you@example.com   pick a player if there are several
 *
 * Fake ratings are marked with a raterKey starting "demo-", so --clear never
 * touches real ones. The fake numbers follow the same rules as real ratings
 * (660-point budget, 25–95 per bar), built from your own self-scout so the
 * gaps look realistic.
 */

import "dotenv/config";
import { prisma } from "../src/lib/db";
import { METRIC_KEYS, type MetricKey, type MetricVector } from "../src/lib/metrics";
import { ensureScoutLink } from "../src/lib/scout-data";
import { SCOUT_BARS } from "../src/data/scouting";
import {
  RERATE_DAYS,
  SCOUT_BUDGET,
  SCOUT_MAX,
  SCOUT_MIN,
  pickStrengthAndWeakness,
  type ScoutRole,
} from "../src/lib/scouting";

const DEMO_PREFIX = "demo-";
const ORDER = SCOUT_BARS.map((b) => b.key);

// Believable sentences for each bar, two per side, so fake raters don't repeat each other.
const NOTES: Record<MetricKey, { strength: string[]; weakness: string[] }> = {
  dribbleDensity: {
    strength: ["Nobody on our team can stop them 1v1.", "Takes on defenders every time and usually wins."],
    weakness: ["Tries to beat one player too many instead of releasing it.", "Loses the ball dribbling into crowds."],
  },
  explosiveness: {
    strength: ["First two steps are lightning, defenders can't keep up.", "Gone before the defender even turns."],
    weakness: ["Gets caught when the game turns into a footrace.", "Not as quick off the mark as they think."],
  },
  verticalProgression: {
    strength: ["Always looks to play forward and break lines.", "Gets us up the pitch fast every time they touch it."],
    weakness: ["Plays it safe and sideways when the forward pass is on.", "Takes too long to look forward."],
  },
  finishingInstinct: {
    strength: ["Always in the right spot in the box.", "Puts away chances most of us would miss."],
    weakness: ["Shoots from everywhere instead of picking the right moment.", "Rushes shots when there's more time than they think."],
  },
  spatialCreation: {
    strength: ["Always finds the free player.", "Pops up in space nobody else sees."],
    weakness: ["Stands still after passing instead of moving into space.", "Hides behind defenders when we need an option."],
  },
  passingRange: {
    strength: ["Sees passes nobody else on the team sees.", "Hits switches of play right onto your foot."],
    weakness: ["Long balls go astray too often.", "Passes are a bit loose under pressure."],
  },
  tempoControl: {
    strength: ["Calms the game down when we need it most.", "Knows exactly when to speed it up."],
    weakness: ["Rushes things when we should keep the ball.", "Slows us down when we have a chance to counter."],
  },
  pressingIntensity: {
    strength: ["Never stops chasing, wins the ball back high.", "First one to press every single time."],
    weakness: ["Switches off for a few seconds after losing the ball.", "Jogs back instead of pressing straight away."],
  },
  defensivePositioning: {
    strength: ["Reads danger before anyone else.", "Always in the right spot to cut out the pass."],
    weakness: ["Gets caught too far up the pitch on counters.", "Loses their runner when the ball is on the far side."],
  },
  duelAggression: {
    strength: ["Wins every 50/50 and sets the tone.", "Nobody wants to go shoulder to shoulder with them."],
    weakness: ["Gets pushed off the ball too easily.", "Pulls out of tackles they could win."],
  },
  endurance: {
    strength: ["Still running hard in the 80th minute.", "Covers more ground than anyone on the team."],
    weakness: ["Fades in the second half of games.", "Needs a breather after every big sprint."],
  },
  scanning: {
    strength: ["Already knows where the pass is going before it arrives.", "Always checking their shoulder."],
    weakness: ["Gets surprised by pressure from behind.", "Doesn't look around before the ball comes."],
  },
};

/** The first sentence for this bar that no earlier fake rater used. */
function pickNote(options: string[], used: Set<string>): string {
  const note = options.find((o) => !used.has(o)) ?? options[0];
  used.add(note);
  return note;
}

/**
 * Fit a shape into the rules: re-center it on the 55-a-bar average so it
 * spends exactly the budget, keep each bar within 25–95, then trim any
 * overspend left by the clamping from the highest bars.
 */
function fitBudget(shape: MetricVector): MetricVector {
  const mean = METRIC_KEYS.reduce((s, k) => s + shape[k], 0) / METRIC_KEYS.length;
  const target = SCOUT_BUDGET / METRIC_KEYS.length;
  const out = {} as MetricVector;
  for (const k of METRIC_KEYS) {
    out[k] = Math.round(Math.min(SCOUT_MAX, Math.max(SCOUT_MIN, target + shape[k] - mean)));
  }
  let total = METRIC_KEYS.reduce((s, k) => s + out[k], 0);
  while (total > SCOUT_BUDGET) {
    const k = [...METRIC_KEYS].sort((a, b) => out[b] - out[a])[0];
    out[k] -= 1;
    total -= 1;
  }
  return out;
}

/**
 * A fake rater's view of the player: the shape of their self-scout, with the
 * two bars they rate themselves highest on pulled down (blind spots) and
 * three of their lowest pushed up (hidden strengths), plus personal noise so
 * no two raters agree exactly.
 */
function fakeView(self: MetricVector, noise: number[]): MetricVector {
  const ranked = [...METRIC_KEYS].sort((a, b) => self[b] - self[a]);
  const down = new Set(ranked.slice(0, 2));
  const up = new Set(ranked.slice(-4, -1));
  const v = {} as MetricVector;
  METRIC_KEYS.forEach((k, i) => {
    const shift = down.has(k) ? -22 : up.has(k) ? 20 : 0;
    v[k] = self[k] * 0.7 + shift + noise[i % noise.length];
  });
  return fitBudget(v);
}

async function main() {
  const args = process.argv.slice(2);
  const emailIdx = args.indexOf("--email");
  const email = emailIdx >= 0 ? args[emailIdx + 1] : undefined;

  const users = await prisma.user.findMany({
    where: email ? { email } : { assessments: { some: { status: "COMPLETE" } } },
    include: {
      assessments: { where: { status: "COMPLETE" }, orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
  });
  if (users.length === 0) {
    throw new Error(email ? `No player with email ${email}.` : "No player has a report yet. Take the self-scout first.");
  }
  if (users.length > 1 && !email) {
    console.log(`Several players found; using the newest (${users[0].email}). Pick another with --email.`);
  }
  const user = users[0];
  const link = await ensureScoutLink(user.id);

  const removed = await prisma.scoutRating.deleteMany({
    where: { linkId: link.id, raterKey: { startsWith: DEMO_PREFIX } },
  });
  if (args.includes("--clear")) {
    console.log(`Removed ${removed.count} fake ratings for ${user.email}.`);
    return;
  }

  const self = user.assessments[0]?.metrics as MetricVector | undefined;
  if (!self) throw new Error("This player has no completed report yet. Take the self-scout first.");

  const raters: { key: string; role: ScoutRole; noise: number[] }[] = [
    { key: "coach", role: "COACH", noise: [4, -6, 7, 0, -3, 5, -2] },
    { key: "teammate-1", role: "TEAMMATE", noise: [-5, 6, 0, 8, -4, -2, 3] },
    { key: "teammate-2", role: "TEAMMATE", noise: [6, 2, -6, -3, 7, 0, -5] },
  ];
  const used = new Set<string>();
  for (const r of raters) {
    const metrics = fakeView(self, r.noise);
    const { strength, weakness } = pickStrengthAndWeakness(metrics, ORDER);
    await prisma.scoutRating.create({
      data: {
        linkId: link.id,
        raterKey: `${DEMO_PREFIX}${r.key}`,
        role: r.role,
        metrics,
        strengthKey: strength,
        strengthNote: pickNote(NOTES[strength].strength, used),
        weaknessKey: weakness,
        weaknessNote: pickNote(NOTES[weakness].weakness, used),
      },
    });
  }

  const day = 24 * 60 * 60 * 1000;
  const due = args.includes("--due");
  await prisma.scoutLink.update({
    where: { id: link.id },
    data: due
      ? { remindRerate: true, rerateAt: new Date(Date.now() - day) }
      : link.rerateAt
        ? {}
        : { rerateAt: new Date(Date.now() + RERATE_DAYS * day) },
  });

  console.log(`Added 3 fake ratings (1 coach, 2 teammates) for ${user.email}.`);
  if (due) console.log("The re-rate banner will show on the dashboard.");
  console.log("Refresh http://localhost:3000/dashboard#others to see them.");
  console.log("Remove them with: npm run scout:demo -- --clear");
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
