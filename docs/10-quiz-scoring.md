# 10 — How the Quiz Is Scored

The quiz is scored by a **scoring table**, not AI. Every answer moves
specific ratings by a set amount. It's free to run, the same answers always
give the same result, and anyone (you, a coach) can read and change the
numbers. The scout's notes and the match report are then written from those
ratings and the matched pro's profile.

Code: `src/lib/quiz-scoring.ts` (scoring), `src/data/quiz-scoring.ts` (the
table), `src/lib/match-report.ts` (the report).

## How a player's ratings are built

1. **Everyone starts at 45** on all 12 ratings.
2. **Position head start.** The ratings that define your position start
   higher: +20 for the most important ones, +10 for the next tier.

   | Position | Starts at 65 | Starts at 55 |
   |---|---|---|
   | Goalkeeper | Defending, Scanning | Passing, Tempo |
   | Center back | Defending, Duels | Passing, Verticality, Scanning |
   | Fullback | Engine | Explosiveness, Pressing, Creation, Defending |
   | Defensive mid | Defending, Tempo, Scanning | Passing, Duels |
   | Central mid | — | Tempo, Passing, Engine, Verticality, Scanning, Pressing |
   | Attacking mid | Creation, Passing | Dribbling, Scanning, Verticality |
   | Winger | Dribbling, Explosiveness | Verticality, Finishing, Creation |
   | Striker | Finishing | Creation, Explosiveness, Duels, Verticality |

3. **Each answer adds or subtracts points** (full table below). For example,
   "Take them on, pressure is an invitation to dribble" adds 22 to Dribbling
   and 6 to Explosiveness.
4. **Ratings are capped between 20 and 95.**
5. **The two written answers aren't scored.** Free text needs AI to read
   reliably, so it's saved with the player's answers but doesn't change the
   numbers.

Each rating also gets a **confidence** (0–1): the more answers that touched
it, the higher it is, capped at 0.75. Film analysis can score higher
confidence than the quiz, because it's based on what a player actually did.

## The report

- **Scout's notes:** the player's three standout ratings, read as habits
  ("a winger who takes defenders on 1v1..."), plus the weakest rating that
  matters for their position.
- **Match report**, in the same four sections the AI version uses:
  - **The verdict:** the matched pro and the ratings you both rate highest in.
  - **The tactical why:** the pro's style, then the habits your ratings show.
  - **The gap:** your three biggest gaps to the pro (gaps under 3 points are left out).
  - **Study like a pro:** how to use the study clips.

The dashboard labels quiz reports **self-reported**, because the answers
describe how players see themselves. Film is what checks it.

## Changing the scoring

Edit the numbers in `src/data/quiz-scoring.ts`. Each answer is listed in the
same order as in the quiz, with the answer text as a comment above it. Then
run `npm test`. The tests fail if a question or answer is added to the quiz
without a scoring entry, if a rating name is misspelled, or if typical
players stop scoring like themselves (a dribbler must read as a dribbler, a
holding midfielder as a holding midfielder).

If you change the numbers, bump `QUIZ_SCORING_VERSION` too. Each report
records which version scored it.

## Using AI instead

Set `QUIZ_AI="1"` in `.env` (with a real `ANTHROPIC_API_KEY`) and Claude
scores the answers and writes the report instead, using the prompts in
`docs/04-ai-prompts.md`. It costs a few cents per quiz. The scoring table is
the default so the quiz stays free.

## Full answer table

**You receive the ball and an opponent is closing you down fast. What's your first instinct?**

| Answer | Effect |
|---|---|
| Shield it, stay calm, and recycle possession safely | Tempo +15, Duels +6, Verticality −6 |
| Take them on — pressure is an invitation to dribble | Dribbling +22, Explosiveness +6 |
| Play forward immediately, even if it's risky | Verticality +20, Passing +5, Tempo −5 |
| One-touch it to a teammate and move into space | Scanning +10, Creation +8, Passing +6 |

*Goalkeepers:* The ball is played back to you and a striker is charging in. What's your first instinct?

| Answer | Effect |
|---|---|
| Take a touch, look up, and pick a calm short pass | Tempo +15, Scanning +6 |
| Beat the presser with a touch around them | Dribbling +12, Explosiveness +4 |
| Hit it long early toward our forwards | Passing +15, Verticality +12 |
| One-touch clear to safety, no risks | Defending +6, Tempo −6 |

**When your team has the ball and you don't, where are you?**

| Answer | Effect |
|---|---|
| Sprinting into space behind the last defender | Verticality +12, Explosiveness +12, Finishing +8 |
| Drifting into pockets between the opponent's lines | Creation +20, Scanning +10 |
| Staying wide to stretch the pitch | Dribbling +8, Explosiveness +6, Creation +4 |
| Holding my position so we're safe if we lose it | Defending +16, Tempo +5, Finishing −6 |

*Goalkeepers:* When your team has the ball in the opponent's half, where are you?

| Answer | Effect |
|---|---|
| High outside my box, acting as a spare defender | Defending +10, Passing +6, Pressing +6 |
| On the edge of my box, ready to sweep | Defending +12, Explosiveness +6 |
| Talking constantly, organizing the back line | Scanning +12, Defending +8 |
| On my line, focused on my goal | Defending +4 |

**A shooting chance opens up at the edge of the box. What happens?**

| Answer | Effect |
|---|---|
| I shoot. Every time. No hesitation | Finishing +22 |
| I shoot if it's clearly the best option | Finishing +10, Scanning +5 |
| I usually look for a better-placed teammate | Creation +12, Passing +6, Finishing −4 |
| I'm rarely in that position — it's not my game | Finishing −12, Defending +4 |

*Goalkeepers:* How do you feel about joining attacks for late corners or free kicks?

| Answer | Effect |
|---|---|
| Love it — I'm up there if we need a goal | Finishing +8, Duels +6 |
| Only in desperate moments | no change |
| I stay back — that's not my job | Defending +4 |
| My coach would never allow it | no change |

**What's your favorite pass to play?**

| Answer | Effect |
|---|---|
| Quick one-twos and short combinations | Creation +10, Tempo +8 |
| The threaded through-ball that splits the defense | Passing +14, Creation +14 |
| The big switch of play to the far side | Passing +22, Tempo +6 |
| The simple, safe pass — keep it moving | Tempo +8, Defending +4, Verticality −6 |

**How do you affect the rhythm of a game?**

| Answer | Effect |
|---|---|
| I deliberately slow it down and take control | Tempo +22, Scanning +6 |
| I inject speed — I want the game frantic | Verticality +14, Explosiveness +8, Tempo −6 |
| I read what the team needs and adapt | Tempo +10, Scanning +8 |
| Honestly, I don't think about tempo | Tempo −10 |

**Your team just lost the ball. What do you do in the next three seconds?**

| Answer | Effect |
|---|---|
| Sprint at the ball-carrier to win it back immediately | Pressing +22, Engine +6 |
| Press if they're close, otherwise recover | Pressing +10, Defending +4 |
| Drop into defensive shape first | Defending +14, Pressing −4 |
| Stay high — I'm the out-ball for the counter | Finishing +6, Explosiveness +4, Pressing −10 |

**50/50 balls, shoulder battles, aerial duels — how do you feel about them?**

| Answer | Effect |
|---|---|
| I live for them. Physical battles are my game | Duels +22 |
| I take them on when needed and win my share | Duels +10 |
| I'd rather win with brains and skill than body | Scanning +10, Duels −8 |
| I actively avoid them — not my strength | Duels −16 |

**What's your athletic superpower?**

| Answer | Effect |
|---|---|
| Explosive first step — I create separation instantly | Explosiveness +22 |
| Engine — I run hard for 90 minutes without dropping off | Engine +22 |
| Strength — I'm hard to knock off the ball | Duels +14, Engine +4 |
| Agility and balance — quick feet, sharp turns | Dribbling +12, Explosiveness +8 |

**Before a pass arrives, how often do you check over your shoulder?**

| Answer | Effect |
|---|---|
| Constantly — I always know what's around me | Scanning +22 |
| Usually, especially in tight areas | Scanning +12 |
| Sometimes, when I remember | no change |
| Rarely — I figure it out after my first touch | Scanning −12 |
