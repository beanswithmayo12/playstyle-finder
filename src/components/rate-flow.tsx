"use client";

import { useState } from "react";
import Link from "next/link";
import type { MetricVector } from "@/lib/metrics";
import { SCOUT_BARS } from "@/data/scouting";
import { METRIC_LABELS } from "./metric-labels";
import {
  SCOUT_MAX,
  SCOUT_MIN,
  SCOUT_NOTE_MAX,
  pickStrengthAndWeakness,
  pointsLeft,
  scoutZone,
  startingRating,
  type ScoutRole,
} from "@/lib/scouting";

const ORDER = SCOUT_BARS.map((b) => b.key);

type Step = "intro" | "bars" | "why" | "done";

/**
 * The coach/teammate rating flow on /rate/[token]: who are you → 12 bars on
 * a points budget → one sentence each on the highest and lowest bar → thanks.
 * The rater never sees the player's own ratings, so they can't anchor on them.
 */
export function RateFlow({
  token,
  name,
  position,
  alreadyRated,
}: {
  token: string;
  name: string;
  position: string | null;
  alreadyRated: boolean;
}) {
  const [step, setStep] = useState<Step>("intro");
  const [role, setRole] = useState<ScoutRole | null>(null);
  const [vals, setVals] = useState<MetricVector>(startingRating);
  const [capped, setCapped] = useState(false);
  const [notes, setNotes] = useState({ strength: "", weakness: "" });
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [replaced, setReplaced] = useState(false);

  const left = pointsLeft(vals);
  const { strength, weakness } = pickStrengthAndWeakness(vals, ORDER);

  function go(next: Step) {
    setStep(next);
    setError(null);
    window.scrollTo({ top: 0 });
  }

  function setBar(key: keyof MetricVector, want: number) {
    // A bar can only rise as far as the points left allow.
    const cap = vals[key] + left;
    setCapped(want > cap);
    setVals({ ...vals, [key]: Math.min(want, cap) });
  }

  async function send() {
    if (!notes.strength.trim() || !notes.weakness.trim()) {
      setError(`Write one sentence for each, so ${name} knows what to keep and what to fix.`);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/rate/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, metrics: vals, strengthNote: notes.strength, weaknessNote: notes.weakness }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; replaced?: boolean };
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
      setReplaced(!!data.replaced);
      go("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-6 pb-24 pt-8">
      {step === "intro" && (
        <section>
          <p className="label">Scouting request</p>
          <h1 className="display mt-3 text-3xl sm:text-4xl">{name} asked for your honest scouting report.</h1>
          <p className="mt-4 text-ink-2">
            Rate {name}
            {position ? ` (${position.toLowerCase()})` : ""} on 12 bars, then tell them why in two
            sentences. About 2 minutes, no account needed.
          </p>
          {alreadyRated && (
            <p className="mt-4 border-l-[3px] border-cobalt pl-3 text-sm text-ink-2">
              You&apos;ve rated {name} before. Sending a new rating replaces your old one.
            </p>
          )}
          <p className="mt-8 font-semibold">How do you know {name}?</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {(
              [
                ["COACH", `I'm ${name}'s coach`],
                ["TEAMMATE", "I'm a teammate"],
              ] as const
            ).map(([r, text]) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setRole(r);
                  go("bars");
                }}
                className={`pop border px-4 py-4 text-left font-semibold transition hover:border-cobalt hover:text-cobalt ${
                  role === r ? "border-cobalt bg-cobalt/10 text-cobalt" : "border-rule-strong bg-surface"
                }`}
              >
                {text}
              </button>
            ))}
          </div>
          <p className="mt-6 text-sm text-soft">
            Your rating is anonymous. {name} only sees the average of everyone&apos;s ratings, and
            nothing shows until at least 2 people have rated.
          </p>
        </section>
      )}

      {step === "bars" && (
        <section>
          <div className="sticky top-0 z-20 -mx-6 flex items-center justify-between gap-4 border-b border-rule bg-paper/95 px-6 py-3 backdrop-blur">
            <div>
              <span className="label block">Points left</span>
              <span className={`display text-3xl ${left === 0 ? "text-soft" : "text-ink"}`}>{left}</span>
            </div>
            <p className="max-w-[16rem] text-right text-sm text-pen" aria-live="polite">
              {capped ? "Out of points. Lower another rating to raise this one." : ""}
            </p>
          </div>

          <h1 className="display mt-6 text-3xl">Rate {name}</h1>
          <p className="mt-2 text-sm text-soft">
            Everyone gets the same points, so raising one bar means lowering another. Compare{" "}
            {name} with the players around them.
          </p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-y border-rule py-2 font-mono text-[11px] text-soft">
            <span>40 = team average</span>
            <span>60 = team best</span>
            <span>80+ = stands out at any level</span>
          </div>

          <div className="mt-2 divide-y divide-rule">
            {SCOUT_BARS.map(({ key, hint }) => (
              <label key={key} htmlFor={`bar-${key}`} className="block py-4">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{METRIC_LABELS[key]}</span>
                  <span className="font-mono text-lg font-semibold text-cobalt">{vals[key]}</span>
                </span>
                <span className="block text-sm text-soft">{hint}</span>
                <input
                  id={`bar-${key}`}
                  type="range"
                  min={SCOUT_MIN}
                  max={SCOUT_MAX}
                  value={vals[key]}
                  onChange={(e) => setBar(key, Number(e.target.value))}
                  className="mt-3 w-full accent-cobalt"
                />
                <span className="mt-1 block font-mono text-xs text-ink-2">{scoutZone(vals[key])}</span>
              </label>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => go("intro")} className="text-sm text-soft underline hover:text-cobalt">
              Back
            </button>
            <button type="button" onClick={() => go("why")} className="btn-primary">
              Next: tell {name} why <span className="nudge">→</span>
            </button>
          </div>
        </section>
      )}

      {step === "why" && (
        <section>
          <p className="label">Almost done</p>
          <h1 className="display mt-3 text-3xl">Tell {name} why.</h1>
          <div className="mt-6 space-y-5">
            {(
              [
                ["strength", `Why is ${METRIC_LABELS[strength]} ${name}'s biggest strength?`, vals[strength], "e.g. Nobody on our team can stop them 1v1."],
                ["weakness", `Why is ${METRIC_LABELS[weakness]} the one to work on?`, vals[weakness], "e.g. Fades in the second half of games."],
              ] as const
            ).map(([field, question, value, placeholder]) => (
              <label key={field} className="block">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{question}</span>
                  <span className="font-mono text-sm text-soft">{value}</span>
                </span>
                <textarea
                  value={notes[field]}
                  onChange={(e) => setNotes({ ...notes, [field]: e.target.value })}
                  maxLength={SCOUT_NOTE_MAX}
                  rows={3}
                  placeholder={placeholder}
                  className="input mt-2 resize-none"
                />
                <span className="mt-1 block text-right font-mono text-xs text-faint">
                  {notes[field].length} / {SCOUT_NOTE_MAX}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-soft">
            {role === "COACH"
              ? `As the coach, ${name} can choose to show your strength sentence on their recruiting profile.`
              : `Only ${name} sees teammate comments, without your name.`}
          </p>
          {error && <p className="mt-4 text-sm text-bad" role="alert">{error}</p>}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => go("bars")} className="text-sm text-soft underline hover:text-cobalt">
              Back to the bars
            </button>
            <button type="button" onClick={send} disabled={sending} className="btn-primary">
              {sending ? "Sending…" : "Send my rating"}
            </button>
          </div>
        </section>
      )}

      {step === "done" && (
        <section>
          <p className="label">Done</p>
          <h1 className="display mt-3 text-3xl">Thanks. Your rating is in.</h1>
          <p className="mt-4 text-ink-2">
            {name} will see your bars mixed in with the others, never on their own.
            {role === "COACH" ? " As the coach, your rating counts double." : ""}
            {replaced ? " It replaced your earlier rating." : ""}
          </p>
          <div className="card lift mt-8 p-5">
            <p className="label">Your turn</p>
            <p className="mt-2 text-xl font-bold">Which pro do you play like?</p>
            <p className="mt-1 text-soft">Get your own free scouting report in 3 minutes.</p>
            <Link href="/quiz" className="btn-primary mt-4">
              Find my pro twin <span className="nudge">→</span>
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
