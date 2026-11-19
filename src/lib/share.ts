/**
 * What a shared match link shows: /m/<matchId> is the self-scout match, and
 * /m/<matchId>?v=scouted is the scouted match (coach + teammate ratings,
 * docs/11), worked out live so it stays current as new ratings come in.
 * Never the player's name or ratings, only the pro and the percentage.
 */

import { prisma } from "@/lib/db";
import { displayMatchPercent } from "@/lib/matching";
import type { MetricVector, PositionGroup } from "@/lib/metrics";
import { loadScoutedMatch } from "@/lib/scout-data";
import { describeRaters } from "@/lib/scouting";

export async function loadShareMatch(matchId: string, scouted: boolean) {
  const match = await prisma.matchResult.findUnique({
    where: { id: matchId },
    include: {
      proPlayer: true,
      assessment: {
        select: { userId: true, metrics: true, user: { select: { profile: { select: { positionGroup: true } } } } },
      },
    },
  });
  if (!match) return null;
  const selfScout = { proPlayer: match.proPlayer, pct: displayMatchPercent(match.similarity), ratedBy: null as string | null };
  if (!scouted) return selfScout;

  const self = match.assessment.metrics as MetricVector | null;
  if (!self) return selfScout;
  const result = await loadScoutedMatch({
    userId: match.assessment.userId,
    self,
    position: (match.assessment.user.profile?.positionGroup ?? match.proPlayer.positionGroup) as PositionGroup,
  });
  const best = result?.ranked[0];
  const pro = best ? await prisma.proPlayer.findUnique({ where: { id: best.pro.id } }) : null;
  // Fewer than 2 ratings now (e.g. one was reported): fall back to the self-scout.
  if (!result || !best || !pro) return selfScout;
  return { proPlayer: pro, pct: displayMatchPercent(best.similarity), ratedBy: describeRaters(result.counts) };
}
