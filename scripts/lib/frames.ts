/**
 * Cut a highlight tape into the frames a reviewer looks at (docs/12). Same
 * sampling as the automatic pipeline: one frame every 2 s, first 200 s,
 * 768px wide, plus 3×2 overview sheets (12 s each).
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";

const exec = promisify(execFile);
export const FRAME_INTERVAL = 2;
export const MAX_SEC = 200;
const PER_SHEET = 6;
const pad = (n: number) => String(n).padStart(4, "0");

export interface FramesInfo {
  out: string;
  /** Full tape length in seconds, when ffmpeg reports it. */
  duration: number | null;
  /** Seconds that get analyzed (at most MAX_SEC). */
  analyzedSec: number;
  frames: number;
  sheets: number;
}

export async function cutFrames(video: string, out: string): Promise<FramesInfo> {
  const ffmpeg = ffmpegPath as unknown as string;
  await mkdir(out, { recursive: true });

  // Duration, from ffmpeg's own header output (ffmpeg exits 1 with no output file).
  const probe = await exec(ffmpeg, ["-hide_banner", "-i", video]).catch((e) => e as { stderr: string });
  const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(probe.stderr ?? "");
  const duration = m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;

  await exec(ffmpeg, [
    "-hide_banner", "-loglevel", "error", "-y",
    "-i", video, "-t", String(MAX_SEC),
    "-vf", `fps=1/${FRAME_INTERVAL},scale=768:-1`, "-q:v", "4",
    path.join(out, "f_%04d.jpg"),
  ]);
  const frames = (await readdir(out)).filter((f) => /^f_\d+\.jpg$/.test(f)).sort();
  for (let i = 0; i < frames.length; i++) {
    await rename(path.join(out, frames[i]), path.join(out, `t${pad(i * FRAME_INTERVAL)}.jpg`));
  }

  await exec(ffmpeg, [
    "-hide_banner", "-loglevel", "error", "-y",
    "-i", video, "-t", String(MAX_SEC),
    "-vf", `fps=1/${FRAME_INTERVAL},scale=384:-1,tile=3x2`, "-q:v", "4",
    path.join(out, "s_%04d.jpg"),
  ]);
  const sheets = (await readdir(out)).filter((f) => /^s_\d+\.jpg$/.test(f)).sort();
  for (let i = 0; i < sheets.length; i++) {
    const from = i * PER_SHEET * FRAME_INTERVAL;
    await rename(path.join(out, sheets[i]), path.join(out, `sheet_${pad(from)}-${pad(from + (PER_SHEET - 1) * FRAME_INTERVAL)}.jpg`));
  }

  const analyzedSec = Math.round(Math.min(duration ?? frames.length * FRAME_INTERVAL, MAX_SEC));
  const info: FramesInfo = { out, duration, analyzedSec, frames: frames.length, sheets: sheets.length };
  await writeFile(
    path.join(out, "info.txt"),
    [
      `tape: ${path.resolve(video)}`,
      `duration: ${duration !== null ? `${duration.toFixed(1)} s` : "unknown"}`,
      `analyzed: first ${analyzedSec} s`,
      `frames: ${frames.length} (one every ${FRAME_INTERVAL} s; t0012.jpg = 12 s in)`,
      `sheets: ${sheets.length} (${PER_SHEET} frames each, left to right, top to bottom)`,
    ].join("\n") + "\n",
  );
  return info;
}
