'use strict';

// Controller: owns state, saving, events and focus. Views are pure templates.
(() => {
  const { quarters, roles, metrics, questions, rules } = Northbrook.content;
  const E = Northbrook.engine;
  const V = Northbrook.views;
  // v7 changed some numbers, so a game saved by an older build is not resumed with them.
  const KEY = 'trust-in-balance-v7';
  const FACIL_KEY = 'trust-in-balance-facilitator';
  const $ = selector => document.querySelector(selector);
  const game = $('#game'), dockHost = $('#action-dock'), dialog = $('#dialog'), dialogBody = $('#dialog-content'), status = $('#announcement'), notice = $('#notice');

  let storageOK = true;
  let state = null;          // persisted game
  let loadNote = '';         // why a stored game could not be continued
  let saved = load();
  let welcomeMode = 'group';
  let selected = '';         // option highlighted on the decision screen
  let draft = {};            // lock-in taps before committing
  let beat = 0;              // replay step on the report (-1 = quarter end)
  let compareId = '';
  let recall = null;         // practice quiz, not saved
  let maps = new Map();
  let quarterStart = Date.now();
  let timer = 0;
  let focusSeat = null;      // seat whose goals are shown under the board table
  let debriefTab = 'pages';

  // ---------- storage ----------
  // The save holds only the decisions; E.checkSave checks every field, that the fields
  // agree with each other, and that it was made with the same rules (fingerprint).
  function readStored() {
    let raw;
    try { raw = localStorage.getItem(KEY); } catch { storageOK = false; return null; }
    if (raw === null) return null;
    try { return JSON.parse(raw); } catch { return undefined; }
  }
  function load() {
    const data = readStored();
    loadNote = '';
    if (data === null) return null;
    const check = E.checkSave(data);
    if (check.ok) return data;
    loadNote = check.why === 'rules' ? 'A game saved with an earlier version of the rules can’t be continued here. Start a new year.' : 'A saved game here could not be read, so it was set aside. Start a new year.';
    return null;
  }
  // The game to offer on the start screen: the stored one, or, when this browser
  // can't save, the copy kept in this tab (so Exit never loses an unsaved year).
  const latest = () => storageOK ? load() : saved;
  // Each tab remembers which save it last wrote or loaded. Any other valid save in
  // storage, older or newer, means another tab has moved on: this tab stops saving
  // until the players choose which game to keep.
  let seen = null;
  // Every write carries its own id, so two tabs can never write the same stamp.
  const stamp = data => data ? `${data.startedAt}:${data.rev ?? 0}:${data.wid ?? ''}` : '';
  const writeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  function conflict() {
    if (!storageOK) return false;
    const stored = readStored();
    return !!stored && E.checkSave(stored).ok && stamp(stored) !== stamp(seen);
  }
  function showNotice(kind) {
    const text = {
      failed: 'This browser could not save the game. Keep this tab open: closing it loses the year.',
      conflict: 'This game has moved on in another tab or window. To avoid two games overwriting each other, this tab has stopped saving.',
    }[kind];
    notice.innerHTML = `<p>${text}</p>${kind === 'conflict' ? '<div><button type="button" class="btn gold small" data-action="take-newest">Open the newest game</button><button type="button" class="btn ghost small" data-action="take-over">Keep this tab’s game</button></div>' : ''}`;
    notice.dataset.kind = kind;
    notice.hidden = false;
  }
  function clearNotice() { notice.hidden = true; notice.innerHTML = ''; delete notice.dataset.kind; }
  // Leaving a game ends a conflict (there is nothing left to save); a save failure stays.
  const clearConflict = () => { if (notice.dataset.kind === 'conflict') clearNotice(); };
  function save(force = false) {
    if (!storageOK) { saved = structuredClone(state); return; }
    if (!force && (notice.dataset.kind === 'conflict' || conflict())) { showNotice('conflict'); return; }
    const stored = readStored();
    state.rev = Math.max(state.rev ?? 0, stored?.startedAt === state.startedAt ? stored.rev ?? 0 : 0) + 1;
    state.rules = E.fingerprint;
    state.wid = writeId();
    saved = structuredClone(state);
    try { localStorage.setItem(KEY, JSON.stringify(saved)); seen = { startedAt: saved.startedAt, rev: saved.rev, wid: saved.wid }; } catch { storageOK = false; showNotice('failed'); }
  }
  function adopt(data) { state = structuredClone(data); seen = storageOK ? { startedAt: data.startedAt, rev: data.rev ?? 0, wid: data.wid } : seen; }
  // Redraw the start screen for a save made elsewhere, keeping what has been filled in.
  function refreshWelcome() {
    const form = game.querySelector('#start-form');
    const kept = form ? [...form.querySelectorAll('input')].map(input => [input.name, input.value, input.checked]) : [];
    const active = document.activeElement?.closest?.('#start-form input');
    saved = latest(); render(false);
    for (const input of game.querySelectorAll('#start-form input')) {
      const match = kept.find(([name, value]) => name === input.name && value === input.value);
      if (match) input.checked = match[2];
      if (active && active.name === input.name && active.value === input.value) input.focus();
    }
  }
  window.addEventListener('storage', event => {
    if (event.key !== KEY && event.key !== null) return;
    if (!state) { if (!recall) refreshWelcome(); else saved = latest(); return; }
    if (conflict()) showNotice('conflict');
  });
  // Plain-font toggle for readers who find pixel type hard work.
  let plain = false;
  try { plain = localStorage.getItem(FACIL_KEY + '-font') === 'plain'; } catch { /* ignore */ }
  function applyFont() {
    document.body.classList.toggle('plain-font', plain);
    $('#font-btn').setAttribute('aria-pressed', String(plain));
    for (const b of document.querySelectorAll('[data-font]')) b.setAttribute('aria-pressed', String((b.dataset.font === 'plain') === plain));
  }
  function setFont(on) {
    plain = on; applyFont();
    try { localStorage.setItem(FACIL_KEY + '-font', plain ? 'plain' : 'pixel'); } catch { /* ignore */ }
    status.textContent = plain ? 'Plain font on.' : 'Pixel font on.';
  }
  let facilitatorOn = false;
  try { facilitatorOn = localStorage.getItem(FACIL_KEY) === 'on'; } catch { /* ignore */ }
  function setFacilitator(on) {
    facilitatorOn = on;
    document.body.classList.toggle('facilitator', on);
    $('#facil-btn').setAttribute('aria-pressed', String(on));
    try { localStorage.setItem(FACIL_KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
    status.textContent = on ? 'Facilitator mode on.' : 'Facilitator mode off.';
  }

  // ---------- rendering ----------
  const rounds = () => state ? E.history(state.minutes) : [];

  function render(focus = true) {
    try { draw(focus); } catch (error) {
      // A game that can't be drawn is set aside rather than leaving a broken screen.
      if (!state) throw error;
      state = null; recall = null; selected = ''; if (dialog.open) dialog.close();
      loadNote = 'That game could not be opened, so it was set aside. Start a new year.';
      draw(focus);
    }
  }
  function draw(focus) {
    const all = rounds();
    const phase = state?.phase;
    dockHost.innerHTML = '';
    document.body.classList.toggle('has-dock', phase === 'decision' && !recall);
    document.body.classList.toggle('in-report', phase === 'report' && !recall);
    $('#exit-btn').hidden = !(state || recall);
    $('#journal-btn').hidden = !state || !all.length || !!recall;

    if (recall) {
      game.innerHTML = recall.finished
        ? `<div class="wrap narrow"><section class="paper quiz-paper"><div class="eyebrow">PRACTICE DONE</div><h1>Your practice score</h1>${V.quizScore('recall', recall.answers)}<div class="actions"><button type="button" class="button primary" data-action="recall-done">Done</button></div></section></div>`
        : V.quiz('recall', recall.answers, recall.locked);
    } else if (!state) {
      game.innerHTML = V.welcome(saved, storageOK, welcomeMode, loadNote);
    } else if (phase === 'baseline' || phase === 'transfer') {
      game.innerHTML = V.quiz(phase, state.answers[phase], state.quizLocked);
    } else if (phase === 'warmup-done') {
      game.innerHTML = V.warmupDone(state.answers.baseline);
    } else if (phase === 'decision') {
      game.innerHTML = V.decision(all.length, all, state, selected, quarterStart, focusSeat);
      dockHost.innerHTML = V.dock(all, selected);
    } else if (phase === 'report') {
      game.innerHTML = V.report(all, beat, state, compareId, focusSeat);
      status.textContent = V.beatText(all.at(-1), beat);
    } else if (phase === 'debrief') {
      game.innerHTML = V.debrief(all, state, focusSeat, debriefTab);
    }
    maps = Northbrook.pixel.mountAll(game, all.at(-1)?.closing ?? E.initial());
    applyFont();
    updateMaps(true);
    tickTimer();

    // Each new screen replaces the live region's text, so nothing stale is read out.
    if (phase !== 'report') status.textContent = game.querySelector('h1')?.textContent.trim() ?? '';
    if (focus) {
      window.scrollTo(0, 0);
      const target = game.querySelector('.feedback') || game.querySelector('h1') || game.querySelector('#dialogue [data-action="step-next"], #dialogue [data-action="next"]') || game;
      if (!target.matches('button, a, input')) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
  }

  // Push the current numbers and scene into the hospital map(s) and overlay.
  function updateMaps(restart = false) {
    if (!state) return;
    const all = rounds();
    for (const [id, map] of maps) {
      let view;
      if (state.phase === 'decision') {
        const q = quarters[all.length];
        view = { snapshot: all.at(-1)?.closing ?? E.initial(), zone: q.zone, dressing: q.dressing, scene: null, done: false };
      } else if (state.phase === 'report') {
        const round = all.at(-1), q = quarters[round.index], option = E.optionFor(round.index, round.minute.choice);
        const group = beat >= 0 ? E.beats(round)[beat] : null;
        const floaters = group ? Object.entries(group.effects).filter(([, c]) => c).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([m, c]) => ({ text: `${metrics.find(x => x.id === m).label} ${V.delta(m, c)}`, good: c > 0 })) : [];
        view = { snapshot: group ? group.snapshot : round.closing, zone: Northbrook.pixel.SCENES[option.scene]?.zone ?? q.zone, dressing: q.dressing,
          signText: group && group.kind !== 'decision' ? V.beatNames[group.kind].toUpperCase() : null,
          scene: option.scene, done: beat === -1 || (group && group.kind !== 'decision'), restart: restart && beat === 0, floaters,
          caption: group ? V.beatNames[group.kind] : `End of Q${round.index + 1}` };
      } else {
        const level = all.length === quarters.length ? E.verdict(all, state.seats).level : 1;
        view = { snapshot: all.at(-1)?.closing ?? E.initial(), zone: null, dressing: level >= 2 ? 'celebrate' : 'inspect', scene: null, caption: 'Northbrook at year-end' };
      }
      map.set(view);
      const frame = game.querySelector(`[data-map="${id}"]`)?.closest('.map-frame');
      const zone = state.phase === 'report' && beat === 0 ? Northbrook.pixel.ZONES[view.zone] : null;
      view.zoom = zone;
      if (frame) {
        frame.classList.toggle('zoomed', !!zone);
        if (zone) frame.style.setProperty('--zx', `${((zone.x + zone.w / 2) / Northbrook.pixel.COLS * 100).toFixed(1)}%`), frame.style.setProperty('--zy', `${((zone.y + zone.h / 2) / Northbrook.pixel.ROWS * 100).toFixed(1)}%`);
      }
      const overlay = V.mapOverlay(view);
      if (state.phase === 'debrief') overlay.sign = null; // the inspection card carries the headline
      const sign = $(`#${id}-sign`);
      if (sign) { sign.hidden = !overlay.sign; if (overlay.sign) { sign.textContent = overlay.sign.text; sign.setAttribute('style', overlay.sign.style); } }
      const moneyTag = $(`#${id}-money`); if (moneyTag) moneyTag.textContent = overlay.money;
      const floaters = $(`#${id}-floaters`); if (floaters) floaters.innerHTML = overlay.floaters;
      const desc = $(`#${id}-desc`); if (desc) desc.textContent = `Hospital map. ${overlay.description}`;
      const caption = $(`#${id}-caption`); if (caption && view.caption) caption.textContent = view.caption;
    }
  }

  function tickTimer() {
    clearInterval(timer);
    const el = $('#quarter-timer'), session = $('#session-timer');
    if (!el || !facilitatorOn) return;
    const clock = from => { const seconds = Math.max(0, Math.floor((Date.now() - from) / 1000)); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; };
    const update = () => {
      el.textContent = clock(quarterStart);
      if (session) session.textContent = clock(state?.startedAt ?? quarterStart);
    };
    update();
    timer = setInterval(update, 1000);
  }

  function refreshReport(focusAction) {
    // The step text goes to the page's live region: replaced nodes are not reliably read out.
    const current = rounds().at(-1);
    if (current) status.textContent = V.beatText(current, beat);
    // The end of the quarter adds the Gazette and panels, so re-render fully there.
    // Enter on the focused button goes on to the next quarter, as the key list says.
    if (beat === -1) { render(false); const target = game.querySelector('#dialogue [data-action="next"]') || game.querySelector('#narration'); target?.focus({ preventScroll: true }); return; }
    const all = rounds(), round = all.at(-1);
    const dlg = game.querySelector('#dialogue');
    // Leaving the quarter end (replay, back, or a step dot): the Gazette layout has no
    // step panels, so rebuild the page before patching it.
    if (!dlg || !$('#water-slot')) {
      render(false);
      const target = focusAction ? game.querySelector(`#dialogue [data-action="${focusAction}"]:not([disabled])`) : null;
      (target || game.querySelector('#dialogue [aria-current="step"]'))?.focus({ preventScroll: true });
      return;
    }
    const groups = E.beats(round);
    dlg.outerHTML = V.dialogue(round, beat);
    Northbrook.pixel.portraits(game.querySelector('#dialogue'));
    $('#hud-slot').innerHTML = V.hud({ snapshot: groups[beat].snapshot, change: groups[beat].effects, title: `Step ${beat + 1} of ${groups.length + 1}` });
    $('#water-slot').innerHTML = V.waterfall(round, beat);
    updateMaps(true);
    const target = focusAction ? game.querySelector(`#dialogue [data-action="${focusAction}"]:not([disabled])`) : null;
    (target || game.querySelector('#dialogue [aria-current="step"]'))?.focus({ preventScroll: true });
  }

  // A double-click on a button that opens a dialog lands its second click on the
  // backdrop; ignore backdrop clicks for a moment so the dialog doesn't shut at once.
  let dialogOpenedAt = 0;
  function openDialog(markup, focusSelector) {
    if (!dialog.open) dialogOpenedAt = performance.now();
    dialogBody.innerHTML = markup;
    Northbrook.pixel.portraits(dialogBody);
    if (!dialog.open) dialog.showModal();
    const target = (focusSelector && dialogBody.querySelector(focusSelector)) || dialogBody.querySelector('h2');
    target.tabIndex = -1;
    target.focus();
  }

  function begin(settings) {
    clearConflict();
    state = { version: 3, rules: E.fingerprint, rev: 0, startedAt: Date.now(), mode: settings.mode, seats: settings.seats, phase: settings.warmup ? 'baseline' : 'decision', minutes: [], answers: { baseline: [], transfer: [] }, quizLocked: false };
    selected = ''; draft = {}; beat = 0; compareId = ''; quarterStart = Date.now();
    // Starting a new year replaces whatever is stored (the players said so, or there was nothing).
    enterGame(); save(true); render();
  }
  // The browser's Back button returns to the welcome screen (the game is saved)
  // instead of leaving the page.
  function enterGame() { if (!history.state?.inGame) history.pushState({ inGame: true }, ''); }
  window.addEventListener('popstate', () => { if (state || recall) { recall = null; state = null; selected = ''; clearConflict(); saved = latest(); if (dialog.open) dialog.close(); render(); } });
  function go(phase) { state.phase = phase; save(); render(); }

  // ---------- downloads and printing ----------
  function downloadMinutes() {
    const all = rounds();
    if (!all.length) return;
    const lines = ['NORTHBROOK GENERAL HOSPITAL · TRUST IN BALANCE · BOARD MINUTES', 'A fictional training game.', `Board: ${state.seats.map(id => roles.find(r => r.id === id).label).join(', ')}`, ''];
    for (const round of all) {
      const option = E.optionFor(round.index, round.minute.choice), call = E.prediction(round, round.minute.prediction);
      lines.push(`Q${round.index + 1} · ${quarters[round.index].short}`, `Decision: ${option.title} (${V.effectText({ budget: E.cost(round.index, option.id).now })})`,
        `Expected biggest hit: ${metrics.find(m => m.id === round.minute.prediction).label} · actual: ${metrics.find(m => m.id === call.worst.id).label} (${call.verdict})`,
        `Review owner: ${roles.find(r => r.id === round.minute.owner).label}`, `Outcome: ${option.outcome}`,
        'End of quarter: ' + metrics.map(m => `${m.label} ${V.value(m.id, round.closing[m.id])}`).join(' | '));
      if (round.breaches.length) lines.push(`RED LINE BROKEN: ${round.breaches.join(', ')}`);
      lines.push('');
    }
    if (all.length === quarters.length) {
      const result = E.verdict(all, state.seats);
      lines.push(`YEAR-END RATING: ${result.rating}`, `${result.headline.title}. ${result.headline.sentence}`, '');
      for (const card of result.cards) lines.push(`${card.role.label}: ${card.score}%`, ...card.results.map(item => `  ${item.met ? 'Met' : 'Missed'}: ${item.label}`));
      lines.push('', `Ongoing costs handed to next year: ${V.money(E.recurring(all))} a quarter`);
    }
    const url = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'trust-in-balance-minutes.txt' });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Minutes downloaded.';
  }
  function printCards() {
    const area = $('#print-area');
    area.innerHTML = V.roleCards();
    Northbrook.pixel.portraits(area);
    document.body.classList.add('printing-cards');
    window.print();
    setTimeout(() => document.body.classList.remove('printing-cards'), 500);
  }

  // ---------- events ----------
  let pending = null;        // new-game settings waiting for "replace the saved game?"
  document.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    if (form.id === 'start-form') {
      const data = new FormData(form);
      const seats = data.getAll('seat').filter(id => roles.some(role => role.id === id));
      const settings = { mode: data.get('mode') === 'solo' ? 'solo' : 'group', seats, warmup: data.has('warmup') };
      if (!seats.length) { const error = $('#seat-error'); error.hidden = false; form.querySelector('input[name="seat"]').focus(); return; }
      saved = latest();   // another tab may have saved since this screen was drawn
      if (saved) { pending = settings; openDialog(V.confirmNew()); } else begin(settings);
    } else if (form.id === 'quiz-form') {
      const answer = new FormData(form).get('answer');
      if (answer !== null) answerQuiz(Number(answer));
    }
  });

  document.addEventListener('change', event => {
    const input = event.target;
    if (input.name === 'mode' && !state) { welcomeMode = input.value; render(false); game.querySelector(`input[name="mode"][value="${welcomeMode}"]`).focus(); }
    if (input.name === 'seat') $('#seat-error').hidden = true;
    if (input.name === 'answer') { const submit = $('#quiz-submit'); if (submit) submit.disabled = false; }
  });

  function answerQuiz(answer) {
    if (recall && !recall.locked) { recall.answers.push(answer); recall.locked = true; render(); return; }
    if (!state || state.quizLocked || !['baseline', 'transfer'].includes(state.phase)) return;
    state.answers[state.phase].push(answer);
    state.quizLocked = true;
    save(); render();
  }
  function nextQuestion() {
    if (recall?.locked) { recall.locked = false; recall.finished = recall.answers.length === questions.recall.length; render(); return; }
    if (!state?.quizLocked) return;
    state.quizLocked = false;
    const kind = state.phase, done = state.answers[kind].length === questions[kind].length;
    if (kind === 'baseline') go(done ? 'warmup-done' : 'baseline');
    else if (done) { debriefTab = 'check'; go('debrief'); $('#learning')?.scrollIntoView({ block: 'center' }); }
    else go('transfer');
  }

  document.addEventListener('click', event => {
    const control = event.target.closest('[data-action]');
    if (!control || control.disabled) return;
    const action = control.dataset.action;
    const all = rounds();
    switch (action) {
      case 'close': dialog.close(); break;
      case 'guide': openDialog(V.guide()); break;
      case 'guide-roles': openDialog(V.guide('roles'), '#roles-help'); break;
      case 'glossary': openDialog(V.glossaryDialog()); break;
      case 'facilitator-notes': openDialog(V.facilitatorNotes()); break;
      case 'facilitator-toggle': setFacilitator(!facilitatorOn); if (dialog.open) dialog.close(); tickTimer(); break;
      case 'print-cards': printCards(); break;
      case 'journal': if (state) openDialog(V.journal(all, state.seats)); break;
      case 'download': downloadMinutes(); break;
      case 'board-pack': if (state?.phase === 'decision') openDialog(V.boardPack(all.length, all)); break;
      case 'font-pixel': case 'font-plain': setFont(action === 'font-plain'); break;
      case 'all-seats': for (const box of game.querySelectorAll('input[name="seat"]')) box.checked = true; $('#seat-error').hidden = true; break;
      // A game saved mid-replay picks up at the start of that quarter's replay.
      case 'take-newest': {
        clearConflict(); const newest = load(); saved = newest;
        if (!newest) { state = null; render(); break; }
        adopt(newest); selected = ''; draft = {}; beat = state.phase === 'report' ? 0 : -1; compareId = ''; quarterStart = Date.now(); if (dialog.open) dialog.close(); enterGame(); render(); break;
      }
      case 'take-over': clearConflict(); if (state) save(true); break;
      case 'resume': saved = latest(); if (!saved) { render(); break; } clearConflict(); adopt(saved); selected = ''; beat = state.phase === 'report' ? 0 : -1; compareId = ''; quarterStart = Date.now(); enterGame(); render(); break;
      case 'confirm-start': { const settings = pending; pending = null; dialog.close(); if (settings) begin(settings); break; }
      // Leaving goes back one history step, so Back and Exit never pile up entries.
      case 'leave': if (history.state?.inGame) history.back(); else { recall = null; state = null; selected = ''; clearConflict(); saved = latest(); render(); } break;
      case 'skip-warmup': if (state?.phase === 'baseline') { state.answers.baseline = []; state.quizLocked = false; quarterStart = Date.now(); go('decision'); } break;
      case 'begin-year': quarterStart = Date.now(); go('decision'); break;
      case 'quiz-next': nextQuestion(); break;
      case 'transfer': if (state?.phase === 'debrief') go('transfer'); break;
      case 'recall': recall = { answers: [], locked: false, finished: false }; render(); break;
      case 'recall-done': recall = null; render(); break;
      case 'again': debriefTab = 'pages'; begin({ mode: state.mode, seats: state.seats, warmup: false }); break;
      case 'choose':
        if (state?.phase !== 'decision') break;
        selected = control.dataset.option;
        // Update the cards in place: their pictures don't change, so nothing is redrawn.
        for (const card of game.querySelectorAll('.proposal')) {
          const on = card.dataset.option === selected;
          card.classList.toggle('selected', on); card.setAttribute('aria-pressed', String(on));
          card.querySelector('.picked-flag')?.remove(); card.querySelector('.p-react')?.remove();
          card.querySelector('.breach-flag')?.remove();
          if (on) { card.querySelector('.thumb').insertAdjacentHTML('beforeend', V.selectedFlags(E.moneyAfter(all, selected).breaks)); card.querySelector('.p-body').insertAdjacentHTML('beforeend', V.reactions(all.length, selected, state.seats)); }
        }
        $('#status-slot').innerHTML = V.decisionHud(all, selected);
        game.querySelector('.vote-head').outerHTML = V.voteHead(all, selected);
        $('#board-slot').innerHTML = V.boardTable(state.seats, all, { stances: E.stances(all.length, selected), focus: focusSeat });
        Northbrook.pixel.portraits($('#board-slot'));
        dockHost.innerHTML = V.dock(all, selected);
        game.querySelector(`[data-option="${selected}"]`).focus({ preventScroll: true });
        status.textContent = `${E.optionFor(all.length, selected).title} selected.`;
        break;
      case 'lock': if (selected) { draft = {}; openDialog(V.lockIn(all, selected, draft, state.seats)); } break;
      case 'seat': {
        focusSeat = control.dataset.role;
        const slot = control.closest('#board-slot') || control.closest('.board')?.parentElement;
        const final = state?.phase === 'debrief';
        const stances = state?.phase === 'decision' && selected ? E.stances(all.length, selected) : null;
        if (slot) { slot.innerHTML = V.boardTable(state.seats, all, { stances, focus: focusSeat, final }); Northbrook.pixel.portraits(slot); slot.querySelector(`[data-role="${focusSeat}"]`)?.focus(); }
        break;
      }
      case 'tab': debriefTab = control.dataset.tab; render(false); game.querySelector(`[data-tab="${debriefTab}"]`)?.focus(); break;
      case 'predict': case 'owner':
        draft[action === 'predict' ? 'prediction' : 'owner'] = action === 'predict' ? control.dataset.metric : control.dataset.role;
        openDialog(V.lockIn(all, selected, draft, state.seats), `[data-action="${action}"][aria-pressed="true"]`);
        // After the bar, bring the reviewer row into view (on a laptop it sits below the fold).
        if (action === 'predict' && !draft.owner) dialogBody.querySelector('.owner-row')?.scrollIntoView({ block: 'center' });
        break;
      case 'commit':
        if (!(selected && draft.prediction && draft.owner) || state.phase !== 'decision') break;
        state.minutes.push({ choice: selected, prediction: draft.prediction, owner: draft.owner });
        selected = ''; draft = {}; beat = 0; compareId = '';
        dialog.close(); go('report');
        break;
      case 'beat': beat = Number(control.dataset.beat); refreshReport(); break;
      case 'step-next': { const n = E.beats(all.at(-1)).length; beat = beat >= 0 && beat < n - 1 ? beat + 1 : -1; refreshReport(beat === -1 ? 'beat-replay' : 'step-next'); break; }
      case 'step-back': beat = beat === -1 ? E.beats(all.at(-1)).length - 1 : Math.max(0, beat - 1); refreshReport('step-back'); break;
      case 'step-end': beat = -1; refreshReport('beat-replay'); break;
      case 'beat-replay': beat = 0; refreshReport('step-next'); break;
      case 'compare':
        compareId = control.dataset.option; $('#compare-body').innerHTML = V.compare(all, all.at(-1), compareId);
        Northbrook.pixel.thumbs($('#compare-body'), all.at(-1).closing); $(`#compare-body [data-option="${compareId}"]`)?.focus({ preventScroll: true });
        $('#compare-body .diverge')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); break;
      case 'next':
        if (state?.phase !== 'report') break;
        quarterStart = Date.now(); beat = 0; compareId = '';
        go(state.minutes.length === quarters.length ? 'debrief' : 'decision');
        break;
    }
  });

  // Facilitator hotkeys: A–D pick, Enter locks in, → next step, ← back, S skip, F facilitator mode.
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const target = event.target;
    if (target.closest?.('input, textarea, select, [contenteditable]')) return;
    const key = event.key.toLowerCase(), phase = state?.phase;
    const press = selector => { const el = document.querySelector(selector); if (el && !el.disabled) { event.preventDefault(); el.click(); return true; } return false; };
    if (dialog.open) {
      // Lock-in dialog: 1–5 pick the bar, Q–Y pick the reviewer, Enter locks in.
      if (!dialog.querySelector('[data-action="commit"]')) return;
      const bar = '123456789'.slice(0, metrics.length - 1).indexOf(key), owner = 'qwertyuiop'.slice(0, roles.length).indexOf(key);
      if (bar >= 0) press(`#dialog .stats li:nth-child(${bar + 2}) .stat-pick`);
      else if (owner >= 0) press(`#dialog .owner-row .owner:nth-child(${owner + 1})`);
      else if (key === 'enter' && (!target.closest('button, a') || target.closest('.stat-pick[aria-pressed="true"], .owner[aria-pressed="true"]'))) press('#dialog [data-action="commit"]');
      return;
    }
    if (key === 'f') { press('#facil-btn'); return; }
    if (phase === 'decision') {
      const n = 'abcdefgh'.slice(0, quarters[state.minutes.length].options.length).indexOf(key);
      if (n >= 0) { press(`.proposals .proposal:nth-child(${n + 1})`); return; }
      if (key === 'enter' && (!target.closest('button, a') || target.closest('.proposal[aria-pressed="true"]'))) press('[data-action="lock"]');
    } else if (phase === 'report') {
      if (key === 'arrowright') press('[data-action="step-next"]');
      else if (key === 'n') press('[data-action="step-next"]') || press('[data-action="next"]');
      else if (key === 'arrowleft') press('[data-action="step-back"]');
      else if (key === 's') press('[data-action="step-end"]');
      else if (key === 'enter' && !target.closest('button, a')) press('[data-action="next"]');
    }
  });
  dialog.addEventListener('click', event => { if (event.target === dialog && performance.now() - dialogOpenedAt > 600) dialog.close(); });
  dialog.addEventListener('close', () => { pending = null; Northbrook.pixel.resume(); });
  $('#facil-btn').addEventListener('click', () => { setFacilitator(!facilitatorOn); tickTimer(); });
  window.addEventListener('afterprint', () => document.body.classList.remove('printing-cards'));

  $('#font-btn').addEventListener('click', () => setFont(!plain));
  applyFont();
  document.body.classList.toggle('facilitator', facilitatorOn);
  $('#facil-btn').setAttribute('aria-pressed', String(facilitatorOn));
  render(false);
})();
