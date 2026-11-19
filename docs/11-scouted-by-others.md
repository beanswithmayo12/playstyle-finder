# 11 — Scouted by Others: Coach and Teammate Ratings

The quiz is a **self-scout**: it's how a player sees themselves. Players
often think they play one way when they actually play another. So a player
can now send a link to their coach and teammates, who rate them on the same
12 bars. The dashboard shows where the two pictures differ.

It's free to run: no AI, no paid services.

## How it works

```
Player finishes self-scout → copies link → coach + teammates rate (2 min, no account)
        → at 2+ ratings the "What others see" tab unlocks
        → scouted match, hidden strengths, blind spots, comments, a practice habit
        → (optional) coach quote and scouted ratings on the recruiting profile
```

### What a rater does (`/rate/<token>`)

1. **Who are you?** "I'm the coach" or "I'm a teammate".
2. **12 bars, 2K-style.** Every bar starts at 50, goes from 25 to 95, and
   shows a plain description ("Takes defenders on and beats them 1v1") plus
   the anchor its value falls in.
3. **Two sentences.** The app picks the rater's highest and lowest bar and
   asks "Why is X their biggest strength?" and "Why is Y the one to work
   on?" One sentence each, up to 140 characters, both required.
4. **Thanks**, plus an invite to take their own free self-scout. Every rater
   is a potential new player.

The rater never sees the player's own ratings, so they can't anchor on them.

## The rules, and why

| Rule | Value | Why |
|---|---|---|
| Points budget | **660** for 12 bars (average 55) | Without a budget, a nice teammate rates everything 90. With one, raising a bar means lowering another, so they have to pick real strengths and weaknesses. |
| Range per bar | 25–95 | Same idea as the builder: no 0s, no perfect 99s. |
| Anchors | 40 team average · 60 team best · 80+ stands out at any level | Different raters' numbers mean the same thing. |
| Two sentences | highest and lowest bar | The numbers say *what*; the sentence says *why*, which is the part a player can learn from. |
| Minimum ratings | **2** before anything shows | A single rating would be on display, so it wouldn't be anonymous. |
| Coach weight | **×2** | Coaches see the most games and compare against more players. |
| Anonymous | player sees the blend, never one person's bars | Teammates rate honestly when they can't be singled out. |
| Who can rate | coaches and teammates; **no parents** for now | Parents are the least objective rater. Revisit later. |
| Teammate comments | **only the player** sees them, no names | Keeps it safe to be honest. |
| Coach comments | shown on the recruiting profile **only if the player ticks the box**, and only the comment on the strongest rating | A college coach reading a quote from a club coach is worth a lot; a weakness note isn't for that page. |
| Re-rate | every **4 weeks**, a reminder the player can turn off | Shows whether the gap is closing. |
| Gap threshold | **5** points | Smaller differences are noise, not a hidden strength or a blind spot. |
| Same scale | self-scout shifted to the scouts' average before comparing | Scouts spend a budget (about 55 a bar), but a self-scout has none and often averages 70+. Compared raw, almost every bar would look like a blind spot. Shifted, the comparison is about what each side thinks your *strengths* are. |

All of these live as constants at the top of `src/lib/scouting.ts`
(the same-scale shift is `onSameScale`).

## What the player sees

**"What others see" tab** (`/dashboard#others`):

- The invite card: link, copy button, how many have rated, the four rules.
- Under 2 ratings: "Once 2 people rate you, this tab shows…", plus your
  self-scout bars on their own.
- At 2 or more ratings:
  - **Scouted match** first, with the self-scout match underneath.
  - **You vs. your scouts**: a one-line summary ("You rate yourself highest in
    Finishing and Dribbling. Your scouts rate you highest in Creation and
    Passing.") and a chart with both dots on every bar.
  - **Hidden strengths** (they rate you 5+ higher) and **blind spots** (you
    rate yourself 5+ higher), each with a tip (`src/data/scouting.ts`).
  - **Comments**: teammates' (private) and the coach's (with the
    recruiting-profile checkbox). Every comment has a **Report this** button.
  - **This week at practice**: the team-practice habit for your biggest blind
    spot, and the re-rate reminder setting.
- When the 4 weeks are up, a banner above the tabs: copy the link again,
  "Later" (4 more weeks), or turn reminders off.

**The scoreboard and the whole report**, once there are 2+ ratings:

- The dashboard opens on the **scouted** report: the big scoreboard shows
  you vs. your scouted match, with a "✓ Rated by a coach and 2 teammates"
  badge and your self-scout match named underneath (click it to switch).
- A **Scouted / Self-scout** switch next to the date flips the whole report.
  The choice is remembered on that device.
- Everything about "your pro" follows the switch: head to head, the written
  scout report ("According to a coach and 2 teammates, …"), the heat map,
  the training gaps and habits, and "Share my match". "What others see"
  stays the same in both views.
- A scouted share link (`/m/<id>?v=scouted`) says "Their coach and teammates
  rate this player a 87% match with …". It's worked out live, so it stays
  current as ratings change, and falls back to the self-scout match if there
  are fewer than 2 ratings again.
- The 8-week programs page recommends the scouted pro's program first.

**The OVR uses your scouts' shape at your own level.** Scouts spend a
budget, so their raw numbers average about 55 a bar against a self-scout's
70 or so. Turned straight into an OVR, every player would drop 15+ points
for no reason. So the report keeps which bars your scouts rated high and low,
and takes the overall level from your self-scout (`scoutedAtPlayerLevel`).
It's the same fix as the "What others see" chart, the other way round, and
the match % doesn't depend on it because matching compares shape.

**Recruiting profile** (`/p/<slug>`), once there are 2+ ratings:

- A "✓ Rated by coach + 2 teammates" badge.
- "Scouted as <pro>" leads, with "Self-scout: <pro>" underneath.
- Attribute bars show the scouted ratings (at the player's level, as
  above), with a tick for the self-scout (or film) number.
- The coach's quote, if the player opted in.

## Where the code is

| File | What it does |
|---|---|
| `prisma/schema.prisma` | `ScoutLink` (one per player: token, settings, reminder date) and `ScoutRating` (one per rater per player) |
| `src/lib/scouting.ts` | The rules: budget, validation, picking the two bars, blend, gaps, comment filter. Pure functions, used by both the server and the rater page |
| `src/lib/scouting.test.ts` | 21 tests covering every rule above |
| `src/data/scouting.ts` | Bar descriptions and the hidden-strength / blind-spot tips |
| `src/lib/scout-data.ts` | Database side: create the link, load ratings, `loadScoutedMatch` (the one place the scouted match is worked out, used by every page), build the tab |
| `src/lib/report-view.ts` | One version of the dashboard report; the dashboard builds a self-scout and a scouted one |
| `src/lib/share.ts` | What a share link shows, self-scout or scouted |
| `src/app/rate/[token]/page.tsx` + `src/components/rate-flow.tsx` | The rater page |
| `src/app/api/rate/[token]/route.ts` | Saves a rating (public) |
| `src/app/api/scout/route.ts` | Player settings: coach comments on/off, reminders, report a rating |
| `src/components/scouted-panel.tsx` | The dashboard tab and the re-rate banner |

After pulling this change, run `npm run db:sync` to add the two new tables.

## Try it with fake ratings

To see the tab without asking real people, add fake ratings to your own
account (dev only; they're built from your self-scout and follow the same
budget rules):

```
npm run scout:demo            # 1 coach + 2 teammates
npm run scout:demo -- --due   # same, and show the re-rate banner now
npm run scout:demo -- --clear # remove the fake ratings
```

Fake ratings are marked in the database, so `--clear` never removes real
ones. If there are several players, add `-- --email you@example.com`.

## Safety, honestly

Raters have no account, which keeps it to 2 minutes but has limits:

- **The role is self-declared.** Anyone with the link can say they're the
  coach. The link is private and the player chooses who gets it.
- **One rating per browser.** A cookie stops casual double-voting, and
  rating again replaces your old rating. Someone determined could clear
  cookies or use another device.
- **The player can't rate themselves** from their own signed-in account.
- **Comment filter:** a free word list blocks swearing and insults
  (including common spellings like "sh1t"), plus links, emails and phone
  numbers, since many players are minors. It's basic: it won't catch
  everything.
- **Report this** hides that whole rating (bars and comments) for good. A
  reported rater can't bring it back by rating again.
- Teammate comments are only ever shown to the player.

**Later, once there's money:** an AI check on every comment before the player
sees it (a fraction of a cent per comment), and re-rate reminders by email
(Resend) instead of only a dashboard banner.

## Follow-ups

- "Best-fit positions" on the profile still come from the self-scout.
- Parents as raters (decided: not at first).
- Only 3 pros have an 8-week program so far, so the programs page can only
  feature one when your match (scouted or self-scout) is one of them.
