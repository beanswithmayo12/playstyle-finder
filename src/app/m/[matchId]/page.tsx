import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadShareMatch } from "@/lib/share";
import { SiteHeader } from "@/components/site-header";

// Public share page — the viral loop's landing pad (docs/05). Shows the
// match (never the athlete's identity or metrics) and funnels to the quiz.
// ?v=scouted shares the match from coach + teammate ratings instead.

type Props = {
  params: Promise<{ matchId: string }>;
  searchParams: Promise<{ v?: string }>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { matchId } = await params;
  const scouted = (await searchParams).v === "scouted";
  const match = await loadShareMatch(matchId, scouted);
  if (!match) return {};
  const title = match.ratedBy
    ? `Rated a ${match.pct}% match with ${match.proPlayer.knownAs} by their coach and teammates`
    : `A ${match.pct}% playstyle match with ${match.proPlayer.knownAs}`;
  const image = `/api/og/${matchId}${match.ratedBy ? "?v=scouted" : ""}`;
  return {
    title,
    description: `${match.proPlayer.archetype}. Find out which pro YOUR game matches — free 3-minute analysis.`,
    openGraph: { title, images: [image] },
    twitter: { card: "summary_large_image", title, images: [image] },
  };
}

export default async function SharePage({ params, searchParams }: Props) {
  const { matchId } = await params;
  const scouted = (await searchParams).v === "scouted";
  const match = await loadShareMatch(matchId, scouted);
  if (!match) notFound();

  const pct = match.pct;

  return (
    <>
      <SiteHeader />
      <main className="flex min-h-[calc(100vh-5rem)] flex-col items-center justify-center px-6 text-center text-ink">
        <p className="mb-4 rounded-full border border-rule px-4 py-1 text-sm text-soft">
          Playstyle Finder
        </p>
        <p className="text-sm uppercase tracking-widest text-soft">
          {match.ratedBy
            ? `Their coach and teammates rate this player a ${pct}% match with`
            : `This player's style is a ${pct}% match with`}
        </p>
        <h1 className="mt-3 text-5xl display tracking-tight text-cobalt sm:text-6xl">
          {match.proPlayer.knownAs}
        </h1>
        <p className="mt-3 text-lg text-ink-2">{match.proPlayer.archetype}</p>
        <p className="mt-1 text-sm italic text-soft">
          &ldquo;{match.proPlayer.tagline}&rdquo;
        </p>
        {match.ratedBy && (
          <p className="mt-4 border border-good px-3 py-1 font-mono text-xs font-semibold tracking-[0.08em] text-good uppercase">
            ✓ Rated by {match.ratedBy}
          </p>
        )}
        <div className="mt-10 flex flex-col items-center gap-3">
          <p className="text-soft">Which pro does YOUR game match?</p>
          <Link
            href="/quiz"
            className="pop rounded-lg bg-cobalt px-8 py-3 font-semibold text-on-cobalt transition hover:bg-cobalt-hover"
          >
            Find my match — free
          </Link>
          <p className="text-xs text-faint">3-minute analysis · No card required</p>
        </div>
      </main>
    </>
  );
}
