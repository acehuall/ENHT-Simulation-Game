'use strict';

// Browser smoke test: plays real years in Chromium from file://.
//   npm run test:browser                  (uses Playwright's Chromium)
//   PW_EXECUTABLE=/path/to/chrome npm run test:browser
//   QA_SHOTS=./shots npm run test:browser (also saves screenshots)
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const url = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const shots = process.env.QA_SHOTS;
const errors = [];
const remote = [];
const shot = async (page, name, fullPage = false) => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage }); };
const act = (page, action) => page.locator(`[data-action="${action}"]:visible`).first();

function watch(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  page.on('request', request => { if (/^https?:/.test(request.url())) remote.push(request.url()); });
}

async function start(page, seats, { solo = false, warmup = false } = {}) {
  if (solo) await page.locator('input[name="mode"][value="solo"] + span').click();
  for (const seat of seats) await page.locator(`.role-card:has(input[value="${seat}"])`).click();
  if (warmup) await page.locator('input[name="warmup"]').check();
  await page.locator('#start-form button[type="submit"]').click();
}

async function quarter(page, option, prediction = 'staff', owner = 'cpo') {
  await page.locator(`[data-option="${option}"]`).click();
  assert.equal(await page.locator(`[data-option="${option}"]`).getAttribute('aria-pressed'), 'true');
  await act(page, 'lock').click();
  assert.equal(await page.locator('[data-action="commit"]').isDisabled(), true, 'cannot lock in before both taps');
  assert.ok(await page.locator('.money-note').count() === 1, 'lock-in explains money is on its own track');
  await page.locator(`#dialog [data-action="predict"][data-metric="${prediction}"]`).click();
  await page.locator(`#dialog [data-action="owner"][data-role="${owner}"]`).click();
  await page.locator('[data-action="commit"]').click();
  await page.locator('#dialogue').waitFor();
  assert.match(await page.locator('#narration').innerText(), /Step 1 of \d+/);
  assert.equal(await page.locator('.gazette').count(), 0, 'no spoilers: the front page waits for the end of the quarter');
}

async function finishReport(page) {
  while (await page.locator('[data-action="step-next"]').count()) await act(page, 'step-next').click();
  assert.match(await page.locator('#narration').innerText(), /Take to your next board/);
  assert.equal(await page.locator('.gazette').count(), 1, 'the front page prints at the end of the quarter');
  await act(page, 'next').click();
}

async function answerAll(page, count) {
  for (let i = 0; i < count; i++) {
    await page.locator('.answer').first().click();
    assert.equal(await page.locator('#quiz-submit').isDisabled(), false);
    await page.locator('#quiz-submit').click();
    assert.equal(await page.locator('.answer.right').count(), 1, 'the right answer is always revealed');
    await act(page, 'quiz-next').click();
  }
}

(async () => {
  if (shots) await mkdir(shots, { recursive: true });
  const browser = await chromium.launch(process.env.PW_EXECUTABLE ? { executablePath: process.env.PW_EXECUTABLE } : {});

  // 1. A full group year on a projector.
  const desk = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  watch(desk);
  await desk.goto(url);
  await shot(desk, '01-welcome');
  await desk.locator('#start-form button[type="submit"]').click();
  assert.equal(await desk.locator('#seat-error').isVisible(), true, 'must pick a seat');
  await act(desk, 'all-seats').click();
  await desk.locator('#start-form button[type="submit"]').click();
  await desk.locator('.proposals').waitFor();
  const last = await desk.locator('.proposals .proposal').last().boundingBox();
  assert.ok(last.y + last.height <= 1080, 'all four proposals fit on a 1920×1080 screen');
  assert.equal(await desk.locator('.dock').isVisible(), false, 'no fixed dock covers the cards on a desktop');
  assert.equal(await desk.locator('.vote-lock').isDisabled(), true, 'lock-in waits for a pick');
  assert.equal(await desk.locator('.board .seat').count(), 6);
  assert.equal(await desk.locator('.stats .stat').count(), 6);
  assert.ok(await desk.locator('.bar i.coming').count() > 0, 'pressure already coming is drawn on the stat bars');
  assert.match(await desk.locator('.hud .pop.due').first().innerText(), /due/, 'and printed as a number');
  assert.equal(await desk.locator('.bar.deficit i').count(), 20, 'the money bar has the same 20 blocks as the others');
  assert.equal(await desk.locator('canvas[data-thumb]').count(), 4, 'every proposal has a scene preview');
  await desk.locator('[data-option="agency"]').click();
  assert.ok(await desk.locator('.board .bubble').count() > 0, 'the board reacts to the selected proposal');
  // A double-click on LOCK IT IN must leave the lock-in open (the second click lands on the backdrop).
  await desk.locator('.vote-lock').dblclick();
  assert.equal(await desk.locator('#dialog[open]').count(), 1, 'double-click keeps the lock-in open');
  await desk.keyboard.press('Escape');
  await shot(desk, '02-decision');

  // The board can show everyone's goals at once.
  await act(desk, 'seat').filter({ hasText: 'All goals' }).click();
  assert.equal(await desk.locator('.goals.all > div').count(), 6, 'all six seats show their goals');
  // No undo inside the replay: the lock-in Back button is the safety net.
  await quarter(desk, 'pause', 'access', 'coo');
  await shot(desk, '03-replay');
  assert.equal(await desk.locator('[data-action="undo"]').count(), 0, 'no undo in the replay');
  assert.match(await desk.locator('#hud-slot').innerText(), /Step 1 of \d/i);
  await finishReport(desk);
  await quarter(desk, 'beds', 'safety', 'md');
  await act(desk, 'step-end').click();
  await desk.locator('#compare-body [data-action="compare"]').first().click();
  assert.equal(await desk.locator('.diverge li').count(), 6, 'alternate timeline shows all six measures');
  assert.match(await desk.locator('.stamps .stamp-line').first().innerText(), /CALLED IT|CLOSE|MISSED IT|NO HIT/);
  await act(desk, 'next').click();
  await quarter(desk, 'briefing', 'staff', 'cpo'); await finishReport(desk);
  await quarter(desk, 'wellbeing', 'access', 'coo');
  await act(desk, 'step-end').click();
  await shot(desk, '04-q4-report', true);
  await act(desk, 'next').click();

  // Year-end.
  await desk.locator('.big-stamp').waitFor();
  assert.match(await desk.locator('.big-stamp b').innerText(), /OUTSTANDING|GOOD|REQUIRES IMPROVEMENT|INADEQUATE/);
  assert.equal(await desk.locator('.front-pages .gazette').count(), 4, 'four front pages');
  assert.equal(await desk.locator('.badge').count(), 4);
  await shot(desk, '05-year-end', true);
  for (const tab of ['journey', 'board', 'invoice']) {
    await desk.locator(`[data-tab="${tab}"]`).click();
    assert.equal(await desk.locator(`[data-tab="${tab}"]`).getAttribute('aria-selected'), 'true');
  }
  assert.equal(await desk.locator('.board .seat').count(), 0, 'board tab was left');
  await desk.locator('[data-tab="check"]').click();
  await act(desk, 'transfer').click();
  await answerAll(desk, 4);
  await desk.locator('.score-big').waitFor();

  // Save and resume survive a reload.
  await desk.reload();
  assert.match(await desk.locator('.resume').innerText(), /Year-end ready/);
  await act(desk, 'resume').click();
  await desk.locator('.big-stamp').waitFor();

  // Facilitator mode, plain font, board pack.
  await act(desk, 'again').click();
  await desk.locator('#facil-btn').click();
  assert.equal(await desk.locator('.facil').first().isVisible(), true);
  assert.match(await desk.locator('#quarter-timer').innerText(), /^\d+:\d\d$/);
  await desk.locator('#facil-btn').click();
  await desk.locator('#font-btn').click();
  assert.equal(await desk.evaluate(() => document.body.classList.contains('plain-font')), true);
  await desk.locator('#font-btn').click();
  await act(desk, 'board-pack').click();
  assert.equal(await desk.locator('#dialog .intel-card').count(), 3);
  await desk.keyboard.press('Escape');

  // The browser's Back button returns to the welcome screen with the game saved.
  await desk.goBack();
  await desk.locator('[data-action="resume"]').waitFor();
  assert.ok(desk.url().endsWith('index.html'), 'Back stays in the game');
  await act(desk, 'resume').click();
  await desk.locator('.proposals').waitFor();

  // 2. Solo on a phone, with the warm-up.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  watch(phone);
  await phone.goto(url);
  await start(phone, ['cno'], { solo: true, warmup: true });
  await answerAll(phone, 4);
  await act(phone, 'begin-year').click();
  assert.equal(await phone.locator('.board .seat').count(), 1);
  assert.ok(await phone.locator('.crisis').isVisible(), 'the crisis is visible on a phone');
  assert.ok(await phone.locator('.map canvas').isVisible(), 'hospital visible before deciding');
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, 'no sideways scrolling on a phone');
  await shot(phone, '06-phone-decision');
  const clipped = await phone.evaluate(() => [...document.querySelectorAll('.real-line, .stat-name, .p-title')].filter(el => el.scrollWidth - el.clientWidth > 2).length);
  assert.equal(clipped, 0, 'no clipped text on the phone decision screen');
  for (const option of ['discharge', 'virtual', 'listen', 'lounge']) { await quarter(phone, option, 'staff', 'cpo'); await act(phone, 'step-end').click(); await act(phone, 'next').click(); }
  await phone.locator('.big-stamp').waitFor();
  await shot(phone, '07-phone-year-end', true);
  // On a phone the Next button stays put from step to step.
  await act(phone, 'again').click();
  await quarter(phone, 'agency', 'staff', 'cpo'); await act(phone, 'step-end').click(); await act(phone, 'next').click();
  await quarter(phone, 'partner', 'staff', 'cpo');
  const ys = [];
  while (await phone.locator('[data-action="step-next"]').count()) { ys.push(Math.round((await act(phone, 'step-next').boundingBox()).y)); await act(phone, 'step-next').click(); }
  assert.ok(ys.length > 2 && ys.every(y => y === ys[0]), `Next does not move between steps (${ys.join(', ')})`);

  // 3. Keyboard only, plain font, big spend: hotkeys drive a whole year, and the
  //    money bridge keeps its colours when the deficit nears the red line.
  const keys = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  watch(keys);
  await keys.goto(url);
  await keys.locator('[data-action="font-plain"]').click();
  await act(keys, 'all-seats').click();
  await keys.locator('#start-form button[type="submit"]').click();
  await keys.locator('.proposals').waitFor();
  let q = 0;
  for (const [letter, bar, owner] of [['a', '3', 't'], ['b', '1', 'e'], ['d', '5', 'q'], ['a', '1', 'e']]) {
    if (q === 1) {
      // Tab + Enter selects the focused proposal; it must not lock in the previous pick.
      await keys.keyboard.press('a');
      await keys.keyboard.press('Tab');
      await keys.keyboard.press('Enter');
      assert.equal(await keys.locator('#dialog[open] [data-action="commit"]').count(), 0, 'Enter on an unpicked proposal does not open the lock-in');
      assert.equal(await keys.locator('.proposals .proposal:nth-child(2)').getAttribute('aria-pressed'), 'true', 'Enter on a focused proposal picks it');
    }
    await keys.keyboard.press(letter);
    assert.equal(await keys.locator('.proposal[aria-pressed="true"]').count(), 1, `key ${letter} picks a proposal`);
    await keys.keyboard.press('Enter');
    assert.equal(await keys.locator('#dialog[open] [data-action="commit"]').count(), 1, 'Enter opens the lock-in after a key pick');
    await keys.keyboard.press(bar); await keys.keyboard.press(owner);
    assert.equal(await keys.locator('#dialog [data-action="commit"]').isDisabled(), false, 'number and letter keys fill the lock-in');
    await keys.keyboard.press('Enter');
    await keys.locator('#dialogue').waitFor();
    await keys.keyboard.press('ArrowRight');
    assert.match(await keys.locator('#narration').innerText(), /Step 2 of/);
    await keys.keyboard.press('s');
    await keys.locator('.gazette').waitFor();
    // Money value and change stay inside the status panel in plain font.
    const fits = await keys.evaluate(() => { const panel = document.querySelector('#hud-slot .hud').getBoundingClientRect(); return [...document.querySelectorAll('#hud-slot .stat-value, #hud-slot .pop')].every(el => el.getBoundingClientRect().right <= panel.right + 1); });
    assert.ok(fits, 'status values fit inside the panel in plain font');
    const bars = await keys.evaluate(() => [...document.querySelectorAll('.bridge .br-track i.bad, .bridge .br-track i.total')].map(el => getComputedStyle(el).backgroundColor));
    assert.ok(bars.length && bars.every(colour => colour !== 'rgba(0, 0, 0, 0)'), 'every money bridge bar is coloured');
    if (q === 0) {
      // REPLAY rebuilds the step view cleanly; S returns to the quarter end.
      await act(keys, 'beat-replay').click();
      assert.equal(await keys.locator('#water-slot').count(), 1, 'replay shows the step view');
      assert.equal(await keys.locator('.gazette').count(), 0, 'replay hides the front page again');
      await keys.keyboard.press('s');
      await keys.locator('.gazette').waitFor();
    }
    // Enter at the quarter end goes on to the next quarter (N does the same).
    await keys.keyboard.press(q % 2 ? 'n' : 'Enter');
    if (q < 3) await keys.locator('.proposals').waitFor();
    q++;
  }
  await keys.locator('.big-stamp').waitFor();
  assert.ok(await keys.locator('.dumbbells li').count() === 6, 'year-end shows start → end for all six measures');

  // 4. Reduced motion still renders a still hospital.
  const calm = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  watch(calm);
  await calm.goto(url);
  await start(calm, ['cfo'], { solo: true });
  await quarter(calm, 'divert', 'experience', 'cno');
  const painted = await calm.locator('.map canvas').evaluate(canvas => canvas.getContext('2d').getImageData(480, 272, 1, 1).data[3]);
  assert.equal(painted, 255);

  // 5. v8 review fixes.
  // 5a. The money red line is visible before the vote, on the card, in the status panel and in the lock-in.
  const money = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  watch(money);
  await money.goto(url);
  await act(money, 'all-seats').click();
  await money.locator('#start-form button[type="submit"]').click();
  // The reviewer is judged against what actually fell: Q1 agency hurts experience most, not access.
  await quarter(money, 'agency', 'access', 'coo');
  await act(money, 'step-end').click();
  assert.match(await money.locator('.stamps .stamp-line').nth(1).innerText(), /WRONG PERSON[\s\S]*Experience took the biggest hit[\s\S]*CN/);
  await act(money, 'next').click();
  for (const option of ['virtual', 'briefing']) { await quarter(money, option); await act(money, 'step-end').click(); await act(money, 'next').click(); }
  await money.locator('[data-option="aid"]').click();
  assert.equal(await money.locator('.breach-flag').count(), 0, 'no warning when the line holds');
  assert.match(await money.locator('.money-after-line').innerText(), /after D: −£/);
  await money.locator('[data-option="wellbeing"]').click();
  assert.equal(await money.locator('[data-option="wellbeing"] .breach-flag').count(), 1, 'the selected card warns it breaks the money line');
  assert.match(await money.locator('.money-after-line').innerText(), /BREAKS THE RED LINE/);
  await act(money, 'lock').click();
  assert.match(await money.locator('#dialog .money-after.bad').innerText(), /breaks the £5\.0m red line/);
  assert.equal(await money.locator('#dialog .modal-actions .commit-warn').count(), 1, 'the breach is repeated beside the confirm button');
  assert.ok(await money.locator('#dialog .pop.due').count() > 0, 'the lock-in keeps the due numbers');
  await money.keyboard.press('Escape');
  // Without facilitator mode no timer runs.
  assert.equal(await money.locator('#quarter-timer').innerText(), '0:00');

  // 5b. Keyboard focus is visible on clipped pixel controls.
  await money.goto(url);
  for (const [selector, shown = selector] of [['#font-btn'], ['#start-form button[type="submit"]'], ['.header-btn[data-action="guide"]'], ['.mode-switch input[value="group"]', '.mode-switch input[value="group"] + span'], ['.role-card input[value="cfo"]', '.role-card:has(input[value="cfo"])']]) {
    await money.locator(selector).focus();
    await money.keyboard.press('Shift+Tab'); await money.keyboard.press('Tab');
    const ring = await money.locator(shown).evaluate(el => { const s = getComputedStyle(el); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), offset: parseFloat(s.outlineOffset), clip: s.clipPath }; });
    assert.ok(ring.style !== 'none' && ring.width >= 3 && (ring.clip === 'none' || ring.offset < 0), `${selector} shows a focus ring inside its frame (${JSON.stringify(ring)})`);
  }

  // 5c. Saves: an inconsistent or old save is set aside with a note, never a broken screen.
  const KEY = 'trust-in-balance-v7';
  for (const [name, bad, note] of [
    ['inconsistent', { version: 3, rules: 'from-this-build', rev: 1, startedAt: 1, mode: 'group', seats: ['ceo'], phase: 'baseline', minutes: [], answers: { baseline: [], transfer: [] }, quizLocked: true }, /could not be read|earlier version/],
    ['old rules', { version: 3, startedAt: 1, mode: 'group', seats: ['ceo'], phase: 'decision', minutes: [], answers: { baseline: [], transfer: [] }, quizLocked: false }, /earlier version of the rules/],
  ]) {
    await money.evaluate(([key, data]) => localStorage.setItem(key, JSON.stringify(data)), [KEY, bad]);
    await money.reload();
    assert.equal(await money.locator('[data-action="resume"]').count(), 0, `${name} save is not offered`);
    assert.match(await money.locator('.load-note').innerText(), note, `${name} save is explained`);
  }
  await money.evaluate(key => localStorage.removeItem(key), KEY);

  // 5d. A failed save shows a notice that stays on screen.
  await money.reload();
  await start(money, ['cfo'], { solo: true });
  await money.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await quarter(money, 'pause', 'access', 'coo');
  assert.match(await money.locator('#notice').innerText(), /could not save/);
  await act(money, 'step-end').click(); await act(money, 'next').click();
  assert.equal(await money.locator('#notice').isVisible(), true, 'the save warning stays after the next screen');
  await money.close();

  // 5e. Two tabs never silently overwrite each other.
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const tabA = await context.newPage(), tabB = await context.newPage();
  watch(tabA); watch(tabB);
  await tabA.goto(url); await tabB.goto(url);
  await start(tabA, ['ceo'], { solo: true });
  await quarter(tabA, 'divert', 'experience', 'cno'); await act(tabA, 'step-end').click(); await act(tabA, 'next').click();
  await tabB.locator('[data-action="resume"]').waitFor();   // B's welcome screen learns about A's game
  await start(tabB, ['cfo'], { solo: true });
  assert.equal(await tabB.locator('#dialog [data-action="confirm-start"]').count(), 1, 'tab B asks before replacing the saved game');
  await act(tabB, 'confirm-start').click();
  await tabA.locator('#notice [data-action="take-newest"]').waitFor();
  const before = await tabA.evaluate(key => JSON.parse(localStorage.getItem(key)).seats.join(), KEY);
  await quarter(tabA, 'partner', 'staff', 'cpo');
  assert.equal(await tabA.evaluate(key => JSON.parse(localStorage.getItem(key)).seats.join(), KEY), before, 'tab A did not overwrite tab B’s newer game');
  await act(tabA, 'take-newest').click();
  await tabA.locator('.proposals').waitFor();
  assert.equal(await tabA.locator('.board .seat').getAttribute('data-role'), 'cfo', 'tab A opened the newest game');
  await context.close();

  // 5f. An earlier choice that comes back is flagged on the card before the vote.
  const echo = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  watch(echo);
  await echo.goto(url);
  await start(echo, ['coo'], { solo: true });
  for (const option of ['divert', 'partner', 'listen']) { await quarter(echo, option); await act(echo, 'step-end').click(); await act(echo, 'next').click(); }
  assert.match(await echo.locator('[data-option="aid"] .p-line.echo').innerText(), /Q1 choice comes back/);
  assert.equal(await echo.locator('.p-line.echo').count(), 1, 'only the card that echoes is flagged');
  await echo.close();

  // 5g. Round-2 fixes.
  // Blocked storage: Exit then Continue resumes the year kept in this tab; New game asks first.
  const blocked = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  watch(blocked);
  await blocked.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
  await blocked.goto(url);
  await start(blocked, ['coo'], { solo: true });
  await quarter(blocked, 'pause', 'access', 'coo'); await act(blocked, 'step-end').click(); await act(blocked, 'next').click();
  await act(blocked, 'leave').click();
  await act(blocked, 'resume').click();
  await blocked.locator('.proposals').waitFor();
  assert.match(await blocked.locator('.crisis .kicker').innerText(), /Q2/, 'Continue resumes the unsaved year from this tab');
  await act(blocked, 'leave').click();
  await start(blocked, ['cfo'], { solo: true });
  assert.equal(await blocked.locator('#dialog [data-action="confirm-start"]').count(), 1, 'New game asks before dropping the unsaved year');
  await blocked.close();

  // A save that starts failing: Continue keeps the newest decisions and the warning stays.
  const quota = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  watch(quota);
  await quota.goto(url);
  await start(quota, ['coo'], { solo: true });
  await quarter(quota, 'pause', 'access', 'coo'); await act(quota, 'step-end').click(); await act(quota, 'next').click();
  await quota.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await quarter(quota, 'cancel', 'access', 'coo'); await act(quota, 'step-end').click(); await act(quota, 'next').click();
  await act(quota, 'leave').click();
  assert.match(await quota.locator('.resume').innerText(), /2 of 4/);
  await act(quota, 'resume').click();
  assert.match(await quota.locator('.crisis .kicker').innerText(), /Q3/, 'Continue resumes the newest, unsaved decisions');
  assert.match(await quota.locator('#notice').innerText(), /could not save/, 'the save warning stays while saving is off');
  await quota.close();

  // Two tabs: "Keep this tab's game" holds, and the other tab is warned rather than overwriting it.
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const older = await ctx.newPage(), newer = await ctx.newPage();
  watch(older); watch(newer);
  await older.goto(url); await newer.goto(url);
  await start(older, ['ceo'], { solo: true });
  await quarter(older, 'divert', 'experience', 'cno'); await act(older, 'step-end').click(); await act(older, 'next').click();
  // The other tab's start screen updates without losing what has been ticked there.
  await newer.locator('.role-card:has(input[value="cfo"])').click();
  await newer.locator('input[name="warmup"]').check();
  await quarter(older, 'partner', 'staff', 'cpo');
  await newer.locator('[data-action="resume"]').waitFor();
  assert.equal(await newer.locator('input[name="seat"][value="cfo"]').isChecked(), true, 'a save in another tab keeps the ticked seats');
  assert.equal(await newer.locator('input[name="warmup"]').isChecked(), true, 'and the warm-up box');
  await newer.locator('input[name="warmup"]').uncheck();
  await newer.locator('#start-form button[type="submit"]').click();
  await act(newer, 'confirm-start').click();
  await newer.locator('.proposals').waitFor();
  await older.locator('#notice [data-action="take-over"]').waitFor();
  await act(older, 'take-over').click();
  const kept = await older.evaluate(key => JSON.parse(localStorage.getItem(key)).seats.join(), KEY);
  assert.equal(kept, 'ceo', 'take-over saves this tab’s game');
  await newer.locator('#notice [data-action="take-newest"]').waitFor();   // the newer tab is told, not silently overwritten
  await quarter(newer, 'agency', 'staff', 'cpo');
  assert.equal(await newer.evaluate(key => JSON.parse(localStorage.getItem(key)).seats.join(), KEY), 'ceo', 'the other tab does not undo the take-over');
  // Exit clears the conflict notice; nothing on the start screen throws.
  await act(newer, 'leave').click();
  assert.equal(await newer.locator('#notice').isVisible(), false, 'Exit clears the conflict notice');
  await ctx.close();

  // Same game in two tabs, one save ahead: "Keep this tab's game" still warns the other tab.
  const same = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const tab1 = await same.newPage(), tab2 = await same.newPage();
  watch(tab1); watch(tab2);
  await tab1.goto(url);
  await start(tab1, ['ceo'], { solo: true });
  await quarter(tab1, 'agency', 'staff', 'cpo'); await act(tab1, 'step-end').click(); await act(tab1, 'next').click();
  await tab2.goto(url); await act(tab2, 'resume').click(); await tab2.locator('.proposals').waitFor();
  await quarter(tab2, 'beds', 'staff', 'cpo');                       // tab 2 is now one save ahead
  await tab1.locator('#notice [data-action="take-over"]').waitFor();
  await act(tab1, 'take-over').click();                              // tab 1 keeps its game
  assert.equal(await tab1.evaluate(key => JSON.parse(localStorage.getItem(key)).minutes.length, KEY), 1, 'take-over stores tab 1’s game');
  await tab2.locator('#notice [data-action="take-newest"]').waitFor();   // tab 2 is told
  await act(tab2, 'step-end').click(); await act(tab2, 'next').click();
  assert.equal(await tab2.evaluate(key => JSON.parse(localStorage.getItem(key)).minutes.length, KEY), 1, 'tab 2 does not undo the take-over');
  await same.close();

  // Lock-in at 1366×768: after tapping a bar, every reviewer portrait is visible without scrolling.
  const lock = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  watch(lock);
  await lock.goto(url);
  await act(lock, 'all-seats').click();
  await lock.locator('#start-form button[type="submit"]').click();
  await lock.locator('[data-option="agency"]').click();
  await act(lock, 'lock').click();
  await lock.locator('#dialog [data-action="predict"][data-metric="staff"]').click();
  const footer = await lock.locator('#dialog .modal-actions').boundingBox();
  for (const box of await lock.locator('#dialog .owner').evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }))) {
    assert.ok(box.top >= 0 && box.bottom <= footer.y + 1, `reviewer portraits are visible above the footer (${JSON.stringify(box)}, footer at ${footer.y})`);
  }
  // Gold buttons show a dark focus ring.
  await lock.keyboard.press('Escape');
  await lock.locator('.vote-lock').focus(); await lock.keyboard.press('Shift+Tab'); await lock.keyboard.press('Tab');
  assert.equal(await lock.evaluate(() => getComputedStyle(document.activeElement).outlineColor), 'rgb(11, 16, 32)', 'gold buttons get a navy focus ring');
  await lock.close();

  await browser.close();
  assert.deepEqual(errors, [], 'no console errors');
  assert.deepEqual(remote, [], 'no network requests: the game is fully offline');
  console.log('browser smoke test passed');
})().catch(error => { console.error(error); process.exit(1); });
