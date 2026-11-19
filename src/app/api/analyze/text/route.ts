/**
 * POST /api/analyze/text — questionnaire analysis, synchronous.
 *
 * Body: QuizAnswers (src/data/quiz.ts) — profile fields + tactical answers.
 * Flow: upsert user/profile → score the answers (free scoring table, or
 * Claude when QUIZ_AI=1) → match against pro roster → write the scouting
 * report → persist Assessment + MatchResult.
 * The user row is upserted from the Clerk session here so the funnel never
 * depends on webhook delivery timing.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ensureUser } from "@/lib/users";
import { isCompleteVector, type PositionGroup } from "@/lib/metrics";
import { PROMPT_VERSION } from "@/lib/prompts";
import { AI_MODEL } from "@/lib/ai/client";
import { analyzeQuestionnaire, quizUsesAi } from "@/lib/ai/questionnaire";
import { QUIZ_SCORING_VERSION } from "@/data/quiz-scoring";
import { completeAssessment } from "@/lib/analysis";
import type { QuizAnswers } from "@/data/quiz";
import type { Foot, PlayingLevel } from "@/generated/prisma/enums";

const POSITIONS = ["GK", "CB", "FB", "DM", "CM", "AM", "W", "ST"];
const FEET = ["LEFT", "RIGHT", "BOTH"];
const LEVELS = ["YOUTH", "HIGH_SCHOOL", "ACADEMY", "COLLEGE", "SEMI_PRO", "ADULT_AMATEUR"];

export async function POST(req: NextRequest) {
  try {
    return await handleAnalyze(req);
  } catch (e) {
    // Surface the underlying cause (bad API key, unreachable DB, empty
    // roster...) to the client instead of an opaque 500 page.
    console.error("analyze/text failed:", e);
    const message = e instanceof Error ? e.message : "unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function handleAnalyze(req: NextRequest) {
  const session = await ensureUser();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { user, displayName } = session;

  const body = (await req.json()) as QuizAnswers;
  if (
    !POSITIONS.includes(body.positionGroup) ||
    !FEET.includes(body.preferredFoot) ||
    !LEVELS.includes(body.playingLevel) ||
    !Array.isArray(body.tactical) ||
    body.tactical.length === 0
  ) {
    return NextResponse.json({ error: "invalid quiz payload" }, { status: 400 });
  }

  await prisma.athleteProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      displayName,
      positionGroup: body.positionGroup as PositionGroup,
      preferredFoot: body.preferredFoot as Foot,
      playingLevel: body.playingLevel as PlayingLevel,
    },
    update: {
      positionGroup: body.positionGroup as PositionGroup,
      preferredFoot: body.preferredFoot as Foot,
      playingLevel: body.playingLevel as PlayingLevel,
    },
  });

  // 1. Score the questionnaire into the canonical metric vector.
  const useAi = quizUsesAi();
  const scored = await analyzeQuestionnaire(body);
  if (!isCompleteVector(scored.metrics)) {
    return NextResponse.json({ error: "analysis failed, please retry" }, { status: 502 });
  }

  // 2. Persist the assessment shell, then run the shared match pipeline.
  const assessment = await prisma.assessment.create({
    data: {
      userId: user.id,
      inputType: "QUESTIONNAIRE",
      status: "PROCESSING",
      rawAnswers: body as never,
      modelInfo: useAi
        ? { model: AI_MODEL, promptVersion: PROMPT_VERSION }
        : { scoring: QUIZ_SCORING_VERSION },
    },
  });

  const outcome = await completeAssessment({
    assessmentId: assessment.id,
    position: body.positionGroup as PositionGroup,
    metrics: scored.metrics,
    confidence: scored.confidence,
    scoutNotes: scored.scoutNotes,
    aiReport: useAi,
  });

  return NextResponse.json({
    assessmentId: assessment.id,
    match: {
      pro: { slug: outcome.proSlug, knownAs: outcome.proKnownAs, archetype: outcome.archetype },
      matchPercent: outcome.matchPercent,
      explanation: outcome.explanation,
    },
  });
}
