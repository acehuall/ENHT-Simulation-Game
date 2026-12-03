# Trust in Balance

A pixel-art board game in the browser for NHS work experience and team workshops. Players run Northbrook General, a fictional hospital, for one year: four crises, one decision each, six board roles whose goals pull against each other, and three red lines that must never break.

The reports are the game: players read RPG-style stat bars that show the pressure already coming, watch the board table react to each proposal, predict the hit by tapping a bar, watch the hospital and a money waterfall play out step by step, and get a *Northbrook Gazette* front page every quarter. The year ends with an inspection stamp, a balance chart and a wall of front pages.

**Play:** download or clone the folder and double-click `index.html` in Edge or Chrome. Keep `src` and `assets` next to it. It needs no install, no account, no server and no internet connection. For a projector, use F11.

## A session

| | Group (3–6 players, one screen) | Solo |
|---|---|---|
| Time | about 50 minutes (45 if brisk) | about 15 minutes |
| Setup | "A group round one screen", give each player a role (or select all six) | "Just me", pick one role |
| Facilitator | Turn on **Facilitator** in the top bar: each quarter shows a prompt and a timer | Not needed |

Each quarter:

1. **A crisis hits.** The crisis card sits beside the live hospital, with three pieces of evidence and the board pack. The Q3 story depends on how the year has gone (long waits, an overspend, or families kept in the dark). From Q2 a memo strip says what last quarter set in motion (the Gazette headline, what followed, and any red line that is close). The stat bars show where each measure is, its status word (Strong … Critical) and its red-line notch; striped blocks and a "−3 due" number show the pressure already coming whatever you do. The money bar fills as the deficit grows: 20 blocks of £250k, so a full bar is the £5.0m red line. The board pack's performance report turns each score into an illustrative real-world figure (A&E 4-hour %, harm-free care, sickness absence, Friends and Family Test, complaints).
2. **Argue, then pick a proposal.** Each illustrated card shows its cost in coins: now, later and ongoing. Highlighting one makes the board react (YES! / NO! / HMM) based on each role's own measure (on a phone the reactions also appear on the card), and the status panel shows where the money would end the quarter, counting what is already due: a card that would break the £5.0m line is flagged before the vote. A card whose story follows an earlier choice says so ("Your Q1 choice comes back here"). The rest of the effects are hidden: that is the judgement. LOCK IT IN sits just above the cards (on a phone it is in the bar at the bottom).
3. **Lock it in with two taps:** tap the stat bar you expect to take the biggest hit, and pick who checks on it: the director who will have to fix whatever actually takes the hit (it need not match your call, so a board can hedge). The lock-in keeps the "due" numbers and the money projection. Calling it right earns +2 confidence next quarter.
4. **Watch it play out.** The replay has at most three steps: your decision (with anything an earlier decision brings back, as the camera zooms in), then everything already coming (deals agreed earlier, any regulator response or credit, outside pressure), then knock-on effects. At each step the board member whose measure moved most says one line, and the stat bars and a money bridge (start → each step → end, on one scale all year) build as you go. If you misclick, the lock-in screen has a Back button: there is no undo once the replay starts. At the end the Gazette front page replaces the replay (a broken red line takes the headline), with the lesson and the button on to the next quarter beside it; the verdict stamps land, the status panel shows ▲/▼ change over the quarter, from Q2 **On this course** gives the range of ratings still reachable (every remaining choice played out, with and without the prediction credit) and warns when a red line is broken or will break next quarter, and **What if we'd chosen…** compares the other choices once everything each one has agreed has landed.

At year-end: an inspection stamp over a hospital that celebrates or hosts inspectors, a headline, what the goals alone would have rated if a red line capped it, a start-of-year → year-end chart for every measure (numbers printed, red lines marked), red-line badges, a short written ending (what the year cost and what next year's board inherits), and tabs for the four front pages, the journey heat-strip (with each quarter's decision), all six seats ranked, next year's invoice and a four-question learning check.

**Keyboard (for whoever drives):** A–D pick · Enter lock in · in the lock-in 1–5 pick the bar, Q–Y the reviewer, Enter confirm · → next step · ← back · S skip · N or Enter on to the next quarter · F facilitator mode.

See [docs/FACILITATOR.md](docs/FACILITATOR.md) for a printable crib, timings and what to watch for. **Facilitator notes → Print role cards** prints one card per role.

## What it teaches

| Idea | Where players meet it |
|---|---|
| Who pays for a decision | Stances on each option; role goals that conflict; "What if we'd chosen…" |
| Costs over time | Commitments that land next quarter; ongoing costs into next year; a money forecast that counts what is already committed |
| Knock-on effects | Workforce below 50 hurts safety, access below 42 crowds corridors, a deficit beyond £3.5m worries the public: each one shown as its own replay step |
| Owning a decision | Predict the biggest hit, name the right reviewer, see the review callback next quarter |

## The rules

Red lines, knock-on effects and the foresight credit live in the `rules` object in `src/content.js`; role targets sit with each role in the same file; status bands are in `engine.band`.

- **Red lines** (checked at every quarter end): safety ≥ 55, access ≥ 35, deficit no worse than £5.0m. Breaking one brings a regulator response the next quarter and caps the year-end rating at *Requires improvement*. Two broken lines, one left broken for two quarters, or one broken badly (safety below 50, access below 30, a deficit beyond £6.0m) means *Inadequate*.
- **Echoes:** some options change when they follow an earlier choice (`echoes` in `src/content.js`): borrow staff from the hospital you sent your ambulances to and only half arrive.
- **Roles:** each has three goals weighted 3/2/1. One is a headline target, one a never-below line, and one belongs to a colleague. A role is satisfied when it meets its headline goal and at least one other. No route through the year satisfies all six.
- **Rating:** *board goals met*, the average score of all six roles, filled seats or not (the inspectors judge the whole hospital): 35%+ Requires improvement, 55%+ Good, 75%+ Outstanding, and Outstanding also needs every director's never-below line held (`rules.ratingBands`). Red-line breaches cap it. The start screen and How to play say this in one sentence.
- **Reviewer:** judged against the measure that actually fell most this quarter; with no care measure falling there is nothing to review.
- **Money** prints exactly: £k below £1m, then £m to as many places as needed (£3.55m), so a bridge always adds up as printed (`engine.money`).
- **Saves** hold only the decisions, plus a fingerprint of the rules: a save made with different numbers, or one whose fields disagree, is set aside with a note (`engine.checkSave`). A save never overwrites a newer one from another tab; the game says so and offers the newest game. If the browser can't save, a notice stays on screen.

## Changing the numbers

Edit `src/content.js`, then run:

```
npm run balance     # plays all 256 possible years twice (no calls, every call right) and checks the design targets
npm test            # engine rules, including that every balance check passes
```

`tools/balance.cjs` checks the targets an independent reviewer set, once with decisions only and once with every biggest hit called (so the +2 credit is counted):
- every option is the best choice for at least one role, and within 12% of its quarter's average
- no simple strategy beats 60% of years (always A/B/C/D, and every spend rank, by total cost and by cost now)
- spending the most every quarter beats fewer than 40% of years
- red lines break in 20–40% of years, from at least four causes
- at least three pairs of roles conflict
- every goal can be met and missed
- every rating happens, and Outstanding is rare (1–10% of years)

## Development

No build step. Plain HTML, CSS and JavaScript, loaded with `defer` so it works from `file://`. Fonts (DotGothic16, Tiny5, VT323, Press Start 2P) are bundled under the SIL Open Font License; the **Aa** button switches to a plain system font for anyone who finds pixel type hard to read.

```
src/content.js   scenario text, roles, rules, quiz items, facilitator notes, word list
src/engine.js    pure, deterministic model (no DOM): ledger, red lines, scoring, rating
src/pixel.js     canvas pixel art: hospital, 16 option scenes, crisis dressings, previews, title, portraits
src/views.js     HTML templates (pure functions)
src/app.js       state, saving, events, focus
tools/balance.cjs  balance report and design checks
tests/           node:test engine tests, a Playwright browser smoke test and a real-click route sweep
```

```
npm ci
npm test
npx playwright install chromium   # once
npm run test:browser              # or PW_EXECUTABLE=/path/to/chrome npm run test:browser
npm run test:e2e                  # real-click years at projector, laptop and phone sizes
npm run test:e2e:all              # every one of the 256 possible years, through the interface (slow)
```

Progress saves in the browser's local storage on the device. The game makes no network requests. All people, places and figures are fictional.

## History

Version 3 merges two earlier builds: the original pixel-art *Trust in Balance* (live hospital, role objectives, realistic board pack) and the *Northbrook Boardroom* rewrite (carry-forward ledger, counterfactuals, learning checks). It was then rebuilt twice from independent reviews and simulated playtests, the second time as a full pixel-art visual overhaul. See [docs/REVIEW.md](docs/REVIEW.md) for the scores and what is still unproven.
