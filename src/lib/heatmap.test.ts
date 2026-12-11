import { describe, expect, it } from "vitest";
import { METRIC_KEYS, type MetricVector } from "@/lib/metrics";
import {
  buildFilmHeatMap,
  buildHeatMap,
  densityGrid,
  estimatedPoints,
  HEAT_COLS,
  HEAT_ROWS,
  heatOverlap,
  zoneName,
  zoneShares,
} from "./heatmap";

function vec(n: number): MetricVector {
  return Object.fromEntries(METRIC_KEYS.map((k) => [k, n])) as MetricVector;
}

/** Density-weighted centre of the map, in 0–100 pitch coordinates. */
function centroid(cells: number[][]) {
  let x = 0, y = 0, t = 0;
  cells.forEach((row, r) =>
    row.forEach((v, c) => {
      x += v * ((c + 0.5) / HEAT_COLS) * 100;
      y += v * ((r + 0.5) / HEAT_ROWS) * 100;
      t += v;
    }),
  );
  return { x: x / t, y: y / t };
}

describe("densityGrid", () => {
  it("is normalised to 0–1 with the peak under the point", () => {
    const cells = densityGrid([{ x: 80, y: 20, weight: 1 }]);
    expect(cells).toHaveLength(HEAT_ROWS);
    expect(cells[0]).toHaveLength(HEAT_COLS);
    const flat = cells.flat();
    expect(Math.max(...flat)).toBe(1);
    expect(Math.min(...flat)).toBeGreaterThanOrEqual(0);
    const c = centroid(cells);
    expect(c.x).toBeGreaterThan(60);
    expect(c.y).toBeLessThan(40);
  });
});

describe("buildHeatMap", () => {
  it("puts strikers high and centre-backs deep", () => {
    const st = centroid(buildHeatMap("ST", "RIGHT", vec(60)).cells);
    const cb = centroid(buildHeatMap("CB", "RIGHT", vec(60)).cells);
    expect(st.x).toBeGreaterThan(70);
    expect(cb.x).toBeLessThan(40);
  });

  it("puts a left-footed fullback on the left flank", () => {
    const map = buildHeatMap("FB", "LEFT", vec(60));
    expect(centroid(map.cells).y).toBeLessThan(35);
    expect(map.zone).toBe("Left flank · middle third");
  });

  it("doesn't guess a winger's side", () => {
    const map = buildHeatMap("W", "RIGHT", vec(60));
    expect(Math.abs(centroid(map.cells).y - 50)).toBeLessThan(5);
    expect(map.zone).toBe("Wide · final third");
  });

  it("creative wingers drift into the half-spaces", () => {
    const plain = estimatedPoints("W", "RIGHT", vec(50));
    const creator = estimatedPoints("W", "RIGHT", { ...vec(50), spatialCreation: 95 });
    const halfSpace = (ps: typeof plain) =>
      ps.filter((p) => p.y >= 25 && p.y <= 75).reduce((s, p) => s + p.weight, 0);
    expect(halfSpace(creator)).toBeGreaterThan(halfSpace(plain));
  });

  it("lists the three strongest traits as tendencies", () => {
    const m = { ...vec(40), dribbleDensity: 90, explosiveness: 85, finishingInstinct: 80 };
    expect(buildHeatMap("W", "RIGHT", m).tendencies.map((t) => t.key)).toEqual([
      "dribbleDensity",
      "explosiveness",
      "finishingInstinct",
    ]);
    expect(buildHeatMap("W", "RIGHT", m).tendencies[0].text).toBe("Takes defenders on 1v1");
  });

  it("a known side pins a wide player to that flank", () => {
    const right = buildHeatMap("W", "RIGHT", vec(60), "RIGHT");
    expect(centroid(right.cells).y).toBeGreaterThan(65);
    expect(right.zone).toBe("Right flank · final third");
    expect(right.moveSide).toBe("right");
  });
});

describe("zones and overlap", () => {
  it("zone shares sum to 1 and find where a player lives", () => {
    const shares = zoneShares(buildHeatMap("W", "RIGHT", vec(60), "LEFT").cells);
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    const top = shares.indexOf(Math.max(...shares));
    expect(zoneName(top)).toBe("Left wing · final third");
  });

  it("overlap is 100 with yourself and low for opposite ends of the pitch", () => {
    const st = buildHeatMap("ST", "RIGHT", vec(60)).cells;
    const cb = buildHeatMap("CB", "RIGHT", vec(60)).cells;
    expect(heatOverlap(st, st)).toBe(100);
    expect(heatOverlap(st, cb)).toBeLessThan(40);
  });
});

describe("buildFilmHeatMap", () => {
  const m = Object.fromEntries(METRIC_KEYS.map((k) => [k, 50])) as MetricVector;

  it("needs at least 5 located actions, otherwise the estimate is used", () => {
    const few = Array.from({ length: 4 }, () => ({ x: 80, y: 10 }));
    expect(buildFilmHeatMap(few, m)).toBeNull();
    expect(buildFilmHeatMap([{}, {}, {}, {}, {}, {}], m)).toBeNull();
  });

  it("puts the heat where the actions happened", () => {
    const leftWing = Array.from({ length: 8 }, (_, i) => ({ x: 75 + i, y: 8 }));
    const heat = buildFilmHeatMap(leftWing, m)!;
    expect(heat.filmActions).toBe(8);
    expect(heat.zone).toBe("Left wing · final third");
    expect(heat.moveSide).toBe("left");
    expect(zoneShares(heat.cells)[2 * 5 + 0]).toBeGreaterThan(0.5);
  });
});
