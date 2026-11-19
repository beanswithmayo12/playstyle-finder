/**
 * POST /api/rate/:token — a coach or teammate submits a rating. Public: raters
 * don't need an account. Body: { role, metrics, strengthNote, weaknessNote }.
 *
 * One rating per browser per player, tracked with a random cookie; rating
 * again replaces the earlier one (that's how the 4-week re-rate works).
 */

import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db";
import { SCOUT_BARS } from "@/data/scouting";
import { RERATE_DAYS, validateScoutRating } from "@/lib/scouting";

const RATER_COOKIE = "ps_rater";
const ORDER = SCOUT_BARS.map((b) => b.key);

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await prisma.scoutLink.findUnique({
    where: { token },
    include: { user: { select: { clerkId: true } } },
  });
  if (!link) return NextResponse.json({ error: "This scouting link doesn't exist." }, { status: 404 });

  const { userId: clerkId } = await auth();
  if (clerkId && clerkId === link.user.clerkId) {
    return NextResponse.json(
      { error: "This is your own link. Send it to your coach and teammates." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const valid = validateScoutRating(body, ORDER);
  if (!valid.ok) return NextResponse.json({ error: valid.reason }, { status: 400 });

  const existingKey = req.cookies.get(RATER_COOKIE)?.value;
  const raterKey = existingKey && /^[\w-]{20,64}$/.test(existingKey) ? existingKey : randomUUID();

  const data = valid.value;
  const saved = await prisma.scoutRating.upsert({
    where: { linkId_raterKey: { linkId: link.id, raterKey } },
    create: { linkId: link.id, raterKey, ...data },
    // A fresh rating replaces the old one. A reported rating stays hidden.
    update: data,
    select: { createdAt: true, updatedAt: true },
  });

  // Start the 4-week re-rate clock the first time anyone rates.
  if (link.remindRerate && !link.rerateAt) {
    await prisma.scoutLink.update({
      where: { id: link.id },
      data: { rerateAt: new Date(Date.now() + RERATE_DAYS * 24 * 60 * 60 * 1000) },
    });
  }

  const res = NextResponse.json({
    ok: true,
    replaced: saved.updatedAt.getTime() - saved.createdAt.getTime() > 1000,
  });
  res.cookies.set(RATER_COOKIE, raterKey, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  return res;
}
