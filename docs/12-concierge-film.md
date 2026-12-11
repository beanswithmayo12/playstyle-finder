# 12 — Concierge Film: Hand-Reviewed Tapes for the Beta

Real film analysis needs the Anthropic API, which costs about $0.20–0.40
per tape. Until that's worth paying for, film is analyzed **by hand in a
Claude session** for the first 10–20 players. It costs nothing beyond your
Claude plan and your time. Each player gets the same film report the
automatic version would give: key moments, stat line, film-based ratings,
pro match, and a heat map from where they actually played.

Bonus: every tape reviewed this way is a checked answer key. When the API
is switched on, run it on the same tapes and compare. That's the accuracy
test set from the roadmap ([docs/09](09-going-live-roadmap.md), Phase 2).

## How it fits together

```
Player signs up + takes self-scout → sends tape, email, jersey, position
   → you put the tape in Google Drive
   → Claude session: cut into frames → log every action → analysis.json
   → you: npm run film:import -- analysis.json → it's on their dashboard
```

The automatic pipeline has two jobs: watch the frames and log each action,
then turn the log into ratings. In concierge mode, a Claude session does the
first job by hand, and `src/lib/film-scoring.ts` does the second with fixed
rules (free, and every player is scored the same way).

## One-time setup

1. On the live site, set these environment variables (Vercel → Settings →
   Environment Variables), then redeploy:
   - `FILM_REVIEW=concierge`: the upload page tells players how to send
     their tape instead of uploading it to the AI pipeline.
   - `FILM_REVIEW_CONTACT`: where they send it, e.g.
     `@playstylefinder on Instagram` or a contact email.
2. On your laptop, your `.env` needs the **live site's** `DATABASE_URL` when
   you import, because the import writes to whichever database it points at.
   Always run `--dry-run` first.
3. Optional: if R2 storage is set up, add `reel.videoFile` to the analysis
   and the import uploads the tape, so each key moment jumps to its clip.
   Without it, the moments are listed without playback.

## For each player

1. **They** sign up, take the self-scout, and send you: the tape (up to 3
   minutes), the email they signed up with, jersey color and number,
   position, and permission to keep the tape for accuracy testing.
2. **You** upload the tape to your Google Drive and start a Claude Code
   session on this repo with a message like:

   > Concierge film review. Tape: "jordan-highlights.mp4" in my Google
   > Drive. Player email: jordan@example.com. White jersey, number 7.
   > Position: winger. Follow docs/12.

3. **The Claude session** (rules below): downloads the tape into
   `.film-review/`, runs `npm run film:frames -- <tape>`, logs every action,
   writes `analysis.json`, checks it with the validator, sends you the file,
   and deletes the tape and frames from the session.
4. **You** run, on your laptop:

   ```
   npm run film:import -- analysis.json --dry-run   # check the ratings
   npm run film:import -- analysis.json             # save it
   ```

   The player sees their film report next time they open the dashboard.
5. Keep `analysis.json` somewhere private (not in git): it's the answer key
   for the accuracy test. Delete the tape if they ask.

## Rules for the Claude session

Follow these exactly, so every player is logged the same way. They match the
automatic analyst's prompt (`VIDEO_FRAME_ANALYST_SYSTEM` in
`src/lib/prompts.ts`), plus pitch locations.

**Getting the frames**
- Download the tape from Google Drive into `.film-review/<name>/` (git
  ignored). Never commit a tape, frames or analysis: they show minors.
- `npm run film:frames -- .film-review/<name>/<tape>`: one frame every 2 s
  (`t0012.jpg` = 12 s in), first 200 s, plus `sheet_*.jpg` overviews of 6
  frames each (left to right, top to bottom).
- Look at the sheets first to follow the play, then open individual frames
  wherever something happens.

**What to log:** only actions by the target player (jersey color and
number). If you can't tell it's them, log nothing for that stretch.

| type | When |
|---|---|
| `take_on` | Tries to dribble past a defender |
| `progressive_action` | Pass or carry that moves the ball well toward goal |
| `retention_action` | Shields, recycles or keeps it safely under pressure |
| `shot` | Any shot |
| `creative_pass` | Pass that breaks a line or finds someone between units |
| `defensive_action` | Tackle, interception, block, or a clear pressing sprint |
| `aerial_or_physical_duel` | Contested header or shoulder-to-shoulder battle |
| `off_ball_run` | Sprint into space ahead of the ball |
| `scan` | Visible head turn away from the ball before receiving |
| `burst` | Sudden acceleration that creates clear separation |

**For each action**
- `tStart` / `tEnd`: seconds into the tape, from the frame names.
- `outcome`: `success` if it achieved its aim, `fail` if not, `unclear`
  when the frames don't show the result. Scans, runs and bursts are usually
  `unclear`.
- `description`: one plain sentence, up to 160 characters, about what the
  player did. No other players' names (many are minors).
- `confidence`: 0–1; how sure you are it happened as described (default 0.8).
- `x`, `y`: where it happened, 0–100, **in the player's attacking
  direction** (teams switch ends at halftime; always use the direction the
  player is attacking): `x` = own goal line (0) to the opponent's goal line
  (100); `y` = left touchline (0) to right touchline (100), facing the
  attack. Rough is fine: 5 points is about 5 meters. Leave both out if you
  can't tell where on the pitch it was.
- Highlight reels show mostly successes. Don't invent failures; just log
  what you see.
- Don't log the same action twice when a tape shows a replay.

**The file** (format and checks: `src/lib/film-import.ts`)

```json
{
  "player": { "email": "jordan@example.com", "position": "W" },
  "reel": { "durationSec": 150, "jerseyColor": "white", "jerseyNumber": "7",
            "footage": "Club game, sideline camera, clear view" },
  "events": [
    { "type": "take_on", "tStart": 12, "tEnd": 14, "outcome": "success",
      "description": "Beats the left back on the outside", "x": 78, "y": 10 }
  ]
}
```

Positions: `GK CB FB DM CM AM W ST`. `durationSec` is the part analyzed (up
to 200). `footage` is one line on the level of play, camera and how much
the footage limits the analysis.

## How the ratings are worked out

`src/lib/film-scoring.ts`, with tests in `film-scoring.test.ts`:

- Every rating starts from the same position baseline as the quiz.
- **Volume:** the actions that are evidence for a rating (take-ons for
  dribbling, shots for finishing...; the full table is `FILM_EVIDENCE`) add
  up to 22 points, with diminishing returns. Counted per 2 minutes of tape,
  so a longer reel doesn't win by length.
- **Quality:** once there are enough judged attempts, the success rate adds
  or removes up to 10 points.
- **Confidence** grows with evidence. A reel can't show stamina, and barely
  shows scanning, so those stay low and the self-scout's answer wins when
  the two are merged (same merge as the automatic pipeline).
- The written report comes from the same free writer as the quiz.

Highlight reels show players at their best, so film ratings run high. That's
expected, and the merge with the self-scout and the scouts' ratings
balances it.

## Limits

- It takes time: plan for one session per tape.
- It's one reviewer's eye. The Phase 2 test set will show how the automatic
  version compares.
- The import writes to whichever database `.env` points at. Dry-run first.
- Without R2, key moments are listed but don't play the clip.
- When it's time to automate, turn the API on (docs/09, Phase 1) and remove
  `FILM_REVIEW`. The free scorer can also replace the AI's aggregation step
  then, which saves part of the cost of each tape.
