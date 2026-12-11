import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db";
import { type MetricVector, type PositionGroup } from "@/lib/metrics";
import { POSITION_OPTIONS } from "@/data/quiz";
import { signatureMetrics } from "@/components/report";
import { SiteHeader } from "@/components/site-header";
import { MatchDashboard } from "@/components/match-dashboard";
import { AutoRefresh } from "@/components/auto-refresh";
import { loadFilmBreakdown } from "@/lib/film";
import { statLine } from "@/lib/film-stats";
import { buildScoutedPanel, loadScoutedMatch } from "@/lib/scout-data";
import { loadProCandidates } from "@/lib/pros";
import { buildReportView } from "@/lib/report-view";
import { writeMatchReport } from "@/lib/match-report";
import { displayMatchPercent } from "@/lib/matching";
import { describeRaters } from "@/lib/scouting";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ reveal?: string }>;
}) {
  const { userId: clerkId } = await auth();
  if (!clerkId) redirect("/");

  const user = await prisma.user.findUnique({
    where: { clerkId },
    include: {
      profile: true,
      recruiting: { select: { slug: true, published: true } },
      assessments: {
        where: { status: "COMPLETE" },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { match: { include: { proPlayer: true } } },
      },
    },
  });

  if (!user) redirect("/");

  // A film analysis still running in the background? Ignore stale rows from
  // crashed runs (anything older than 30 min is dead, not running).
  const pendingVideo = await prisma.assessment.findFirst({
    where: {
      userId: user.id,
      status: { in: ["PENDING", "PROCESSING"] },
      inputType: { in: ["VIDEO", "HYBRID"] },
      createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) },
    },
    select: { id: true },
  });

  // Concierge mode: an uploaded tape waiting for a hand review (no time limit).
  const inReview = await prisma.assessment.findFirst({
    where: { userId: user.id, status: "IN_REVIEW" },
    select: { id: true },
  });

  const assessment = user.assessments[0];
  const match = assessment?.match;
  if (!assessment || !match) {
    // Film-first athletes have no match until their first reel finishes.
    if (pendingVideo) return <FilmProcessing />;
    if (inReview) return <FilmInReview />;
    redirect("/");
  }

  const athleteMetrics = assessment.metrics as MetricVector;
  const foot = user.profile?.preferredFoot ?? "RIGHT";
  const position = (user.profile?.positionGroup ?? match.proPlayer.positionGroup) as PositionGroup;
  const positionLabel = POSITION_OPTIONS.find((o) => o.value === position)?.label ?? position;
  const reportDate = (assessment.completedAt ?? assessment.createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const { reveal } = await searchParams;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  // The latest film log: its pitch locations (when logged) make the heat map real.
  const film = await loadFilmBreakdown(user.id);
  const filmEvents = film?.events ?? [];

  // The self-scout view: the stored match from the quiz or film.
  const runnerRefs = (match.runnersUp as { proPlayerId: string; similarity: number }[]) ?? [];
  const runnerPros = await prisma.proPlayer.findMany({
    where: { id: { in: runnerRefs.map((r) => r.proPlayerId) } },
    select: { id: true, knownAs: true },
  });
  const selfView = buildReportView({
    kind: "self",
    athlete: athleteMetrics,
    position,
    foot,
    pro: match.proPlayer,
    similarity: match.similarity,
    deltas: match.metricDeltas as MetricVector,
    runnersUp: runnerRefs.flatMap((r) => {
      const pro = runnerPros.find((p) => p.id === r.proPlayerId);
      return pro ? [{ knownAs: pro.knownAs, similarity: r.similarity }] : [];
    }),
    explanation: match.explanation,
    shareUrl: `${appUrl}/m/${match.id}`,
    filmEvents,
  });

  // The scouted view: coach + teammate ratings (docs/11), once 2+ people have
  // rated. Their shape at the player's own level, matched live.
  const scouted = await loadScoutedMatch({
    userId: user.id,
    self: athleteMetrics,
    position,
    candidates: await loadProCandidates(),
  });
  let scoutedView = null;
  const best = scouted?.ranked[0];
  if (scouted && best) {
    const pros = await prisma.proPlayer.findMany({ where: { id: { in: scouted.ranked.map((r) => r.pro.id) } } });
    const bestPro = pros.find((p) => p.id === best.pro.id)!;
    const runnersUp = scouted.ranked.slice(1).map((r) => ({ knownAs: r.pro.knownAs, similarity: r.similarity }));
    scoutedView = buildReportView({
      kind: "scouted",
      athlete: scouted.metrics,
      position,
      foot,
      pro: bestPro,
      similarity: best.similarity,
      deltas: best.deltas,
      runnersUp,
      explanation: writeMatchReport({
        athlete: scouted.metrics,
        pro: { ...bestPro, metrics: bestPro.metrics as MetricVector },
        deltas: best.deltas,
        runnersUp: runnersUp.map((r) => r.knownAs),
        ratedBy: describeRaters(scouted.counts),
      }),
      shareUrl: `${appUrl}/m/${match.id}?v=scouted`,
      filmEvents,
    });
  }

  const scoutedPanel = await buildScoutedPanel({
    userId: user.id,
    appUrl,
    self: athleteMetrics,
    selfIsFilm: assessment.inputType !== "QUESTIONNAIRE",
    position,
    selfMatch: { knownAs: match.proPlayer.knownAs, matchPercent: displayMatchPercent(match.similarity) },
    scouted,
  });

  const filmPanel =
    film && film.moments.length > 0
      ? { moments: film.moments, videoUrl: film.videoUrl, line: statLine(film.stats, 2) }
      : null;

  return (
    <>
      <SiteHeader />
      <MatchDashboard
        reveal={reveal === "1"}
        filmVerified={assessment.inputType !== "QUESTIONNAIRE"}
        filmProcessing={!!pendingVideo}
        filmInReview={!!inReview}
        athleteName={user.profile?.displayName ?? "Player"}
        positionLabel={positionLabel}
        reportDate={reportDate}
        headToHeadKeys={signatureMetrics(position)}
        selfView={selfView}
        scoutedView={scoutedView}
        ratedBy={scouted ? describeRaters(scouted.counts) : null}
        film={filmPanel}
        recruiting={user.recruiting ?? null}
        scouted={scoutedPanel}
      />
    </>
  );
}

/** Concierge mode (docs/12): the tape is waiting for a hand review. */
function FilmInReview() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="label">Film · in review</p>
      <h1 className="display mt-3 text-3xl">Your film is with our scout.</h1>
      <p className="mt-3 max-w-sm text-soft">
        We&apos;re breaking down every action on your tape. Your report appears here, usually
        within a couple of days.
      </p>
      <Link href="/quiz" className="btn-primary mt-6">
        Take the self-scout while you wait
      </Link>
    </main>
  );
}

function FilmProcessing() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <AutoRefresh />
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-rule border-t-cobalt" />
      <p className="label mt-6">Scouting in progress</p>
      <h1 className="display mt-3 text-3xl">Your film is being scouted…</h1>
      <p className="mt-3 max-w-sm text-soft">
        This page updates on its own — your match appears here as soon as the
        analysis finishes.
      </p>
    </main>
  );
}
