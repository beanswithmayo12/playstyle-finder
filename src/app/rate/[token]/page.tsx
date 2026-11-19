import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db";
import { POSITION_OPTIONS } from "@/data/quiz";
import { SiteHeader } from "@/components/site-header";
import { RateFlow } from "@/components/rate-flow";

export const dynamic = "force-dynamic";

// Shared by a player with people who watch them play. Never indexed.
export const metadata: Metadata = {
  title: "Scouting request — Playstyle Finder",
  robots: { index: false, follow: false },
};

export default async function RatePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await prisma.scoutLink.findUnique({
    where: { token },
    include: { user: { select: { id: true, clerkId: true, profile: true } } },
  });
  if (!link) notFound();

  // First name only: the rater already knows the player.
  const name = link.user.profile?.displayName.split(/\s+/)[0] || "this player";
  const position = POSITION_OPTIONS.find((o) => o.value === link.user.profile?.positionGroup)?.label ?? null;

  const { userId: clerkId } = await auth();
  if (clerkId && clerkId === link.user.clerkId) {
    return (
      <>
        <SiteHeader width="max-w-xl" />
        <main className="mx-auto max-w-xl px-6 pb-24 pt-10">
          <p className="label">Your scouting link</p>
          <h1 className="display mt-3 text-3xl">This is the page your scouts see.</h1>
          <p className="mt-4 text-ink-2">
            You can&apos;t rate yourself here; your self-scout already covers that. Send this
            link to your coach and teammates instead.
          </p>
          <Link href="/dashboard#others" className="btn-primary mt-6">
            Back to my dashboard
          </Link>
        </main>
      </>
    );
  }

  const raterKey = (await cookies()).get("ps_rater")?.value;
  const alreadyRated = raterKey
    ? !!(await prisma.scoutRating.findUnique({
        where: { linkId_raterKey: { linkId: link.id, raterKey } },
        select: { id: true },
      }))
    : false;

  return (
    <>
      <SiteHeader width="max-w-xl" />
      <RateFlow token={token} name={name} position={position} alreadyRated={alreadyRated} />
    </>
  );
}
