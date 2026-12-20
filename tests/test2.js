// node tests/test2.js <appdir>  (needs jsdom@24 and fake-indexeddb@6 installed next to where it runs)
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
  t('loads', A && A.VERSION === '1.4.0-core.1');
  /* an old 1.0 save: workouts, old bests and settings without the new fields */
  const old = A.normalize({v:1, setup:true, profile:{name:'Sam', unit:'lb', target:3, focus:['legs']}, settings:{sound:true, motion:'full', theme:'steel', mode:'auto', simple:false, rest:90, lock:null},
    workouts:[{id:'w1', d:A.today(), start:Date.now() - 36e5, end:Date.now(), name:'Legs', items:[{ex:'squat', sets:[{w:135, r:5, done:true}]}]}], old:{squat:{w:345, r:1}, bench:{w:200, r:1}}});
  A.S = old;
  t('1.0 data kept', A.S.workouts.length === 1 && A.S.old.squat.w === 345 && A.S.settings.theme === 'steel');
  t('new settings default', A.S.settings.voice === 'drill' && A.S.settings.labs === true);
  /* every exercise has a guide that draws cleanly */
  const missing = A.EXB.filter(e => !A.FORM[e.id]).map(e => e.id);
  t('every exercise has a form guide', missing.length === 0); if (missing.length) console.log('missing form', missing);
  const badPat = A.EXB.filter(e => !A.PATTERNS[A.formOf(e.id).p]).map(e => e.id);
  t('every guide has a drawing', badPat.length === 0); if (badPat.length) console.log('no pattern', badPat);
  const nan = [];
  for (const e of A.EXB) { const f = A.formOf(e.id); for (const k of [0, .5, 1]) { const s = A.figureSVG(f.p, {m:f.m, m2:f.m2, eq:f.eq}, k); if (/NaN|undefined/.test(s)) nan.push(e.id + '@' + k); } if (A.badSVG(f.p, {}) .includes('NaN')) nan.push(e.id + ' bad'); }
  t('drawings have no NaN', nan.length === 0); if (nan.length) console.log(nan.slice(0, 10));
  const mm = A.muscleMap(['chest'], ['triceps']); const miss = Object.keys(A.MUSCLES).filter(k => !mm.includes('data-m="' + k + '"'));
  t('muscle chart draws every muscle', miss.length === 0 && !/NaN/.test(mm)); if (miss.length) console.log(miss);
  t('muscle chart lights worked muscles', /class="mu hot" data-m="chest"/.test(mm) && /class="mu warm" data-m="triceps"/.test(mm));
  const fronts = Object.keys(A.PATTERNS).filter(k => A.PATTERNS[k].front);
  t('front-view moves draw a body', fronts.length >= 8 && fronts.every(k => (A.figureSVG(k, {m:['delts']}, 1).match(/class="sk"/g) || []).length > 10));
  const badMus = A.EXB.filter(e => { const f = A.formOf(e.id); return !f.m.length || [...f.m, ...f.m2].some(m => !A.MUSCLES[m]); }).map(e => e.id);
  t('muscles named', badMus.length === 0); if (badMus.length) console.log('muscles', badMus);
  const badAlt = A.EXB.filter(e => (A.formOf(e.id).alt || '').split(' ').filter(Boolean).some(a => !A.EXB.some(x => x.id === a))).map(e => e.id);
  t('swap-ins exist', badAlt.length === 0); if (badAlt.length) console.log('alts', badAlt);
  t('big three are detailed', ['squat', 'bench', 'row'].every(id => A.FORM[id].tall && A.FORM[id].c.length >= 3 && A.FORM[id].x.length >= 3));
  const ids = A.EXB.map(e => e.id); t('ids unique', new Set(ids).size === ids.length);
  t('plans use real exercises', A.STARTERS.every(p => p.days.every(d => d.items.every(i => ids.includes(i.ex)))));
  t('new plans there', A.STARTERS.some(p => p.id === 'p-armor') && A.STARTERS.some(p => p.id === 'p-tall'));
  t('neck parses', A.matchEx('neck curls') && A.matchEx('neck curls').id === 'neckcurl' && A.matchEx('tib raises').id === 'tibraise');
  /* comeback start weight from the old best, worked out on the phone */
  t('comeback from old best', /17[05] lb/.test(A.comebackLine(A.exById('squat'))) && /100 lb/.test(A.comebackLine(A.exById('bench'))));
  t('comeback without old best', /10 easy reps/.test(A.comebackLine(A.exById('row'))));
  /* custom exercise falls back by group */
  A.S.custom.push({id:'c1', name:'Zercher squat', g:'quads', type:'w', g2:[], bar:false, custom:true});
  t('custom gets a guide', A.formOf('c1').p === 'bwsquat');
  /* voices */
  A.S.settings.voice = 'raw'; const raw = A.coachLines().join(' ');
  A.S.settings.voice = 'warm'; const warm = A.coachLines().join(' ');
  t('voices differ', raw !== warm && raw.length > 5);
  A.S.settings.voice = 'nope'; t('unknown voice falls back', A.voice() === 'drill');
  A.S.settings.voice = 'drill';
  /* themes */
  for (const th of A.THEMES) { A.S.settings.theme = th[0]; A.applyLook(); t('theme ' + th[0], w.document.body.classList.contains('th-' + th[0])); }
  A.S.settings.theme = 'gone'; A.applyLook(); t('unknown theme falls back', w.document.body.classList.contains('th-ember'));
  A.S.settings.theme = 'anatomy'; A.applyLook();
  A.renderAll();
  t('lab note on today', !!$('#todayBody .lab') && A.labNote().length === 2);
  t('coach has theme avatar', $('#todayBody .co-av').textContent === '🫀');
  /* the form sheet */
  A.formSheet('squat'); await sleep(120);
  t('form sheet opens', /Back squat/.test($('#sheet h2').textContent) && !!$('#sheet .figbox svg') && $$('#sheet .cues li').length >= 6);
  t('form sheet has tall tip and comeback', !!$('#sheet .tip.tall') && /17[05] lb/.test($('#sheet').textContent));
  t('muscle map lit', $$('#sheet .mmap .hot').length >= 2);
  t('avoid figure', !!$('#sheet .avoid svg'));
  t('trainer notes', /Strength: 3 to 5 sets/.test(($('#sheet .howto') || {}).textContent || ''));
  click($('#sheet [data-mus="glutes"]')); t('muscle info', /Gluteus/.test($('#musInfo').textContent));
  click($('#sheet [data-alt="goblet"]')); await sleep(60); t('swap opens other guide', /Goblet/.test($('#sheet h2').textContent));
  A.themeSheet(); t('look picker', $$('#sheet .lk').length === A.THEMES.length);
  click($('#sheet [data-th="dojo"]')); await sleep(30); t('look picked', A.S.settings.theme === 'dojo' && w.document.body.classList.contains('th-dojo'));
  A.voiceSheet(); click($('#sheet [data-v="raw"]')); t('voice picked', A.S.settings.voice === 'raw');
  /* live workout: form button */
  A.S.active = null; A.setView('today'); A.renderAll(); click($('#todayBody [data-a="start"]')); await sleep(80);
  const fb = $('#live [data-a="form"]'); t('live form button', !!fb);
  if (fb) { click(fb); await sleep(60); t('live form opens', !!$('#sheet .figbox')); }
  await sleep(500);
  t('no errors', errs.length === 0);
  if (errs.length) console.log(errs.slice(0, 8));
  console.log(`${ok} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });
