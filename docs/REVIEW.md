# Review history

How *Trust in Balance* got here, and what is still unproven. Each score comes from a fresh reviewer agent that had not seen the work being built. The playtests are **simulated** work-experience groups (a facilitator and five students played by agents). No real group has played this game yet.

## Score history

| Build | Who scored it | Overall /10 | Notes |
|---|---|---:|---|
| Original *Trust in Balance* (ENHT repo) | outside review | ~6.5 | Lovely live hospital and realistic board pack. Thin loop, hidden consequences. |
| *Northbrook Boardroom* rewrite | its own claim | 9.1 | Self-assessed. |
| *Northbrook Boardroom* rewrite | outside review | ~7.5 | Strong ledger and learning checks, but it read as a dashboard, not a game. |
| v1 merge of both | independent reviewer | 6.4 | Best parts of both, but it was crowded and the balance was exploitable. |
| v3 rebuild | independent reviewer | 7.2 | Balance tool, red lines, role objectives, matched quiz sets. |
| v4 visual overhaul | independent reviewer | 7.8 | One pixel identity; the Gazette, replay and debrief became the gameplay. Visuals 8.0. |
| v4 simulated group | Chloe + 5 students | Fun 6.6 · Clear 7.0 · Learned 6.2 | About 52 minutes against the 45 claimed. |
| v5 (v4 review fixes) | same reviewer standard, re-scored in Nov | ~7.5 | The November round-1 reviewer judged the 7.8 about 7.5 on its stricter standard. |
| v6 round 1 (dashboards, money bridge, story strip) | independent reviewer, real clicks | 7.4 (changes 5.5) | Good ideas; the money bridge lost its bars near the red line and Enter didn't lock in. |
| v6 round 2 (round-1 fixes) | fresh independent reviewer, real clicks | 7.6 (changes 6.8) | Both regressions fixed; running rating honest. Found the REPLAY/Enter bug (latent since v5) and forecast gaps. |
| v7 round 1 (review fixes) | player agent + code agent, real clicks | player 7 · code 7 | Layout and story much better; found phone status bars too narrow, contradicting red-line front pages, a 60–70 minute session, history and live-region bugs. |
| v7 round 2 (their fixes) | same agents | player 7.5 · code 7.5 | Replay down to three beats; found a band regression and a memo that promised a fix no card delivered. |
| v7 round 3 | same agents | player 7.5–8 · code 8 | Both satisfied for a PR. Still unproven with a real group. |
| v8 round 1 (fresh review of v7) | new player agent + new code agent, independent | player 7 · code 7.5 | 20 player findings (money breach only visible after the vote, invisible focus, a Q2 access breach Q3 couldn't fix) and 10 code findings (forecast showing unreachable ratings, money rounding, two-tab overwrite, crashing saves). |
| v8 round 2 (their fixes) | same agents | player 8 · code 7.5 | Simulation fixes verified exhaustively; new regressions in save handling and tie judging, lock-in reviewers hidden at 1366×768. |
| v8 round 3 | same agents | player **8.5, signed off** · code **8.5** | One remaining two-tab hole (C16), fixed in bcb9085 and verified with the reviewer's own repro; the reviewers' final confirmation was cut short by a usage limit. |

## v8 (December 2026)

Two independent agents (a first-time player using only the interface, and a code reviewer tracing UI → rules → state → screen) reviewed v7 without seeing each other's findings, then retested every amendment against acceptance checks written before the fix. Full findings, amendments and scorecards: this PR's description.

- **Money red line before the vote.** Highlighting a card shows where the money ends the quarter, counting what is already due; a card that would break the £5.0m line is flagged, and the lock-in repeats it beside the confirm button. Money is public, so nothing hidden is revealed.
- **Honest guidance.** "On this course" shows the range of ratings still reachable (every remaining choice played out, with and without the prediction credit). The memo names only proposals that really keep or lift a red line, or says none can. A Q2 access breach can now be fixed in Q3 ("Publish a recovery plan" lands Access +6 that quarter). A broken red line replaces the quarter's lesson with a breach lesson and the overshoot.
- **Reviewer pick is a real choice.** It's judged against the measure that actually fell most (ties count every tied measure, for the call and the reviewer alike), so a board can hedge.
- **Clear objective.** "How the year is judged" on the start screen and in How to play: board goals met, 35/55/75%, and Outstanding needs every director's never-below line held.
- **Exact money.** £k below £1m, £m to as many places as needed (£3.55m), one formatter; every bridge adds up as printed.
- **Saves.** Cross-field validation and a rules fingerprint (old or tampered saves are set aside with a note, never a broken screen); a visible notice when saving fails; Continue keeps the in-tab year when storage is blocked; two tabs can never silently overwrite each other (each write carries a unique id; "Open the newest game" / "Keep this tab's game").
- **Accessibility and layout.** Focus rings inside the pixel frame (navy on gold buttons); board reactions visible at 1366×768 and on the selected card on phones; lock-in keeps the "due" numbers and scrolls to the reviewers; phone replay reads story first with Next fixed at the bottom; spoilers labelled.
- **Balance.** The balance tool now runs twice (no calls, every call right) with an added check that every rating happens and Outstanding is rare (4/256 and 14/256). Card tags match their effects. Agency nurses £1.5m.
- **Tests.** 29 engine tests (brute-force reachability, exact money, money projection, red-line fixers, ties, save table, content integrity, board-pack money); browser test sections 5a–5g (money warning, focus, saves, blocked/failed storage, two tabs incl. same-game take-over, echo cue, lock-in fold); e2e money bridge exact; `npm run test:e2e:all` plays all 256 years through the interface.

Still open (low): projector text size (Plain is the workaround), facilitator panel height at 1366, Q4 cards just below the fold when the memo runs to three lines, early forecast doesn't name the main risk, pick ~5–7 ms (target 5), long lines in views.js. Safari/Firefox not tested.

## v7 (December 2026)

From an end-to-end review of v6 (four played years at projector, laptop and phone sizes, plus a path sweep: reloads, blocked storage, corrupt saves, double clicks, keyboard only, Back button, served over HTTP):

- **Nothing covers the cards.** The crisis card sits beside the hospital, and LOCK IT IN sits above the proposals; the fixed dock is for phones only. Every cost line is on screen at 1366×768 and up.
- **The payoff is on the first screen.** At quarter end the Gazette replaces the replay stage, with the lesson and the button on beside it. A broken red line takes the front page (with a "STILL…" version for a second quarter).
- **Faster replay.** At most three beats: the decision (and anything an earlier choice brings back), what was already coming, knock-ons. The director whose measure moved most says one line at each.
- **Readable numbers.** All bars have 20 blocks; the money bar fills as the deficit grows (full = £5.0m red line); "−3 due" beside each bar; one money-bridge scale all year; a measure below a knock-on reads Concern; journey table shows each decision; all six seats ranked; a short written ending.
- **Story.** The Q3 crisis depends on the year so far; echoes bring earlier choices back (borrowing staff from the neighbour you diverted ambulances to); the memo quotes the printed headline and names exactly which proposals keep a red line that is about to break.
- **Balance.** A red line broken badly (safety below 50, access below 30, deficit beyond £6.0m) is Inadequate; diverting ambulances costs confidence next quarter. "Always most expensive" now beats 20% of years (was 50%); a new balance check keeps it under 40%. "What if" counts what each choice still owes later.
- **Bugs fixed:** double-click on LOCK IT IN closed the dialog; Next moved between replay steps on phones; the Gazette stamp covered its text on phones; minutes dialog ran headings together; Back left the game; the What-if ignored later costs.
- **Tests:** 19 engine tests (beats, echoes, outlook, severe breaches, bands, openings); browser test covers the double-click, Back button and a steady Next on phones; the route sweep adds 1366×768 and 720p years and checks the fold, echo steps, red-line headlines and at most three replay steps.

Still unproven: no real group has played it. The agents' estimate for a group of five is 52–60 minutes; plan 50 and keep replays brisk. Deferred: merging style.css's media-query blocks (cascade risk), more voice lines.

## v6 (November 2026)

What changed, and why (see `docs/OPPORTUNITIES.md` for the source of each item):

- **Dashboards you can read from the back of the room.** Status rows carry a status word (Critical whenever a red line is broken), ▲/▼ change over the quarter, and an illustrative real-world figure at quarter end (A&E 4-hour %, harm-free care, sickness, Friends and Family Test, complaints).
- **Money bridge** (start → each step → end, every row labelled) replaces the tiny waterfall, and sits beside the status panel at quarter end.
- **Year-end dumbbell chart** (start → year-end with numbers and red lines) replaces the radar.
- **"On this course"** from Q2: the rating the inspectors would give if nothing else changed, counting earlier deals, outside pressure and knock-ons already coming, with red-line warnings. The striped "pressure already coming" on the bars now counts knock-ons too.
- **Story continuity:** a memo strip from Q2 with last quarter's front page, an authored line on what that choice set in motion, and any red line or knock-on close by.
- **One money story:** the board pack's "Before your decision" matches the striped bar; later commitments are listed separately.
- **Keyboard driving** (A–D, Enter, 1–5, Q–Y, →, ←, S, N, F), a fixed REPLAY button (it threw an error since v5), readable map landmarks, laptop (1440×900) layout that fits all four proposals.
- **Tests:** 13 engine tests; a browser test with a keyboard-only plain-font big-spend year; and `tests/e2e-routes.cjs`, a real-click sweep of 24 years (every option, projector, laptop and phone) checking layout, money arithmetic and the year-end rating on every screen.

Still unproven: no real group has played it, the 45-minute session time comes from simulations, and the engine balance is unchanged from v5 (spending tends to buy points until the money red line bites).

## Fixed after the v4 round (this build)

- **Peek exploit closed.** There's no undo once the replay starts. The lock-in screen's Back button handles misclicks.
- **YES! bubbles no longer a winning rule.** Stances now come from the visible "helps/hurts" tags on the card, and the rating judges the whole hospital (all six roles), not just the seats you filled. `tools/balance.cjs` checks all 63 seatings: the full board following the bubbles beats 45% of years, and 7 of 63 seatings beat 60%.
- **Sustained failure has teeth.** A red line left broken in two quarters now rates Inadequate.
- **Owner pick no longer prints the answer.** The prompt asks "Whose problem is it?"
- **Memo asks for action.** It shows the change since the call (e.g. 52 → 47) and what to do about it.
- **Every goal is visible at once.** The "All goals" button shows every seat's goals during the debate.
- **Readable by default.** Pixel or plain text is chosen on the welcome screen.
- **Overlays stopped covering the art.**
  - The crisis card sits opposite the crisis zone.
  - Inspectors appear at year-end for any rating below Good.
  - Floaters are hidden on phones.
- **Infographics you can read.**
  - The money waterfall is scaled to the quarter, with values on every bar.
  - The red line shows when it's close.
  - Replay signs name the step (Pressure, Knock-on…).
  - The step count matches between the dialogue and the stat panel.
- **Money story.**
  - Live budget goals say "forecast".
  - Next year's bill itemises each ongoing cost.
  - The lock-in explains that money is on its own track.
- **Facilitator.**
  - A whole-session clock (x/45:00) sits beside the quarter clock.
  - The prompt moves to the side column, so the proposals stay above the dock.
  - The Q4 "watch" note shows the actual room left before the money red line.
- **Quiz cues.** Answer positions are balanced (4 A / 4 B / 4 C per set), and the wrong answers are less obviously cynical.

## Known limits

- **No real pilot.** Every playtest was simulated. The 45-minute claim is realistic only if the facilitator uses "Skip" on replays from Q3; expect 50–55 minutes otherwise.
- **The cheapest option is the weakest each quarter.** Each is still the best choice for at least one role, and "always cheapest" beats only 2% of years. That fits the lesson (cheap fixes rarely hold), but a sharp group will spot the pattern.
- **Some seatings can still lean on the bubbles:** 8 of 63 small-board seatings beat 60% by following them (the limit is 8). The full board can't.
- **Money still buys points up to the red line.** Spending more tends to raise role scores until the deficit bites.

None of the reviewers rated this a 9/10. A 9 needs a measured pilot with a real group, and probably one more balance pass on the cheap options.
