// node tests/test1.js <appdir>  (needs jsdom@24 and fake-indexeddb@6 installed next to where it runs)
const path = require('path'), fs = require('fs');
const {JSDOM} = require(require.resolve('jsdom', {paths:[process.cwd()]}));
require(require.resolve('fake-indexeddb/auto', {paths:[process.cwd()]}));
const dir = process.argv[2];
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/<script src="app.js"><\/script>/, '');
const dom = new JSDOM(html, {url:'https://flapjackarcade.github.io/forge/', pretendToBeVisual:true, runScripts:'outside-only'});
const w = dom.window;
w.indexedDB = indexedDB; w.IDBKeyRange = IDBKeyRange;
w.matchMedia = () => ({matches:false, addEventListener(){}});
w.HTMLElement.prototype.animate = function () { return {finished:Promise.resolve()}; };
w.HTMLElement.prototype.scrollIntoView = function () {};
w.HTMLElement.prototype.setPointerCapture = function () {};
w.scrollTo = () => {};
w.HTMLCanvasElement.prototype.getContext = () => null;
w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
const errs = []; w.addEventListener('error', e => errs.push(e.message));
console.error = (...a) => { errs.push(a.join(' ')); };
w.eval(fs.readFileSync(path.join(dir, 'app.js'), 'utf8'));
let ok = 0, bad = 0;
const t = (name, c) => { if (c) ok++; else { bad++; console.log('FAIL', name); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const click = el => { if (!el) throw new Error('no element'); el.dispatchEvent(new w.MouseEvent('click', {bubbles:true})); };
const type = (el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', {bubbles:true})); };
const DAY = 864e5;
(async () => {
  await sleep(300);
  const A = w.__forge, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
  t('loads', A && A.S.v === 1);
  t('setup shows', !$('#setup').classList.contains('hidden') && /Forge/.test($('#setup').textContent));
  // walk the setup
  $('#suName').value = 'Sam'; click($('[data-su="next"]'));
  t('step 1', !!$('#suBW'));
  $('#suBW').value = '180'; $('#suGoal').value = '190';
  const tg = $('[data-st="sut"] [data-d="1"]'); tg.dispatchEvent(new w.MouseEvent('pointerdown', {bubbles:true})); tg.dispatchEvent(new w.MouseEvent('pointerup', {bubbles:true}));
  t('stepper bumps once', $('[data-st="sut"]').dataset.v === '4');
  click($('[data-su="next"]'));
  t('step 2 focus', $$('#setup [data-f].on').length === 4);
  click($('[data-su="next"]'));
  $('[data-old="squat"]').value = '300'; $('[data-old="pullup"]').value = '12';
  click($('[data-su="next"]'));
  t('step 4 suggests legs plan', $('.pk.on') && $('.pk.on').dataset.plan === 'p-legs');
  click($('[data-su="done"]')); await sleep(50);
  const S = () => A.S;
  t('setup done', S().setup && $('#setup').classList.contains('hidden'));
  t('profile saved', S().profile.name === 'Sam' && S().profile.target === 4 && S().profile.goalW === 190);
  t('weigh-in saved', S().weights.length === 1 && S().weights[0].w === 180);
  t('goals made', S().goals.length === 4 && S().goals.some(g => g.kind === 'lift' && g.ex === 'squat' && g.w === 300));
  t('old bests kept', S().old.squat.w === 300 && S().old.pullup.r === 12);
  t('plan chosen', S().planId === 'p-legs' && A.curPlan().id === 'p-legs');
  t('start badge', !!S().wins.start);
  t('header greets', /Sam/.test($('#hello').textContent));
  t('today shows up next', /Start workout/.test($('#todayBody').textContent));
  // start the workout
  click($('[data-a="start"]'));
  t('live opens', !$('#live').classList.contains('hidden') && S().active);
  const day = A.nextDay();
  t('live has the day', S().active.items.length === day.items.length && $$('.exc').length === day.items.length);
  // log the first set of the first weight exercise
  const wi = S().active.items.findIndex(x => A.exById(x.ex).type === 'w');
  let card = $$('.exc')[wi], row = card.querySelector('.setrow[data-s="0"]');
  row.querySelector('[data-f="w"]').value = '135'; row.querySelector('[data-f="r"]').value = '5';
  click(row.querySelector('[data-a="ck"]'));
  t('set done', S().active.items[wi].sets[0].done && S().active.items[wi].sets[0].w === 135);
  t('rest started', S().active.rest && S().active.rest.end > Date.now());
  t('first time is not a record', !S().active.items[wi].sets[0].pr);
  // the rest fill in from the first
  for (let k = 1; k < S().active.items[wi].sets.length; k++) {
    const r = $$('.exc')[wi].querySelector(`.setrow[data-s="${k}"]`);
    r.querySelector('[data-f="w"]').value = '135'; r.querySelector('[data-f="r"]').value = '5'; click(r.querySelector('[data-a="ck"]'));
  }
  t('all sets done', S().active.items[wi].sets.every(s => s.done));
  click($('[data-a="rskip"]')); t('rest skipped', !S().active.rest);
  // add an exercise by hand
  A.addExercise('plank'); t('added plank', S().active.items.some(x => x.ex === 'plank'));
  // finish
  const xp0 = S().xp;
  click($('[data-a="finish"]')); await sleep(20);
  t('workout saved', S().workouts.length === 1 && !S().active);
  t('xp earned', S().xp > xp0 + 50);
  t('summary open', /Workout done|Level up/.test($('#sheet').textContent));
  t('plan moved on', A.nextDay().id !== day.id);
  t('first workout badge', !!S().wins.first);
  click($('#sheet [data-a="ok"]')); await sleep(300);
  // next time suggests going up
  const exId = S().workouts[0].items.find(x => A.exById(x.ex).type === 'w').ex;
  const sug = A.suggest(exId, {r:5});
  t('suggests more weight', sug.up && sug.w === 145);
  // a record next time
  S().workouts[0].start -= 3 * DAY; S().workouts[0].end -= 3 * DAY; S().workouts[0].d = A.addDays(A.today(), -3);
  A.startWorkout(null, null); await sleep(400);
  if (w.document.querySelector('#sheet [data-ex]')) click($('#sheet [data-a="close"]'));
  await sleep(300);
  A.addExercise(exId);
  card = $$('.exc')[0]; row = card.querySelector('.setrow[data-s="0"]');
  row.querySelector('[data-f="w"]').value = '155'; row.querySelector('[data-f="r"]').value = '5';
  click(row.querySelector('[data-a="ck"]'));
  t('record found', S().active.items[0].sets[0].pr);
  // matching the old best
  if (exId === 'squat') {
    row = $$('.exc')[0].querySelector('.setrow[data-s="1"]');
    row.querySelector('[data-f="w"]').value = '300'; row.querySelector('[data-f="r"]').value = '1';
    click(row.querySelector('[data-a="ck"]'));
    t('old best matched', !!S().oldHit.squat);
  }
  A.finishWorkout(); await sleep(20);
  t('second workout', S().workouts.length === 2 && S().workouts[1].prs.length >= 1);
  click($('#sheet [data-a="ok"]')); await sleep(300);
  // week streaks
  const t0 = A.today(), wk = A.weekOf(t0);
  const fake = (d) => ({id:'f' + d, name:'x', start:new Date(d + 'T12:00').getTime(), end:new Date(d + 'T13:00').getTime(), d, items:[{ex:'pushup', sets:[{r:10, done:true}]}], prs:[]});
  const saved = S().workouts.slice();
  S().workouts = saved.concat([1, 2].flatMap(k => [0, 1, 2, 3].map(i => fake(A.addDays(A.weekOf(A.addDays(wk, -7 * k)), i)))));
  t('streak of 2 past weeks', A.weekStreak() === 2);
  S().workouts = saved;
  // plan parser
  const p = A.parsePlan('Plan: Leg comeback\nDay: Legs A\nBack squat 3x5 @ 135\nRomanian deadlift 3x8-10\nPlank 3x45s\nZercher carry 3x40\n\nDay 2 - Upper\nPull-ups 4x6\nBench press 3x5 @ 185\nRun 20 min');
  t('parser name', p.plan.name === 'Leg comeback');
  t('parser days', p.plan.days.length === 2 && p.plan.days[0].name === 'Legs A');
  const d0 = p.plan.days[0].items;
  t('parser squat', d0[0].ex === 'squat' && d0[0].sets === 3 && d0[0].r === 5 && d0[0].w === 135);
  t('parser range', d0[1].r === 8 && d0[1].r2 === 10);
  t('parser hold', A.exById(d0[2].ex).type === 't' && d0[2].s === 45);
  t('parser new exercise', p.newEx.length === 1 && /Zercher/i.test(p.newEx[0].name));
  const d1 = p.plan.days[1].items;
  t('parser upper', d1[0].ex === 'pullup' && d1[1].ex === 'bench' && A.exById(d1[2].ex).type === 'c');
  t('day 2 name', /Upper/.test(p.plan.days[1].name));
  t('plan text round trip', A.parsePlan(A.planToText(A.STARTERS[0])).plan.days.length === A.STARTERS[0].days.length);
  // weigh-in and goals
  A.logWeight(184); t('weight logged', S().weights[S().weights.length - 1].w === 184 && S().weights.length === 1);
  const wg = S().goals.find(g => g.kind === 'weight');
  t('weight goal progress', Math.abs(A.goalProgress(wg).f - .4) < .01);
  t('plates', A.plateText(225) === 'Each side: 45 + 45' && A.plateText(135) === 'Each side: 45');
  // every view renders
  for (const v of ['plans', 'progress', 'wins', 'more', 'today']) { A.setView(v); t('view ' + v, $('#view-' + v).classList.contains('active') && $('#view-' + v).textContent.length > 40); }
  A.setView('progress'); click($('[data-pt="strength"]')); t('strength tab', /Balance/.test($('#progBody').textContent));
  click($('[data-pt="photos"]')); t('photos tab', /Progress photos/.test($('#progBody').textContent));
  A.setView('wins'); t('badges show', $$('.badge.got').length >= 2);
  // the plan paste sheet saves a plan
  A.setView('plans'); click($('[data-a="paste"]'));
  type($('#pin'), 'Plan: Test\nDay: A\nSquat 3x5\nPlank 3x30s');
  t('paste preview', /Test/.test($('#pprev').textContent) && !$('#sheet [data-a="save"]').disabled);
  click($('#sheet [data-a="save"]')); await sleep(300);
  t('pasted plan saved', S().plans.some(p => p.name === 'Test'));
  // backup round trip
  const before = S().workouts.map(x => x.id).join();
  const back = {app:'forge', version:A.VERSION, state:JSON.parse(JSON.stringify(S()))};
  S().workouts = [];
  // readBackup needs a File
  const f = new w.File([JSON.stringify(back)], 'b.json', {type:'application/json'});
  if (!f.text) f.text = async () => JSON.stringify(back);
  A.setView('more'); const inp = $('#restoreIn'); Object.defineProperty(inp, 'files', {value:[f]}); inp.dispatchEvent(new w.Event('change', {bubbles:true}));
  await sleep(300);
  t('restore works', A.S.workouts.map(x => x.id).join() === before && A.S.workouts.length === 2);
  if (A.S.workouts.length !== 2) console.log('restored', A.S.workouts.length, w.document.querySelector('#toast').textContent);
  // reload from storage
  await sleep(1200);
  t('no errors', errs.length === 0);
  if (errs.length) console.log(errs.slice(0, 8));
  console.log(`${ok} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });
