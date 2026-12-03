'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
require('../src/content.js');
const E = require('../src/engine.js');
const { analyse } = require('../tools/balance.cjs');
const { metrics, quarters, roles, rules, questions, skills } = Northbrook.content;

const year = (...steps) => E.history(steps.map(([choice, prediction = 'access', owner = 'coo']) => ({ choice, prediction, owner })));

test('every quarter resolves in ledger order and each step balances', () => {
  const rounds = year(['agency'], ['beds'], ['briefing'], ['wellbeing']);
  for (const round of rounds) {
    const kinds = round.entries.map(entry => entry.kind);
    assert.equal(kinds[0], 'decision');
    assert.ok(kinds.indexOf('headwind') > kinds.lastIndexOf('carry'));
    for (const metric of metrics) {
      const total = round.entries.reduce((sum, entry) => sum + (entry.effects[metric.id] ?? 0), round.opening[metric.id]);
      assert.equal(round.closing[metric.id], total, `${metric.id} balances in Q${round.index + 1}`);
    }
  }
});

test('a commitment lands next quarter, then expires', () => {
  const [q1, q2, q3] = year(['agency'], ['cancel'], ['statement']);
  assert.deepEqual(q1.upcoming.map(item => item.title), ['Agency handover period']);
  const carried = q2.entries.find(entry => entry.label === 'Agency handover period');
  assert.equal(carried.source, 1);
  assert.equal(carried.effects.budget, -500);
  assert.ok(!q3.entries.some(entry => entry.label === 'Agency handover period'));
});

test('breaking a red line brings a regulator penalty next quarter and caps the rating', () => {
  const rounds = year(['agency'], ['beds'], ['plan'], ['wellbeing']);
  const broken = rounds.find(round => round.breaches.includes('budget'));
  assert.ok(broken, 'this expensive route breaks the money line');
  assert.ok(broken.upcoming.some(item => item.kind === 'regulator'));
  const next = rounds[broken.index + 1];
  if (next) assert.ok(next.entries.some(entry => entry.kind === 'regulator'));
  const result = E.verdict(rounds, roles.map(role => role.id));
  assert.ok(result.level <= 1, 'one breach caps the rating at Requires improvement');
  assert.match(result.headline.title, /money red line/);
});

test('a correct prediction earns foresight credit next quarter; a wrong one does not', () => {
  const plain = E.history([{ choice: 'discharge', prediction: 'trust', owner: 'ceo' }, { choice: 'cancel', prediction: 'trust', owner: 'ceo' }]);
  const call = E.prediction(plain[0], 'staff');
  assert.equal(call.verdict, 'hit');
  const credited = E.history([{ choice: 'discharge', prediction: 'staff', owner: 'cpo' }, { choice: 'cancel', prediction: 'trust', owner: 'ceo' }]);
  assert.ok(credited[0].upcoming.some(item => item.kind === 'foresight'));
  assert.equal(credited[1].closing.trust - plain[1].closing.trust, rules.foresight.effects.trust);
});

test('the reviewer is judged against the measure that actually took the biggest hit', () => {
  // Q1 agency: experience falls most. Calling access with the COO is a miss and the wrong person;
  // calling workforce but naming the Chief Nurse hedges: a miss, but the right person.
  const [wrong] = E.history([{ choice: 'agency', prediction: 'access', owner: 'coo' }]);
  assert.equal(E.prediction(wrong, 'access').worst.id, 'experience');
  assert.equal(E.rightOwner(wrong), false);
  const [hedge] = E.history([{ choice: 'agency', prediction: 'staff', owner: 'cno' }]);
  assert.notEqual(E.prediction(hedge, 'staff').verdict, 'hit');
  assert.equal(E.rightOwner(hedge), true);
});

const paths = quarters.reduce((prefixes, quarter) => prefixes.flatMap(prefix => quarter.options.map(option => [...prefix, option.id])), [[]]);
// Every biggest hit called, so the +2 credit lands whenever it can (as in real play).
function called(path) {
  const minutes = [];
  path.forEach((choice, i) => {
    minutes.push({ choice, prediction: 'access', owner: 'coo' });
    const worst = E.prediction(E.history(minutes)[i], 'access').worst;
    if (worst.change < 0) minutes[i] = { ...minutes[i], prediction: worst.id };
  });
  return E.history(minutes);
}

test('every quarter of every route has something to predict, with or without the credit', () => {
  for (const { years: n } of [analyse()]) assert.equal(n, 256);
  for (const path of paths) {
    for (const round of year(...path.map(id => [id]))) assert.notEqual(E.prediction(round, 'access').verdict, 'none');
    // With the credit, a final quarter can see no care measure fall; the credit
    // would only land next year, so nothing is lost and the screen says so.
    for (const round of called(path)) if (round.index < quarters.length - 1) assert.notEqual(E.prediction(round, 'access').verdict, 'none', path.join('>'));
  }
});

test('counterfactuals share the opening position and prior commitments, and never mutate history', () => {
  const rounds = year(['agency'], ['partner']);
  const copy = structuredClone(rounds);
  const alt = E.counterfactual(rounds, 1, 'cancel');
  assert.deepEqual(alt.opening, rounds[1].opening);
  assert.equal(alt.entries.find(entry => entry.kind === 'carry').label, 'Agency handover period');
  assert.deepEqual(rounds, copy);
  assert.throws(() => E.resolve(0, E.initial(), [], 'nope'), RangeError);
});

test('money goals use the forecast, so committed costs count straight away', () => {
  const rounds = year(['agency']);
  assert.equal(E.forecast(rounds[0]), rounds[0].closing.budget - 500);
  const live = E.scoreRole('cfo', rounds, false).results[0];
  assert.equal(live.value, E.forecast(rounds[0]));
});

test('never-below goals lock once missed, and nothing is locked before the first decision', () => {
  for (const role of roles) assert.ok(E.scoreRole(role.id, [], false).results.every(item => item.status !== 'missed'), `${role.id} starts unlocked`);
  const rounds = year(['discharge'], ['beds']);
  const md = E.scoreRole('md', rounds, false).results[0];
  if (!md.met) assert.equal(md.status, 'missed');
});

test('objective labels are generated from the numbers', () => {
  for (const role of roles) for (const item of E.scoreRole(role.id, [], false).results) {
    const shown = item.metric === 'budget' || item.metric === 'recurring' ? E.money(item.target) : String(item.target);
    assert.ok(item.label.includes(shown), `${role.id}: "${item.label}" shows ${shown}`);
  }
});

test('the balance design checks all pass, with no calls and with every call right', () => {
  for (const calls of ['none', 'perfect']) {
    const report = analyse({ calls });
    for (const [name, ok] of Object.entries(report.checks)) assert.ok(ok, `${calls}: ${name}`);
  }
});

test('money prints exactly: no rounding onto a target or the red line', () => {
  assert.deepEqual([0, 250, -400, 1000, -1250, -3550, -4950, -5000].map(E.signed), ['£0', '+£250k', '−£400k', '+£1.0m', '−£1.25m', '−£3.55m', '−£4.95m', '−£5.0m']);
  const parse = text => (text.startsWith('−') ? -1 : 1) * (text.endsWith('m') ? Math.round(parseFloat(text.replace(/[^\d.]/g, '')) * 1000) : Number(text.replace(/[^\d]/g, '')));
  for (const path of paths) for (const round of year(...path.map(id => [id]))) {
    for (const amount of [round.opening.budget, round.closing.budget, ...round.entries.map(entry => entry.effects.budget || 0)]) assert.equal(parse(E.signed(amount)) || 0, amount);
  }
});

test('the money projection before the vote equals what the quarter then does', () => {
  for (const path of paths.filter((_, i) => i % 3 === 0)) {
    const rounds = year(...path.map(id => [id]));
    for (let q = 0; q < quarters.length; q++) for (const option of quarters[q].options) {
      const m = E.moneyAfter(rounds.slice(0, q), option.id);
      const real = E.history([...path.slice(0, q), option.id].map(choice => ({ choice })))[q];
      assert.equal(m.after, real.closing.budget);
      assert.equal(m.breaks, real.breaches.includes('budget'));
    }
  }
  // The reviewer's year: £600k of room, a £1.3m card. The breach is visible before the vote.
  const rounds = year(['agency'], ['virtual'], ['briefing']);
  const m = E.moneyAfter(rounds, 'wellbeing');
  assert.ok(m.breaks && m.after < -5000);
});

test('"On this course" shows only ratings a real choice can still reach', () => {
  for (const done of [2, 3]) for (const prefix of paths.filter((path, i) => i % (done === 2 ? 16 : 4) === 0).map(path => path.slice(0, done))) {
    const rounds = year(...prefix.map(id => [id]));
    const range = E.reachable(rounds, roles.map(role => role.id));
    // Brute force: every remaining decision with every possible call.
    let levels = [];
    let tails = [[]];
    for (let q = done; q < quarters.length; q++) tails = tails.flatMap(tail => quarters[q].options.flatMap(option => metrics.filter(m => m.id !== 'budget').map(m => [...tail, { choice: option.id, prediction: m.id, owner: 'coo' }])));
    for (const tail of tails) levels.push(E.verdict(E.history([...rounds.map(round => round.minute), ...tail]), roles.map(role => role.id)).level);
    assert.equal(range.best.level, Math.max(...levels), prefix.join('>'));
    assert.equal(range.worst.level, Math.min(...levels), prefix.join('>'));
  }
});

test('a red line broken at the end of Q2 can be lifted back in Q3, and the memo names only real fixes', () => {
  const rounds = year(['pause'], ['cancel']);
  assert.ok(rounds[1].breaches.includes('access'));
  const ahead = E.linesAhead(rounds).find(item => item.line.id === 'access');
  assert.ok(ahead.broken && ahead.keepers.some(option => option.id === 'plan'));
  for (const path of paths) for (let n = 1; n < quarters.length; n++) {
    const prefix = path.slice(0, n), rounds = year(...prefix.map(id => [id]));
    for (const item of E.linesAhead(rounds)) for (const option of quarters[n].options) {
      const closes = E.history([...prefix, option.id].map(choice => ({ choice })))[n].closing[item.line.metric];
      assert.equal(item.keepers.includes(option), closes >= item.line.min);
    }
  }
});

test('Outstanding needs every never-below line held', () => {
  for (const path of paths) {
    const result = E.verdict(year(...path.map(id => [id])), roles.map(role => role.id));
    if (result.floorsBroken) assert.ok(result.level < 3, path.join('>'));
  }
});

test('saves: only valid, self-consistent saves made with these rules are accepted', () => {
  const good = { version: 3, rules: E.fingerprint, rev: 4, startedAt: 1, mode: 'group', seats: ['ceo', 'cfo'], phase: 'decision', minutes: [{ choice: 'agency', prediction: 'staff', owner: 'cpo' }], answers: { baseline: [], transfer: [] }, quizLocked: false };
  assert.ok(E.checkSave(good).ok);
  const full = [0, 1, 2, 3].map(i => ({ choice: quarters[i].options[0].id, prediction: 'staff', owner: 'cpo' }));
  const bad = {
    'old rules': { ...good, rules: 'x' }, 'no rules': { ...good, rules: undefined }, 'bad version': { ...good, version: 2 },
    'unknown seat': { ...good, seats: ['ceo', 'boss'] }, 'repeated seat': { ...good, seats: ['ceo', 'ceo'] }, 'solo with two seats': { ...good, mode: 'solo' },
    'unknown choice': { ...good, minutes: [{ choice: 'nope', prediction: 'staff', owner: 'cpo' }] }, 'money prediction': { ...good, minutes: [{ choice: 'agency', prediction: 'budget', owner: 'cpo' }] },
    'decision after the year': { ...good, minutes: full }, 'report with nothing played': { ...good, phase: 'report', minutes: [] },
    'transfer done but unlocked': { ...good, phase: 'transfer', minutes: full, answers: { baseline: [], transfer: [0, 0, 0, 0] } },
    'baseline locked with no answers': { ...good, phase: 'baseline', minutes: [], quizLocked: true },
    'warm-up done early': { ...good, phase: 'warmup-done', minutes: [], answers: { baseline: [0], transfer: [] } },
    'answer out of range': { ...good, phase: 'baseline', minutes: [], answers: { baseline: [7], transfer: [] }, quizLocked: true },
    'locked quiz in a decision': { ...good, quizLocked: true },
  };
  for (const [name, data] of Object.entries(bad)) assert.equal(E.checkSave(data).ok, false, name);
  assert.equal(E.checkSave({ ...good, rules: 'x' }).why, 'rules');
  assert.ok(E.checkSave({ ...good, wid: 'abc' }).ok);
  assert.equal(E.checkSave({ ...good, wid: 7 }).ok, false, 'write id must be text');
  assert.ok(E.checkSave({ ...good, phase: 'debrief', minutes: full }).ok);
  assert.ok(E.checkSave({ ...good, phase: 'transfer', minutes: full, answers: { baseline: [], transfer: [0, 1] }, quizLocked: true }).ok);
});

test('content: card tags match their effects, and every cross-reference exists', () => {
  for (const [q, quarter] of quarters.entries()) for (const option of quarter.options) {
    const net = id => (option.effects[id] || 0) + (option.commitment?.effects[id] || 0) * (option.commitment?.quarters || 0);
    for (const id of option.helps ?? []) assert.ok(net(id) > 0, `${option.id} helps ${id}`);
    for (const id of option.hurts ?? []) assert.ok(net(id) <= 0, `${option.id} hurts ${id}`);
    const earlier = quarters.slice(0, q).flatMap(item => item.options.map(o => o.id));
    for (const echo of option.echoes ?? []) assert.ok(earlier.includes(echo.after), `${option.id} echoes ${echo.after}`);
    for (const id of Object.keys(option.effects)) assert.ok(metrics.some(m => m.id === id), `${option.id}: ${id}`);
  }
  for (const [q, quarter] of quarters.entries()) for (const key of Object.keys(quarter.after ?? {})) assert.ok(quarters[q - 1].options.some(o => o.id === key), `${quarter.id} after ${key}`);
  for (const role of roles) for (const objective of role.objectives) assert.ok(objective.metric === 'recurring' || metrics.some(m => m.id === objective.metric));
  for (const line of rules.redLines) assert.ok(line.lesson && metrics.some(m => m.id === line.metric));
});

test('quiz sets are matched by skill, distinct, and the right answer moves around', () => {
  const prompts = new Set();
  const positions = [];
  for (const [kind, items] of Object.entries(questions)) {
    assert.deepEqual(items.map(item => item.skill), Object.keys(skills), `${kind} covers each skill in order`);
    for (const item of items) {
      assert.ok(!prompts.has(item.prompt)); prompts.add(item.prompt);
      const order = E.order(item);
      assert.deepEqual([...order].sort(), item.answers.map((_, i) => i));
      assert.deepEqual(E.order(item), order, 'order is stable');
      positions.push(order.indexOf(item.correct));
    }
  }
  for (const slot of [0, 1, 2]) assert.ok(positions.filter(p => p === slot).length <= 6, `correct answer is not usually in slot ${slot + 1}`);
  assert.deepEqual(E.assess('transfer', questions.transfer.map(item => item.correct)).map(item => item.passed), [true, true, true, true]);
});

test('projection applies the same earlier deals and outside pressure as the next quarter', () => {
  const ids = quarters.map(q => q.options.map(o => o.id));
  for (const a of ids[0]) for (const b of ids[1]) {
    const rounds = year([a], [b]);
    const proj = E.project(rounds.at(-1));
    assert.ok(proj.steps.every(step => ['carry', 'regulator', 'foresight', 'headwind', 'system'].includes(step.kind)));
    const next = E.resolve(rounds.length, rounds.at(-1).closing, rounds.at(-1).upcoming, ids[rounds.length][0]);
    // Earlier deals and outside pressure in the projection are exactly what the real quarter applies.
    const real = next.entries.filter(e => e.kind !== 'decision' && e.kind !== 'system').map(e => e.label);
    assert.deepEqual(proj.steps.filter(s => s.kind !== 'system').map(s => s.label), real);
  }
  const start = E.project({ index: -1, closing: E.initial(), upcoming: [] });
  assert.equal(start.snapshot.budget, E.initial().budget + (quarters[0].headwind.budget || 0), 'Q1 projection is the opening plus Q1 pressure');
});

test('a measure below its red line is always shown as critical', () => {
  for (const line of rules.redLines) {
    assert.equal(E.band(line.metric, line.min - 1), 'critical');
    assert.notEqual(E.band(line.metric, line.metric === 'budget' ? 0 : 80), 'critical');
  }
});

test('an echo step lands only when the earlier choice was made', () => {
  const after = year(['divert'], ['cancel'], ['statement'], ['aid']);
  const without = year(['agency'], ['cancel'], ['statement'], ['aid']);
  assert.ok(after[3].entries.some(entry => entry.kind === 'echo'), 'borrowing from the neighbour you diverted to echoes Q1');
  assert.ok(!without[3].entries.some(entry => entry.kind === 'echo'));
  const alt = E.counterfactual(after, 3, 'aid');
  assert.deepEqual(alt.closing, after[3].closing, 'counterfactuals see the same earlier choices');
});

test('"What if" outlook counts later instalments and regulator responses, not the foresight credit', () => {
  const [q1] = year(['agency', 'staff', 'cpo']);
  const outlook = E.outlook(q1);
  assert.equal(outlook.budget, q1.closing.budget - 500, 'agency handover still to pay');
  assert.equal(outlook.trust, q1.closing.trust, 'foresight credit is left out');
});

test('falling far past a red line is Inadequate; the uncapped rating is reported', () => {
  const rounds = year(['agency'], ['partner'], ['plan'], ['wellbeing']);
  const result = E.verdict(rounds, roles.map(role => role.id));
  assert.ok(rounds.at(-1).closing.budget < rules.redLines.find(line => line.id === 'budget').severe);
  assert.equal(result.rating, 'Inadequate');
  assert.ok(result.uncapped > result.level, 'the score alone would rate higher');
  assert.match(result.reason, /money/);
});

test('the replay groups every quarter into at most three beats, in ledger order, losing nothing', () => {
  const paths = quarters.reduce((prefixes, quarter) => prefixes.flatMap(prefix => quarter.options.map(option => [...prefix, option.id])), [[]]);
  for (const path of paths) for (const round of year(...path.map(id => [id]))) {
    const beats = E.beats(round);
    assert.ok(beats.length <= 3 && beats[0].kind === 'decision');
    assert.deepEqual(beats.flatMap(beat => beat.entries), round.entries);
    assert.deepEqual(beats.at(-1).snapshot, round.closing);
  }
});

test('a measure below a knock-on threshold reads at least Concern; the Q3 story follows the year', () => {
  for (const rule of rules.knockOns) assert.ok(['concern', 'critical'].includes(E.band(rule.metric, rule.below - 1)), rule.label);
  const waits = E.opening(2, { ...E.initial(), access: 45 }), calm = E.opening(2, E.initial());
  assert.match(waits, /A&E/);
  assert.equal(calm, quarters[2].summary);
});

test('a knock-on never makes a measure look better than its own band', () => {
  assert.equal(E.band('staff', 31), 'critical', 'staff far below the knock-on stays critical');
  assert.equal(E.band('staff', 48), 'concern', 'staff just below the knock-on reads concern, not watch');
  for (const rule of rules.knockOns) for (let v = rule.below - 20; v < rule.below; v += rule.metric === 'budget' ? 100 : 1) {
    assert.ok(['concern', 'critical'].includes(E.band(rule.metric, v)), `${rule.metric} ${v}`);
  }
});

test('ties: a call and a reviewer are judged the same way, and never contradict', () => {
  let ties = 0;
  for (const path of paths) for (const [q, round] of year(...path.map(id => [id])).entries()) {
    const call = E.prediction(round, 'access');
    if (call.tied.length > 1) ties++;
    for (const id of call.tied) {
      const judged = { ...round, minute: { choice: path[q], prediction: id, owner: E.ownerFor(id).id } };
      assert.equal(E.prediction(judged, id).verdict, 'hit');
      assert.equal(E.rightOwner(judged), true, `${path.join('>')} Q${q + 1}: called ${id} and named its owner`);
    }
  }
  assert.ok(ties > 0, 'some quarters do tie');
});

test('board pack money: due now, outside pressure and later instalments add up to the projection and forecast', () => {
  for (const path of paths) for (let n = 0; n < quarters.length; n++) {
    const rounds = year(...path.slice(0, n).map(id => [id])), due = E.moneyDue(rounds), last = E.before(rounds);
    assert.equal(due.position + due.agreedNow + due.pressure, E.project(last).snapshot.budget, 'before your decision = the projection');
    if (n) assert.equal(due.position + due.agreedNow + due.agreedLater, E.forecast(last));
  }
});
