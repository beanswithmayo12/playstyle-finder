/**
 * Concierge mode, step 1 (docs/12-concierge-film.md): cut a highlight tape
 * into the frames a reviewer looks at. Same sampling as the automatic
 * pipeline: one frame every 2 seconds, first 200 seconds, 768px wide.
 *
 *   npm run film:frames -- path/to/tape.mp4 [outDir]
 *
 * Writes to .film-review/<tape name>/ (git-ignored):
 *   t0000.jpg, t0002.jpg, ...      one frame every 2 s, named by second
 *   sheet_0000-0010.jpg, ...        6 frames per sheet (12 s), for a quick overview
 *   info.txt                        duration and frame count
 * Delete the folder when the analysis is imported.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { mkdir, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";

const exec = promisify(execFile);
const INTERVAL = 2;
const MAX_SEC = 200;
const PER_SHEET = 6;

async function main() {
  const [video, outArg] = process.argv.slice(2);
  if (!video || !existsSync(video)) {
    throw new Error("Usage: npm run film:frames -- path/to/tape.mp4 [outDir]");
  }
  const ffmpeg = ffmpegPath as unknown as string;
  const name = path.basename(video, path.extname(video)).replace(/[^\w-]+/g, "-");
  const out = path.resolve(outArg ?? path.join(".film-review", name));
  await mkdir(out, { recursive: true });

  // Duration, from ffmpeg's own header output (ffmpeg exits 1 with no output file).
  const probe = await exec(ffmpeg, ["-hide_banner", "-i", video]).catch((e) => e as { stderr: string });
  const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(probe.stderr ?? "");
  const duration = m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;

  // Frames, one every 2 s.
  await exec(ffmpeg, [
    "-hide_banner", "-loglevel", "error", "-y",
    "-i", video, "-t", String(MAX_SEC),
    "-vf", `fps=1/${INTERVAL},scale=768:-1`, "-q:v", "4",
    path.join(out, "f_%04d.jpg"),
  ]);
  const frames = (await readdir(out)).filter((f) => /^f_\d+\.jpg$/.test(f)).sort();
  for (let i = 0; i < frames.length; i++) {
    const t = String(i * INTERVAL).padStart(4, "0");
    await rename(path.join(out, frames[i]), path.join(out, `t${t}.jpg`));
  }

  // Overview sheets: 3×2 grids, read left to right, top to bottom.
  await exec(ffmpeg, [
    "-hide_banner", "-loglevel", "error", "-y",
    "-i", video, "-t", String(MAX_SEC),
    "-vf", `fps=1/${INTERVAL},scale=384:-1,tile=3x2`, "-q:v", "4",
    path.join(out, "s_%04d.jpg"),
  ]);
  const sheets = (await readdir(out)).filter((f) => /^s_\d+\.jpg$/.test(f)).sort();
  for (let i = 0; i < sheets.length; i++) {
    const from = i * PER_SHEET * INTERVAL;
    const to = from + (PER_SHEET - 1) * INTERVAL;
    const pad = (n: number) => String(n).padStart(4, "0");
    await rename(path.join(out, sheets[i]), path.join(out, `sheet_${pad(from)}-${pad(to)}.jpg`));
  }

  const analyzed = Math.min(duration ?? frames.length * INTERVAL, MAX_SEC);
  const info = [
    `tape: ${path.resolve(video)}`,
    `duration: ${duration !== null ? `${duration.toFixed(1)} s` : "unknown"}`,
    `analyzed: first ${analyzed.toFixed(0)} s`,
    `frames: ${frames.length} (one every ${INTERVAL} s; t0012.jpg = 12 s in)`,
    `sheets: ${sheets.length} (${PER_SHEET} frames each, left to right, top to bottom)`,
  ].join("\n");
  await writeFile(path.join(out, "info.txt"), info + "\n");
  console.log(info);
  console.log(`\nWrote to ${out}`);
  if (duration !== null && duration > MAX_SEC) {
    console.log(`Note: the tape is longer than ${MAX_SEC} s; only the first ${MAX_SEC} s are analyzed.`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
