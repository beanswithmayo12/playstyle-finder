"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { MetricKey } from "@/lib/metrics";
import type { ReportView } from "@/lib/report-view";
import type { FilmMoment } from "@/lib/film-stats";
import { HeadToHead, Scoreboard } from "./report";
import { KeyMoments } from "./key-moments";
import { PitchHeatmap } from "./pitch-heatmap";
import { TabBar, type TabDef } from "./tab-bar";
import { RerateBanner, ScoutedPanel } from "./scouted-panel";
import type { ScoutedPanelData } from "@/lib/scout-data";

export interface MatchDashboardProps {
  reveal: boolean;
  filmVerified: boolean;
  filmProcessing: boolean;
  /** Concierge mode: an uploaded tape is waiting for a hand review. */
  filmInReview: boolean;
  athleteName: string;
  positionLabel: string;
  reportDate: string;
  headToHeadKeys: MetricKey[];
  /** The report from the player's own quiz or film. */
  selfView: ReportView;
  /** The report from coach + teammate ratings, once 2+ people have rated. */
  scoutedView: ReportView | null;
  /** "a coach and 2 teammates" */
  ratedBy: string | null;
  film: { moments: FilmMoment[]; videoUrl: string | null; line: string } | null;
  recruiting: { slug: string; published: boolean } | null;
  scouted: ScoutedPanelData;
}

const VIEW_KEY = "ps-report-view";

const TAB_IDS = ["overview", "scouting", "others", "pitch", "training", "build"] as const;
type TabId = (typeof TAB_IDS)[number];

export function MatchDashboard(props: MatchDashboardProps) {
  const [revealed, setRevealed] = useState(!props.reveal);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<TabId>("overview");
  const tabsAnchor = useRef<HTMLDivElement>(null);

  // Scouted / Self-scout switch. Scouted leads once there are 2+ ratings; the
  // choice is remembered on this device.
  const [viewKind, setViewKind] = useState<"scouted" | "self">("scouted");
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "self") setViewKind("self");
    } catch {
      // storage blocked: keep the default
    }
  }, []);
  function chooseView(kind: "scouted" | "self") {
    setViewKind(kind);
    try {
      localStorage.setItem(VIEW_KEY, kind);
    } catch {
      // storage blocked: the switch still works for this visit
    }
  }
  const v = props.scoutedView && viewKind === "scouted" ? props.scoutedView : props.selfView;
  const other = v === props.selfView ? props.scoutedView : props.selfView;

  // Open the tab named in the URL (#training), so a section can be linked to.
  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1) as TabId;
      if (TAB_IDS.includes(id)) setTab(id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  function selectTab(id: string) {
    setTab(id as TabId);
    try {
      history.replaceState(null, "", `#${id}`);
    } catch {
      // Some embedded browsers block history changes; the tab still switches.
    }
    // If the page is scrolled past the tabs, bring the new section's top into view.
    const anchor = tabsAnchor.current;
    if (anchor) {
      const top = anchor.getBoundingClientRect().top + window.scrollY;
      if (window.scrollY > top) {
        const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
      }
    }
  }

  // The reveal moment: brief suspense beat, then the report fades in.
  useEffect(() => {
    if (!revealed) {
      const t = setTimeout(() => setRevealed(true), 900);
      return () => clearTimeout(t);
    }
  }, [revealed]);

  async function share() {
    const text =
      v.kind === "scouted"
        ? `Same game. Different stage. My coach and teammates rate my game a ${v.matchPercent}% match with ${v.pro.knownAs}.`
        : `Same game. Different stage. My playstyle is a ${v.matchPercent}% match with ${v.pro.knownAs}.`;
    if (navigator.share) {
      await navigator.share({ title: "Playstyle Finder", text, url: v.shareUrl }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(`${text} ${v.shareUrl}`).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const topGap = v.gaps[0];
  const tabs: TabDef[] = [
    { id: "overview", label: "Overview" },
    { id: "scouting", label: "Scout report" },
    {
      id: "others",
      label: "What others see",
      hint: props.scouted.total > 0 ? String(props.scouted.total) : "new",
    },
    { id: "pitch", label: "Where you play" },
    { id: "training", label: "Training", hint: topGap ? `−${Math.round(topGap.delta)}` : undefined },
    { id: "build", label: "Build & profile" },
  ];

  return (
    <main className={`mx-auto max-w-6xl px-6 pb-24 transition-opacity duration-700 ${revealed ? "opacity-100" : "opacity-0"}`}>
      {/* Title row */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label">Your pro twin</p>
          <h1 className="display mt-2 text-4xl sm:text-5xl">Player report</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {props.scoutedView && (
            <div role="group" aria-label="Which report to show" className="inline-flex border-[1.5px] border-rule-strong">
              {(
                [
                  ["scouted", "Scouted"],
                  ["self", props.filmVerified ? "Film" : "Self-scout"],
                ] as const
              ).map(([kind, text]) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={v.kind === kind}
                  onClick={() => chooseView(kind)}
                  className={`px-3 py-1.5 font-mono text-xs font-semibold tracking-[0.06em] uppercase transition ${
                    v.kind === kind ? "bg-cobalt text-on-cobalt" : "bg-surface text-soft hover:text-ink"
                  }`}
                >
                  {text}
                </button>
              ))}
            </div>
          )}
          <span className="font-mono text-sm text-soft">
            {v.kind === "scouted" ? "scouted" : props.filmVerified ? "film-verified" : "self-scout"} · {props.reportDate}
          </span>
          <button onClick={share} className="btn-secondary px-4 py-2 text-sm">
            {copied ? "Link copied ✓" : "Share my match"}
          </button>
        </div>
      </div>

      <div className="mt-6">
        <Scoreboard
          key={v.kind}
          athlete={{
            name: props.athleteName,
            sub: v.kind === "scouted" ? `${props.positionLabel} · scouted` : props.positionLabel,
            ovr: v.athleteOvr,
          }}
          pro={{ name: v.pro.knownAs, sub: v.pro.archetype, ovr: v.proOvr }}
          matchPercent={v.matchPercent}
          kickoffDelay={props.reveal ? 900 : 0}
        />
      </div>
      {other && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-sm text-soft">
          {v.kind === "scouted" && props.ratedBy && (
            <span className="border border-good px-2 py-0.5 text-xs font-semibold tracking-[0.08em] text-good uppercase">
              ✓ Rated by {props.ratedBy}
            </span>
          )}
          <span>
            {other.kind === "scouted" ? "Scouted match" : props.filmVerified ? "Film match" : "Self-scout match"}:{" "}
            <button type="button" onClick={() => chooseView(other.kind)} className="font-semibold text-ink underline-offset-4 hover:text-cobalt hover:underline">
              {other.pro.knownAs}
            </button>{" "}
            {other.matchPercent}%
          </span>
        </div>
      )}

      {props.filmProcessing && (
        <p className="mt-3 font-mono text-sm text-soft">
          Your film is being analyzed. This report updates automatically when it finishes.
        </p>
      )}
      {props.filmInReview && (
        <p className="mt-3 font-mono text-sm text-soft">
          Your film is with our scout. Your film report will appear here, usually within a couple of days.
        </p>
      )}

      {props.scouted.reminders.due && <RerateBanner link={props.scouted.link} />}

      {/* Sections as tabs, so the report reads without one long scroll. */}
      <div ref={tabsAnchor} />
      <div className="sticky top-0 z-30 -mx-6 mt-6 bg-paper/90 px-6 backdrop-blur">
        <TabBar tabs={tabs} active={tab} onChange={selectTab} label="Report sections" />
      </div>

      <Panel id="overview" active={tab}>
        <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_1fr]">
          <section className="card lift p-5">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="label">Head to head</h2>
              <span className="font-mono text-xs text-soft">out of 99</span>
            </div>
            <HeadToHead
              athlete={v.athleteMetrics}
              pro={v.proMetrics}
              keys={props.headToHeadKeys}
              athleteName={props.athleteName}
              proName={v.pro.knownAs}
            />
          </section>

          {props.film ? (
            <KeyMoments
              moments={props.film.moments}
              videoUrl={props.film.videoUrl}
              limit={5}
              footer={
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <span className="text-film-soft">{props.film.line}</span>
                  <Link href="/film" className="font-semibold text-film-accent hover:underline">
                    Full breakdown <span className="nudge">→</span>
                  </Link>
                </div>
              }
            />
          ) : (
            <section className="flex flex-col justify-between gap-6 bg-film p-6 text-film-ink">
              <div>
                <h2 className="font-mono text-xs font-semibold tracking-[0.12em] text-film-accent uppercase">Key moments</h2>
                <p className="mt-4 text-xl font-bold">Add your highlight reel</p>
                <p className="mt-2 text-film-soft">
                  We tag every take-on, pass and shot, rate whether it worked, and
                  let you jump straight to each one. Film also verifies your match.
                </p>
              </div>
              {!props.filmProcessing && !props.filmInReview && (
                <Link href="/upload" className="pop self-start bg-film-accent px-5 py-3 font-semibold text-film transition hover:opacity-90">
                  Upload highlights
                </Link>
              )}
            </section>
          )}
        </div>
      </Panel>

      <Panel id="scouting" active={tab}>
        <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_1fr]">
          <section className="card p-5">
            <h2 className="label">Scout&apos;s notes</h2>
            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              <span className="display text-3xl">{v.pro.knownAs}</span>
              <span className="font-mono text-lg font-semibold text-cobalt">{v.matchPercent}%</span>
            </div>
            {v.runnersUp.length > 0 && (
              <p className="mt-2 text-soft">
                Also: {v.runnersUp.map((r) => `${r.knownAs} ${r.matchPercent}%`).join(" · ")}
              </p>
            )}
            <div className="mt-5 whitespace-pre-line border-l-[3px] border-ink pl-4 leading-relaxed text-ink-2">
              {v.explanation}
            </div>
            {topGap && (
              <p className="mt-4 font-mono text-sm text-pen">
                ↳ priority: {topGap.label.toLowerCase()}. You&apos;re {Math.round(topGap.delta)} points behind.
              </p>
            )}
          </section>

        <section className="card lift p-5">
          <h2 className="label">Study {v.pro.knownAs}</h2>
          <p className="mt-3 text-sm text-soft">{v.pro.styleSummary}</p>
          <ul className="mt-4 divide-y divide-rule border-y border-rule">
            {v.pro.studyClips.map((clip) => (
              <li key={clip.title}>
                <a
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(clip.youtubeQuery)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block py-3 transition hover:text-cobalt"
                >
                  <span className="font-semibold">▶ {clip.title}</span>
                  <span className="mt-1 block text-sm text-soft">{clip.focusPoint}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
        </div>
      </Panel>

      <Panel id="others" active={tab}>
        <ScoutedPanel data={props.scouted} />
      </Panel>

      <Panel id="pitch" active={tab}>
        <PitchHeatmap key={v.kind} heat={v.heat} pro={v.proHeat} wide />
      </Panel>

      <Panel id="training" active={tab}>
        <div className="grid border border-rule bg-surface lg:grid-cols-2">
          <section className="p-5">
            <h2 className="label">At team practice · this week</h2>
            <p className="mt-2 text-sm text-soft">No extra training. Try these at the practices you already go to.</p>
            <ol className="mt-4 space-y-3">
              {v.practiceFocus.map((h) => (
                <li key={h.title} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-3">
                  <span className="truncate border border-rule px-2 py-0.5 text-center font-mono text-[11px] text-soft">
                    {h.metricLabel ?? "Habit"}
                  </span>
                  <span>
                    <span className="font-semibold">{h.title}</span>
                    <span className="block text-sm text-soft">{h.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="border-t border-rule p-5 lg:border-t-0 lg:border-l">
            <h2 className="label">On your own · close the gap</h2>
            <p className="mt-2 text-sm text-soft">Where {v.pro.knownAs} is furthest ahead of you.</p>
            <div className="mt-4 space-y-3">
              {v.gaps.map((g) => (
                <div key={g.label} className="grid grid-cols-[7rem_minmax(0,1fr)_3rem] items-center gap-3">
                  <span className="text-sm">{g.label}</span>
                  <span className="relative h-2.5 bg-track">
                    <i className="absolute inset-y-0 left-0 bg-cobalt" style={{ width: `${Math.min(100, Math.max(6, 100 - g.delta))}%` }} />
                  </span>
                  <span className="text-right font-mono text-sm font-semibold text-pen">−{Math.round(g.delta)}</span>
                </div>
              ))}
            </div>
            <Link href="/plans" className="btn-primary mt-5">
              See the 8-week program <span className="nudge">→</span>
            </Link>
          </section>
        </div>
      </Panel>

      <Panel id="build" active={tab}>
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="card lift flex flex-col justify-between gap-4 p-5">
            <div>
              <h2 className="label">Build your 99 OVR self</h2>
              <p className="mt-2 text-soft">Spend attribute points on the player you want to become, then see which pros play like your build.</p>
            </div>
            <Link href="/build" className="btn-secondary self-start">Open the builder <span className="nudge">→</span></Link>
          </section>
          <section className="card lift flex flex-col justify-between gap-4 p-5">
            <div>
              <h2 className="label">Recruiting profile</h2>
              <p className="mt-2 text-soft">
                {props.recruiting?.published
                  ? "Your profile is live. Send the link to college and club coaches."
                  : "One page for coaches: your ratings, best positions, pro match and film."}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <Link href="/profile" className="btn-secondary">
                {props.recruiting ? "Edit profile" : <>Build my profile <span className="nudge">→</span></>}
              </Link>
              {props.recruiting?.published && (
                <Link href={`/p/${props.recruiting.slug}`} className="text-sm font-semibold text-cobalt hover:underline">
                  View
                </Link>
              )}
            </div>
          </section>
        </div>
      </Panel>

      <p className="mt-10 text-center text-sm text-soft">
        Game changed?{" "}
        <Link href="/upload" className="text-ink underline hover:text-cobalt">Upload new film</Link>
        {" "}or{" "}
        <Link href="/quiz" className="text-ink underline hover:text-cobalt">retake your self-scout</Link>
      </p>
    </main>
  );
}

function Panel({ id, active, children }: { id: TabId; active: TabId; children: ReactNode }) {
  return (
    <div
      id={`panel-${id}`}
      role="tabpanel"
      aria-labelledby={`tab-${id}`}
      hidden={active !== id}
      className="mt-6 animate-in duration-300 fade-in slide-in-from-bottom-1"
    >
      {children}
    </div>
  );
}
