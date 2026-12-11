import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db";
import { PROS } from "@/data/pros";
import { UploadFlow } from "@/components/upload-flow";
import { SiteHeader } from "@/components/site-header";

export const dynamic = "force-dynamic";

// Public route: signed-out visitors get an inline sign-up gate (so a reel
// dropped on the landing page survives the round trip in IndexedDB).
export default async function UploadPage() {
  // Concierge mode (docs/12): during the beta, film is reviewed by hand, so
  // players send their tape instead of uploading it to the AI pipeline.
  if (process.env.FILM_REVIEW === "concierge") return <ConciergeUpload />;

  const { userId } = await auth();
  let initialPosition: string | null = null;
  if (userId) {
    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
      include: { profile: true },
    });
    initialPosition = user?.profile?.positionGroup ?? null;
  }
  return (
    <UploadFlow
      signedIn={!!userId}
      initialPosition={initialPosition}
      proNames={PROS.map((p) => p.knownAs)}
    />
  );
}

function ConciergeUpload() {
  const contact = process.env.FILM_REVIEW_CONTACT?.trim() || "the person who invited you to the beta";
  return (
    <>
      <SiteHeader width="max-w-2xl" />
      <main className="mx-auto max-w-2xl px-6 pb-24 pt-10">
        <p className="label">Film · beta</p>
        <h1 className="display mt-3 text-4xl">Your film gets a real scout during the beta.</h1>
        <p className="mt-4 text-ink-2">
          While we&apos;re in beta, every highlight tape is broken down by hand: every take-on,
          pass, shot and tackle, where it happened, and whether it worked. You get the same film
          report, ratings and heat map, free.
        </p>

        <section className="card mt-8 p-5">
          <h2 className="label">How to send it</h2>
          <ol className="mt-4 space-y-3">
            <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2">
              <span className="font-mono text-cobalt">1</span>
              <span>
                <b>Sign up and take your self-scout</b> so your report has an account to land in.{" "}
                <Link href="/quiz" className="text-cobalt underline">
                  Take it here
                </Link>
                .
              </span>
            </li>
            <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2">
              <span className="font-mono text-cobalt">2</span>
              <span>
                <b>Send your tape to {contact}</b>, with the email you signed up with, your jersey
                color and number, and your position. Up to 3 minutes; anything longer, we watch
                the first 3.
              </span>
            </li>
            <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2">
              <span className="font-mono text-cobalt">3</span>
              <span>
                <b>Your film report appears on your dashboard</b>, usually within a couple of days.
              </span>
            </li>
          </ol>
        </section>

        <p className="mt-6 text-sm text-soft">
          Your tape is only used for your report and, with your permission, to check how accurate
          our analysis is. Ask any time and we&apos;ll delete it.
        </p>
      </main>
    </>
  );
}
