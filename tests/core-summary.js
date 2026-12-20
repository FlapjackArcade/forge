// node tests/core-summary.js <appdir> [path to Flapjack Core app/health.js]
// Summary for Flapjack Core (1.4.0-core.1). Needs jsdom. Fictional data only.
// Runs without fake-indexeddb: the app falls back to localStorage.
const path = require('path'), fs = require('fs');
const {JSDOM} = require(require.resolve('jsdom', {paths:[process.cwd()]}));
const dir = process.argv[2], corePath = process.argv[3];
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/<script src="app.js"><\/script>/, '');
const dom = new JSDOM(html, {url:'https://flapjackarcade.github.io/forge/', pretendToBeVisual:true, runScripts:'outside-only'});
const w = dom.window;
delete w.indexedDB;
w.matchMedia = () => ({matches:false, addEventListener(){}});
w.HTMLElement.prototype.animate = function () { return {finished:Promise.resolve()}; };
w.HTMLElement.prototype.scrollIntoView = function () {};
w.HTMLElement.prototype.setPointerCapture = function () {};
w.scrollTo = () => {};
w.HTMLCanvasElement.prototype.getContext = () => null;
const blobs = [], downloads = [], copies = [];
w.URL.createObjectURL = b => { blobs.push(b); return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { downloads.push(this.download); };
Object.defineProperty(w.navigator, 'clipboard', {value:{writeText:async s => { copies.push(s); }}, configurable:true});
const errs = []; w.addEventListener('error', e => errs.push(e.message));
console.error = (...a) => { errs.push(a.join(' ')); };
w.localStorage.setItem('forge-state', JSON.stringify({v:1, setup:true, created:Date.now() - 60 * 864e5, profile:{name:'Sam', unit:'lb', target:3, focus:['legs']}}));
w.eval(fs.readFileSync(path.join(dir, 'app.js'), 'utf8'));
let ok = 0, bad = 0;
const t = (name, c) => { if (c) ok++; else { bad++; console.log('FAIL', name); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const click = el => { if (!el) throw new Error('no element'); el.dispatchEvent(new w.MouseEvent('click', {bubbles:true})); };
const readBlob = b => new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(b); });
(async () => {
  await sleep(300);
  const A = w.__forge, $ = s => w.document.querySelector(s);
  t('loads 1.4.0-core.1', A && A.VERSION === '1.4.0-core.1' && A.S.setup === true);
  const td = A.today(), plan = A.curPlan(), nd = A.nextDay(plan);
  /* nothing logged yet: the next day of the plan */
  let x = A.coreSummary();
  t('kind and app', x.kind === 'flapjack-health-summary' && x.v === 1 && x.app === 'forge' && x.appVersion === '1.4.0-core.1' && x.day === td);
  t('up next from the plan', x.plan && x.plan.name === plan.name && x.plan.next === nd.name && x.plan.exercises === nd.items.length && x.plan.sets === nd.items.reduce((n, i) => n + i.sets, 0));
  t('nothing done yet', x.today === null && x.doneToday === 0 && x.active === false && x.last === null);
  t('week from the app', x.week.target === 3 && x.week.done === A.weekCount(A.weekOf(td)) && x.week.streak === A.weekStreak());
  /* fictional sessions: one three days ago, one finished today with heavy numbers that must stay out */
  const mk = (id, d, name, mins, sets) => ({id, d, name, start:Date.parse(d + 'T07:00:00'), end:Date.parse(d + 'T07:00:00') + mins * 6e4,
    items:[{ex:'squat', sets:Array.from({length:sets}, () => ({w:315, r:5, done:true}))}]});
  A.S.workouts.push(mk('w1', A.addDays(td, -3), 'Upper A', 45, 12), mk('w2', td, 'Legs A', 52, 14));
  A.S.weights.push({d:td, w:187.5, t:Date.now()});
  const before = JSON.stringify(A.S);
  x = A.coreSummary();
  t('done today', x.today && x.today.name === 'Legs A' && x.today.sets === 14 && x.today.minutes === 52 && x.today.date === td && x.doneToday === 1);
  t('last session before today', x.last && x.last.name === 'Upper A' && x.last.sets === 12 && x.last.minutes === 45 && x.last.date === A.addDays(td, -3));
  t('week count follows the app', x.week.done === A.weekCount(A.weekOf(td)));
  t('only the known fields', JSON.stringify(Object.keys(x)) === JSON.stringify(['kind', 'v', 'app', 'appVersion', 'exportedAt', 'day', 'plan', 'today', 'doneToday', 'active', 'last', 'week']));
  t('no weights, reps, body weight or exercises', !/315|187|squat|"w":|"r":|weight|reps/i.test(JSON.stringify(x)));
  t('building it changes nothing', JSON.stringify(A.S) === before);
  /* a workout in progress */
  A.S.active = {id:'a1', name:'Legs B', planId:null, dayId:null, start:Date.now(), d:td, items:[], rest:null};
  t('in progress', A.coreSummary().active === true);
  A.S.active = null;
  /* the sheet in More */
  A.setView('more'); await sleep(20);
  click($('[data-a="core"]')); await sleep(20);
  const sheet = $('#sheet');
  t('sheet preview', /Done today: Legs A · 14 sets · 52 min/.test(sheet.textContent) && /Last time: .* · Upper A · 12 sets · 45 min/.test(sheet.textContent));
  t('sheet says what is left out', /No weights, reps, body weight, measurements or photos/.test(sheet.textContent));
  click($('#sheet [data-a="ccopy"]')); await sleep(30);
  const copied = copies.length === 1 ? JSON.parse(copies[0]) : null;
  t('copy gives the summary', copied && copied.app === 'forge' && copied.today.name === 'Legs A' && copies[0].length < 1000);
  click($('#sheet [data-a="csave"]')); await sleep(20);
  t('file saved', downloads.length === 1 && /^forge-core-summary-\d{4}-\d\d-\d\d\.json$/.test(downloads[0]));
  const fileText = blobs.length ? await readBlob(blobs[blobs.length - 1]) : '';
  t('file holds the same summary', JSON.parse(fileText || '{}').today?.sets === 14);
  t('copy and save change nothing', JSON.stringify(A.S) === before);
  /* a plan with no days */
  A.S.plans.push({id:'p-empty', name:'Empty', emoji:'📋', blurb:'', mine:true, days:[]}); A.S.planId = 'p-empty';
  t('no plan day', A.coreSummary().plan === null);
  if (corePath) {
    const H = require(path.resolve(corePath));
    let parsed = null; try { parsed = H.parse(copies[0]); } catch (e) { console.log(e.message); }
    t('Flapjack Core reads it', parsed && parsed.app === 'forge' && parsed.today.sets === 14 && parsed.last.name === 'Upper A');
    t('and keeps it fresh for today', parsed && H.status(parsed, parsed.day).fresh);
  }
  t('no errors', errs.length === 0); if (errs.length) console.log(errs);
  console.log(`${ok} ok, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})();
