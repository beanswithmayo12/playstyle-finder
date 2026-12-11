/**
 * Concierge mode (docs/12-concierge-film.md): a highlight tape is analyzed by
 * hand in a Claude session, which writes the result as a JSON file in this
 * format. `npm run film:import` checks it here, then saves it to the
 * player's account like any film analysis.
 *
 * Tapes uploaded on the site come with an "assessmentId" (from
 * `npm run film:pending`), so the analysis completes that upload.
 *
 * Example:
 * {
 *   "player": { "email": "player@example.com", "position": "W" },
 *   "reel": { "durationSec": 150, "jerseyColor": "white", "jerseyNumber": "7",
 *             "footage": "Club game, sideline camera, clear view" },
 *   "events": [
 *     { "type": "take_on", "tStart": 12, "tEnd": 14, "outcome": "success",
 *       "description": "Beats the left back on the outside", "x": 78, "y": 10 }
 *   ]
 * }
 */

import type { PositionGroup } from "@/lib/metrics";
import type { VideoEvent } from "@/lib/ai/video";
import { STAT_DEFS } from "@/lib/film-stats";

const POSITIONS: PositionGroup[] = ["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"];
const EVENT_TYPES = new Set(STAT_DEFS.map((d) => d.type));
const OUTCOMES = new Set(["success", "fail", "unclear"]);
/** Same cap as the automatic pipeline (src/inngest/analyze-video.ts). */
export const MAX_REEL_SEC = 200;

export interface FilmImport {
  /** The upload this analysis completes (from `npm run film:pending`), if it came from the site. */
  assessmentId?: string;
  player: { email: string; position: PositionGroup; name?: string };
  reel: {
    durationSec: number;
    jerseyColor: string;
    jerseyNumber: string;
    footage: string;
    /** Optional path to the tape, so key moments can jump to each clip. */
    videoFile?: string;
  };
  events: VideoEvent[];
}

export type FilmImportCheck = { ok: true; value: FilmImport } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function checkFilmImport(raw: unknown): FilmImportCheck {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ["The file isn't a JSON object."] };
  const p = isObj(raw.player) ? raw.player : {};
  const r = isObj(raw.reel) ? raw.reel : {};

  const email = str(p.email).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.push("player.email is missing or not an email.");
  const position = str(p.position) as PositionGroup;
  if (!POSITIONS.includes(position)) errors.push(`player.position must be one of ${POSITIONS.join(", ")}.`);

  const durationSec = num(r.durationSec);
  if (durationSec === null || durationSec < 10 || durationSec > MAX_REEL_SEC) {
    errors.push(`reel.durationSec must be 10–${MAX_REEL_SEC} seconds (analyze the first ${MAX_REEL_SEC}s of longer tapes).`);
  }
  for (const f of ["jerseyColor", "jerseyNumber", "footage"] as const) {
    if (!str(r[f])) errors.push(`reel.${f} is required.`);
  }

  const events: VideoEvent[] = [];
  if (!Array.isArray(raw.events) || raw.events.length === 0) {
    errors.push("events must be a non-empty list.");
  } else {
    raw.events.forEach((e, i) => {
      const at = `events[${i}]`;
      if (!isObj(e)) return void errors.push(`${at} isn't an object.`);
      const type = str(e.type);
      const tStart = num(e.tStart);
      const tEnd = num(e.tEnd) ?? (tStart !== null ? tStart + 2 : null);
      const outcome = str(e.outcome);
      const description = str(e.description);
      const confidence = num(e.confidence) ?? 0.8;
      if (!EVENT_TYPES.has(type)) errors.push(`${at}.type "${type}" isn't one of: ${[...EVENT_TYPES].join(", ")}.`);
      if (tStart === null || tStart < 0 || (durationSec !== null && tStart > durationSec)) {
        errors.push(`${at}.tStart must be a time inside the reel, in seconds.`);
      }
      if (tEnd !== null && tStart !== null && tEnd < tStart) errors.push(`${at}.tEnd is before tStart.`);
      if (!OUTCOMES.has(outcome)) errors.push(`${at}.outcome must be success, fail or unclear.`);
      if (!description || description.length > 160) errors.push(`${at}.description must be 1–160 characters.`);
      if (confidence < 0 || confidence > 1) errors.push(`${at}.confidence must be 0–1.`);
      const x = e.x === undefined ? undefined : num(e.x);
      const y = e.y === undefined ? undefined : num(e.y);
      if ((x === null || y === null) || (x === undefined) !== (y === undefined)) {
        errors.push(`${at}: give both x and y (0–100), or neither.`);
      } else if (x !== undefined && (x < 0 || x > 100 || y! < 0 || y! > 100)) {
        errors.push(`${at}: x and y must be 0–100.`);
      }
      events.push({
        type,
        tStart: tStart ?? 0,
        tEnd: tEnd ?? 0,
        description,
        outcome: outcome as VideoEvent["outcome"],
        confidence,
        ...(x !== undefined && x !== null && y !== null && y !== undefined ? { x, y } : {}),
      });
    });
  }

  const assessmentId = raw.assessmentId === undefined ? undefined : str(raw.assessmentId);
  if (assessmentId !== undefined && !/^\w{10,40}$/.test(assessmentId)) {
    errors.push("assessmentId, when given, must be the id from npm run film:pending.");
  }

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      ...(assessmentId ? { assessmentId } : {}),
      player: { email, position, ...(str(p.name) ? { name: str(p.name) } : {}) },
      reel: {
        durationSec: durationSec!,
        jerseyColor: str(r.jerseyColor),
        jerseyNumber: str(r.jerseyNumber),
        footage: str(r.footage),
        ...(str(r.videoFile) ? { videoFile: str(r.videoFile) } : {}),
      },
      events: events.sort((a, b) => a.tStart - b.tStart),
    },
  };
}
