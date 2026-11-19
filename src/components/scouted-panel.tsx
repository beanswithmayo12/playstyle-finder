"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ScoutComment, ScoutedPanelData } from "@/lib/scout-data";
import { MIN_RATINGS, describeRaters } from "@/lib/scouting";

async function scoutAction(body: Record<string, unknown>) {
  const res = await fetch("/api/scout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Couldn't save that. Try again.");
}

async function copyText(text: string, input?: HTMLInputElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    input?.select(); // fall back to selecting the link so it can be copied by hand
    return false;
  }
}

/** The 4-week reminder, shown above the tabs when it's due. */
export function RerateBanner({ link }: { link: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);

  async function act(action: "snooze" | "off", copy = false) {
    if (copy) setMsg((await copyText(link)) ? "Link copied. Send it to your coach and teammates." : link);
    await scoutAction(action === "off" ? { action: "reminders", value: false } : { action: "snooze" }).catch(() => {});
    if (!copy) router.refresh();
  }

  return (
    <div className="card mt-4 flex flex-wrap items-center justify-between gap-3 border-l-[3px] border-l-cobalt p-4" role="status">
      <div className="min-w-0">
        <p className="font-semibold">It&apos;s been 4 weeks. Time to get re-rated.</p>
        <p className="text-sm text-soft">{msg ?? "Send your scouting link again and see if your scouts notice a change."}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => act("snooze", true)} className="btn-primary px-4 py-2 text-sm">
          Copy my link
        </button>
        <button type="button" onClick={() => act("snooze")} className="text-sm text-soft underline hover:text-cobalt">
          Later
        </button>
        <button type="button" onClick={() => act("off")} className="text-sm text-soft underline hover:text-cobalt">
          Turn off reminders
        </button>
      </div>
    </div>
  );
}

export function ScoutedPanel({ data }: { data: ScoutedPanelData }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [showCoach, setShowCoach] = useState(data.showCoachComments);
  const [error, setError] = useState<string | null>(null);
  const left = Math.max(0, MIN_RATINGS - data.total);

  async function copy(input: HTMLInputElement | null) {
    if (await copyText(data.link, input)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function toggleCoach(value: boolean) {
    setShowCoach(value);
    try {
      await scoutAction({ action: "showCoachComments", value });
    } catch (err) {
      setShowCoach(!value);
      setError((err as Error).message);
    }
  }

  async function reminders(value: boolean) {
    try {
      await scoutAction({ action: "reminders", value });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      {/* Invite */}
      <section className="card p-5">
        <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <div className="min-w-0">
            <p className="label">Your self-scout is done</p>
            <h2 className="display mt-2 text-2xl sm:text-3xl">Now get scouted by people who watch you play.</h2>
            <p className="mt-3 text-sm text-soft">
              Send this link to your coach and teammates. They rate you on the same 12 bars and say
              why in two sentences. About 2 minutes, no account needed.
            </p>
            <div className="mt-4 flex gap-2">
              <input
                id="scout-link"
                readOnly
                value={data.link}
                aria-label="Your scouting link"
                className="input min-w-0 flex-1 font-mono text-sm"
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                className="btn-primary shrink-0 px-4"
                onClick={() => copy(document.getElementById("scout-link") as HTMLInputElement | null)}
              >
                {copied ? "Copied ✓" : "Copy link"}
              </button>
            </div>
            <p className="mt-3 font-mono text-sm text-ink-2" aria-live="polite">
              {data.total === 0
                ? "No ratings yet."
                : `${data.total} rating${data.total === 1 ? "" : "s"} in: ${describeRaters(data.counts)}.`}
              {left > 0 && data.total > 0 ? ` ${left} more to unlock.` : ""}
            </p>
          </div>
          <ul className="space-y-2 border-t border-rule pt-4 text-sm text-ink-2 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
            <li><b>Anonymous.</b> You see the average, never one person&apos;s bars.</li>
            <li><b>At least {MIN_RATINGS} ratings</b> before anything shows.</li>
            <li><b>A coach counts double.</b> They see the most games.</li>
            <li><b>A points budget.</b> Nobody can rate you 90 at everything.</li>
          </ul>
        </div>
      </section>

      {!data.unlocked ? (
        <section className="card p-5">
          <p className="label">What others see</p>
          <p className="mt-3 max-w-prose text-ink-2">
            {data.total === 0 ? "Nothing yet." : `${data.total} rating in.`} Once {MIN_RATINGS} people
            rate you, this tab shows what they see that you don&apos;t, plus everything they wrote.
          </p>
          <GapChart data={data} />
        </section>
      ) : (
        <>
          {/* Matches + insight */}
          <section className="grid items-start gap-5 lg:grid-cols-[1fr_1.4fr]">
            <div className="space-y-3">
              {data.scoutedMatch && (
                <div className="card lift border-cobalt p-5">
                  <p className="label">Scouted match</p>
                  <p className="mt-2 flex flex-wrap items-baseline gap-3">
                    <span className="display text-3xl">{data.scoutedMatch.knownAs}</span>
                    <span className="font-mono text-lg font-semibold text-cobalt">{data.scoutedMatch.matchPercent}%</span>
                  </p>
                  <p className="mt-1 text-sm text-soft">
                    {data.scoutedMatch.archetype}. From {describeRaters(data.counts)}.
                  </p>
                </div>
              )}
              <div className="card p-4">
                <p className="font-mono text-xs font-semibold tracking-[0.12em] text-soft uppercase">Self-scout match</p>
                <p className="mt-1 font-semibold">
                  {data.selfMatch.knownAs} <span className="font-mono text-soft">{data.selfMatch.matchPercent}%</span>
                </p>
              </div>
            </div>
            <div className="card p-5">
              <p className="label">You vs. your scouts</p>
              {data.insight && <p className="display mt-3 text-xl leading-tight sm:text-2xl">{data.insight}</p>}
              <GapChart data={data} />
            </div>
          </section>

          {/* Hidden strengths + blind spots */}
          <section className="grid items-start gap-5 lg:grid-cols-2">
            <SpotList
              title="Hidden strengths"
              note="They rate you higher than you rate yourself."
              items={data.hiddenStrengths}
              empty="None. Your scouts don't rate you higher than you rate yourself anywhere."
              tone="up"
            />
            <SpotList
              title="Blind spots"
              note="You rate yourself higher than they do."
              items={data.blindSpots}
              empty="None. Your scouts see you the way you see yourself."
              tone="down"
            />
          </section>

          {/* Comments */}
          <section className="grid items-start gap-5 lg:grid-cols-2">
            <div className="card p-5">
              <p className="label">What your teammates said</p>
              <p className="mt-1 text-sm text-soft">Only you can see these. Names are never shown.</p>
              <Comments items={data.teammateComments} empty="No teammate ratings yet." onReported={() => router.refresh()} />
            </div>
            <div className="card p-5">
              <p className="label">What your coach said</p>
              <p className="mt-1 text-sm text-soft">Coach comments can go on your recruiting profile, only if you choose.</p>
              <Comments items={data.coachComments} empty="Your coach hasn't rated you yet. A coach's rating counts double." onReported={() => router.refresh()} />
              {data.coachComments.length > 0 && (
                <label className="mt-4 flex items-start gap-3 border-t border-rule pt-4 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-cobalt"
                    checked={showCoach}
                    onChange={(e) => toggleCoach(e.target.checked)}
                  />
                  <span>
                    Show my coach&apos;s comments on my recruiting profile
                    <span className="block text-soft">Only the comment on your strongest rating is shown.</span>
                  </span>
                </label>
              )}
            </div>
          </section>
        </>
      )}

      {/* This week + re-rate */}
      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 max-w-prose">
          <p className="label">This week at practice</p>
          {data.practice ? (
            <>
              <p className="mt-2 font-semibold">
                Your biggest blind spot: {data.practice.metricLabel}. Try “{data.practice.title}”.
              </p>
              <p className="mt-1 text-sm text-soft">{data.practice.detail}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-soft">
              {data.unlocked
                ? "No blind spots to work on. Your Training tab has this week's habits."
                : "Once your scouts rate you, the habit for your biggest blind spot shows here."}
            </p>
          )}
        </div>
        <div className="text-sm">
          {data.reminders.on ? (
            <p className="text-ink-2">
              {data.reminders.next ? `Re-rate reminder: ${data.reminders.next}` : "Re-rate reminder starts with your first rating"}
              {" · "}
              <button type="button" onClick={() => reminders(false)} className="text-soft underline hover:text-cobalt">
                Turn off
              </button>
            </p>
          ) : (
            <button type="button" onClick={() => reminders(true)} className="btn-secondary px-4 py-2 text-sm">
              Get re-rated in 4 weeks
            </button>
          )}
        </div>
      </section>
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
    </div>
  );
}

/** Self vs. scouts, one row per bar: hollow dot = you, filled dot = them. */
function GapChart({ data }: { data: ScoutedPanelData }) {
  return (
    <div className="mt-5">
      <div className="mb-2 flex flex-wrap gap-4 font-mono text-xs text-soft">
        <span className="flex items-center gap-1.5">
          <i className="inline-block h-2.5 w-2.5 rounded-full border-2 border-ink bg-surface" /> {data.selfLabel}
        </span>
        {data.unlocked && (
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-full bg-cobalt" /> Your scouts
          </span>
        )}
      </div>
      {data.selfScaled && (
        <p className="mb-3 text-xs text-soft">
          Your scouts had a points budget, so your self-scout is scaled to the same budget. That
          way this compares what each side thinks your strengths are, not how high the numbers run.
        </p>
      )}
      <div className="space-y-1.5">
        {data.rows.map((r) => {
          const gap = r.others === null ? null : r.others - r.self;
          const lo = Math.min(r.self, r.others ?? r.self);
          const hi = Math.max(r.self, r.others ?? r.self);
          return (
            <div
              key={r.key}
              className="grid grid-cols-[6.5rem_minmax(0,1fr)_2.5rem] items-center gap-3"
              title={r.others === null ? `You ${r.self}` : `You ${r.self} · scouts ${r.others}`}
            >
              <span className="truncate text-sm">{r.label}</span>
              <span className="relative h-4">
                <i className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-track" />
                {r.others !== null && (
                  <i
                    className={`absolute top-1/2 h-0.5 -translate-y-1/2 ${gap! < 0 ? "bg-pen/60" : "bg-good/60"}`}
                    style={{ left: `${lo}%`, width: `${hi - lo}%` }}
                  />
                )}
                <i
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-surface"
                  style={{ left: `${r.self}%` }}
                />
                {r.others !== null && (
                  <i
                    className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cobalt"
                    style={{ left: `${r.others}%` }}
                  />
                )}
              </span>
              <span
                className={`text-right font-mono text-sm font-semibold ${
                  gap === null || Math.abs(gap) < 5 ? "text-soft" : gap > 0 ? "text-good" : "text-pen"
                }`}
              >
                {gap === null ? "" : gap > 0 ? `+${gap}` : gap < 0 ? `−${-gap}` : "0"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SpotList({
  title,
  note,
  items,
  empty,
  tone,
}: {
  title: string;
  note: string;
  items: { label: string; gap: number; tip: string }[];
  empty: string;
  tone: "up" | "down";
}) {
  return (
    <div className="card p-5">
      <p className="label">{title}</p>
      <p className="mt-1 text-sm text-soft">{note}</p>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-ink-2">{empty}</p>
      ) : (
        <ul className="mt-4 divide-y divide-rule border-y border-rule">
          {items.map((s) => (
            <li key={s.label} className="py-3">
              <span className="flex items-baseline justify-between gap-3">
                <b>{s.label}</b>
                <span className={`font-mono font-semibold ${tone === "up" ? "text-good" : "text-pen"}`}>
                  {s.gap > 0 ? `+${s.gap}` : `−${-s.gap}`}
                </span>
              </span>
              <span className="mt-1 block text-sm text-soft">{s.tip}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Comments({ items, empty, onReported }: { items: ScoutComment[]; empty: string; onReported: () => void }) {
  const [reported, setReported] = useState<Set<string>>(new Set());

  async function report(ratingId: string) {
    setReported(new Set(reported).add(ratingId));
    await scoutAction({ action: "report", ratingId }).catch(() => {});
    setTimeout(onReported, 1200);
  }

  if (items.length === 0) return <p className="mt-4 text-sm text-ink-2">{empty}</p>;
  return (
    <ul className="mt-4 space-y-3">
      {items.map((c) => (
        <li key={`${c.ratingId}-${c.kind}`} className="border-l-[3px] border-rule-strong pl-3">
          <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-soft uppercase">
            {c.kind}: {c.label}
          </span>
          <p className="mt-1">“{c.text}”</p>
          <button
            type="button"
            disabled={reported.has(c.ratingId)}
            onClick={() => report(c.ratingId)}
            className="mt-1 text-xs text-faint underline hover:text-pen disabled:no-underline"
          >
            {reported.has(c.ratingId) ? "Reported. That whole rating is hidden." : "Report this"}
          </button>
        </li>
      ))}
    </ul>
  );
}
