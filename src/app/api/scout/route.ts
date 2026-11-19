/**
 * POST /api/scout — the player's own scouting settings. Signed-in only.
 * Body is one of:
 *   { action: "showCoachComments", value: boolean }  coach quotes on the recruiting profile
 *   { action: "reminders", value: boolean }          the 4-week re-rate reminder on/off
 *   { action: "snooze" }                             remind again in 4 weeks
 *   { action: "report", ratingId: string }           hide a rating and its comments
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db";
import { RERATE_DAYS } from "@/lib/scouting";

const inFourWeeks = () => new Date(Date.now() + RERATE_DAYS * 24 * 60 * 60 * 1000);

export async function POST(req: NextRequest) {
  const { userId: clerkId } = await auth();
  if (!clerkId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const link = await prisma.scoutLink.findFirst({ where: { user: { clerkId } } });
  if (!link) return NextResponse.json({ error: "no scouting link yet" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    value?: unknown;
    ratingId?: unknown;
  };

  switch (body.action) {
    case "showCoachComments":
      if (typeof body.value !== "boolean") break;
      await prisma.scoutLink.update({ where: { id: link.id }, data: { showCoachComments: body.value } });
      return NextResponse.json({ ok: true });

    case "reminders":
      if (typeof body.value !== "boolean") break;
      await prisma.scoutLink.update({
        where: { id: link.id },
        data: body.value ? { remindRerate: true, rerateAt: inFourWeeks() } : { remindRerate: false, rerateAt: null },
      });
      return NextResponse.json({ ok: true });

    case "snooze":
      await prisma.scoutLink.update({ where: { id: link.id }, data: { rerateAt: inFourWeeks() } });
      return NextResponse.json({ ok: true });

    case "report": {
      if (typeof body.ratingId !== "string") break;
      // Scoped to this player's link, so nobody can hide someone else's ratings.
      const { count } = await prisma.scoutRating.updateMany({
        where: { id: body.ratingId, linkId: link.id },
        data: { hidden: true },
      });
      if (!count) return NextResponse.json({ error: "rating not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }
  }
  return NextResponse.json({ error: "bad request" }, { status: 400 });
}
