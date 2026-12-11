# 08 — Build Journal

How Playstyle Finder got from an idea to what it is now: what I decided at
each step, why, and the commit that made it happen. I built it with Claude
Code as a pair programmer. The calls about what to build, what to cut and
how it should feel were mine, and this log is a record of them.

**July 28 – December 11, 2026 · 47 commits on `claude/soccer-playstyle-matching-saas-mplk26`**

## At a glance

| Date | Milestone | Commits |
|---|---|---|
| Jul 28 | The idea and the blueprint | [6473e7f] |
| Jul 28–29 | Phases 0–4: app, sign-in, payments, matching, quiz, programs, film analysis | [7265336] [610f30d] [e7b1a66] [ae0cfa9] [3845a41] [b488c1d] [7cb5e76] |
| Aug 16 | The 2K-style player builder | [4144284] |
| Sep 4 | Making it testable without paying for anything | [eb40095] [2c2ba47] [529deac] [3baa7cd] [9eb5155] [0489e4e] [1b655b0] [ccc3c22] |
| Sep 26 | Film first, quiz second | [3219b2b] |
| Sep 26 | More value from the same data: film breakdown, recruiting, team vs solo training | [88bf9d8] [42f313a] [7c43655] |
| Sep 26–27 | Should I train my own AI? And the business model | — |
| Oct 21 | The redesign: "Same game. Different stage." | [99df1fd] [2137162] |
| Oct 21 | "Where you play" heat map | [a9ab1bd] |
| Oct 21 | Motion and interaction, previewed before building | [fdb1b7c] |
| Oct 23 | Hover pop and dashboard tabs | [4923d59] [563ad2f] |
| Oct 23 | A roadmap for going live with real data | [d347122] |
| Oct 23 | Getting the real AI ready | [54675d0] |
| Nov 19 | A real quiz for $0 | [47f7dce] [2f49549] |
| Nov 19 | Scouted by others: coaches and teammates rate you | [8291df6] [5a47a84] |
| Nov 19 | Fake ratings to preview it, and a fairer comparison | [cd690ff] |
| Nov 19 | The scouted match takes the headline | [12211b0] |
| Dec 11 | Concierge film: real film reports for $0 | [601efa8] |
| Dec 11 | Players upload on the site; tapes wait for review | [7f2d3f0] |

---

## 1. The idea · Jul 28

Soccer players watch pros all the time, but nobody tells them *which* pro
actually plays like them, or what to train to get closer. I wanted an app
that analyzes how an athlete plays, matches them to a professional, shows
them how to study that player, and sells a training program built around
closing the gap.

The first thing I asked for was a full blueprint before any code: the stack,
the database, the matching math, the AI prompts, and how the business makes
money. I wanted to see the whole shape before committing to any one piece.
That became `docs/01`–`06`. ([6473e7f])

## 2. Building the core · Jul 28–29

I followed the roadmap one phase at a time and checked each one before saying
"yes" to the next:

- **Phase 0**: the Next.js app, database, and sign-in with Clerk. ([7265336], [610f30d])
- **Payments**: Stripe for one-time program purchases and memberships. ([e7b1a66])
- **Phase 1**: the pro roster (36 pros) and the matching engine, with tests. ([ae0cfa9])
- **Phase 2**: the quiz, the match reveal, the dashboard, and a shareable match card. ([3845a41])
- **Phase 3**: 8-week training programs and the page that sells them. ([b488c1d])
- **Phase 4**: highlight-reel analysis, so a player's film can score them, not just their answers. ([7cb5e76])

Most of my time here went into actually getting it running on my laptop:
seeing the site locally, sorting out git pulls, and fixing setup errors.

## 3. The 2K-style player builder · Aug 16

Once the quiz worked, I wanted it to feel like a game. Like NBA 2K, after the
quiz a player can spend attribute points to build their "99 overall" self,
compare that dream build to who they are today, and see which pros play like
the build. The budget forces real tradeoffs, so you can't max everything.
([4144284])

## 4. Making it testable without paying for anything · Sep 4

I hit a wall: the AI calls needed a paid API key, video storage wanted a
card, and the film analysis kept getting stuck. I wasn't ready to pay just
to see if the site worked the way I wanted, so the goal became "the whole
product runs for free on my laptop":

- **Demo AI mode**: with `MOCK_AI=1`, the full product runs with zero AI calls and clearly labeled sample output. ([529deac])
- **Local video storage**: reels save to my machine in development, so I don't need a cloud bucket yet. I can switch to real storage later without changing anything else. ([3baa7cd])
- **Fixes I found by actually testing**: a broken Retry button, hidden error messages, upload size limits, the video tool not being found, failed attempts using up the monthly limit, and a stuck "analyzing" screen. ([eb40095], [2c2ba47], [9eb5155], [0489e4e], [1b655b0], [ccc3c22])

## 5. Film first, quiz second · Sep 26

This was the biggest product decision. I started questioning the quiz: if
players describe themselves, it defeats the point of the app figuring out
what kind of player they are. But some players don't have highlights, or only
have short clips.

My answer: make **film the main path** and keep the quiz as a fallback. I
found a layout I liked and asked for something similar: a drag-and-drop area
(or file picker, or YouTube link) as the main thing on the homepage, with the
quiz as a button underneath. ([3219b2b])

## 6. More value from the same data · Sep 26

Once a player's film is analyzed, I asked what else they could use that data
for, and added:

- **Film breakdown**: stats from their reel (take-ons, shots, key passes) with timestamps that jump to each moment.
- **Recruiting profile**: a shareable page for college and club coaches, private until they publish it.
- **Solo vs team-practice training**: players train two ways, so I split it. One track is a program they do on their own. The other is habits and focuses to bring into the team practices they already go to, which builds good habits without adding extra training load.

([88bf9d8], [42f313a], [7c43655])

## 7. Should I train my own AI? · Sep 26

I thought about training a custom model that watches highlight videos and
compares players against a database. After talking it through, I decided
**not yet**: it needs a lot of labeled footage and money I don't have at
this stage. The current approach (a general AI model plus my matching
engine) gets the product in front of players first. Real user film collected
over time is what would make a custom model possible later.

## 8. The business model · Sep 27

I mapped out how this makes money and condensed it onto a single slide: the
scouting report is free (that's the hook and what gets shared), and the
money comes from the paid 8-week programs and a membership.

## 9. "Functional but ugly": the redesign · Oct 21

The app worked, but it didn't look good. Before changing anything, I asked
for several design directions plus questions to pin down what I was going for.

- I was shown three looks: a gamer "Ultimate Team" style, a green "Matchday" broadcast style, and a clean "Academy Report" style.
- **My call:** keep Matchday's *features* (the head-to-head comparison and the key moments panel) but with the Academy Report's clean *look*. **No green.**
- From a bolder variant, I kept the **dark key-moments panel**.
- **Dark mode**, switchable both ways, starting in **light mode**, and covering every page.
- **Tagline:** I didn't think "Get scouted like a pro" or "Who do you play like?" were strong enough. "Every player has a pro twin" was close but not catchy. I picked **"Same game. Different stage."**
- **Phones:** I decided not to design for phones yet and to focus on the desktop experience first.

([99df1fd])

While reviewing it, two things bothered me. The homepage headline wrapped one
word per line, and the ratings felt off: a pro like Doku showing 71 overall
doesn't make sense. Ratings now count the attributes that matter for each
position, so pros land in the 80s–90s and a maxed build can reach 99.
([2137162])

## 10. "Where you play" heat map · Oct 21

One of the design mockups had a pitch with a heat map, and I wanted it on the
real dashboard along with the player's common tendencies. The real version
would need the AI to tag where on the pitch each action happens. I decided to
**ship it as a clearly labeled demo for now**: it's estimated from position,
foot and ratings, and I'll build the film-based version later. ([a9ab1bd])

## 11. Motion and interaction · Oct 21

Next I wanted more energy in the interface. This time I asked to **see the
ideas before anything was built or committed**, so I got a clickable preview
page with 8 numbered options for the dashboard. I asked for the sign-in
screens too (6 more), then for everything on one page so I could compare.

My first instinct was to cut what I didn't like, but after seeing it all
together I **kept all 14**:

1. Ratings count up and the match % stamps in
2. Head-to-head bars race out, and hovering shows the gap
3. Heat map toggle: You / your pro / Both, with an overlap score
4. Hover a zone of the pitch to see time spent there
5. Hover a tendency and the move draws itself on the pitch
6. Film timeline with a tick for every tagged moment
7. Cards lift and buttons press down
8. The light/dark switch spreads out in a circle
9. A locked, blurred report next to the sign-up form
10. The pro's name shuffles through the roster, then lands on your match
11. Sign-up forms restyled to match the site
12. Progress steps: Quiz → Account → Your report
13. Pitch lines draw themselves behind the sign-up screen
14. A "Welcome back" sign-in popup

Every effect has its own on/off switch in `src/lib/flair.ts`, so I can drop
any of them later with a one-line change. ([fdb1b7c])

## 12. Hover pop · Oct 23

Anything I hover over should feel like it comes a little closer. **Subtle,
not a lot.** Buttons grow 3%, wide items and cards about 1.5%, and buttons
press in slightly when clicked. It's switch 15. ([4923d59])

## 13. Dashboard tabs · Oct 23

With everything added, the dashboard was too much to scroll through. I asked
for tabs. The scoreboard stays on top, and the sections live in a tab bar
that stays pinned while scrolling: Overview, Scout report, Where you play,
Training and Build & profile. The Training tab shows the player's biggest gap
right on it. ([563ad2f])

## 14. A roadmap for going live with real data · Oct 23

With the product looking and feeling the way I want, the next question was
how to make it actually *work*: real AI, real data, no fake info. I asked for
a roadmap to get there. It starts with an honest list of everything that's
demo or placeholder today (AI output, film events, the heat map, pro ratings,
payments, storage), then lays out phases: turn on the real AI, prove the film
analysis is accurate with a hand-labeled test set of real reels, replace the
hand-typed pro ratings with real stats, launch, and test with beta players.
It also lists the decisions that are mine to make, like which AI model to
use, the pro data source, and the age policy. ([d347122],
`docs/09-going-live-roadmap.md`)

## 15. Getting the real AI ready · Oct 23

I considered turning this into a phone app, but decided against it for now: I
want the app actually working first, with real AI instead of demo output. So
we started Phase 1 of the roadmap with the code side: the AI model is set in
one place so I can switch models with one line, every AI call prints what it
cost so I'll know the real price of a quiz and a reel, setup mistakes (no
key, wrong key, wrong model) show plain-English errors, and
`npm run ai:check` confirms my key works before I test the site. ([54675d0])

## 16. A real quiz for $0 · Nov 19

Preparing for Demo Day made me add up what running this for real costs. The
only part that really needs money is the AI watching film; the database,
hosting and sign-in all have free plans. I don't have money to spend right
now, so I decided to make the best of what I can control.

The biggest thing in my control was the quiz. It was still running on demo
scoring (keyword matching with a bit of randomness, and reports labeled
"Demo mode"). I had it rebuilt as a real **scoring table**: every quiz
answer moves specific ratings by a set amount on top of a head start for
the player's position. The same answers always give the same result, it
costs nothing to run, and a coach could read and tune the numbers. The
scout's notes and the match report are now written from the player's real
ratings and the pro's profile, with no "Demo mode" label. AI scoring is
still there as an option (`QUIZ_AI=1`) for when I can afford it, and film
stays demo until then.

I tested it with five very different players. The dribbling winger matched
Vinícius Jr., the holding midfielder Rodri, the poacher Haaland, and the
ball-playing center back Van Dijk. I asked for it all to be documented, so
`docs/10-quiz-scoring.md` explains how the scoring works, with the full
answer table. ([47f7dce], [2f49549])

## 17. Scouted by others · Nov 19

Right after the free quiz shipped, I asked whether a quiz with no AI was
really better than an AI quiz that could improve over time. Then I asked the
bigger question: is the quiz even a good feature? Athletes can think they
play a certain way when they really don't, and a scoring table, AI or not,
can only score what the player says about themselves. I wanted a better
answer to that than "upload your highlight tape."

The answer we landed on: let the people who actually watch you play scout
you. I asked to see it before anything was built. My first question about
the preview was what the *coach* sees when they rate a player. My idea was
to make it like the 2K player builder: they drag bars to set your strengths
and weaknesses, then write one sentence on why. I also asked whether that
meant I should bring the AI back. The answer was not yet. The bars do the
scoring, so the AI's only job would be reading the sentences (checking them
for anything nasty, and later summarizing them), and that can wait until
there's money. Then I added one more thing: a section on the dashboard
where you can see what others say about you, so you can learn from it.
They might notice things you don't.

The preview went through three versions, ending with 8 decisions to make. I
liked it and went with the recommended answer on all of them:

1. **A coach's rating counts double.** They see the most games.
2. **Ratings are anonymous.** The player only sees the average.
3. **At least 2 ratings** before anything shows, so no single rating is on display.
4. **The scouted match leads**, with the self-scout match underneath.
5. **No parents** as raters at first.
6. **A 660-point budget** (average 55 a bar), so nobody can rate you 90 at everything.
7. **Teammate comments only the player sees.** Coach comments go on the
   recruiting profile only if the player ticks a box. The AI comment check
   comes later; for now it's a free word filter and a report button.
8. **Re-rate every 4 weeks**, as a reminder the player can turn off.

What got built: a private link the player sends out. A coach or teammate
opens it, says who they are, rates 12 bars on the budget (each bar has a
plain description and marks for team average, team best and "any level"),
and writes one sentence each on the bars they rated highest and lowest. No
account needed, about 2 minutes, and the thank-you screen invites them to
find their own pro twin. The new **What others see** tab shows the scouted
match, a you-vs-your-scouts chart, hidden strengths and blind spots with a
tip for each, everyone's comments, and a practice habit for the biggest
blind spot. The recruiting profile gets a "Rated by coach + 2 teammates"
badge and the coach's quote if I approve it. The quiz is now called the
**self-scout**.

Two things work differently from the preview: the scouted match leads in the
new tab and on the profile but not yet on the main scoreboard, and the
re-rate reminder is a dashboard banner rather than an email, because email
needs a paid service. The rules, the reasons for each, and the safety
limits (raters have no account, so the role is self-declared and someone
determined could rate twice) are in `docs/11-scouted-by-others.md`.
([8291df6], [5a47a84])

## 18. Seeing it with fake ratings · Nov 19

Once the scouting feature was running on my laptop, I wanted to see what
the tab looks like when someone has actually rated me, without having to go
ask my coach and teammates first. So I asked for some fake info.

That's now one command: `npm run scout:demo` adds a fake coach and two fake
teammates to my own account, with ratings built from my self-scout and
believable one-sentence comments. `--due` also shows the 4-week re-rate
banner, and `--clear` removes them again. Fake ratings are marked, so
clearing them can never delete a real one.

Making the fake ratings exposed a real problem. Scouts have a points budget,
so their ratings average about 55 a bar, but my self-scout averages around
70. Comparing the raw numbers made almost every bar look like a "blind
spot," for every player, which would have made the whole tab feel like an
attack. Now the self-scout is put on the same budget before comparing, so
the tab shows where my scouts and I disagree about my *strengths*, not that
their numbers run lower. The tab says this in one line under the chart.
([cd690ff])

## 19. The scouted match takes the headline · Nov 19

With fake ratings in, I could see the whole feature working, and the next
step was obvious to me: the big scoreboard at the top of the dashboard
should show the scouted match, not just the quiz one. Before building it, I
asked what the feature would actually do and to see it first.

The preview showed the catch: if only the scoreboard changed, it would name
one pro while every tab below talked about another. So the whole report
switches together. It also raised one problem: scouts' ratings average
about 55 a bar because of the budget, so a raw scouted OVR would drop every
player 15+ points for no reason. I went with all six recommended answers:

1. **Scouted opens first** once there are 2+ ratings. Under 2, nothing changes.
2. **A switch back** to the self-scout, remembered on the device.
3. **The whole report follows the switch**: head to head, scout report, heat
   map, training and sharing.
4. **The OVR uses my scouts' shape at my own level**, the same fix as the
   "What others see" chart, so the two always agree.
5. **"Share my match" shares the view I'm on.** A scouted share says it was
   rated by my coach and teammates.
6. **The programs page recommends my scouted pro's plan first.**

Every page that shows a scouted match (dashboard, recruiting profile, share
link, programs) now works it out in one place, so they can never disagree.
([12211b0])

## 20. Concierge film: real film reports for $0 · Dec 11

I asked what I actually need to pay for. The answer was nothing yet:
everything I'd built runs on free plans. Money only starts with real film
analysis (about $0.20–0.40 a tape through the AI) and when I start
charging (Vercel Pro and Stripe's cut). It also corrected something from
earlier: reminder emails don't need a paid service, just a domain.

Then I wanted to see film work for real, with my own highlight tape. I
asked whether I could send a YouTube link; that won't work (the video
can't be pulled from YouTube), so tapes go through Google Drive. Then I
asked the bigger question: could Claude itself be the main AI source? Not
as the engine behind the website, since a chat session only runs while
I'm in it and the website needs something it can call any time. But it
can do the work by hand. So I decided to do exactly that for the first
10–20 players, for free: "concierge mode." Do the work by hand, prove
people want it, then pay to automate it. Every tape reviewed this way
also becomes an answer key for testing the automatic version later.

What got built:
- **A free film scorer** that turns a log of actions into the 12 ratings
  with fixed rules (like the quiz table), then merges them with the
  self-scout the same way the automatic pipeline does.
- **A real heat map:** each logged action can say where on the pitch it
  happened, and the map is built from those spots, labeled "From your film."
- **Two commands:** one cuts a tape into frames every 2 seconds, and one
  imports a finished analysis into a player's account (with a dry run
  first).
- **A beta upload page** that tells players how to send me their tape.
- **A runbook** (`docs/12-concierge-film.md`) with the exact logging rules,
  so every session logs every player the same way.

I tested it end to end with a generated test video and a sample analysis:
the dashboard shows "film-verified," the heat map is built from the logged
spots, and the film page plays the tape with every moment listed. My own
tape is next. ([601efa8])

## 21. Upload on the site, like the app intended · Dec 11

The first version of concierge mode had players send their tape some other
way, and I'd have to put each one in my Drive myself. I asked if their
uploads could go into my Drive automatically. A Google Form could do that,
but that's not what I wanted: I wanted players to just upload their file on
the website, the way the app was designed. I asked if that's what I needed
the API for. It isn't. Uploading only needs storage (Cloudflare R2, free up
to 10 GB); the API is only for the AI watching the film.

So now players upload on the site like normal, and in concierge mode the
tape waits in a review queue instead of going to the AI. They see "Your
film is with our scout," on the upload page and on their dashboard. On my
end, one command lists the queue and downloads every waiting tape, already
cut into frames, with the analysis file filled in except for the actions.
After a review session, the import completes that same upload, so the key
moments play their own clips. Importing the same tape twice is refused.
([7f2d3f0])

---

## Patterns in how I worked

- **See it before building it.** For anything visual (the redesign, the motion pass) I asked for options and a preview first, then decided.
- **Test it free before paying for it.** Demo AI mode and local storage let me prove the product before spending on API keys or cloud storage.
- **Film over self-report.** The point is to show players how they *actually* play, which is why film became the main path and the quiz the backup.
- **Others see what you don't.** When I doubted the quiz, the fix wasn't a smarter quiz but more eyes: coaches and teammates rating the same bars.
- **Be honest about what's real.** The demo AI output, the estimated heat map and the sample sign-up preview are all labeled as such.
- **Keep it reversible.** Effects sit behind switches, and big changes happen in one commit each, so any decision can be undone cleanly.

## What's next

The full plan is in [09-going-live-roadmap.md](09-going-live-roadmap.md). In short:

- A phone layout (next up: first users will come from TikTok and Instagram links)
- A free public beta, so my first 5 players can use the real quiz and send their scouting links
- Review the first 10–20 tapes by hand (concierge mode), starting with my own
- Set up Cloudflare R2 so players can upload on the live site
- An AI check on scouting comments and re-rate reminder emails, once there's money
- Turn on the real AI for film, once there's money for it
- Build a labeled test set of real reels and measure film accuracy (the concierge tapes are the start of it)
- Heat maps from real film for everyone, once the AI tags locations
- Pro ratings from real match stats, and a coach review of the programs
- Legal basics, then launch
- A custom model trained on real user film, once there's enough of it
- A `main` branch with pull requests, for when there's a team or a deploy

[6473e7f]: https://github.com/beanswithmayo12/playstyle-finder/commit/6473e7f
[7265336]: https://github.com/beanswithmayo12/playstyle-finder/commit/7265336
[610f30d]: https://github.com/beanswithmayo12/playstyle-finder/commit/610f30d
[e7b1a66]: https://github.com/beanswithmayo12/playstyle-finder/commit/e7b1a66
[ae0cfa9]: https://github.com/beanswithmayo12/playstyle-finder/commit/ae0cfa9
[3845a41]: https://github.com/beanswithmayo12/playstyle-finder/commit/3845a41
[b488c1d]: https://github.com/beanswithmayo12/playstyle-finder/commit/b488c1d
[7cb5e76]: https://github.com/beanswithmayo12/playstyle-finder/commit/7cb5e76
[4144284]: https://github.com/beanswithmayo12/playstyle-finder/commit/4144284
[eb40095]: https://github.com/beanswithmayo12/playstyle-finder/commit/eb40095
[2c2ba47]: https://github.com/beanswithmayo12/playstyle-finder/commit/2c2ba47
[529deac]: https://github.com/beanswithmayo12/playstyle-finder/commit/529deac
[3baa7cd]: https://github.com/beanswithmayo12/playstyle-finder/commit/3baa7cd
[9eb5155]: https://github.com/beanswithmayo12/playstyle-finder/commit/9eb5155
[0489e4e]: https://github.com/beanswithmayo12/playstyle-finder/commit/0489e4e
[1b655b0]: https://github.com/beanswithmayo12/playstyle-finder/commit/1b655b0
[ccc3c22]: https://github.com/beanswithmayo12/playstyle-finder/commit/ccc3c22
[3219b2b]: https://github.com/beanswithmayo12/playstyle-finder/commit/3219b2b
[88bf9d8]: https://github.com/beanswithmayo12/playstyle-finder/commit/88bf9d8
[42f313a]: https://github.com/beanswithmayo12/playstyle-finder/commit/42f313a
[7c43655]: https://github.com/beanswithmayo12/playstyle-finder/commit/7c43655
[99df1fd]: https://github.com/beanswithmayo12/playstyle-finder/commit/99df1fd
[2137162]: https://github.com/beanswithmayo12/playstyle-finder/commit/2137162
[a9ab1bd]: https://github.com/beanswithmayo12/playstyle-finder/commit/a9ab1bd
[fdb1b7c]: https://github.com/beanswithmayo12/playstyle-finder/commit/fdb1b7c
[4923d59]: https://github.com/beanswithmayo12/playstyle-finder/commit/4923d59
[563ad2f]: https://github.com/beanswithmayo12/playstyle-finder/commit/563ad2f
[d347122]: https://github.com/beanswithmayo12/playstyle-finder/commit/d347122
[54675d0]: https://github.com/beanswithmayo12/playstyle-finder/commit/54675d0
[47f7dce]: https://github.com/beanswithmayo12/playstyle-finder/commit/47f7dce
[2f49549]: https://github.com/beanswithmayo12/playstyle-finder/commit/2f49549
[8291df6]: https://github.com/beanswithmayo12/playstyle-finder/commit/8291df6
[5a47a84]: https://github.com/beanswithmayo12/playstyle-finder/commit/5a47a84
[cd690ff]: https://github.com/beanswithmayo12/playstyle-finder/commit/cd690ff
[12211b0]: https://github.com/beanswithmayo12/playstyle-finder/commit/12211b0
[601efa8]: https://github.com/beanswithmayo12/playstyle-finder/commit/601efa8
[7f2d3f0]: https://github.com/beanswithmayo12/playstyle-finder/commit/7f2d3f0
