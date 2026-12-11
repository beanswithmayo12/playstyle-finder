/**
 * Concierge mode, last step (docs/12-concierge-film.md): save a hand-made
 * film analysis to a player's account. It becomes a normal film report:
 * key moments, stat line, film-based ratings (merged with their quiz, like
 * the automatic pipeline does), pro match, and a heat map from where each
 * action happened.
 *
 *   npm run film:import -- analysis.json             save it
 *   npm run film:import -- analysis.json --dry-run   show the ratings, save nothing
 *
 * The player must have an account first (signing up and taking the
 * self-scout is enough). Uses no AI and no paid services.
 */

import "dotenv/config";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { checkFilmImport } from "../src/lib/film-import";
import { scoreFilm, FILM_SCORING_VERSION } from "../src/lib/film-scoring";
import { mergeByConfidence } from "../src/lib/ai/video";
import { completeAssessment } from "../src/lib/analysis";
import { presignUpload, storageMode, writeLocalVideo } from "../src/lib/storage";
import { computeFilmStats, statLine } from "../src/lib/film-stats";
import { METRIC_KEYS, type MetricConfidence, type MetricVector } from "../src/lib/metrics";
import { METRIC_LABELS } from "../src/components/metric-labels";

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const dryRun = args.includes("--dry-run");
  if (!file) throw new Error("Usage: npm run film:import -- analysis.json [--dry-run]");

  const check = checkFilmImport(JSON.parse(await readFile(file, "utf8")));
  if (!check.ok) {
    throw new Error(`The analysis file has problems:\n- ${check.errors.join("\n- ")}`);
  }
  const { player, reel, events, assessmentId } = check.value;

  const user = await prisma.user.findUnique({ where: { email: player.email }, include: { profile: true } });
  if (!user) {
    throw new Error(`No account for ${player.email}. Ask them to sign up first (taking the self-scout is enough).`);
  }
  // A tape uploaded on the site: complete that upload (it already has the video).
  const upload = assessmentId ? await prisma.assessment.findUnique({ where: { id: assessmentId } }) : null;
  if (assessmentId) {
    if (!upload || upload.userId !== user.id) {
      throw new Error(`Upload ${assessmentId} doesn't belong to ${player.email}. Check the id from npm run film:pending.`);
    }
    if (upload.status !== "IN_REVIEW") {
      throw new Error(`Upload ${assessmentId} isn't waiting for review (status: ${upload.status}).`);
    }
  }

  const film = scoreFilm(events, player.position, reel.durationSec);
  const quiz = await prisma.assessment.findFirst({
    where: { userId: user.id, inputType: "QUESTIONNAIRE", status: "COMPLETE" },
    orderBy: { createdAt: "desc" },
  });
  // Same hybrid merge as the automatic pipeline: film wins where it sees well.
  const merged = quiz?.metrics
    ? mergeByConfidence(
        { metrics: film.metrics, confidence: film.confidence },
        { metrics: quiz.metrics as MetricVector, confidence: (quiz.confidence ?? {}) as MetricConfidence },
      )
    : { metrics: film.metrics, confidence: film.confidence };

  console.log(`Player: ${player.email} (${player.position})${quiz ? ", merged with their self-scout" : ""}`);
  console.log(`Film: ${events.length} actions in ${reel.durationSec} s · ${statLine(computeFilmStats(events), 4)}`);
  console.log(`Located actions (for the heat map): ${events.filter((e) => e.x !== undefined).length}`);
  console.log("\nRating          film  final");
  for (const k of METRIC_KEYS) {
    console.log(`${METRIC_LABELS[k].padEnd(15)} ${String(film.metrics[k]).padStart(4)}  ${String(merged.metrics[k]).padStart(5)}`);
  }
  console.log(`\nScout notes: ${film.scoutNotes}`);
  if (dryRun) {
    console.log("\nDry run: nothing saved.");
    return;
  }

  // Keep the tape, if given, so each key moment can jump to its clip.
  let videoKey: string | undefined = upload?.videoKey ?? undefined;
  if (!videoKey && reel.videoFile) {
    if (!existsSync(reel.videoFile)) throw new Error(`reel.videoFile not found: ${reel.videoFile}`);
    const data = await readFile(reel.videoFile);
    videoKey = `reels/${user.id}/concierge-${Date.now()}${path.extname(reel.videoFile) || ".mp4"}`;
    if (storageMode() === "local") {
      await writeLocalVideo(videoKey, data);
    } else {
      const res = await fetch(await presignUpload(videoKey, "video/mp4"), {
        method: "PUT",
        headers: { "Content-Type": "video/mp4" },
        body: data,
      });
      if (!res.ok) throw new Error(`Uploading the tape failed: ${res.status}`);
    }
  }

  await prisma.athleteProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      displayName: player.name ?? player.email.split("@")[0],
      positionGroup: player.position,
    },
    update: { positionGroup: player.position },
  });

  const data = {
    inputType: quiz ? ("HYBRID" as const) : ("VIDEO" as const),
    status: "PROCESSING" as const,
    videoKey,
    videoMeta: {
      jerseyColor: reel.jerseyColor,
      jerseyNumber: reel.jerseyNumber,
      durationSec: reel.durationSec,
      footage: reel.footage,
    },
    modelInfo: { scoring: FILM_SCORING_VERSION, analyzedBy: "concierge" },
  };
  const assessment = upload
    ? await prisma.assessment.update({ where: { id: upload.id }, data })
    : await prisma.assessment.create({ data: { userId: user.id, ...data } });
  const outcome = await completeAssessment({
    assessmentId: assessment.id,
    position: player.position,
    metrics: merged.metrics,
    confidence: merged.confidence,
    scoutNotes: film.scoutNotes,
    eventLog: events,
    aiReport: false,
  });
  console.log(`\nSaved. Pro match: ${outcome.proKnownAs} (${outcome.matchPercent}%).`);
  console.log("They'll see it next time they open their dashboard.");
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
