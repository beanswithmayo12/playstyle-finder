/**
 * Concierge mode (docs/12-concierge-film.md): the review queue. Tapes players
 * uploaded on the site wait here (status IN_REVIEW) until they're analyzed.
 *
 *   npm run film:pending                  list waiting tapes
 *   npm run film:pending -- --download    download them all, cut into frames
 *   npm run film:pending -- --download <assessmentId>   just one
 *
 * --download writes each tape to .film-review/<player>-<id>/ (git-ignored)
 * with its frames and an analysis.json already filled in except for the
 * events, then prints the message to start a review session with.
 */

import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { readVideo } from "../src/lib/storage";
import { cutFrames } from "./lib/frames";

async function main() {
  const args = process.argv.slice(2);
  const download = args.includes("--download");
  const onlyId = args.find((a) => !a.startsWith("--"));

  const waiting = await prisma.assessment.findMany({
    where: { status: "IN_REVIEW", ...(onlyId ? { id: onlyId } : {}) },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { email: true, profile: { select: { displayName: true, positionGroup: true } } } } },
  });
  if (waiting.length === 0) {
    console.log(onlyId ? `No tape waiting with id ${onlyId}.` : "No tapes waiting for review.");
    return;
  }

  console.log(`${waiting.length} tape${waiting.length === 1 ? "" : "s"} waiting for review (oldest first):\n`);
  for (const a of waiting) {
    const meta = (a.videoMeta ?? {}) as { jerseyColor?: string; jerseyNumber?: string };
    const position = a.user.profile?.positionGroup ?? "?";
    const days = Math.floor((Date.now() - a.createdAt.getTime()) / 86_400_000);
    console.log(
      `• ${a.user.email} · ${position} · ${meta.jerseyColor ?? "?"} #${meta.jerseyNumber ?? "?"} · ` +
        `uploaded ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`} · id ${a.id}`,
    );
    if (!download) continue;
    if (!a.videoKey) {
      console.log("  (no tape stored for this one; skipped)");
      continue;
    }

    const slug = `${a.user.email.split("@")[0].replace(/[^\w-]+/g, "-")}-${a.id.slice(-6)}`;
    const dir = path.resolve(".film-review", slug);
    const tape = path.join(dir, `tape${path.extname(a.videoKey) || ".mp4"}`);
    await mkdir(dir, { recursive: true });
    await writeFile(tape, await readVideo(a.videoKey));
    const info = await cutFrames(tape, path.join(dir, "frames"));

    // Everything but the events, so the review session only logs actions.
    await writeFile(
      path.join(dir, "analysis.json"),
      JSON.stringify(
        {
          assessmentId: a.id,
          player: { email: a.user.email, position },
          reel: {
            durationSec: info.analyzedSec,
            jerseyColor: meta.jerseyColor ?? "",
            jerseyNumber: meta.jerseyNumber ?? "",
            footage: "",
          },
          events: [],
        },
        null,
        2,
      ) + "\n",
    );
    console.log(`  Downloaded to ${dir} (${info.frames} frames, ${info.sheets} sheets)`);
    console.log(
      `  To review: upload ${path.basename(tape)} to Google Drive as "${slug}${path.extname(tape)}", then start a session with:\n` +
        `  Concierge film review. Tape: "${slug}${path.extname(tape)}" in my Google Drive. Assessment: ${a.id}. ` +
        `Player: ${a.user.email}, ${meta.jerseyColor ?? "?"} #${meta.jerseyNumber ?? "?"}, position ${position}. Follow docs/12.\n`,
    );
  }
  if (!download) console.log("\nDownload them with: npm run film:pending -- --download");
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
