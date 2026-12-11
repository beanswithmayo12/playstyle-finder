/**
 * Concierge mode (docs/12-concierge-film.md): cut a highlight tape into the
 * frames a reviewer looks at.
 *
 *   npm run film:frames -- path/to/tape.mp4 [outDir]
 *
 * Writes to .film-review/<tape name>/ (git-ignored):
 *   t0000.jpg, t0002.jpg, ...      one frame every 2 s, named by second
 *   sheet_0000-0010.jpg, ...        6 frames per sheet (12 s), for a quick overview
 *   info.txt                        duration and frame count
 * Delete the folder when the analysis is imported.
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cutFrames, MAX_SEC } from "./lib/frames";

async function main() {
  const [video, outArg] = process.argv.slice(2);
  if (!video || !existsSync(video)) throw new Error("Usage: npm run film:frames -- path/to/tape.mp4 [outDir]");
  const name = path.basename(video, path.extname(video)).replace(/[^\w-]+/g, "-");
  const info = await cutFrames(video, path.resolve(outArg ?? path.join(".film-review", name)));
  console.log(await readFile(path.join(info.out, "info.txt"), "utf8"));
  console.log(`Wrote to ${info.out}`);
  if (info.duration !== null && info.duration > MAX_SEC) {
    console.log(`Note: the tape is longer than ${MAX_SEC} s; only the first ${MAX_SEC} s are analyzed.`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
