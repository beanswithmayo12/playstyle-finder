import { describe, expect, it } from "vitest";
import { checkFilmImport } from "./film-import";

const good = () => ({
  player: { email: "Player@Example.com", position: "W" },
  reel: { durationSec: 120, jerseyColor: "white", jerseyNumber: "7", footage: "Sideline camera, clear" },
  events: [
    { type: "shot", tStart: 40, outcome: "fail", description: "Shoots over from the edge of the box", x: 85, y: 40 },
    { type: "take_on", tStart: 12, tEnd: 14, outcome: "success", description: "Beats the left back", x: 78, y: 10 },
  ],
});

describe("film import format", () => {
  it("accepts a valid file, sorted by time, with defaults filled in", () => {
    const r = checkFilmImport(good());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.player.email).toBe("player@example.com");
    expect(r.value.events.map((e) => e.type)).toEqual(["take_on", "shot"]);
    expect(r.value.events[1]).toMatchObject({ tEnd: 42, confidence: 0.8, x: 85, y: 40 });
  });

  it("lists every problem at once", () => {
    const bad = good();
    bad.player.position = "WINGER";
    bad.reel.durationSec = 600;
    bad.events[0].type = "dribble";
    bad.events[1].outcome = "great";
    const r = checkFilmImport(bad);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toHaveLength(4);
    expect(r.errors.join(" ")).toMatch(/position.*durationSec.*dribble.*outcome/);
  });

  it("allows events without a location, but not half a location", () => {
    const f = good() as unknown as { events: Record<string, unknown>[] };
    delete f.events[0].x;
    delete f.events[0].y;
    expect(checkFilmImport(f).ok).toBe(true);
    delete f.events[1].y;
    expect(checkFilmImport(f).ok).toBe(false);
  });

  it("rejects times outside the reel and off-pitch locations", () => {
    const late = good();
    late.events[0].tStart = 130;
    expect(checkFilmImport(late).ok).toBe(false);
    const off = good();
    off.events[0].x = 120;
    expect(checkFilmImport(off).ok).toBe(false);
  });
});

describe("film import from a site upload", () => {
  it("carries the upload's id through", () => {
    const r = checkFilmImport({ ...good(), assessmentId: "cmabc123def456ghi" });
    expect(r.ok && r.value.assessmentId).toBe("cmabc123def456ghi");
  });

  it("rejects an id that isn't one", () => {
    expect(checkFilmImport({ ...good(), assessmentId: "../../etc" }).ok).toBe(false);
  });
});
