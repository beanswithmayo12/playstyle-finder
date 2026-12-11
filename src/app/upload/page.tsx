import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db";
import { PROS } from "@/data/pros";
import { UploadFlow } from "@/components/upload-flow";
import { filmReviewMode } from "@/lib/film-review";

export const dynamic = "force-dynamic";

// Public route: signed-out visitors get an inline sign-up gate (so a reel
// dropped on the landing page survives the round trip in IndexedDB).
export default async function UploadPage() {
  const { userId } = await auth();
  let initialPosition: string | null = null;
  let hasReport = false;
  if (userId) {
    const user = await prisma.user.findUnique({
      where: { clerkId: userId },
      include: { profile: true, assessments: { where: { status: "COMPLETE" }, select: { id: true }, take: 1 } },
    });
    initialPosition = user?.profile?.positionGroup ?? null;
    hasReport = (user?.assessments.length ?? 0) > 0;
  }
  return (
    <UploadFlow
      signedIn={!!userId}
      initialPosition={initialPosition}
      proNames={PROS.map((p) => p.knownAs)}
      // Concierge mode (docs/12): uploads wait for a hand review.
      concierge={filmReviewMode() === "concierge"}
      hasReport={hasReport}
    />
  );
}
