/* Forge: get back into training and keep going. Workouts, plans, streaks, levels,
   weight, progress photos and records. Everything lives only on this phone. */
(() => {
'use strict';
const VERSION = '1.0.0';
const STORE_KEY = 'forge-state';
const DB_NAME = 'forge-app';

/* ---------------- helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const wait = ms => new Promise(r => setTimeout(r, ms));
const plural = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
const dayStr = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const addDays = (d, n) => dayStr(Date.parse(d + 'T12:00:00') + n * 864e5);
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dowName = d => DAYS[new Date(d + 'T12:00:00').getDay()];
const monDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'});
const monDayYr = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'});
const clock = ts => new Date(ts).toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit'});
/* a late-night session still counts for the day it started: the day turns over at 3 AM */
const dayOf = ts => dayStr(ts - 3 * 36e5);
const today = () => dayOf(Date.now());
/* weeks start on Monday */
const weekOf = d => { const dow = (new Date(d + 'T12:00:00').getDay() + 6) % 7; return addDays(d, -dow); };
const nice = n => { const r = Math.round(n * 10) / 10; return r.toLocaleString('en-US', {maximumFractionDigits:1}); };
const int = n => Math.round(n).toLocaleString('en-US');
const num = v => { if (v == null || v === '') return null; const n = parseFloat(String(v).replace(/[^\d.]/g, '')); return isFinite(n) ? n : null; };
const mmss = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60), r = s % 60; return `${m}:${String(r).padStart(2, '0')}`; };
const dur = s => { s = Math.round(s); if (s < 60) return s + 's'; if (s % 60 === 0 || s >= 600) return Math.round(s / 60) + ' min'; return mmss(s); };
const hm = ms => { const m = Math.round(ms / 6e4); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const pick = a => a[Math.floor(Math.random() * a.length)];

/* ---------------- what you can train ---------------- */
/* type: w = weight x reps, b = bodyweight reps (weight optional), t = timed hold (weight optional), c = cardio minutes (+distance) */
const GROUPS = {quads:['Quads', 'legs'], hams:['Hamstrings & glutes', 'legs'], calves:['Calves', 'legs'], chest:['Chest', 'chest'], back:['Back', 'back'],
  shoulders:['Shoulders', 'shoulders'], arms:['Arms', 'arms'], grip:['Grip & forearms', 'grip'], core:['Core', 'core'], cardio:['Cardio', 'engine']};
const STATS = [['legs', '🦵', 'Legs'], ['back', '🧗', 'Back'], ['chest', '🛡️', 'Chest'], ['shoulders', '⛰️', 'Shoulders'], ['arms', '💪', 'Arms'], ['grip', '✊', 'Grip'], ['core', '🎯', 'Core'], ['engine', '🫁', 'Engine']];
const statOf = g => (GROUPS[g] || GROUPS.core)[1];
const statName = k => (STATS.find(s => s[0] === k) || STATS[0])[2];
const statEmoji = k => (STATS.find(s => s[0] === k) || STATS[0])[1];
const EX_RAW = [
  ['squat', 'Back squat', 'quads', 'w', ['hams', 'core'], 1], ['fsquat', 'Front squat', 'quads', 'w', ['core'], 1], ['goblet', 'Goblet squat', 'quads', 'w', ['core']],
  ['legpress', 'Leg press', 'quads', 'w', ['hams']], ['bss', 'Bulgarian split squat', 'quads', 'w', ['hams']], ['lunge', 'Walking lunges', 'quads', 'w', ['hams']],
  ['stepup', 'Step-ups', 'quads', 'w', ['hams']], ['legext', 'Leg extension', 'quads', 'w'], ['bwsquat', 'Bodyweight squats', 'quads', 'b'], ['wallsit', 'Wall sit', 'quads', 't'],
  ['deadlift', 'Deadlift', 'hams', 'w', ['back', 'grip'], 1], ['rdl', 'Romanian deadlift', 'hams', 'w', ['back'], 1], ['hipthrust', 'Hip thrust', 'hams', 'w', [], 1],
  ['legcurl', 'Leg curl', 'hams', 'w'], ['bridge', 'Glute bridge', 'hams', 'b'], ['nordic', 'Nordic curl', 'hams', 'b'], ['kbswing', 'Kettlebell swing', 'hams', 'w', ['core', 'cardio']],
  ['calf', 'Standing calf raise', 'calves', 'w'], ['scalf', 'Seated calf raise', 'calves', 'w'],
  ['bench', 'Bench press', 'chest', 'w', ['arms', 'shoulders'], 1], ['incline', 'Incline bench press', 'chest', 'w', ['shoulders'], 1], ['dbbench', 'Dumbbell bench press', 'chest', 'w', ['arms']],
  ['pushup', 'Push-ups', 'chest', 'b', ['arms']], ['dips', 'Dips', 'chest', 'b', ['arms']], ['fly', 'Chest fly', 'chest', 'w'], ['knuckle', 'Knuckle push-ups', 'chest', 'b', ['grip']],
  ['ohp', 'Overhead press', 'shoulders', 'w', ['arms'], 1], ['dbpress', 'Dumbbell shoulder press', 'shoulders', 'w', ['arms']], ['lateral', 'Lateral raise', 'shoulders', 'w'],
  ['facepull', 'Face pull', 'shoulders', 'w', ['back']], ['pike', 'Pike push-ups', 'shoulders', 'b', ['arms']],
  ['pullup', 'Pull-ups', 'back', 'b', ['arms', 'grip']], ['chinup', 'Chin-ups', 'back', 'b', ['arms']], ['pulldown', 'Lat pulldown', 'back', 'w', ['arms']],
  ['row', 'Barbell row', 'back', 'w', ['arms'], 1], ['dbrow', 'Dumbbell row', 'back', 'w', ['arms']], ['cablerow', 'Seated cable row', 'back', 'w', ['arms']],
  ['invrow', 'Inverted row', 'back', 'b', ['arms']], ['shrug', 'Shrugs', 'back', 'w', ['grip']], ['backext', 'Back extension', 'back', 'b', ['hams']],
  ['curl', 'Bicep curl', 'arms', 'w'], ['hammer', 'Hammer curl', 'arms', 'w', ['grip']], ['pushdown', 'Tricep pushdown', 'arms', 'w'], ['skull', 'Skull crushers', 'arms', 'w'],
  ['cgbench', 'Close-grip bench press', 'arms', 'w', ['chest'], 1],
  ['hang', 'Dead hang', 'grip', 't', ['back']], ['hangboard', 'Hangboard hang', 'grip', 't', ['back']], ['farmer', "Farmer's carry", 'grip', 't', ['core', 'back']],
  ['wristcurl', 'Wrist curl', 'grip', 'w'], ['rwrist', 'Reverse wrist curl', 'grip', 'w'], ['pinch', 'Plate pinch', 'grip', 't'],
  ['plank', 'Plank', 'core', 't'], ['sideplank', 'Side plank', 'core', 't'], ['hlr', 'Hanging leg raise', 'core', 'b', ['grip']], ['abwheel', 'Ab wheel rollout', 'core', 'b'],
  ['crunch', 'Crunches', 'core', 'b'], ['twist', 'Russian twist', 'core', 'b'], ['lsit', 'L-sit', 'core', 't'], ['hollow', 'Hollow hold', 'core', 't'], ['deadbug', 'Dead bug', 'core', 'b'],
  ['climbers', 'Mountain climbers', 'core', 'b', ['cardio']],
  ['run', 'Run', 'cardio', 'c'], ['walk', 'Walk', 'cardio', 'c'], ['bike', 'Bike', 'cardio', 'c', ['quads']], ['rower', 'Rowing machine', 'cardio', 'c', ['back']],
  ['rope', 'Jump rope', 'cardio', 'c', ['calves']], ['stairs', 'Stair climber', 'cardio', 'c', ['quads']], ['swim', 'Swim', 'cardio', 'c', ['back']],
  ['climb', 'Climbing session', 'back', 'c', ['grip', 'core']], ['bag', 'Heavy bag rounds', 'cardio', 'c', ['shoulders', 'core']], ['shadow', 'Shadowboxing', 'cardio', 'c', ['shoulders']],
  ['burpee', 'Burpees', 'cardio', 'b', ['chest', 'quads']],
];
const EXB = EX_RAW.map(([id, name, g, type, g2 = [], bar = 0]) => ({id, name, g, type, g2, bar:!!bar}));
const ALIAS = {squats:'squat', 'back squats':'squat', 'barbell squat':'squat', 'front squats':'fsquat', 'goblet squats':'goblet', lunges:'lunge', lunge:'lunge', 'split squat':'bss',
  'bulgarian split squats':'bss', bench:'bench', 'flat bench':'bench', 'barbell bench':'bench', 'incline bench':'incline', 'db bench':'dbbench', 'dumbbell press':'dbbench',
  ohp:'ohp', 'military press':'ohp', 'shoulder press':'dbpress', 'press':'ohp', rdl:'rdl', rdls:'rdl', 'stiff leg deadlift':'rdl', deadlifts:'deadlift', 'hip thrusts':'hipthrust',
  'glute bridges':'bridge', 'hamstring curl':'legcurl', 'leg curls':'legcurl', 'calf raises':'calf', 'calf raise':'calf', pullups:'pullup', 'pull ups':'pullup', 'pull up':'pullup',
  chinups:'chinup', 'chin ups':'chinup', rows:'row', 'bent over row':'row', 'db row':'dbrow', 'one arm row':'dbrow', 'cable row':'cablerow', pulldown:'pulldown', 'lat pulldowns':'pulldown',
  'inverted rows':'invrow', 'australian pull ups':'invrow', pushups:'pushup', 'push ups':'pushup', 'push up':'pushup', dip:'dips', curls:'curl', 'bicep curls':'curl', 'biceps curl':'curl',
  'hammer curls':'hammer', 'tricep pushdowns':'pushdown', 'triceps pushdown':'pushdown', 'skullcrushers':'skull', 'farmers walk':'farmer', 'farmers carry':'farmer', 'farmer carry':'farmer',
  hang:'hang', 'dead hangs':'hang', 'hangboard':'hangboard', 'finger hangs':'hangboard', 'wrist curls':'wristcurl', 'reverse wrist curls':'rwrist', planks:'plank', 'side planks':'sideplank',
  'hanging leg raises':'hlr', 'hanging knee raises':'hlr', 'leg raises':'hlr', 'ab wheel':'abwheel', 'ab rollouts':'abwheel', 'russian twists':'twist', crunch:'crunch', 'situps':'crunch',
  'sit ups':'crunch', 'dead bugs':'deadbug', jog:'run', jogging:'run', running:'run', walking:'walk', cycling:'bike', biking:'bike', row:'row', rowing:'rower', erg:'rower',
  'jumping rope':'rope', 'stairmaster':'stairs', swimming:'swim', climbing:'climb', bouldering:'climb', 'rock climbing':'climb', 'bag work':'bag', 'heavy bag':'bag', boxing:'bag',
  'shadow boxing':'shadow', burpees:'burpee', 'mountain climber':'climbers', 'knuckle pushups':'knuckle', 'face pulls':'facepull', 'lateral raises':'lateral', 'side raises':'lateral',
  'pike pushups':'pike', 'bodyweight squat':'bwsquat', 'air squats':'bwsquat', 'step ups':'stepup', 'leg extensions':'legext', 'nordic curls':'nordic', 'kb swings':'kbswing', swings:'kbswing',
  'chest flys':'fly', 'chest flies':'fly', 'back extensions':'backext', 'hyperextensions':'backext', 'plate pinches':'pinch', 'wall sits':'wallsit', 'l sit':'lsit', 'hollow body hold':'hollow'};

/* ---------------- starter plans (yours to copy and change) ---------------- */
const it = (ex, sets, r, extra = {}) => Object.assign({ex, sets, r}, extra);
const tm = (ex, sets, s) => ({ex, sets, s});
const cm = (ex, min) => ({ex, sets:1, s:min * 60});
const STARTERS = [
  {id:'p-comeback', emoji:'🔥', name:'Comeback full body', blurb:'Three short full-body days. Light enough to start, built to add weight every week.', days:[
    {id:'a', name:'Day A', items:[it('squat', 3, 5), it('bench', 3, 5), it('row', 3, 8), tm('plank', 3, 30)]},
    {id:'b', name:'Day B', items:[it('rdl', 3, 8), it('ohp', 3, 8), it('pullup', 3, 5), it('hlr', 3, 8)]},
    {id:'c', name:'Day C', items:[it('goblet', 3, 10), it('dbbench', 3, 10), it('pulldown', 3, 10), tm('farmer', 3, 40), it('calf', 3, 12)]}]},
  {id:'p-legs', emoji:'🦵', name:'Legs catch-up', blurb:'Four days with two real leg days, so your legs catch up to your back.', days:[
    {id:'la', name:'Legs A', items:[it('squat', 4, 5), it('rdl', 3, 8), it('bss', 3, 8), it('calf', 4, 12), tm('plank', 3, 45)]},
    {id:'ua', name:'Upper A', items:[it('bench', 3, 6), it('pullup', 4, 6), it('ohp', 3, 8), it('dbrow', 3, 10), it('hammer', 2, 12)]},
    {id:'lb', name:'Legs B', items:[it('deadlift', 3, 5), it('legpress', 3, 10), it('lunge', 3, 10), it('legcurl', 3, 12), it('scalf', 3, 15)]},
    {id:'ub', name:'Upper B + grip', items:[it('incline', 3, 8), it('chinup', 3, 8), it('facepull', 3, 15), tm('hang', 3, 30), it('wristcurl', 2, 15), it('abwheel', 3, 8)]}]},
  {id:'p-climb', emoji:'🧗', name:'Climber strength', blurb:'Pulling, fingers and core, with enough pushing and legs to stay balanced.', days:[
    {id:'pull', name:'Pull and fingers', items:[it('pullup', 5, 5), tm('hangboard', 6, 10), it('invrow', 3, 10), it('hlr', 3, 8)]},
    {id:'push', name:'Push and legs', items:[it('pushup', 4, 15), it('pike', 3, 8), it('goblet', 3, 12), it('bridge', 3, 15)]},
    {id:'core', name:'Core and grip', items:[tm('lsit', 4, 15), tm('hollow', 3, 30), tm('farmer', 3, 40), it('rwrist', 2, 15), tm('hang', 2, 45)]}]},
  {id:'p-home', emoji:'🏠', name:'No gym needed', blurb:'Bodyweight only, for a living room or a park. About 30 minutes.', days:[
    {id:'h1', name:'Home 1', items:[it('bwsquat', 4, 20), it('pushup', 4, 12), it('invrow', 3, 10), tm('plank', 3, 40)]},
    {id:'h2', name:'Home 2', items:[it('lunge', 3, 12), it('pike', 3, 8), it('bridge', 3, 15), it('burpee', 3, 10), it('deadbug', 3, 10)]},
    {id:'h3', name:'Home 3', items:[it('bss', 3, 10), it('dips', 3, 10), tm('wallsit', 3, 45), it('climbers', 3, 30), tm('sideplank', 2, 30)]}]},
  {id:'p-fight', emoji:'🥊', name:'Fighter conditioning', blurb:'Rounds on the bag, rope and tough core work. Add it to any lifting plan or run it alone.', days:[
    {id:'f1', name:'Rounds', items:[cm('rope', 10), {ex:'bag', sets:5, s:180}, it('knuckle', 3, 15), it('twist', 3, 20)]},
    {id:'f2', name:'Engine', items:[cm('shadow', 8), it('burpee', 4, 12), it('climbers', 3, 40), tm('hollow', 3, 30), cm('run', 20)]}]},
];

/* ---------------- your data ---------------- */
function blank() {
  return {v:1, created:Date.now(), setup:false,
    profile:{name:'', unit:'lb', target:3, goalW:null, startW:null, focus:['legs', 'back', 'grip', 'core']},
    custom:[], plans:[], planId:'p-comeback', next:{}, old:{}, oldHit:{},
    workouts:[], active:null, weights:[], meas:[], photos:[], goals:[],
    xp:0, xpLog:[], daily:{}, weekBonus:{}, wins:{}, seen:{},
    settings:{sound:true, motion:'full', theme:'ember', mode:'auto', simple:false, rest:90, lock:null},
    updatedAt:Date.now()};
}
const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
function normalize(o) {
  const b = blank();
  if (!isObj(o)) return b;
  const S2 = Object.assign(b, o);
  S2.settings = Object.assign(blank().settings, isObj(o.settings) ? o.settings : {});
  S2.profile = Object.assign(blank().profile, isObj(o.profile) ? o.profile : {});
  if (!Array.isArray(S2.profile.focus)) S2.profile.focus = [];
  S2.profile.unit = S2.profile.unit === 'kg' ? 'kg' : 'lb';
  S2.profile.target = clamp(Math.round(+S2.profile.target || 3), 1, 7);
  ['custom', 'plans', 'workouts', 'weights', 'meas', 'photos', 'goals', 'xpLog'].forEach(k => { if (!Array.isArray(S2[k])) S2[k] = []; });
  ['next', 'old', 'oldHit', 'daily', 'weekBonus', 'wins', 'seen'].forEach(k => { if (!isObj(S2[k])) S2[k] = {}; });
  S2.custom = S2.custom.filter(e => e && e.id && e.name).map(e => ({id:String(e.id), name:String(e.name).slice(0, 50), g:GROUPS[e.g] ? e.g : 'core', type:'wbtc'.includes(e.type) && e.type ? e.type : 'w', g2:Array.isArray(e.g2) ? e.g2.filter(g => GROUPS[g]) : [], bar:!!e.bar, custom:true}));
  S2.plans = S2.plans.filter(p => p && p.id && Array.isArray(p.days)).map(fixPlan);
  S2.workouts = S2.workouts.filter(w => w && w.id && Array.isArray(w.items)).map(fixWorkout).sort((a, b) => a.start - b.start);
  if (S2.active && !(isObj(S2.active) && Array.isArray(S2.active.items))) S2.active = null;
  if (S2.active) S2.active = fixWorkout(S2.active);
  S2.weights = S2.weights.filter(x => x && x.d && +x.w > 0).map(x => ({d:x.d, w:+x.w, t:+x.t || Date.parse(x.d + 'T12:00:00')})).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  S2.meas = S2.meas.filter(x => x && x.d && x.k && +x.v > 0);
  S2.photos = S2.photos.filter(x => x && x.id && x.d);
  S2.goals = S2.goals.filter(g => g && g.id && g.kind);
  S2.xp = Math.max(0, +S2.xp || 0);
  if (!allPlans(S2).some(p => p.id === S2.planId)) S2.planId = STARTERS[0].id;
  return S2;
}
function fixPlan(p) {
  return {id:String(p.id), name:String(p.name || 'My plan').slice(0, 60), emoji:p.emoji || '📋', blurb:String(p.blurb || '').slice(0, 300), mine:true,
    days:p.days.filter(Boolean).map(d => ({id:String(d.id || uid()), name:String(d.name || 'Day').slice(0, 40), items:(Array.isArray(d.items) ? d.items : []).filter(x => x && x.ex).map(x => ({ex:String(x.ex), sets:clamp(Math.round(+x.sets || 3), 1, 20), r:x.r ? Math.round(+x.r) : null, r2:x.r2 ? Math.round(+x.r2) : null, s:x.s ? Math.round(+x.s) : null, w:x.w ? +x.w : null, dist:x.dist ? +x.dist : null, note:x.note ? String(x.note).slice(0, 120) : ''}))}))};
}
function fixWorkout(w) {
  return Object.assign({}, w, {name:String(w.name || 'Workout'), start:+w.start || Date.now(), d:w.d || dayOf(+w.start || Date.now()),
    items:w.items.filter(x => x && x.ex).map(x => ({ex:String(x.ex), sets:(Array.isArray(x.sets) ? x.sets : []).map(s => ({w:num(s.w), r:num(s.r), s:num(s.s), dist:num(s.dist), done:!!s.done, pr:!!s.pr, tw:s.tw ?? null, tr:s.tr ?? null, ts:s.ts ?? null}))}))});
}
let S = blank();
const allPlans = (st = S) => [...STARTERS, ...st.plans];
const planById = id => allPlans().find(p => p.id === id);
const curPlan = () => planById(S.planId) || STARTERS[0];
const U = () => S.profile.unit;

function exById(id) { return EXB.find(e => e.id === id) || S.custom.find(e => e.id === id) || {id, name:'Exercise', g:'core', type:'w', g2:[], bar:false, missing:true}; }
const allEx = () => [...EXB, ...S.custom];

/* ---------------- storage ---------------- */
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('photos'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch(e => { dbp = null; throw e; });
  return dbp;
}
async function idb(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction(store, mode); const q = fn(t.objectStore(store)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
}
async function load() {
  try { const v = await idb('kv', 'readonly', s => s.get('state')); if (v) return v; } catch (e) {}
  try { const l = localStorage.getItem(STORE_KEY); if (l) return JSON.parse(l); } catch (e) {}
  return null;
}
let saveTimer = null;
function save() { S.updatedAt = Date.now(); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 150); }
async function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const copy = JSON.parse(JSON.stringify(S));
  try { localStorage.setItem(STORE_KEY, JSON.stringify(copy)); } catch (e) {}
  try { await idb('kv', 'readwrite', s => s.put(copy, 'state')); } catch (e) {}
}
/* photos live as small JPEG files in their own drawer, never in the main save */
const photoURLs = {};
async function putPhoto(id, blob) { await idb('photos', 'readwrite', s => s.put(blob, id)); }
async function getPhoto(id) { try { return await idb('photos', 'readonly', s => s.get(id)); } catch (e) { return null; } }
async function delPhoto(id) { try { await idb('photos', 'readwrite', s => s.delete(id)); } catch (e) {} if (photoURLs[id]) { URL.revokeObjectURL(photoURLs[id]); delete photoURLs[id]; } }
async function photoURL(id) {
  if (photoURLs[id]) return photoURLs[id];
  const b = await getPhoto(id); if (!b) return '';
  try { photoURLs[id] = URL.createObjectURL(b); } catch (e) { return ''; }
  return photoURLs[id];
}
/* shrink a picture to about 1280px so hundreds of them fit comfortably */
async function shrink(file, max = 1280) {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
    const out = await new Promise(res => cv.toBlob(res, 'image/jpeg', .84));
    return out || file;
  } catch (e) { return file; }
}

/* ---------------- sound (made on the fly, no files) ---------------- */
let AC = null;
function ac() {
  if (!AC) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    try {
      AC = new C();
      const lp = AC.createBiquadFilter(), g = AC.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 2200; lp.Q.value = .5; g.gain.value = .9;
      lp.connect(g).connect(AC.destination); AC.out = lp;
    } catch (e) { return null; }
  }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
['touchstart', 'pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => ac(), {passive:true}));
function tone(f, dur, type = 'sine', vol = .15, when = 0, slide) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.02, dur / 3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.out || a.destination); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, vol = .12, when = 0, f1 = 800, f2 = 3000) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + when, n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.value = vol;
  s.connect(f).connect(g).connect(a.out || a.destination); s.start(t);
}
/* warm and low: soft tones, a dull iron clank for a finished set, a gong when you level up */
const SFX = {
  tap() { tone(300, .07, 'sine', .07, 0, 250); },
  pop() { tone(240, .11, 'sine', .09, 0, 380); },
  clank() { tone(132, .22, 'triangle', .12, 0, 118); tone(396, .18, 'sine', .035, 0, 380); noise(.06, .06, 0, 900, 400); },
  swish() { noise(.2, .05, 0, 320, 1100); },
  error() { tone(196, .16, 'sine', .07, 0, 165); tone(147, .24, 'sine', .06, .14); },
  chime() { tone(392, .5, 'sine', .05); tone(494, .7, 'sine', .04, .09); },
  sparkle() { [330, 392, 494, 659].forEach((f, i) => tone(f, .45, 'sine', .04, i * .09)); },
  bell() { tone(523, 1.2, 'sine', .07); tone(784, 1, 'sine', .03, .02); tone(523, 1.2, 'sine', .05, .45); },
  pr() { [262, 330, 392, 523, 659].forEach((f, i) => tone(f, .5, 'triangle', .045, i * .07)); tone(131, .8, 'sine', .08, .3); },
  done() { tone(262, .6, 'sine', .06); tone(330, .7, 'sine', .05, .1); tone(392, .8, 'sine', .045, .2); tone(523, 1, 'sine', .035, .32); },
  level() { tone(98, 2.2, 'sine', .12); tone(196, 1.8, 'triangle', .04, .02); [392, 494, 587, 784].forEach((f, i) => tone(f, .7, 'sine', .04, .25 + i * .11)); },
};
function sfx(n) { if (S.settings.sound === false) return; try { SFX[n](); } catch (e) {} }
function buzz(p) { try { if (S.settings.sound !== false && navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

/* ---------------- motion helpers ---------------- */
const calm = () => S.settings.motion === 'calm';
const fx = () => $('#fx');
function center(el) { const r = el.getBoundingClientRect(); return {x:r.left + r.width / 2, y:r.top + r.height / 2}; }
function popText(pt, text, c = '') {
  if (calm() || !pt) return;
  if (pt.getBoundingClientRect) pt = center(pt);
  const n = document.createElement('div'); n.className = 'fpop ' + c; n.textContent = text; fx().appendChild(n);
  n.animate([
    {transform:`translate(${pt.x}px,${pt.y}px) translate(-50%,-50%) scale(.6)`, opacity:0},
    {transform:`translate(${pt.x}px,${pt.y - 18}px) translate(-50%,-50%) scale(1.12)`, opacity:1, offset:.2},
    {transform:`translate(${pt.x}px,${pt.y - 24}px) translate(-50%,-50%) scale(1)`, opacity:1, offset:.7},
    {transform:`translate(${pt.x}px,${pt.y - 64}px) translate(-50%,-50%) scale(.95)`, opacity:0}
  ], {duration:1300, easing:'ease-out', fill:'both'}).finished.then(() => n.remove(), () => n.remove());
}
function sparkle(el, n = 10) {
  if (calm() || !el) return;
  const c = el.x != null ? el : center(el), cols = ['#ffd23f', '#ffb15c', '#ffffff', '#ff8a4c'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('div'); s.className = 'fspark'; s.textContent = i % 3 ? '✦' : '🔥';
    s.style.color = cols[i % cols.length]; s.style.fontSize = (12 + Math.random() * 14) + 'px'; fx().appendChild(s);
    const a = (i / n) * Math.PI * 2 + Math.random() * .5, d = 36 + Math.random() * 46, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * .75;
    s.animate([
      {transform:`translate(${c.x}px,${c.y}px) translate(-50%,-50%) scale(.2)`, opacity:0},
      {transform:`translate(${(c.x + x) / 2}px,${(c.y + y) / 2}px) translate(-50%,-50%) scale(1.3) rotate(90deg)`, opacity:1, offset:.35},
      {transform:`translate(${x}px,${y - 14}px) translate(-50%,-50%) scale(.4) rotate(200deg)`, opacity:0}
    ], {duration:650 + Math.random() * 300, delay:Math.random() * 90, easing:'cubic-bezier(.2,.8,.3,1)', fill:'both'}).finished.then(() => s.remove(), () => s.remove());
  }
}
function cls(el, c, ms = 600) { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), ms); }
function confetti(n = 120) {
  if (calm()) return;
  const cv = $('#confetti'), dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const g = cv.getContext && cv.getContext('2d'); if (!g) return; g.scale(dpr, dpr);
  const cols = ['#ffcf4a', '#ff8a4c', '#ffd9a0', '#e5533d', '#fff', '#8fd694', '#8ecdf7'];
  const P = Array.from({length:n}, () => ({x:innerWidth / 2 + (Math.random() - .5) * 80, y:innerHeight * .4, vx:(Math.random() - .5) * 15, vy:-Math.random() * 15 - 6,
    r:Math.random() * 6.28, vr:(Math.random() - .5) * .4, w:6 + Math.random() * 8, h:4 + Math.random() * 6, c:cols[Math.floor(Math.random() * cols.length)]}));
  const t0 = performance.now();
  const step = now => {
    g.clearRect(0, 0, innerWidth, innerHeight);
    const age = now - t0;
    P.forEach(p => {
      p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = clamp(1 - (age - 2000) / 800, 0, 1);
      g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
    });
    if (age < 2800) requestAnimationFrame(step); else g.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(step);
}
let toastT = null;
function toast(msg, ms = 2600, act) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (act ? `<button type="button" class="tact">${esc(act.label)}</button>` : '');
  t.onclick = act ? ev => { if (ev.target.closest('.tact')) { t.classList.remove('on'); clearTimeout(toastT); t.onclick = null; act.fn(); } } : null;
  t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}

/* ---------------- history and records ---------------- */
const doneSets = w => w.items.reduce((n, x) => n + x.sets.filter(s => s.done).length, 0);
const curBW = () => { const w = S.weights[S.weights.length - 1]; return w ? w.w : (S.profile.startW || (U() === 'kg' ? 80 : 180)); };
/* one number per set, so any two sets of the same exercise can be compared */
function score(ex, s) {
  if (!s) return 0;
  const t = typeof ex === 'string' ? exById(ex).type : ex.type, w = +s.w || 0, r = +s.r || 0, sec = +s.s || 0;
  if (t === 'w') return w > 0 && r > 0 ? w * (1 + Math.min(r, 15) / 30) : 0;
  if (t === 'b') return r * (1 + w / curBW());
  if (t === 't') return sec * (1 + w / curBW());
  return (+s.dist || 0) > 0 ? 1e5 + (+s.dist) * 1000 : sec;
}
const e1rm = s => (+s.w || 0) * (1 + Math.min(+s.r || 0, 15) / 30);
function histFor(id, skip) {
  const out = [];
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const w = S.workouts[i]; if (w.id === skip) continue;
    w.items.forEach(x => { if (x.ex === id) { const sets = x.sets.filter(s => s.done); if (sets.length) out.push({w, d:w.d, t:w.start, sets}); } });
  }
  return out;
}
function bestScore(id, skip) { let b = 0; histFor(id, skip).forEach(h => h.sets.forEach(s => { b = Math.max(b, score(id, s)); })); return b; }
function bestSet(id) { let b = null, bs = 0; histFor(id).forEach(h => h.sets.forEach(s => { const v = score(id, s); if (v > bs) { bs = v; b = Object.assign({d:h.d}, s); } })); return b; }
const lastTime = id => histFor(id)[0] || null;
function setText(ex, s, short = false) {
  const e = typeof ex === 'string' ? exById(ex) : ex, u = U(), w = +s.w || 0;
  if (e.type === 'w') return `${nice(w)}${short ? '' : ' ' + u} × ${s.r || 0}`;
  if (e.type === 'b') return `${s.r || 0} reps${w ? ` +${nice(w)}` : ''}`;
  if (e.type === 't') return `${dur(+s.s || 0)}${w ? ` +${nice(w)}` : ''}`;
  return `${dur(+s.s || 0)}${+s.dist ? ` · ${nice(+s.dist)} ${u === 'kg' ? 'km' : 'mi'}` : ''}`;
}
function targetText(e, x) {
  if (!x) return '';
  if (e.type === 'c') return `${x.sets > 1 ? x.sets + ' × ' : ''}${dur(x.s || 600)}`;
  if (e.type === 't') return `${x.sets} × ${dur(x.s || 30)}`;
  return `${x.sets} × ${x.r || 8}${x.r2 ? '–' + x.r2 : ''}${x.w ? ` @ ${nice(x.w)}` : ''}`;
}
/* how much you moved: weight x reps for lifts */
const volume = w => w.items.reduce((n, x) => n + (exById(x.ex).type === 'w' ? x.sets.filter(s => s.done).reduce((m, s) => m + (+s.w || 0) * (+s.r || 0), 0) : 0), 0);
const totalVolume = () => S.workouts.reduce((n, w) => n + volume(w), 0);
/* work credit for each part of you: 1 for the main muscle, half for helpers. Cardio counts a set per 10 minutes */
function credits(w, from = '') {
  const c = {}; STATS.forEach(s => { c[s[0]] = 0; });
  const ws = w ? [w] : S.workouts.filter(x => x.d >= from);
  ws.forEach(wk => wk.items.forEach(x => {
    const e = exById(x.ex), done = x.sets.filter(s => s.done); if (!done.length) return;
    const n = e.type === 'c' ? done.reduce((m, s) => m + Math.max(1, Math.round((+s.s || 0) / 600)), 0) : done.length;
    c[statOf(e.g)] += n; (e.g2 || []).forEach(g => { if (statOf(g) !== statOf(e.g)) c[statOf(g)] += n / 2; });
  }));
  return c;
}

/* ---------------- levels ---------------- */
const xpFor = L => 60 * L * (L - 1);
const levelOf = xp => { let L = 1; while (xpFor(L + 1) <= xp) L++; return L; };
const TITLES = [[1, 'Rookie'], [3, 'Getting after it'], [5, 'Regular'], [8, 'Grinder'], [11, 'Iron regular'], [14, 'Forged'], [18, 'Beast'], [22, 'Titan'], [27, 'Legend'], [33, 'Mythic']];
const titleOf = L => TITLES.filter(t => t[0] <= L).pop()[1];
const statLevel = c => 1 + Math.floor(Math.sqrt(c / 3));
const statProg = c => { const L = statLevel(c), a = 3 * (L - 1) ** 2, b = 3 * L ** 2; return clamp((c - a) / (b - a), 0, 1); };
function addXP(n, why) {
  if (!n) return {before:levelOf(S.xp), after:levelOf(S.xp)};
  const before = levelOf(S.xp); S.xp = Math.max(0, S.xp + n);
  S.xpLog.unshift({t:Date.now(), n, why}); if (S.xpLog.length > 200) S.xpLog.length = 200;
  save(); return {before, after:levelOf(S.xp)};
}

/* ---------------- weeks and streaks ---------------- */
const trainDays = (from, to) => new Set(S.workouts.filter(w => w.d >= from && w.d <= to && doneSets(w)).map(w => w.d));
const weekCount = wk => trainDays(wk, addDays(wk, 6)).size;
function weekStreak() {
  const tgt = S.profile.target, cur = weekOf(today()), c0 = dayOf(S.created), first = weekOf(S.workouts.reduce((m, w) => w.d < m ? w.d : m, c0));
  let n = weekCount(cur) >= tgt ? 1 : 0, wk = addDays(cur, -7);
  while (wk >= first && weekCount(wk) >= tgt) { n++; wk = addDays(wk, -7); }
  return n;
}
function bestWeekStreak() {
  if (!S.workouts.length) return 0;
  const tgt = S.profile.target; let wk = weekOf(S.workouts[0].d), run = 0, best = 0;
  const cur = weekOf(today());
  while (wk <= cur) { if (weekCount(wk) >= tgt) { run++; best = Math.max(best, run); } else if (wk !== cur) run = 0; wk = addDays(wk, 7); }
  return best;
}
const lastWorkout = () => { for (let i = S.workouts.length - 1; i >= 0; i--) if (doneSets(S.workouts[i])) return S.workouts[i]; return null; };
const daysSince = () => { const l = lastWorkout(); return l ? daysBetween(l.d, today()) : null; };

/* ---------------- what's next in the plan ---------------- */
function nextDay(p = curPlan()) {
  if (!p.days.length) return null;
  const i = clamp(+S.next[p.id] || 0, 0, p.days.length - 1);
  return p.days[i] || p.days[0];
}
function advancePlan(planId, dayId) {
  const p = planById(planId); if (!p) return;
  const i = p.days.findIndex(d => d.id === dayId); if (i < 0) return;
  S.next[p.id] = (i + 1) % p.days.length;
}

/* ---------------- badges ---------------- */
const BADGES = [
  ['start', '🌱', 'Lit the fire', 'You set up Forge'],
  ['first', '🔨', 'First one in', 'Finished your first workout'],
  ['w5', '🥾', 'Five down', '5 workouts'], ['w10', '🔟', 'Ten strong', '10 workouts'], ['w25', '⚙️', 'Twenty-five', '25 workouts'],
  ['w50', '🏋️', 'Fifty', '50 workouts'], ['w100', '💯', 'Hundred club', '100 workouts'], ['w250', '🗿', 'Built different', '250 workouts'],
  ['pr1', '⚡', 'New record', 'Beat one of your own bests'], ['pr10', '🌩️', 'Record breaker', '10 new records'], ['pr50', '🌋', 'Unstoppable', '50 new records'],
  ['ws2', '🔥', 'Two good weeks', 'Hit your weekly goal 2 weeks running'], ['ws4', '🗓️', 'A solid month', '4 weeks running'], ['ws8', '🏅', 'Two months', '8 weeks running'],
  ['ws12', '🏆', 'Twelve weeks', '12 weeks running'], ['ws26', '👑', 'Half a year', '26 weeks running'],
  ['legs10', '🦵', 'Leg day legend', '10 workouts with leg work'], ['grip50', '✊', 'Iron grip', '50 sets of grip work'], ['core50', '🎯', 'Rock core', '50 sets of core work'],
  ['engine10', '🫁', 'Big engine', '10 hours of cardio'], ['balanced', '⚖️', 'Balanced', 'Trained every part in one week'],
  ['early', '🌅', 'Early bird', 'Started a workout before 7 AM'], ['late', '🌙', 'Night shift', 'Started a workout after 10 PM'],
  ['big', '🏗️', 'Heavy day', 'Moved 10,000 in one workout'], ['whale', '🐋', 'Whale lifter', 'Moved 250,000 all told'],
  ['comeback', '🔁', 'Comeback', 'Back after a week or more away'], ['oldself', '🦁', 'Better than back then', 'Matched one of your old bests'],
  ['weigh1', '📏', 'On the scale', 'First weigh-in'], ['weigh20', '📉', 'Keeping score', '20 weigh-ins'],
  ['photo1', '📸', 'Day one', 'First progress photo'], ['photo8', '🖼️', 'Then and now', '8 progress photos'],
  ['goal1', '🎯', 'Goal crushed', 'Finished a goal'], ['plan', '📋', 'Your own plan', 'Made or pasted a plan'],
  ['lv5', '🥉', 'Level 5', 'Reached level 5'], ['lv10', '🥈', 'Level 10', 'Reached level 10'], ['lv20', '🥇', 'Level 20', 'Reached level 20'], ['lv30', '💎', 'Level 30', 'Reached level 30'],
];
let awardQ = [];
function award(id) {
  if (S.wins[id] || !BADGES.some(b => b[0] === id)) return false;
  S.wins[id] = Date.now(); save();
  awardQ.push(id); setTimeout(flushAwards, 500);
  return true;
}
let flushing = false;
async function flushAwards() {
  if (flushing || !awardQ.length || $('#setup:not(.hidden)') || $('#lock:not(.hidden)')) return;
  flushing = true;
  while (awardQ.length) {
    const b = BADGES.find(x => x[0] === awardQ.shift()); if (!b) continue;
    const n = $('#badgePop'); n.innerHTML = `<span class="bp-e">${b[1]}</span><span><b>${esc(b[2])}</b><small>${esc(b[3])}</small></span>`;
    n.classList.add('on'); sfx('sparkle'); sparkle(n, 14);
    await wait(2600); n.classList.remove('on'); await wait(400);
  }
  flushing = false;
  if (view === 'wins') renderWins();
}
/* look over everything and hand out whatever has been earned */
function evaluate() {
  const ws = S.workouts.filter(w => doneSets(w)), n = ws.length;
  if (n >= 1) award('first');
  [[5, 'w5'], [10, 'w10'], [25, 'w25'], [50, 'w50'], [100, 'w100'], [250, 'w250']].forEach(([k, id]) => { if (n >= k) award(id); });
  const prs = ws.reduce((m, w) => m + (w.prs || []).length, 0);
  if (prs >= 1) award('pr1'); if (prs >= 10) award('pr10'); if (prs >= 50) award('pr50');
  const st = Math.max(weekStreak(), bestWeekStreak());
  [[2, 'ws2'], [4, 'ws4'], [8, 'ws8'], [12, 'ws12'], [26, 'ws26']].forEach(([k, id]) => { if (st >= k) award(id); });
  const legDays = ws.filter(w => credits(w).legs >= 2).length; if (legDays >= 10) award('legs10');
  const all = credits(null, '');
  if (all.grip >= 50) award('grip50'); if (all.core >= 50) award('core50');
  const cardioMin = ws.reduce((m, w) => m + w.items.reduce((k, x) => k + (exById(x.ex).type === 'c' ? x.sets.filter(s => s.done).reduce((j, s) => j + (+s.s || 0) / 60, 0) : 0), 0), 0);
  if (cardioMin >= 600) award('engine10');
  const wk = credits(null, weekOf(today())); if (STATS.every(s => wk[s[0]] > 0)) award('balanced');
  ws.forEach(w => { const h = new Date(w.start).getHours(); if (h >= 3 && h < 7) award('early'); if (h >= 22) award('late'); });
  const big = U() === 'kg' ? 4500 : 10000; if (ws.some(w => volume(w) >= big)) award('big');
  if (totalVolume() >= (U() === 'kg' ? 113000 : 250000)) award('whale');
  if (S.weights.length >= 1) award('weigh1'); if (S.weights.length >= 20) award('weigh20');
  if (S.photos.length >= 1) award('photo1'); if (S.photos.length >= 8) award('photo8');
  if (S.goals.some(g => g.done)) award('goal1');
  if (S.plans.length) award('plan');
  const L = levelOf(S.xp); [[5, 'lv5'], [10, 'lv10'], [20, 'lv20'], [30, 'lv30']].forEach(([k, id]) => { if (L >= k) award(id); });
  checkGoals();
}

/* ---------------- goals ---------------- */
const GOAL_KINDS = [['lift', '🏋️', 'Lift a number'], ['weight', '⚖️', 'Reach a body weight'], ['count', '🔢', 'Finish a number of workouts'], ['streak', '🔥', 'Keep a week streak']];
function goalProgress(g) {
  if (g.kind === 'lift') {
    const e = exById(g.ex), tgt = score(e, {w:g.w, r:g.r || 1, s:g.s}), b = bestScore(g.ex);
    return {f:tgt ? clamp(b / tgt, 0, 1) : 0, now:b ? setText(e, bestSet(g.ex) || {}) : 'Not logged yet', label:`${e.name}: ${goalTarget(g)}`};
  }
  if (g.kind === 'weight') {
    const now = curBW(), start = g.from || now, d = start - g.w;
    const f = Math.abs(d) < .05 ? (Math.abs(now - g.w) < .05 ? 1 : 0) : clamp((start - now) / d, 0, 1);
    return {f, now:`${nice(now)} ${U()} now`, label:`Weigh ${nice(g.w)} ${U()}`};
  }
  if (g.kind === 'count') {
    const c = S.workouts.filter(w => w.start >= g.created && doneSets(w)).length;
    return {f:clamp(c / g.n, 0, 1), now:`${c} of ${g.n}`, label:`${g.n} workouts`};
  }
  const s = weekStreak();
  return {f:clamp(s / g.n, 0, 1), now:`${plural(s, 'week')} now`, label:`${g.n}-week streak`};
}
function goalTarget(g) { const e = exById(g.ex); return e.type === 'w' ? `${nice(g.w)} ${U()}${(g.r || 1) > 1 ? ' × ' + g.r : ''}` : e.type === 't' ? dur(g.s || 60) : `${g.r} reps`; }
function checkGoals() {
  S.goals.forEach(g => {
    if (g.done) return;
    if (goalProgress(g).f >= 1) { g.done = Date.now(); save(); award('goal1'); setTimeout(() => { confetti(140); sfx('done'); toast(`Goal done: ${goalProgress(g).label} 🎯`, 4200); }, 700); }
  });
}

/* ---------------- the coach ---------------- */
function coachLines() {
  const out = [], ds = daysSince(), t = today(), wk = weekOf(t), cnt = weekCount(wk), tgt = S.profile.target, st = weekStreak(), nd = nextDay();
  const name = S.profile.name ? `, ${S.profile.name}` : '';
  if (ds === null) out.push(pick([`The first one is the hardest${name}. Keep it short today and just show up.`, `Day one${name}. Go light, learn the moves, and leave a little in the tank.`]));
  else if (ds === 0) out.push(pick([`Done for today. Eat well and sleep: that's when the muscle gets built.`, `That's a day in the bank. Rest up, you earned it.`, `Workout logged. Tomorrow-you says thanks.`]));
  else if (ds <= 2) out.push(pick([`You're rested and ready. ${nd ? nd.name + ' is up next.' : ''}`, `Good timing for the next one${name}. Keep the rhythm going.`]));
  else if (ds <= 6) out.push(`It's been ${ds} days. Even 20 minutes keeps the fire lit.`);
  else out.push(`Welcome back${name}. No guilt, just start a bit lighter than last time and build from there.`);
  const left = tgt - cnt, dleft = 6 - daysBetween(wk, t);
  if (ds !== 0 && left > 0 && left <= dleft + 1 && st > 0) out.push(`${plural(left, 'more workout')} this week keeps your ${plural(st, 'week')} streak alive.`);
  else if (cnt >= tgt && ds !== 0) out.push(`Weekly goal already hit. Anything more is a bonus.`);
  const c = credits(null, addDays(t, -13)), f = S.profile.focus || [];
  if (S.workouts.length >= 3) {
    const lows = STATS.map(s => s[0]).filter(k => f.includes(k)).sort((a, b) => c[a] - c[b]);
    const top = STATS.map(s => s[0]).sort((a, b) => c[b] - c[a])[0];
    if (lows.length && c[top] >= 6 && c[lows[0]] < c[top] / 2) out.push(`${statName(lows[0])} are behind: ${nice(c[lows[0]])} sets in two weeks, next to ${nice(c[top])} for ${statName(top).toLowerCase()}.`.replace('Back are', 'Back is').replace('Core are', 'Core is').replace('Engine are', 'Your engine is').replace('Chest are', 'Chest is').replace('Grip are', 'Grip is'));
  }
  return out;
}

/* ---------------- reading a plan you paste in ---------------- */
const normName = s => String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const singular = s => s.split(' ').map(w => w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w).join(' ');
function matchEx(name) {
  const n = normName(name); if (!n) return null;
  if (ALIAS[n]) return exById(ALIAS[n]);
  const n1 = singular(n);
  for (const e of allEx()) { const en = normName(e.name); if (en === n || singular(en) === n1) return e; }
  for (const [k, v] of Object.entries(ALIAS)) if (singular(k) === n1) return exById(v);
  /* closest name by shared words */
  const words = new Set(n1.split(' ')); let best = null, bs = 0;
  for (const e of allEx()) {
    const ew = singular(normName(e.name)).split(' '); const hit = ew.filter(w => words.has(w)).length;
    const sc = hit / Math.max(ew.length, words.size);
    if (sc > bs) { bs = sc; best = e; }
  }
  return bs >= .6 ? best : null;
}
function guessGroup(n) {
  n = normName(n);
  const R = [[/leg curl|hamstring|glute|hip|deadlift|good morning|bridge/, 'hams'], [/calf|calves/, 'calves'], [/squat|lunge|leg|quad|step/, 'quads'], [/curl|tricep|bicep|arm/, 'arms'],
    [/wrist|grip|forearm|hang|pinch|carry/, 'grip'], [/row|pull|lat|back|shrug|chin/, 'back'], [/bench|chest|push ?up|fly|dip/, 'chest'], [/shoulder|overhead|raise|press/, 'shoulders'],
    [/plank|ab|core|crunch|sit ?up|twist|hollow|leg raise/, 'core'], [/run|jog|bike|cycle|row erg|swim|walk|rope|cardio|sprint|bag|box|kick|punch/, 'cardio']];
  for (const [re, g] of R) if (re.test(n)) return g;
  return 'core';
}
const WEEKDAYS = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i;
function dayHead(L) {
  const m = L.match(/^(day\s*\d*|workout\s*[a-z0-9]?|session\s*\d*|week\s*\d+\s*,?\s*day\s*\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s*(?:[:\-–—(]\s*(.*?)\)?)?\s*:?\s*$/i);
  if (!m) return null;
  const head = m[1].trim().replace(/^./, c => c.toUpperCase()), rest = (m[2] || '').trim();
  if (rest && /\d+\s*(x|×|sets?)\s*\d+/i.test(rest)) return null;
  if (!rest) return head;
  return WEEKDAYS.test(head) ? `${head}: ${rest}` : rest;
}
function parsePlan(text) {
  const lines = String(text || '').split(/\r?\n/);
  const plan = {name:'', days:[]}; let day = null, unknown = [];
  const startDay = name => { day = {id:uid(), name:String(name).trim().slice(0, 40) || `Day ${plan.days.length + 1}`, items:[]}; plan.days.push(day); };
  for (let raw of lines) {
    let L = raw.replace(/\*\*|__|`/g, '').replace(/\t/g, ' ').trim(); if (!L) continue;
    let m;
    if ((m = L.match(/^#*\s*plan\s*(?:name)?\s*[:\-–]\s*(.+)$/i)) || (!plan.name && !plan.days.length && (m = L.match(/^#\s+(.+)$/)))) { plan.name = m[1].trim().slice(0, 60); continue; }
    const hashed = /^#{1,4}\s*/.test(L); if (hashed) L = L.replace(/^#{1,4}\s*/, '');
    const dh = dayHead(L);
    if (dh) { startDay(dh); continue; }
    if (hashed) { startDay(L.replace(/[:\-–]\s*$/, '')); continue; }
    L = L.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, '');
    const low = L.toLowerCase();
    /* notes in brackets or after " - " at the end */
    let note = ''; const pm = L.match(/\(([^)]*)\)\s*$/); if (pm) { note = pm[1]; L = L.slice(0, pm.index).trim(); }
    const sm = L.match(/(\d+)\s*(?:sets?\s*(?:of|x|×)?|x|×|\*)\s*(\d+)(?:\s*(?:-|–|to)\s*(\d+))?\s*(s\b|secs?\b|seconds?\b|min\b|mins\b|minutes?\b|reps?\b)?/i);
    const tmOnly = L.match(/(\d+(?:\.\d+)?)\s*(s|secs?|seconds?|min|mins|minutes?)\b/i);
    const wm = L.match(/(?:@|\bat\b)\s*(\d+(?:\.\d+)?)\s*(?:lbs?|kg|pounds?)?|(\d+(?:\.\d+)?)\s*(?:lbs?|kg|pounds?)\b/i);
    const dm = L.match(/(\d+(?:\.\d+)?)\s*(mi|miles?|km)\b/i);
    const cut = [sm, tmOnly, wm, dm].filter(Boolean).map(x => x.index).sort((a, b) => a - b)[0];
    if (cut == null) { if (/:\s*$/.test(L) && L.length < 40) { startDay(L.replace(/:\s*$/, '')); } continue; }
    let name = L.slice(0, cut).replace(/[\s:,\-–—]+$/, '').trim();
    if (!name) continue;
    const rest = L.slice(cut);
    const dashNote = rest.match(/\s[-–—]\s(.+)$/); if (dashNote && !note) note = dashNote[1];
    if (!day) startDay(plan.days.length ? `Day ${plan.days.length + 1}` : 'Day 1');
    let e = matchEx(name);
    const item = {ex:'', sets:3, r:null, r2:null, s:null, w:null, dist:null, note:note.slice(0, 120)};
    if (sm) {
      item.sets = clamp(+sm[1], 1, 20); const unit = (sm[4] || '').toLowerCase();
      if (/^s/.test(unit)) item.s = +sm[2]; else if (/^m/.test(unit)) item.s = +sm[2] * 60;
      else { item.r = +sm[2]; if (sm[3]) item.r2 = +sm[3]; }
    } else if (tmOnly) { item.sets = 1; item.s = /^m/i.test(tmOnly[2]) ? +tmOnly[1] * 60 : +tmOnly[1]; }
    if (wm) item.w = +(wm[1] || wm[2]);
    if (dm) item.dist = +dm[1];
    if (!e) {
      const type = item.s && (item.sets === 1 || item.s >= 300) ? 'c' : item.s ? 't' : item.w ? 'w' : /push|pull|chin|dip|burpee|sit ?up|crunch|squat jump|jump/.test(low) ? 'b' : 'w';
      e = {id:'x' + uid(), name:name.replace(/^./, c => c.toUpperCase()).slice(0, 50), g:type === 'c' ? 'cardio' : guessGroup(name), type, g2:[], bar:false, custom:true, fresh:true};
      unknown.push(e);
    }
    item.ex = e.id;
    if (e.type === 'c' && !item.s) item.s = 600;
    if (e.type === 't' && !item.s) item.s = item.r || 30;
    if (e.type === 't' || e.type === 'c') item.r = null;
    if ((e.type === 'w' || e.type === 'b') && !item.r) { item.r = 8; item.s = null; }
    if (e.type === 'w' || e.type === 'b') item.s = null;
    day.items.push(item);
  }
  plan.days = plan.days.filter(d => d.items.length);
  if (!plan.name) plan.name = 'My plan';
  /* a made-up exercise used twice is the same one */
  const seen = {}; unknown = unknown.filter(e => { const k = normName(e.name); if (seen[k]) { plan.days.forEach(d => d.items.forEach(x => { if (x.ex === e.id) x.ex = seen[k].id; })); return false; } seen[k] = e; return true; });
  return {plan, newEx:unknown};
}
const PLAN_PROMPT = () => `Can you write me a workout plan I can paste into my Forge app? Use exactly this layout, one exercise per line:

Plan: (plan name)
Day: (day name)
Back squat 3x5 @ 135
Romanian deadlift 3x8-10
Plank 3x45s
Run 20 min

About me: I train ${S.profile.target} days a week, I use ${U()}, and I want to focus on ${(S.profile.focus || []).map(k => statName(k).toLowerCase()).join(', ') || 'everything'}.`;

/* ---------------- header and tabs ---------------- */
function greet() { const h = new Date().getHours(); return h < 4 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function renderHeader() {
  const L = levelOf(S.xp), st = weekStreak();
  $('#hello').textContent = `${greet()}${S.profile.name ? ', ' + S.profile.name : ''}`;
  $('#sub').textContent = `Level ${L} · ${titleOf(L)}`;
  $('#streakN').textContent = st; $('#streakBtn').classList.toggle('cold', !st);
}
let view = 'today';
function setView(v) {
  view = v; document.body.dataset.view = v;
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  renderAll(); window.scrollTo(0, 0);
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b && b.dataset.view !== view) { sfx('tap'); setView(b.dataset.view); } });
function renderAll() {
  renderHeader();
  if (view === 'today') renderToday(); else if (view === 'plans') renderPlans(); else if (view === 'progress') renderProgress(); else if (view === 'wins') renderWins(); else renderMore();
  if (liveOpen) renderLive();
}

/* ---------------- sheets ---------------- */
let sheetOpen = false, sheetClose = null;
function openSheet(html, {onClose, cls:c = ''} = {}) {
  const w = $('#sheetWrap'), sh = $('#sheet');
  sh.className = 'sheet ' + c;
  sh.innerHTML = `<div class="grab"></div><button class="x" data-a="close" aria-label="Close">✕</button>` + html;
  sh.scrollTop = 0; w.classList.add('on'); w.setAttribute('aria-hidden', 'false');
  if (!sheetOpen) sfx('pop');
  sheetOpen = true; sheetClose = onClose || null; sh.onclick = null; sh.oninput = null; sh.onchange = null;
  return sh;
}
function closeSheet() {
  if (!sheetOpen) return Promise.resolve();
  const w = $('#sheetWrap'); w.classList.remove('on'); w.setAttribute('aria-hidden', 'true'); sheetOpen = false;
  if (document.activeElement && $('#sheet').contains(document.activeElement)) document.activeElement.blur();
  const f = sheetClose; sheetClose = null; if (f) f();
  maybeReload();
  return wait(calm() ? 60 : 260);
}
$('#sheetBg').addEventListener('click', () => closeSheet());
$('#sheet').addEventListener('click', e => { if (e.target.closest('[data-a="close"]')) closeSheet(); }, true);
let tStart = null;
$('#sheet').addEventListener('touchstart', e => { tStart = $('#sheet').scrollTop <= 0 && !e.target.closest('input,textarea,.stepper,.cmp-wrap,.chart') ? e.touches[0].clientY : null; }, {passive:true});
$('#sheet').addEventListener('touchend', e => { if (tStart != null && e.changedTouches[0].clientY - tStart > 110) closeSheet(); tStart = null; }, {passive:true});

/* number steppers: tap for one step, hold and it speeds up */
function stepper(id, val, {min = 0, max = 9999, step = 1, show = v => v} = {}) {
  return `<div class="stepper" data-st="${id}" data-v="${val}" data-min="${min}" data-max="${max}" data-step="${step}">
    <button type="button" data-d="-1" aria-label="Less">−</button><output>${show(val)}</output><button type="button" data-d="1" aria-label="More">＋</button></div>`;
}
function bindSteppers(root, shows, onChange) {
  let holdT = null, rep = 0;
  const bump = (st, d) => {
    const step = +st.dataset.step, min = +st.dataset.min, max = +st.dataset.max;
    const mult = rep > 18 ? 10 : rep > 8 ? 4 : 1;
    const v = clamp(Math.round((+st.dataset.v + d * step * mult) / step) * step, min, max);
    const fixed = Math.round(v * 1000) / 1000;
    if (fixed === +st.dataset.v) return;
    st.dataset.v = fixed; $('output', st).textContent = (shows[st.dataset.st] || (x => x))(fixed);
    sfx('tap'); onChange && onChange(st.dataset.st, fixed);
  };
  const stop = () => { clearTimeout(holdT); holdT = null; rep = 0; };
  if (root._stp) { root.removeEventListener('pointerdown', root._stp[0]); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => root.removeEventListener(n, root._stp[1])); }
  const down = ev => {
    const b = ev.target.closest('.stepper button'); if (!b) return;
    ev.preventDefault(); const st = b.closest('.stepper'), d = +b.dataset.d;
    rep = 0; bump(st, d);
    const loop = () => { rep++; bump(st, d); holdT = setTimeout(loop, rep > 8 ? 60 : 110); };
    holdT = setTimeout(loop, 420);
  };
  root._stp = [down, stop]; root.addEventListener('pointerdown', down);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => root.addEventListener(n, stop));
}
const stVal = (root, id) => +$(`[data-st="${id}"]`, root).dataset.v;
const bar = (f, c = '') => `<div class="meter ${c}"><i style="width:${Math.round(clamp(f, 0, 1) * 100)}%"></i></div>`;

/* ---------------- today ---------------- */
function levelCard() {
  const L = levelOf(S.xp), a = xpFor(L), b = xpFor(L + 1), f = (S.xp - a) / (b - a);
  return `<button type="button" class="card lvl" data-a="level">
    <span class="lv-badge"><small>LV</small><b>${L}</b></span>
    <span class="lv-info"><b>${esc(titleOf(L))}</b>${bar(f, 'xp')}<small>${int(S.xp - a)} / ${int(b - a)} XP · ${int(b - S.xp)} to level ${L + 1}</small></span></button>`;
}
function weekCard() {
  const t = today(), wk = weekOf(t), days = trainDays(wk, addDays(wk, 6)), cnt = days.size, tgt = S.profile.target, st = weekStreak();
  const cells = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(wk, i); return `<span class="wd${days.has(d) ? ' on' : ''}${d === t ? ' today' : ''}${d > t ? ' later' : ''}"><small>${DAYS[(i + 1) % 7][0]}</small><i>${days.has(d) ? '🔥' : ''}</i></span>`; }).join('');
  return `<div class="card pad week"><h3>This week <small>${cnt} of ${tgt}${cnt >= tgt ? ' ✓' : ''}</small></h3><div class="wdays">${cells}</div>
    ${bar(cnt / tgt, cnt >= tgt ? 'gold' : '')}<p class="mini">${st ? `🔥 ${plural(st, 'week')} in a row hitting your goal` : `Hit ${tgt} workouts this week to start a streak`}</p></div>`;
}
function nextCard() {
  const p = curPlan(), d = nextDay(p);
  if (!d) return `<div class="card pad"><h3>Up next</h3><p class="mini">Your plan has no days yet.</p><button class="btn" data-a="plans">Pick a plan</button></div>`;
  const rows = d.items.slice(0, 6).map(x => {
    const e = exById(x.ex), l = lastTime(x.ex), sug = suggest(x.ex, x);
    return `<li><b>${esc(e.name)}</b><span>${esc(targetText(e, x))}</span><small>${sug.up ? `⬆ try ${nice(sug.w)} ${U()}` : l ? 'last ' + esc(setText(e, l.sets[0], true)) : 'new'}</small></li>`;
  }).join('');
  return `<div class="card next"><div class="nx-top"><span>${p.emoji} ${esc(p.name)}</span><button type="button" data-a="swapday">Change day</button></div>
    <h2>${esc(d.name)}</h2><ul class="nx-list">${rows}${d.items.length > 6 ? `<li class="more">+ ${d.items.length - 6} more</li>` : ''}</ul>
    <button type="button" class="btn big go" data-a="start">Start workout</button>
    <button type="button" class="link" data-a="empty">Or start an empty one</button></div>`;
}
function renderToday() {
  const el = $('#todayBody'); if (!el) return;
  const lw = S.weights[S.weights.length - 1], lp = S.photos[S.photos.length - 1], goals = S.goals.filter(g => !g.done);
  const lines = coachLines();
  el.innerHTML = (S.active ? `<button type="button" class="card resume" data-a="resume"><span>🏋️</span><span><b>${esc(S.active.name)} in progress</b><small>${doneSets(S.active)} sets done · started ${clock(S.active.start)}</small></span><i>Resume</i></button>` : '')
    + levelCard() + weekCard() + (S.active ? '' : nextCard())
    + `<div class="coach"><span class="co-av">🔥</span><div class="co-b">${lines.map(l => `<p>${esc(l)}</p>`).join('')}</div></div>`
    + `<div class="quick">
      <button type="button" data-a="weigh"><span>⚖️</span><b>Weigh in</b><small>${lw ? nice(lw.w) + ' ' + U() + (lw.d === today() ? ' today' : '') : 'Not yet'}</small></button>
      <button type="button" data-a="photo"><span>📸</span><b>Photo</b><small>${lp ? (lp.d === today() ? 'Today' : daysBetween(lp.d, today()) + ' days ago') : 'Not yet'}</small></button>
      <button type="button" data-a="goals"><span>🎯</span><b>Goals</b><small>${goals.length ? goals.length + ' going' : 'Set one'}</small></button></div>`
    + (goals.length ? `<div class="card pad"><h3>Goals</h3>${goals.slice(0, 3).map(goalRow).join('')}</div>` : '');
}
function goalRow(g) {
  const p = goalProgress(g);
  return `<button type="button" class="goal-row${g.done ? ' done' : ''}" data-goal="${g.id}"><span class="gr-t"><b>${esc(p.label)}</b><small>${g.done ? 'Done ' + monDay(dayStr(g.done)) + ' 🎯' : esc(p.now)}</small></span>${bar(p.f, g.done ? 'gold' : '')}</button>`;
}
$('#todayBody').addEventListener('click', e => {
  const b = e.target.closest('[data-a],[data-goal]'); if (!b) return;
  if (b.dataset.goal) return goalSheet(b.dataset.goal);
  const a = b.dataset.a;
  if (a === 'start') { const p = curPlan(); startWorkout(p, nextDay(p)); }
  else if (a === 'empty') startWorkout(null, null);
  else if (a === 'resume') openLive();
  else if (a === 'swapday') swapDaySheet();
  else if (a === 'plans') setView('plans');
  else if (a === 'weigh') weighSheet();
  else if (a === 'photo') photoAdd();
  else if (a === 'goals') goalsSheet();
  else if (a === 'level') setView('wins');
});
function swapDaySheet() {
  const p = curPlan(), nd = nextDay(p);
  const sh = openSheet(`<h2>Which day?</h2><p class="muted">From ${esc(p.name)}. Pick any day; the plan carries on from there.</p>
    <div class="rows">${p.days.map((d, i) => `<button type="button" class="row${d === nd ? ' on' : ''}" data-i="${i}"><span>${esc(d.name)}</span><small>${plural(d.items.length, 'exercise')}</small></button>`).join('')}</div>
    <button type="button" class="btn ghost" data-a="plans">Change plan</button>`);
  sh.onclick = e => {
    if (e.target.closest('[data-a="plans"]')) { closeSheet(); setView('plans'); return; }
    const r = e.target.closest('[data-i]'); if (!r) return;
    S.next[p.id] = +r.dataset.i; save(); sfx('tap'); closeSheet(); renderAll();
  };
}

/* what to aim for today: a bit more than last time if you hit every rep */
function suggest(id, x) {
  const e = exById(id), l = lastTime(id);
  if (e.type !== 'w' || !l) return {w:x && x.w || (l ? Math.max(...l.sets.map(s => +s.w || 0)) : null), up:false};
  const top = Math.max(...l.sets.map(s => +s.w || 0)); if (!top) return {w:x && x.w || null, up:false};
  const want = x && x.r ? x.r : 0, need = x && x.sets ? x.sets : l.sets.length;
  const hit = want && l.sets.filter(s => (+s.w || 0) >= top && (+s.r || 0) >= want).length >= need;
  const legs = ['quads', 'hams'].includes(e.g), kg = U() === 'kg';
  const inc = e.bar ? (legs ? (kg ? 5 : 10) : (kg ? 2.5 : 5)) : (kg ? 2 : 5);
  return hit ? {w:top + inc, up:true} : {w:top, up:false};
}

/* ---------------- a workout in progress ---------------- */
function makeSets(id, x) {
  const e = exById(id), l = lastTime(id), n = x ? x.sets : (l ? l.sets.length : 3), sug = suggest(id, x);
  return Array.from({length:n}, (_, i) => {
    const ls = l ? (l.sets[i] || l.sets[l.sets.length - 1]) : null;
    return {w:null, r:null, s:null, dist:null, done:false, pr:false,
      tw:e.type === 'w' ? sug.w : (x && x.w) || (ls && ls.w) || null,
      tr:(x && x.r) || (ls && ls.r) || (e.type === 'w' || e.type === 'b' ? 8 : null),
      ts:(x && x.s) || (ls && ls.s) || (e.type === 't' ? 30 : e.type === 'c' ? 1200 : null)};
  });
}
function startWorkout(plan, day) {
  if (S.active) { openLive(); toast('Finish or end this workout first'); return; }
  const items = day ? day.items.map(x => ({ex:x.ex, sets:makeSets(x.ex, x)})) : [];
  S.active = {id:uid(), name:day ? day.name : 'Workout', planId:plan && day ? plan.id : null, dayId:day ? day.id : null, start:Date.now(), d:today(), items, rest:null};
  save(); sfx('clank'); buzz(20); openLive();
  if (!items.length) setTimeout(() => exPicker(id => { addExercise(id); }), 350);
}
function addExercise(id) {
  if (!S.active) return;
  S.active.items.push({ex:id, sets:makeSets(id, null)}); save(); renderLive();
  setTimeout(() => { const c = $$('#lvBody .exc').pop(); if (c && c.scrollIntoView) c.scrollIntoView({behavior:calm() ? 'auto' : 'smooth', block:'center'}); }, 50);
}
let liveOpen = false, liveTick = null;
function openLive() {
  if (!S.active) return;
  liveOpen = true; const el = $('#live'); el.classList.remove('hidden'); document.body.classList.add('in-live');
  renderLive(); clearInterval(liveTick); liveTick = setInterval(tickLive, 500); tickLive();
}
function hideLive() {
  liveOpen = false; $('#live').classList.add('hidden'); document.body.classList.remove('in-live'); clearInterval(liveTick); renderAll();
}
const FIELDS = {w:[['w', () => U()], ['r', () => 'Reps']], b:[['r', () => 'Reps'], ['w', () => '+' + U()]], t:[['s', () => 'Sec'], ['w', () => '+' + U()]], c:[['m', () => 'Min'], ['dist', () => U() === 'kg' ? 'km' : 'mi']]};
function fieldVal(s, f) { if (f === 'm') return s.s != null ? nice(s.s / 60) : ''; return s[f] != null ? nice(s[f]) : ''; }
function fieldHint(s, f, e) {
  if (f === 'w') return e.type === 'w' ? (s.tw != null ? nice(s.tw) : '') : (s.tw ? nice(s.tw) : '0');
  if (f === 'r') return s.tr != null ? String(s.tr) : '';
  if (f === 's') return s.ts != null ? String(s.ts) : '30';
  if (f === 'm') return s.ts != null ? nice(s.ts / 60) : '20';
  return '';
}
function liveCard(x, i) {
  const e = exById(x.ex), l = lastTime(x.ex), b = bestSet(x.ex), F = FIELDS[e.type] || FIELDS.w;
  const sug = e.type === 'w' && x.sets[0] && x.sets[0].tw != null && l && x.sets[0].tw > Math.max(...l.sets.map(s => +s.w || 0));
  const info = l ? `Last time: ${l.sets.map(s => esc(setText(e, s, true))).join(', ')}${b ? ` · Best ${esc(setText(e, b, true))}` : ''}` : 'First time logging this one';
  const old = S.old[x.ex] && !S.oldHit[x.ex] ? `<div class="exc-old">🦁 Old best: ${esc(setText(e, S.old[x.ex]))}</div>` : '';
  return `<div class="card exc" data-i="${i}" style="--c:var(--g-${statOf(e.g)})">
    <div class="exc-h"><button type="button" class="exc-n" data-a="hist">${esc(e.name)}</button><span class="gchip">${statEmoji(statOf(e.g))} ${esc(GROUPS[e.g][0])}</span><button type="button" class="exc-m" data-a="menu" aria-label="More">⋯</button></div>
    <div class="exc-last">${info}</div>${sug ? `<div class="exc-up">⬆ You hit every rep last time. Try ${nice(x.sets[0].tw)} ${U()} today.</div>` : ''}${old}
    <div class="sets"><div class="setrow head"><span>Set</span>${F.map(f => `<span>${esc(f[1]())}</span>`).join('')}<span></span></div>
    ${x.sets.map((s, j) => `<div class="setrow${s.done ? ' done' : ''}${s.pr ? ' pr' : ''}" data-s="${j}"><button type="button" class="sn" data-a="setmenu">${s.pr ? '⚡' : j + 1}</button>
      ${F.map(([f]) => `<input data-f="${f}" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${esc(fieldVal(s, f))}" placeholder="${esc(fieldHint(s, f, e))}" aria-label="${esc(f)}">`).join('')}
      <button type="button" class="ck" data-a="ck" aria-label="Done">✓</button></div>`).join('')}</div>
    <div class="exc-f"><button type="button" data-a="addset">＋ Set</button>${e.bar ? `<span class="plates" data-plates></span>` : ''}</div></div>`;
}
function renderLive() {
  const a = S.active; if (!a) { if (liveOpen) hideLive(); return; }
  $('#lvName').textContent = a.name;
  const body = $('#lvBody'), y = body.scrollTop, focus = document.activeElement && body.contains(document.activeElement) ? document.activeElement : null;
  const fk = focus && focus.dataset.f ? [focus.closest('.exc').dataset.i, focus.closest('.setrow').dataset.s, focus.dataset.f] : null;
  body.innerHTML = (a.items.length ? a.items.map(liveCard).join('') : `<div class="empty-state"><div class="es-art">🏋️</div><h2>Add your first exercise</h2></div>`)
    + `<button type="button" class="btn ghost addex" data-a="addex">＋ Add an exercise</button>
    <button type="button" class="link danger" data-a="cancel">End without saving</button>`;
  body.scrollTop = y;
  if (fk) { const f = $(`.exc[data-i="${fk[0]}"] .setrow[data-s="${fk[1]}"] [data-f="${fk[2]}"]`, body); if (f) f.focus(); }
  $$('.exc', body).forEach(c => updPlates(c));
  tickLive();
}
function tickLive() {
  const a = S.active; if (!a || !liveOpen) return;
  $('#lvTime').textContent = mmss((Date.now() - a.start) / 1000);
  const r = $('#rest');
  if (a.rest && a.rest.end) {
    const left = (a.rest.end - Date.now()) / 1000;
    if (left <= 0) { a.rest = null; save(); r.classList.remove('on'); sfx('bell'); buzz([200, 100, 200]); toast('Rest is up. Next set 💪', 2200); return; }
    r.classList.add('on'); $('#restT').textContent = mmss(left); $('#restBar').style.width = (100 * left / a.rest.len) + '%';
  } else r.classList.remove('on');
}
function startRest(len) { if (!S.active) return; len = clamp(len || S.settings.rest, 10, 900); S.active.rest = {end:Date.now() + len * 1000, len}; save(); tickLive(); }
function readRow(row, x) {
  const s = x.sets[+row.dataset.s];
  $$('input', row).forEach(inp => { const f = inp.dataset.f, v = num(inp.value); if (f === 'm') s.s = v == null ? null : Math.round(v * 60); else s[f] = v; });
  return s;
}
function updPlates(card) {
  const p = $('[data-plates]', card); if (!p || !S.active) return;
  const x = S.active.items[+card.dataset.i]; if (!x) return;
  const s = [...x.sets].reverse().find(s => s.w != null) || x.sets[0] || {}; const w = s.w != null ? s.w : s.tw;
  p.textContent = w ? plateText(w) : '';
}
function plateText(w) {
  const kg = U() === 'kg', barW = kg ? 20 : 45, P = kg ? [25, 20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5, 2.5];
  let side = (w - barW) / 2; if (side < 0) return '';
  if (side === 0) return 'Just the bar';
  const out = []; for (const p of P) while (side >= p - 1e-9) { out.push(p); side -= p; }
  return 'Each side: ' + out.join(' + ') + (side > .01 ? ' (+ a little)' : '');
}
function checkSet(i, j, btn) {
  const a = S.active, x = a.items[i], s = x.sets[j], e = exById(x.ex);
  if (s.done) { s.done = false; s.pr = false; save(); sfx('tap'); renderLive(); return; }
  /* an empty box means "same as the hint" */
  if (e.type === 'w') { if (s.w == null) s.w = s.tw; if (s.r == null) s.r = s.tr; }
  if (e.type === 'b') { if (s.r == null) s.r = s.tr; if (s.w == null && s.tw) s.w = s.tw; }
  if (e.type === 't') { if (s.s == null) s.s = s.ts || 30; if (s.w == null && s.tw) s.w = s.tw; }
  if (e.type === 'c') { if (s.s == null) s.s = s.ts || 1200; }
  if ((e.type === 'w' && (!s.w || !s.r)) || (e.type === 'b' && !s.r)) { sfx('error'); toast(e.type === 'w' ? 'Add the weight and reps first' : 'Add your reps first'); const row = btn && btn.closest('.setrow'); cls(row, 'shake', 500); return; }
  s.done = true;
  const sc = score(e, s), prev = bestScore(x.ex, a.id), sess = Math.max(0, ...x.sets.filter((o, k) => k !== j && o.done).map(o => score(e, o)));
  s.pr = prev > 0 && sc > prev + 1e-6 && sc > sess + 1e-6;
  if (s.pr) x.sets.forEach((o, k) => { if (k !== j && o.pr && score(e, o) < sc) o.pr = false; });
  save();
  const pt = btn ? center(btn) : null;
  if (s.pr) { sfx('pr'); buzz([40, 60, 40]); popText(pt, 'New record! ⚡', 'pr'); sparkle(pt, 16); }
  else { sfx('clank'); buzz(15); popText(pt, '+5 XP'); }
  const old = S.old[x.ex];
  if (old && !S.oldHit[x.ex] && sc >= score(e, old) - 1e-6) {
    S.oldHit[x.ex] = Date.now(); save(); award('oldself');
    setTimeout(() => { confetti(160); sfx('level'); toast(`You matched your old best on ${e.name}. You're back 🦁`, 5000); }, 500);
  }
  renderLive();
  if (e.type !== 'c' && (x.sets.some(o => !o.done) || a.items.length > i + 1)) startRest(e.type === 't' ? Math.min(60, S.settings.rest) : S.settings.rest);
}
$('#live').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, card = b.closest('.exc'), i = card ? +card.dataset.i : -1, A = S.active; if (!A) return;
  if (a === 'min') { sfx('swish'); hideLive(); }
  else if (a === 'finish') finishWorkout();
  else if (a === 'rename') renameSheet();
  else if (a === 'addex') exPicker(id => addExercise(id));
  else if (a === 'cancel') cancelSheet();
  else if (a === 'ck') { const row = b.closest('.setrow'); readRow(row, A.items[i]); checkSet(i, +row.dataset.s, b); }
  else if (a === 'addset') { const x = A.items[i], last = x.sets[x.sets.length - 1] || {}; x.sets.push({w:null, r:null, s:null, dist:null, done:false, pr:false, tw:last.w ?? last.tw ?? null, tr:last.r ?? last.tr ?? null, ts:last.s ?? last.ts ?? null}); save(); sfx('tap'); renderLive(); }
  else if (a === 'setmenu') setMenu(i, +b.closest('.setrow').dataset.s);
  else if (a === 'menu') exMenu(i);
  else if (a === 'hist') exHistory(A.items[i].ex);
  else if (a === 'rminus') { A.rest && (A.rest.end -= 15000); save(); tickLive(); sfx('tap'); }
  else if (a === 'rplus') { A.rest && (A.rest.end += 15000, A.rest.len += 15); save(); tickLive(); sfx('tap'); }
  else if (a === 'rskip') { A.rest = null; save(); tickLive(); sfx('tap'); }
});
$('#live').addEventListener('input', e => {
  const inp = e.target.closest('input[data-f]'); if (!inp || !S.active) return;
  const card = inp.closest('.exc'), x = S.active.items[+card.dataset.i]; readRow(inp.closest('.setrow'), x); save(); updPlates(card);
});
$('#live').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input[data-f]')) { e.target.blur(); } });
function setMenu(i, j) {
  const x = S.active.items[i];
  const sh = openSheet(`<h2>Set ${j + 1}</h2><p class="muted">${esc(exById(x.ex).name)}</p>
    <button type="button" class="btn ghost" data-a="dup">Copy this set below</button>
    <button type="button" class="btn ghost red" data-a="del">Remove this set</button>`);
  sh.onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b || b.dataset.a === 'close') return;
    if (b.dataset.a === 'dup') { const s = x.sets[j]; x.sets.splice(j + 1, 0, Object.assign({}, s, {done:false, pr:false, tw:s.w ?? s.tw, tr:s.r ?? s.tr, ts:s.s ?? s.ts, w:null, r:null, s:null})); }
    else x.sets.splice(j, 1);
    save(); closeSheet(); renderLive();
  };
}
function exMenu(i) {
  const A = S.active, x = A.items[i], e = exById(x.ex);
  const sh = openSheet(`<h2>${esc(e.name)}</h2><div class="rows">
    <button type="button" class="row" data-a="hist"><span>📈 History and records</span></button>
    <button type="button" class="row" data-a="swap"><span>🔁 Swap for another exercise</span></button>
    ${i > 0 ? `<button type="button" class="row" data-a="up"><span>⬆ Move up</span></button>` : ''}
    ${i < A.items.length - 1 ? `<button type="button" class="row" data-a="down"><span>⬇ Move down</span></button>` : ''}
    <button type="button" class="row" data-a="rest"><span>⏱ Start a rest timer</span></button>
    <button type="button" class="row danger" data-a="del"><span>🗑 Take it out of this workout</span></button></div>`);
  sh.onclick = async e2 => {
    const b = e2.target.closest('[data-a]'); if (!b || b.dataset.a === 'close') return;
    const k = b.dataset.a;
    if (k === 'hist') { exHistory(x.ex); return; }
    if (k === 'swap') { await closeSheet(); exPicker(id => { x.ex = id; x.sets = makeSets(id, {sets:x.sets.length, r:x.sets[0] && x.sets[0].tr}); save(); renderLive(); }); return; }
    if (k === 'up' || k === 'down') { const j = k === 'up' ? i - 1 : i + 1; [A.items[i], A.items[j]] = [A.items[j], A.items[i]]; }
    if (k === 'rest') { closeSheet(); startRest(); return; }
    if (k === 'del') A.items.splice(i, 1);
    save(); closeSheet(); renderLive();
  };
}
function renameSheet() {
  const sh = openSheet(`<h2>Name this workout</h2><label class="field"><input id="rnm" maxlength="40" value="${esc(S.active.name)}"></label><button type="button" class="btn" data-a="ok">Save</button>`);
  sh.onclick = e => { if (e.target.closest('[data-a="ok"]')) { S.active.name = $('#rnm').value.trim() || 'Workout'; save(); closeSheet(); renderLive(); } };
}
function cancelSheet() {
  const sh = openSheet(`<h2>End without saving?</h2><p>This workout and its ${plural(doneSets(S.active), 'finished set')} won't be kept.</p>
    <button type="button" class="btn red" data-a="go">End it</button><button type="button" class="btn ghost" data-a="close">Keep going</button>`);
  sh.onclick = async e => { if (e.target.closest('[data-a="go"]')) { S.active = null; save(); await closeSheet(); hideLive(); toast('Workout ended'); } };
}

/* ---------------- finishing ---------------- */
const FEELS = [['rough', '😮‍💨', 'Rough'], ['ok', '🙂', 'Solid'], ['great', '🔥', 'Great']];
function finishWorkout() {
  const A = S.active; if (!A) return;
  /* type-in boxes count too, even if you forgot to tick them */
  const n = doneSets(A);
  if (!n) {
    const sh = openSheet(`<h2>No sets ticked yet</h2><p>Tap ✓ on each set you finish. Want to keep going or end this one?</p>
      <button type="button" class="btn" data-a="close">Keep going</button><button type="button" class="btn ghost red" data-a="end">End without saving</button>`);
    sh.onclick = async e => { if (e.target.closest('[data-a="end"]')) { S.active = null; save(); await closeSheet(); hideLive(); } };
    return;
  }
  const away = daysSince();
  const w = {id:A.id, name:A.name, planId:A.planId, dayId:A.dayId, start:A.start, end:Date.now(), d:A.d,
    items:A.items.map(x => ({ex:x.ex, sets:x.sets.filter(s => s.done).map(s => ({w:s.w, r:s.r, s:s.s, dist:s.dist, done:true, pr:s.pr}))})).filter(x => x.sets.length)};
  w.prs = w.items.filter(x => x.sets.some(s => s.pr)).map(x => ({ex:x.ex, set:x.sets.reduce((b, s) => score(x.ex, s) > score(x.ex, b) ? s : b, x.sets[0])}));
  const parts = [];
  parts.push(['Finished a workout', 50]);
  const setXP = w.items.reduce((m, x) => m + (exById(x.ex).type === 'c' ? Math.min(40, Math.round(x.sets.reduce((k, s) => k + (+s.s || 0), 0) / 60)) : x.sets.length * 5), 0);
  parts.push([`${plural(doneSets(w), 'set')} done`, setXP]);
  if (w.prs.length) parts.push([plural(w.prs.length, 'new record'), w.prs.length * 25]);
  if (away != null && away >= 7) { parts.push(['Came back', 50]); award('comeback'); }
  S.workouts.push(w); S.workouts.sort((a, b) => a.start - b.start); S.active = null;
  if (A.planId) advancePlan(A.planId, A.dayId);
  const wk = weekOf(w.d);
  if (weekCount(wk) >= S.profile.target && !S.weekBonus[wk]) { S.weekBonus[wk] = 1; parts.push(['Weekly goal hit', 100]); }
  w.xp = parts.reduce((m, p) => m + p[1], 0);
  const lv = addXP(w.xp, w.name);
  save(); evaluate();
  liveOpen = false; $('#live').classList.add('hidden'); document.body.classList.remove('in-live'); clearInterval(liveTick);
  renderAll(); summarySheet(w, parts, lv);
}
const DONE_LINES = ['That counts. Every single one counts.', 'Showed up and put in the work. That is the whole secret.', "Stronger than the you who didn't go today.",
  'Another brick in the wall.', 'The comeback is being written one session at a time.', 'Nice work. Go eat something good.'];
function summarySheet(w, parts, lv) {
  const L = levelOf(S.xp), a = xpFor(L), b = xpFor(L + 1), up = lv.after > lv.before;
  const vol = volume(w);
  const sh = openSheet(`<div class="sum-top"><div class="sum-art">${up ? '🏆' : w.prs.length ? '⚡' : '💪'}</div>
      <h2>${up ? `Level up! You're level ${L}` : 'Workout done'}</h2><p class="muted">${esc(up ? titleOf(L) + '. ' + pick(DONE_LINES) : pick(DONE_LINES))}</p></div>
    <div class="stats"><div class="stat"><b>${hm(w.end - w.start)}</b><small>time</small></div><div class="stat"><b>${doneSets(w)}</b><small>sets</small></div>
      <div class="stat"><b>${vol ? int(vol) : w.items.length}</b><small>${vol ? U() + ' moved' : 'exercises'}</small></div></div>
    ${w.prs.length ? `<div class="card pad prs"><h3>⚡ New records</h3>${w.prs.map(p => `<div class="pr-row"><b>${esc(exById(p.ex).name)}</b><span>${esc(setText(p.ex, p.set))}</span></div>`).join('')}</div>` : ''}
    <div class="card pad"><h3>XP earned <small>+${w.xp}</small></h3>${parts.map(p => `<div class="xp-row"><span>${esc(p[0])}</span><b>+${p[1]}</b></div>`).join('')}
      <div class="xpbig"><span class="lv-badge sm"><small>LV</small><b>${L}</b></span>${bar((S.xp - a) / (b - a), 'xp')}</div></div>
    <h3>How did it feel?</h3><div class="feels">${FEELS.map(f => `<button type="button" data-feel="${f[0]}"><span>${f[1]}</span><b>${f[2]}</b></button>`).join('')}</div>
    <label class="field"><span>Notes for next time</span><input id="wnote" maxlength="200" placeholder="Felt strong on squats, go heavier"></label>
    <button type="button" class="btn big" data-a="ok">Done</button>`, {cls:'summary', onClose:() => { const n = $('#wnote'); if (n && n.value.trim()) { w.note = n.value.trim(); save(); } }});
  setTimeout(() => { if (up) { sfx('level'); confetti(170); } else { sfx('done'); confetti(w.prs.length ? 130 : 80); } }, 250);
  sh.onclick = e => {
    const f = e.target.closest('[data-feel]');
    if (f) { w.feel = f.dataset.feel; save(); $$('[data-feel]', sh).forEach(x => x.classList.toggle('on', x === f)); sfx('tap'); return; }
    if (e.target.closest('[data-a="ok"]')) closeSheet();
  };
}

/* ---------------- choosing an exercise ---------------- */
function exPicker(onPick, {title = 'Add an exercise'} = {}) {
  let q = '', grp = 'all';
  const used = {}; S.workouts.forEach(w => w.items.forEach(x => { used[x.ex] = (used[x.ex] || 0) + 1; }));
  const sh = openSheet(`<h2>${esc(title)}</h2><label class="field search"><input id="exq" type="search" placeholder="Search" autocomplete="off"></label>
    <div class="chips" id="exg">${[['all', '✨', 'All'], ...STATS, ['mine', '⭐', 'Yours']].map(s => `<button type="button" class="chip${s[0] === 'all' ? ' on' : ''}" data-g="${s[0]}">${s[1]} ${esc(s[2])}</button>`).join('')}</div>
    <div class="rows exlist" id="exl"></div><button type="button" class="btn ghost" data-a="new">＋ Make your own exercise</button>`, {cls:'tall'});
  const draw = () => {
    const nq = normName(q);
    let list = allEx().filter(e => (grp === 'all' || (grp === 'mine' ? e.custom : statOf(e.g) === grp)) && (!nq || normName(e.name).includes(nq) || Object.entries(ALIAS).some(([k, v]) => v === e.id && k.includes(nq))));
    list.sort((a, b) => (used[b.id] || 0) - (used[a.id] || 0) || a.name.localeCompare(b.name));
    $('#exl').innerHTML = list.length ? list.map(e => `<button type="button" class="row" data-ex="${e.id}"><span>${esc(e.name)}</span><small>${statEmoji(statOf(e.g))} ${esc(GROUPS[e.g][0])}${used[e.id] ? ' · ' + used[e.id] + '×' : ''}</small></button>`).join('') : `<p class="muted center">Nothing by that name. Make your own below.</p>`;
  };
  draw();
  sh.oninput = e => { if (e.target.id === 'exq') { q = e.target.value; draw(); } };
  sh.onclick = async e => {
    const g = e.target.closest('[data-g]'); if (g) { grp = g.dataset.g; $$('#exg .chip').forEach(c => c.classList.toggle('on', c === g)); sfx('tap'); draw(); return; }
    const x = e.target.closest('[data-ex]'); if (x) { await closeSheet(); onPick(x.dataset.ex); return; }
    if (e.target.closest('[data-a="new"]')) { await closeSheet(); customExSheet(null, id => onPick(id), q); }
  };
}
const TYPES = [['w', 'Weight and reps'], ['b', 'Reps (bodyweight)'], ['t', 'Time hold'], ['c', 'Cardio minutes']];
function customExSheet(id, after, name = '') {
  const ex = id ? S.custom.find(e => e.id === id) : {name:name.replace(/^./, c => c.toUpperCase()), g:name ? guessGroup(name) : 'core', type:'w', g2:[], bar:false};
  let g = ex.g, t = ex.type;
  const sh = openSheet(`<h2>${id ? 'Edit exercise' : 'Your own exercise'}</h2>
    <label class="field"><span>Name</span><input id="cxn" maxlength="50" value="${esc(ex.name)}" placeholder="Like: Sandbag carry"></label>
    <div class="lbl">Main muscle</div><div class="chips wrap" id="cxg">${Object.entries(GROUPS).map(([k, v]) => `<button type="button" class="chip${k === g ? ' on' : ''}" data-g="${k}">${esc(v[0])}</button>`).join('')}</div>
    <div class="lbl">How you log it</div><div class="chips wrap" id="cxt">${TYPES.map(([k, v]) => `<button type="button" class="chip${k === t ? ' on' : ''}" data-t="${k}">${esc(v)}</button>`).join('')}</div>
    <label class="tog"><input type="checkbox" id="cxb"${ex.bar ? ' checked' : ''}><span></span><b>Uses a barbell (shows plates)</b></label>
    <button type="button" class="btn" data-a="ok">Save</button>${id ? '<button type="button" class="btn ghost red" data-a="del">Delete it</button>' : ''}`);
  sh.onclick = e => {
    const gb = e.target.closest('[data-g]'); if (gb) { g = gb.dataset.g; $$('#cxg .chip').forEach(c => c.classList.toggle('on', c === gb)); sfx('tap'); return; }
    const tb = e.target.closest('[data-t]'); if (tb) { t = tb.dataset.t; $$('#cxt .chip').forEach(c => c.classList.toggle('on', c === tb)); sfx('tap'); return; }
    if (e.target.closest('[data-a="del"]')) {
      const usedIn = S.workouts.some(w => w.items.some(x => x.ex === id)) || S.plans.some(p => p.days.some(d => d.items.some(x => x.ex === id)));
      if (usedIn) { toast("It's in your history or a plan, so it stays"); sfx('error'); return; }
      S.custom = S.custom.filter(x => x.id !== id); save(); closeSheet(); renderAll(); return;
    }
    if (e.target.closest('[data-a="ok"]')) {
      const n = $('#cxn').value.trim(); if (!n) { cls($('#cxn'), 'shake'); sfx('error'); return; }
      const obj = {id:id || 'x' + uid(), name:n.slice(0, 50), g, type:t, g2:[], bar:$('#cxb').checked, custom:true};
      if (id) Object.assign(ex, obj); else S.custom.push(obj);
      save(); closeSheet(); sfx('chime'); renderAll(); after && after(obj.id);
    }
  };
}

/* ---------------- charts (drawn as SVG, no libraries) ---------------- */
function lineChart(pts, {goal = null, fy = v => nice(v), fx = x => monDay(dayStr(x)), h = 180} = {}) {
  if (!pts.length) return `<div class="chart-empty">Nothing here yet</div>`;
  const W = 340, H = h, L = 34, R = 12, T = 16, B = 24;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y).concat(goal != null ? [goal] : []);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 864e5 * 3; x1 += 864e5 * 3; }
  let y0 = Math.min(...ys), y1 = Math.max(...ys); const pad = Math.max((y1 - y0) * .15, Math.abs(y1) * .01, .5); y0 -= pad; y1 += pad;
  const X = x => L + (x - x0) / (x1 - x0) * (W - L - R), Y = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const P = pts.map(p => [X(p.x), Y(p.y)]);
  let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
  for (let i = 1; i < P.length; i++) { const [ax, ay] = P[i - 1], [bx, by] = P[i], mx = (ax + bx) / 2; d += ` C${mx.toFixed(1)},${ay.toFixed(1)} ${mx.toFixed(1)},${by.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`; }
  const area = `${d} L${P[P.length - 1][0].toFixed(1)},${H - B} L${P[0][0].toFixed(1)},${H - B} Z`;
  const gid = 'g' + uid();
  const last = P[P.length - 1];
  return `<svg class="lc" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    <line class="lc-ax" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
    <text class="lc-t" x="${L - 5}" y="${T + 4}" text-anchor="end">${esc(fy(y1 - pad))}</text><text class="lc-t" x="${L - 5}" y="${H - B}" text-anchor="end">${esc(fy(y0 + pad))}</text>
    ${goal != null ? `<line class="lc-goal" x1="${L}" x2="${W - R}" y1="${Y(goal).toFixed(1)}" y2="${Y(goal).toFixed(1)}"/><text class="lc-t gl" x="${W - R}" y="${(Y(goal) - 4).toFixed(1)}" text-anchor="end">goal ${esc(fy(goal))}</text>` : ''}
    <path class="lc-area" d="${area}" fill="url(#${gid})"/><path class="lc-line" d="${d}"/>
    ${P.length < 40 ? P.map(p => `<circle class="lc-dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3"/>`).join('') : ''}
    <circle class="lc-last" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="5.5"/>
    <text class="lc-t" x="${L}" y="${H - 6}">${esc(fx(pts[0].x))}</text><text class="lc-t" x="${W - R}" y="${H - 6}" text-anchor="end">${esc(fx(pts[pts.length - 1].x))}</text>
  </svg>`;
}

/* ---------------- plans ---------------- */
function renderPlans() {
  const el = $('#plansBody'); if (!el) return;
  const p = curPlan(), nd = nextDay(p), others = allPlans().filter(x => x.id !== p.id);
  el.innerHTML = `<div class="card pad plan-cur"><div class="pc-top"><span class="pc-e">${p.emoji}</span><span><small>Your plan</small><b>${esc(p.name)}</b></span><button type="button" class="pill ghost" data-a="edit" data-p="${p.id}">Edit</button></div>
      ${p.blurb ? `<p class="mini">${esc(p.blurb)}</p>` : ''}
      <div class="rows">${p.days.map((d, i) => `<button type="button" class="row day${d === nd ? ' on' : ''}" data-day="${i}"><span>${esc(d.name)}${d === nd ? ' <em>up next</em>' : ''}</span><small>${d.items.slice(0, 3).map(x => esc(exById(x.ex).name)).join(', ')}${d.items.length > 3 ? '…' : ''}</small></button>`).join('')}</div></div>
    <div class="quick three">
      <button type="button" data-a="new"><span>✏️</span><b>New plan</b><small>Build it here</small></button>
      <button type="button" data-a="paste"><span>📋</span><b>Paste a plan</b><small>From a chat</small></button>
      <button type="button" data-a="ask"><span>💬</span><b>Ask Claude</b><small>Copy a request</small></button></div>
    <div class="lbl">More plans</div>
    <div class="plist">${others.map(x => `<button type="button" class="card pl" data-p="${x.id}"><span class="pc-e">${x.emoji}</span><span><b>${esc(x.name)}</b><small>${plural(x.days.length, 'day')}${x.mine ? ' · yours' : ''}</small></span></button>`).join('')}</div>
    <div class="lbl">Exercises</div>
    <button type="button" class="card pl" data-a="lib"><span class="pc-e">📚</span><span><b>Exercise library</b><small>${allEx().length} exercises, your history and records</small></span></button>`;
}
$('#plansBody').addEventListener('click', e => {
  const b = e.target.closest('[data-a],[data-p],[data-day]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'edit') return planEditor(b.dataset.p);
  if (a === 'new') return planEditor(null);
  if (a === 'paste') return pasteSheet();
  if (a === 'ask') return askSheet();
  if (a === 'lib') return exPicker(id => exHistory(id), {title:'Exercise library'});
  if (b.dataset.day != null) return daySheet(curPlan(), +b.dataset.day);
  if (b.dataset.p) return planSheet(b.dataset.p);
});
function daySheet(p, i) {
  const d = p.days[i];
  const sh = openSheet(`<h2>${esc(d.name)}</h2><p class="muted">${p.emoji} ${esc(p.name)}</p>
    <div class="rows">${d.items.map(x => { const e = exById(x.ex); return `<div class="row"><span>${esc(e.name)}${x.note ? `<br><small>${esc(x.note)}</small>` : ''}</span><small>${esc(targetText(e, x))}</small></div>`; }).join('')}</div>
    <button type="button" class="btn big" data-a="go">Start this workout</button><button type="button" class="btn ghost" data-a="nextup">Make it up next</button>`);
  sh.onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'go') { S.next[p.id] = i; if (S.planId !== p.id) S.planId = p.id; save(); await closeSheet(); startWorkout(p, d); }
    if (b.dataset.a === 'nextup') { S.next[p.id] = i; save(); closeSheet(); renderAll(); toast(`${d.name} is up next`); }
  };
}
function planSheet(id) {
  const p = planById(id); if (!p) return;
  const sh = openSheet(`<h2>${p.emoji} ${esc(p.name)}</h2>${p.blurb ? `<p>${esc(p.blurb)}</p>` : ''}
    ${p.days.map(d => `<div class="lbl">${esc(d.name)}</div><div class="rows">${d.items.map(x => { const e = exById(x.ex); return `<div class="row"><span>${esc(e.name)}</span><small>${esc(targetText(e, x))}</small></div>`; }).join('')}</div>`).join('')}
    <button type="button" class="btn big" data-a="use">Use this plan</button>
    <button type="button" class="btn ghost" data-a="edit">${p.mine ? 'Edit it' : 'Copy it and make changes'}</button>
    ${p.mine ? `<button type="button" class="btn ghost" data-a="share">Copy it as text</button><button type="button" class="btn ghost red" data-a="del">Delete it</button>` : ''}`);
  sh.onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'use') { S.planId = p.id; save(); await closeSheet(); sfx('chime'); renderAll(); toast(`Now following ${p.name}`); }
    if (a === 'edit') { await closeSheet(); planEditor(p.id); }
    if (a === 'share') copyText(planToText(p), 'Plan copied as text');
    if (a === 'del') { S.plans = S.plans.filter(x => x.id !== p.id); if (S.planId === p.id) S.planId = STARTERS[0].id; save(); closeSheet(); renderAll(); toast('Plan deleted'); }
  };
}
function planToText(p) {
  return `Plan: ${p.name}\n` + p.days.map(d => `\nDay: ${d.name}\n` + d.items.map(x => {
    const e = exById(x.ex);
    const t = e.type === 'c' ? `${x.sets > 1 ? x.sets + 'x' : ''}${Math.round((x.s || 600) / 60)} min` : e.type === 't' ? `${x.sets}x${x.s || 30}s` : `${x.sets}x${x.r || 8}${x.r2 ? '-' + x.r2 : ''}${x.w ? ' @ ' + x.w : ''}`;
    return `${e.name} ${t}${x.note ? ` (${x.note})` : ''}`;
  }).join('\n')).join('\n');
}
async function copyText(t, msg) {
  try { await navigator.clipboard.writeText(t); toast(msg + ' 📋'); sfx('chime'); }
  catch (e) { const sh = openSheet(`<h2>Copy this</h2><p class="muted">Press and hold the text to copy it.</p><textarea class="ta" readonly>${esc(t)}</textarea>`); const ta = $('.ta', sh); ta.focus(); ta.select(); }
}
function askSheet() {
  const sh = openSheet(`<h2>💬 Plan it with Claude</h2><p>Talk through what you want in a chat, then have Claude write the plan in a layout Forge can read. This copies a request you can paste into the chat.</p>
    <textarea class="ta" readonly>${esc(PLAN_PROMPT())}</textarea>
    <button type="button" class="btn" data-a="copy">Copy the request</button><button type="button" class="btn ghost" data-a="paste">I have a plan to paste</button>`);
  sh.onclick = async e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'copy') copyText(PLAN_PROMPT(), 'Request copied'); if (b.dataset.a === 'paste') { await closeSheet(); pasteSheet(); } };
}
function pasteSheet(prefill = '') {
  let parsed = null;
  const sh = openSheet(`<h2>📋 Paste a plan</h2><p class="muted">Paste a plan from a chat or a note. One exercise per line, like <b>Back squat 3x5 @ 135</b>, <b>Plank 3x45s</b> or <b>Run 20 min</b>. Lines starting with Day start a new day.</p>
    <textarea class="ta big" id="pin" placeholder="Plan: Leg comeback&#10;Day: Legs A&#10;Back squat 3x5 @ 135&#10;Romanian deadlift 3x8-10&#10;Plank 3x45s">${esc(prefill)}</textarea>
    <div id="pprev"></div><button type="button" class="btn" data-a="save" disabled>Save this plan</button>`, {cls:'tall'});
  const draw = () => {
    const t = $('#pin').value; parsed = t.trim() ? parsePlan(t) : null;
    const ok = parsed && parsed.plan.days.length;
    $('[data-a="save"]', sh).disabled = !ok;
    $('#pprev').innerHTML = !t.trim() ? '' : !ok ? `<p class="muted center">I can't find any exercises yet. Each line needs a name and numbers, like Squat 3x5.</p>`
      : `<div class="card pad prev"><h3>${esc(parsed.plan.name)} <small>${plural(parsed.plan.days.length, 'day')}</small></h3>${parsed.plan.days.map(d => `<div class="lbl">${esc(d.name)}</div>${d.items.map(x => { const e = exById(x.ex).missing ? parsed.newEx.find(n => n.id === x.ex) : exById(x.ex); return `<div class="pv-row"><span>${esc(e.name)}${e.fresh ? ' <em>new</em>' : ''}</span><small>${esc(targetText(e, x))}</small></div>`; }).join('')}`).join('')}
        ${parsed.newEx.length ? `<p class="mini">New to Forge: ${parsed.newEx.map(e => esc(e.name)).join(', ')}. They'll be added to your exercises.</p>` : ''}</div>`;
  };
  sh.oninput = e => { if (e.target.id === 'pin') draw(); };
  if (prefill) draw();
  sh.onclick = async e => {
    if (!e.target.closest('[data-a="save"]') || !parsed) return;
    parsed.newEx.forEach(x => { delete x.fresh; S.custom.push(x); });
    const p = fixPlan(Object.assign({id:'u' + uid(), emoji:'📋'}, parsed.plan));
    S.plans.push(p); S.planId = p.id; S.next[p.id] = 0; save(); award('plan');
    await closeSheet(); sfx('done'); confetti(70); setView('plans'); toast(`${p.name} saved and set as your plan`);
  };
}
/* build or change a plan right here */
function planEditor(id, draft = null) {
  const src = id ? planById(id) : null;
  const P = draft || (src ? JSON.parse(JSON.stringify(src)) : {id:'u' + uid(), name:'', emoji:'💪', blurb:'', days:[{id:uid(), name:'Day 1', items:[]}]});
  if (!draft && src && !src.mine) { P.id = 'u' + uid(); P.name = src.name + ' (mine)'; }
  const EMO = ['💪', '🔥', '🦵', '🧗', '🥊', '🏠', '⚡', '🏋️', '🎯', '🐺'];
  const sh = openSheet('', {cls:'tall'});
  const draw = () => {
    sh.innerHTML = `<div class="grab"></div><button class="x" data-a="close" aria-label="Close">✕</button><h2>${src && src.mine ? 'Edit plan' : 'New plan'}</h2>
      <label class="field"><span>Name</span><input id="pn" maxlength="60" value="${esc(P.name)}" placeholder="Like: Summer legs"></label>
      <div class="emojis">${EMO.map(x => `<button type="button" data-emo="${x}" class="${x === P.emoji ? 'on' : ''}">${x}</button>`).join('')}</div>
      ${P.days.map((d, i) => `<div class="pe-day" data-d="${i}"><div class="pe-h"><input data-dn="${i}" maxlength="40" value="${esc(d.name)}"><button type="button" data-a="dday" aria-label="Remove day">🗑</button></div>
        ${d.items.map((x, j) => { const e = exById(x.ex); const tt = e.type === 't' || e.type === 'c'; return `<div class="pe-it" data-j="${j}"><span class="pe-n">${esc(e.name)}</span>
          <input data-k="sets" inputmode="numeric" value="${x.sets}" aria-label="Sets"><i>×</i><input data-k="${tt ? 'sec' : 'r'}" inputmode="numeric" value="${tt ? (e.type === 'c' ? Math.round((x.s || 600) / 60) : x.s || 30) : x.r || 8}" aria-label="Reps"><i>${e.type === 'c' ? 'min' : e.type === 't' ? 's' : ''}</i>
          <button type="button" data-a="up" aria-label="Move up">↑</button><button type="button" data-a="rm" aria-label="Remove">✕</button></div>`; }).join('')}
        <button type="button" class="pill ghost" data-a="addit">＋ Exercise</button></div>`).join('')}
      <button type="button" class="btn ghost" data-a="addday">＋ Add a day</button><button type="button" class="btn big" data-a="save">Save plan</button>`;
  };
  const sync = () => {
    P.name = $('#pn').value;
    $$('[data-dn]', sh).forEach(inp => { P.days[+inp.dataset.dn].name = inp.value; });
    $$('.pe-it', sh).forEach(row => {
      const d = P.days[+row.closest('.pe-day').dataset.d], x = d.items[+row.dataset.j], e = exById(x.ex);
      x.sets = clamp(Math.round(num($('[data-k="sets"]', row).value) || 1), 1, 20);
      const r = $('[data-k="r"]', row), s = $('[data-k="sec"]', row);
      if (r) x.r = clamp(Math.round(num(r.value) || 8), 1, 200);
      if (s) x.s = clamp(Math.round(num(s.value) || 1), 1, 600) * (e.type === 'c' ? 60 : 1);
    });
  };
  draw();
  sh.onclick = e => {
    const b = e.target.closest('[data-a],[data-emo]'); if (!b) return;
    sync();
    if (b.dataset.emo) { P.emoji = b.dataset.emo; sfx('tap'); draw(); return; }
    const a = b.dataset.a, dEl = b.closest('.pe-day'), di = dEl ? +dEl.dataset.d : -1, row = b.closest('.pe-it'), j = row ? +row.dataset.j : -1;
    if (a === 'close') return;
    if (a === 'addday') { P.days.push({id:uid(), name:`Day ${P.days.length + 1}`, items:[]}); sfx('tap'); draw(); }
    if (a === 'dday') { if (P.days.length > 1) { P.days.splice(di, 1); draw(); } else toast('A plan needs at least one day'); }
    if (a === 'rm') { P.days[di].items.splice(j, 1); draw(); }
    if (a === 'up' && j > 0) { const it2 = P.days[di].items; [it2[j - 1], it2[j]] = [it2[j], it2[j - 1]]; draw(); }
    if (a === 'addit') {
      /* the picker uses the same sheet, so come back here after */
      exPicker(exId => { const e = exById(exId); P.days[di].items.push({ex:exId, sets:3, r:e.type === 'w' || e.type === 'b' ? 8 : null, s:e.type === 't' ? 30 : e.type === 'c' ? 1200 : null}); planEditor(id, P); });
    }
    if (a === 'save') {
      if (!P.name.trim()) { cls($('#pn'), 'shake'); sfx('error'); toast('Give your plan a name'); return; }
      const days = P.days.filter(d => d.items.length); if (!days.length) { sfx('error'); toast('Add at least one exercise'); return; }
      const fixed = fixPlan(Object.assign({}, P, {days, name:P.name.trim()}));
      const k = S.plans.findIndex(x => x.id === fixed.id); if (k >= 0) S.plans[k] = fixed; else S.plans.push(fixed);
      S.planId = fixed.id; if (!(S.next[fixed.id] < fixed.days.length)) S.next[fixed.id] = 0;
      save(); award('plan'); closeSheet(); sfx('done'); setView('plans'); toast(`${fixed.name} saved`);
    }
  };
}

/* ---------------- one exercise: history and records ---------------- */
function exHistory(id) {
  const e = exById(id), h = histFor(id), best = bestSet(id);
  const per = h.slice().reverse().map(x => ({x:Date.parse(x.d + 'T12:00:00'), y:Math.max(...x.sets.map(s => e.type === 'w' ? e1rm(s) : e.type === 'c' ? (+s.dist || (+s.s || 0) / 60) : e.type === 't' ? +s.s || 0 : +s.r || 0))}));
  const lbl = e.type === 'w' ? `Estimated one-rep max (${U()})` : e.type === 'b' ? 'Most reps in a set' : e.type === 't' ? 'Longest hold (seconds)' : 'Best session (distance or minutes)';
  const old = S.old[id];
  const isMine = e.custom;
  const sh = openSheet(`<h2>${esc(e.name)}</h2><p class="muted">${statEmoji(statOf(e.g))} ${esc(GROUPS[e.g][0])} · ${plural(h.length, 'session')}</p>
    ${best ? `<div class="stats"><div class="stat"><b>${esc(setText(e, best, true))}</b><small>best set · ${monDay(best.d)}</small></div>${e.type === 'w' ? `<div class="stat"><b>${nice(e1rm(best))}</b><small>est. 1-rep max</small></div>` : ''}</div>` : ''}
    ${old ? `<p class="old-line">🦁 Old best: <b>${esc(setText(e, old))}</b>${S.oldHit[id] ? ' · matched ✓' : ''}</p>` : ''}
    ${per.length > 1 ? `<div class="card pad chart"><h3>${esc(lbl)}</h3>${lineChart(per, {fy:v => nice(v)})}</div>` : ''}
    <div class="lbl">Recent</div>${h.length ? `<div class="rows">${h.slice(0, 12).map(x => `<div class="row"><span>${monDay(x.d)}</span><small>${x.sets.map(s => esc(setText(e, s, true)) + (s.pr ? ' ⚡' : '')).join(', ')}</small></div>`).join('')}</div>` : `<p class="muted">You haven't logged this one yet.</p>`}
    <button type="button" class="btn ghost" data-a="old">${old ? 'Change your old best' : 'Add an old best to chase'}</button>
    ${isMine ? '<button type="button" class="btn ghost" data-a="edit">Edit this exercise</button>' : ''}`);
  sh.onclick = async ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'old') { await closeSheet(); oldBestSheet(id); }
    if (b.dataset.a === 'edit') { await closeSheet(); customExSheet(id); }
  };
}
function oldBestSheet(id) {
  const e = exById(id), o = S.old[id] || {};
  const F = e.type === 'w' ? [['w', U()], ['r', 'Reps']] : e.type === 'b' ? [['r', 'Reps']] : e.type === 't' ? [['s', 'Seconds']] : [['s', 'Minutes']];
  const sh = openSheet(`<h2>🦁 Old best: ${esc(e.name)}</h2><p class="muted">Your best from back when you were at your strongest. Forge cheers when you match it.</p>
    <div class="two">${F.map(([k, l]) => `<label class="field"><span>${esc(l)}</span><input data-k="${k}" inputmode="decimal" value="${o[k] != null ? (e.type === 'c' && k === 's' ? o[k] / 60 : o[k]) : ''}"></label>`).join('')}</div>
    <button type="button" class="btn" data-a="ok">Save</button>${S.old[id] ? '<button type="button" class="btn ghost red" data-a="rm">Remove it</button>' : ''}`);
  sh.onclick = e2 => {
    const b = e2.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'rm') { delete S.old[id]; delete S.oldHit[id]; save(); closeSheet(); renderAll(); return; }
    if (b.dataset.a !== 'ok') return;
    const v = {}; $$('[data-k]', sh).forEach(i => { const n = num(i.value); if (n != null) v[i.dataset.k] = i.dataset.k === 's' && e.type === 'c' ? n * 60 : n; });
    if (e.type === 'w' && !v.r) v.r = 1;
    if (!Object.keys(v).length || (e.type === 'w' && !v.w)) { sfx('error'); toast('Add a number first'); return; }
    S.old[id] = v; delete S.oldHit[id];
    if (bestScore(id) >= score(e, v) - 1e-6) S.oldHit[id] = Date.now();
    save(); closeSheet(); sfx('chime'); renderAll(); toast('Old best saved. Time to chase it down 🦁');
  };
}

/* ---------------- progress ---------------- */
let progTab = 'body', bodyK = 'weight', bodyN = 90, strEx = null;
const MEAS = [['weight', '⚖️', 'Weight'], ['waist', '📏', 'Waist'], ['chest', '🛡️', 'Chest'], ['arms', '💪', 'Arms'], ['thighs', '🦵', 'Thighs']];
const measUnit = () => U() === 'kg' ? 'cm' : 'in';
function renderProgress() {
  const el = $('#progBody'); if (!el) return;
  el.innerHTML = `<div class="seg wide" id="progSeg">${[['body', 'Body'], ['strength', 'Strength'], ['photos', 'Photos']].map(([k, l]) => `<button type="button" data-pt="${k}" class="${progTab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="progIn"></div>`;
  if (progTab === 'body') renderBody(); else if (progTab === 'strength') renderStrength(); else renderPhotos();
}
function renderBody() {
  const el = $('#progIn'), from = bodyN ? Date.now() - bodyN * 864e5 : 0;
  let pts, cur, first, goal = null, unit;
  if (bodyK === 'weight') {
    unit = U(); const all = S.weights; pts = all.filter(x => x.t >= from || !bodyN).map(x => ({x:Date.parse(x.d + 'T12:00:00'), y:x.w}));
    cur = all.length ? all[all.length - 1].w : null; first = all.length ? all[0].w : S.profile.startW; goal = S.profile.goalW || null;
  } else {
    unit = measUnit(); const all = S.meas.filter(m => m.k === bodyK).sort((a, b) => a.d < b.d ? -1 : 1);
    pts = all.filter(x => Date.parse(x.d + 'T12:00:00') >= from || !bodyN).map(x => ({x:Date.parse(x.d + 'T12:00:00'), y:x.v}));
    cur = all.length ? all[all.length - 1].v : null; first = all.length ? all[0].v : null;
  }
  const ch = cur != null && first != null ? cur - first : null;
  const avg7 = bodyK === 'weight' && S.weights.length >= 3 ? S.weights.filter(x => x.d >= addDays(today(), -6)).map(x => x.w) : [];
  el.innerHTML = `<div class="chips">${MEAS.map(m => `<button type="button" class="chip${m[0] === bodyK ? ' on' : ''}" data-bk="${m[0]}">${m[1]} ${m[2]}</button>`).join('')}</div>
    <div class="stats"><div class="stat"><b>${cur != null ? nice(cur) : '–'}</b><small>now (${unit})</small></div>
      <div class="stat"><b>${ch != null ? (ch > 0 ? '+' : '') + nice(ch) : '–'}</b><small>since you started</small></div>
      ${bodyK === 'weight' ? `<div class="stat"><b>${goal && cur != null ? nice(Math.abs(goal - cur)) : avg7.length ? nice(avg7.reduce((a, b) => a + b, 0) / avg7.length) : '–'}</b><small>${goal && cur != null ? 'to your goal' : '7-day average'}</small></div>` : ''}</div>
    <div class="card pad chart"><div class="ch-top"><b>${esc(MEAS.find(m => m[0] === bodyK)[2])}</b><div class="seg">${[[30, '30d'], [90, '90d'], [365, '1y'], [0, 'All']].map(([n, l]) => `<button type="button" data-bn="${n}" class="${bodyN === n ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${pts.length ? lineChart(pts, {goal:bodyK === 'weight' ? goal : null}) : `<div class="chart-empty">Log a few and your line shows up here</div>`}</div>
    <button type="button" class="btn" data-a="weigh">${bodyK === 'weight' ? '⚖️ Weigh in' : '📏 Add a measurement'}</button>
    ${bodyK === 'weight' && S.weights.length ? `<div class="lbl">Recent</div><div class="rows">${S.weights.slice(-8).reverse().map(x => `<div class="row"><span>${monDay(x.d)}</span><small>${nice(x.w)} ${U()}</small><button type="button" data-delw="${x.d}" aria-label="Delete">✕</button></div>`).join('')}</div>` : ''}`;
}
function renderStrength() {
  const el = $('#progIn'), t = today();
  const c28 = credits(null, addDays(t, -27)), mx = Math.max(1, ...Object.values(c28)), focus = S.profile.focus || [];
  const weeks = []; for (let i = 11; i >= 0; i--) { const wk = addDays(weekOf(t), -7 * i); weeks.push({wk, n:weekCount(wk)}); }
  const wmax = Math.max(S.profile.target, ...weeks.map(w => w.n));
  const used = {}; S.workouts.forEach(w => w.items.forEach(x => { used[x.ex] = (used[x.ex] || 0) + 1; }));
  const exs = Object.keys(used).sort((a, b) => used[b] - used[a]).slice(0, 12);
  if (!strEx || !used[strEx]) strEx = exs[0] || null;
  const recentPRs = []; for (let i = S.workouts.length - 1; i >= 0 && recentPRs.length < 8; i--) (S.workouts[i].prs || []).forEach(p => recentPRs.push({d:S.workouts[i].d, ...p}));
  const vol = totalVolume();
  el.innerHTML = `<div class="stats"><div class="stat"><b>${S.workouts.length}</b><small>workouts</small></div><div class="stat"><b>${S.workouts.reduce((m, w) => m + (w.prs || []).length, 0)}</b><small>records set</small></div><div class="stat"><b>${vol >= 1e4 ? nice(vol / 1000) + 'k' : int(vol)}</b><small>${U()} moved</small></div></div>
    ${vol ? `<p class="cmp">${esc(volFun(vol))}</p>` : ''}
    <div class="card pad"><h3>Balance <small>sets, last 4 weeks</small></h3>${STATS.map(([k, em, nm]) => `<div class="bal${focus.includes(k) ? ' focus' : ''}"><span>${em} ${esc(nm)}</span><div class="bal-b"><i style="width:${Math.round(c28[k] / mx * 100)}%;background:var(--g-${k})"></i></div><b>${nice(c28[k])}</b></div>`).join('')}
      <p class="mini">Bold ones are the parts you said you want to build.</p></div>
    <div class="card pad chart"><h3>Workouts each week <small>goal ${S.profile.target}</small></h3><div class="bars">${weeks.map(w => `<div class="bar${w.n >= S.profile.target ? ' hit' : w.n ? '' : ' none'}${w.wk === weekOf(t) ? ' today' : ''}"><i style="height:${Math.max(4, w.n / wmax * 100)}%"></i><small>${monDay(w.wk).split(' ')[1]}</small></div>`).join('')}
      <div class="goal-line" style="bottom:calc(18px + ${S.profile.target / wmax} * (100% - 18px))"></div></div></div>
    ${exs.length ? `<div class="card pad chart"><h3>Lifts over time</h3><div class="chips">${exs.map(id => `<button type="button" class="chip${id === strEx ? ' on' : ''}" data-se="${id}">${esc(exById(id).name)}</button>`).join('')}</div>${strChart(strEx)}<button type="button" class="link" data-a="exh">See all of it</button></div>` : `<div class="empty-state"><div class="es-art">📈</div><h2>Your lifts show up here</h2><p>Finish a workout and your records and lines start filling in.</p></div>`}
    ${recentPRs.length ? `<div class="card pad prs"><h3>⚡ Latest records</h3>${recentPRs.map(p => `<div class="pr-row"><b>${esc(exById(p.ex).name)}</b><span>${esc(setText(p.ex, p.set))} · ${monDay(p.d)}</span></div>`).join('')}</div>` : ''}`;
}
function strChart(id) {
  if (!id) return '';
  const e = exById(id), h = histFor(id).reverse();
  const pts = h.map(x => ({x:Date.parse(x.d + 'T12:00:00'), y:Math.max(...x.sets.map(s => e.type === 'w' ? e1rm(s) : e.type === 'c' ? (+s.dist || (+s.s || 0) / 60) : e.type === 't' ? +s.s || 0 : +s.r || 0))}));
  return pts.length > 1 ? lineChart(pts, {h:160}) + `<p class="mini center">${e.type === 'w' ? 'Estimated one-rep max from your best set each day' : e.type === 'b' ? 'Most reps in a set' : e.type === 't' ? 'Longest hold in seconds' : 'Best session'}</p>` : `<div class="chart-empty">Log it twice to see a line</div>`;
}
function volFun(v) {
  const lb = U() === 'kg' ? v * 2.2046 : v;
  const T = [[1e6, 'a loaded jumbo jet'], [4e5, 'a blue whale'], [1.4e5, 'a space shuttle orbiter... close enough'], [3.5e4, 'a school bus'], [1.2e4, 'an African elephant'], [4e3, 'a pickup truck'], [1.3e3, 'a grand piano'], [600, 'a grizzly bear'], [0, 'a big dog']];
  const [w, name] = T.find(t => lb >= t[0]);
  return w ? `That's more than ${name}, moved by you.` : `Every rep adds up. You're on your way.`;
}
$('#progBody').addEventListener('click', e => {
  const b = e.target.closest('[data-pt],[data-bk],[data-bn],[data-se],[data-a],[data-delw],[data-ph],[data-pose]'); if (!b) return;
  if (b.dataset.pt) { progTab = b.dataset.pt; sfx('tap'); renderProgress(); return; }
  if (b.dataset.bk) { bodyK = b.dataset.bk; sfx('tap'); renderBody(); return; }
  if (b.dataset.bn != null) { bodyN = +b.dataset.bn; sfx('tap'); renderBody(); return; }
  if (b.dataset.se) { strEx = b.dataset.se; sfx('tap'); renderStrength(); return; }
  if (b.dataset.delw) { const d = b.dataset.delw; S.weights = S.weights.filter(x => x.d !== d); save(); renderBody(); toast('Weigh-in removed'); return; }
  if (b.dataset.ph) { photoView(b.dataset.ph); return; }
  const a = b.dataset.a;
  if (a === 'weigh') { if (bodyK === 'weight') weighSheet(); else measSheet(bodyK); }
  if (a === 'exh') exHistory(strEx);
  if (a === 'photo') photoAdd();
  if (a === 'compare') compareSheet();
});

/* ---------------- weigh-ins and measurements ---------------- */
function weighSheet() {
  const last = S.weights[S.weights.length - 1], start = last ? last.w : (S.profile.startW || (U() === 'kg' ? 80 : 180));
  const step = U() === 'kg' ? .1 : .2;
  const sh = openSheet(`<h2>⚖️ Weigh in</h2><p class="muted">Same time of day works best, like first thing in the morning.</p>
    ${stepper('bw', start, {min:50, max:700, step, show:v => `${nice(v)} ${U()}`})}
    <label class="field"><span>Or type it</span><input id="bwin" inputmode="decimal" placeholder="${nice(start)}"></label>
    <button type="button" class="btn big" data-a="ok">Save</button>`);
  bindSteppers(sh, {bw:v => `${nice(v)} ${U()}`});
  sh.onclick = e => {
    if (!e.target.closest('[data-a="ok"]')) return;
    const typed = num($('#bwin').value), w = typed && typed > 30 ? typed : stVal(sh, 'bw');
    logWeight(w); closeSheet();
  };
}
function logWeight(w) {
  const d = today(), prev = S.weights[S.weights.length - 1];
  S.weights = S.weights.filter(x => x.d !== d); S.weights.push({d, w:Math.round(w * 10) / 10, t:Date.now()});
  S.weights.sort((a, b) => a.d < b.d ? -1 : 1);
  if (!S.profile.startW) S.profile.startW = w;
  if (!S.daily[d]) S.daily[d] = {}; if (!S.daily[d].w) { S.daily[d].w = 1; addXP(5, 'Weigh-in'); }
  save(); evaluate(); renderAll(); sfx('chime');
  const g = S.profile.goalW, diff = prev ? w - prev.w : 0;
  const toward = g && prev && Math.abs(g - w) < Math.abs(g - prev.w);
  toast(toward ? `${nice(Math.abs(diff))} ${U()} closer to your goal 👏` : `Logged ${nice(w)} ${U()}. Consistency beats perfection.`);
}
function measSheet(k) {
  const all = S.meas.filter(m => m.k === k), last = all[all.length - 1], m = MEAS.find(x => x[0] === k);
  const sh = openSheet(`<h2>${m[1]} ${esc(m[2])}</h2><p class="muted">Measure in the same spot each time, tape snug but not tight.</p>
    ${stepper('mv', last ? last.v : (k === 'waist' ? 34 : k === 'chest' ? 40 : k === 'arms' ? 14 : 22) * (U() === 'kg' ? 2.5 : 1), {min:1, max:300, step:.25, show:v => `${nice(v)} ${measUnit()}`})}
    <button type="button" class="btn big" data-a="ok">Save</button>`);
  bindSteppers(sh, {mv:v => `${nice(v)} ${measUnit()}`});
  sh.onclick = e => { if (!e.target.closest('[data-a="ok"]')) return; const d = today(); S.meas = S.meas.filter(x => !(x.k === k && x.d === d)); S.meas.push({d, k, v:stVal(sh, 'mv')}); save(); closeSheet(); renderAll(); sfx('chime'); toast('Saved'); };
}

/* ---------------- progress photos ---------------- */
const POSES = [['front', 'Front'], ['side', 'Side'], ['back', 'Back']];
let photoPose = 'front';
function renderPhotos() {
  const el = $('#progIn'), byDay = {};
  S.photos.forEach(p => { (byDay[p.d] = byDay[p.d] || []).push(p); });
  const days = Object.keys(byDay).sort().reverse();
  const lp = S.photos[S.photos.length - 1], since = lp ? daysBetween(lp.d, today()) : null;
  el.innerHTML = `<div class="card pad photo-hero"><b>📸 Progress photos</b><p class="mini">Same spot, same light, about once a week. They stay on this phone only.${since != null && since >= 7 ? ` Your last one was ${since} days ago.` : ''}</p>
      <div class="pose-pick">${POSES.map(([k, l]) => `<button type="button" class="chip${k === photoPose ? ' on' : ''}" data-pose="${k}">${l}</button>`).join('')}</div>
      <button type="button" class="btn" data-a="photo">Take or pick a photo</button>${S.photos.length >= 2 ? '<button type="button" class="btn ghost" data-a="compare">Compare then and now</button>' : ''}</div>
    ${days.length ? days.map(d => `<div class="lbl">${monDayYr(d)}${(() => { const w = S.weights.find(x => x.d === d); return w ? ` · ${nice(w.w)} ${U()}` : ''; })()}</div><div class="pgrid">${byDay[d].map(p => `<button type="button" class="ph" data-ph="${p.id}"><img alt="" data-src="${p.id}"><small>${esc((POSES.find(x => x[0] === p.pose) || POSES[0])[1])}</small></button>`).join('')}</div>`).join('')
      : `<div class="empty-state"><div class="es-art">🪞</div><h2>Day one starts here</h2><p>The first photo always feels weird. In a few months it's the one you'll be glad you took.</p></div>`}`;
  $$('img[data-src]', el).forEach(async img => { img.src = await photoURL(img.dataset.src); });
}
$('#progBody').addEventListener('click', e => { const b = e.target.closest('[data-pose]'); if (b) { photoPose = b.dataset.pose; sfx('tap'); renderPhotos(); } });
function photoAdd() {
  const inp = $('#photoIn'); inp.value = ''; inp.click();
}
$('#photoIn').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  toast('Saving your photo…', 1500);
  const blob = await shrink(f), id = 'ph' + uid(), d = today();
  try { await putPhoto(id, blob); } catch (err) { sfx('error'); toast("Couldn't save that photo. Phone storage may be full."); return; }
  S.photos.push({id, d, t:Date.now(), pose:photoPose});
  if (!S.daily[d]) S.daily[d] = {}; if (!S.daily[d].p) { S.daily[d].p = 1; addXP(10, 'Progress photo'); }
  save(); evaluate(); sfx('chime'); toast('Photo saved 📸 +10 XP');
  progTab = 'photos'; if (view !== 'progress') setView('progress'); else renderProgress();
});
async function photoView(id) {
  const p = S.photos.find(x => x.id === id); if (!p) return;
  const w = S.weights.find(x => x.d === p.d);
  const sh = openSheet(`<h2>${monDayYr(p.d)}</h2><p class="muted">${esc((POSES.find(x => x[0] === p.pose) || POSES[0])[1])}${w ? ` · ${nice(w.w)} ${U()}` : ''}</p>
    <img class="ph-big" alt="Progress photo" src="${await photoURL(id)}"><button type="button" class="btn ghost red" data-a="del">Delete this photo</button>`, {cls:'tall'});
  sh.onclick = async e => {
    if (!e.target.closest('[data-a="del"]')) return;
    S.photos = S.photos.filter(x => x.id !== id); await delPhoto(id); save(); closeSheet(); renderAll(); toast('Photo deleted');
  };
}
async function compareSheet() {
  const pose = S.photos.filter(p => p.pose === photoPose).length >= 2 ? photoPose : (POSES.map(x => x[0]).find(k => S.photos.filter(p => p.pose === k).length >= 2) || null);
  const list = (pose ? S.photos.filter(p => p.pose === pose) : S.photos).slice().sort((a, b) => a.t - b.t);
  if (list.length < 2) { toast('Take two photos of the same pose to compare'); return; }
  let A = list[0], B = list[list.length - 1];
  const sh = openSheet('', {cls:'tall'});
  const draw = async () => {
    const [ua, ub] = [await photoURL(A.id), await photoURL(B.id)], gap = daysBetween(A.d, B.d);
    const wa = S.weights.find(x => x.d <= A.d && daysBetween(x.d, A.d) < 8), wb = S.weights.find(x => x.d <= B.d && daysBetween(x.d, B.d) < 8);
    sh.innerHTML = `<div class="grab"></div><button class="x" data-a="close" aria-label="Close">✕</button><h2>Then and now</h2><p class="muted">${plural(gap, 'day')} apart. Drag across the picture.</p>
      <div class="cmp-wrap" style="--cut:50%"><img src="${ub}" alt="Now"><img class="cmp-a" src="${ua}" alt="Then"><span class="cmp-line"></span><small class="cl">${monDay(A.d)}</small><small class="cr">${monDay(B.d)}</small></div>
      ${wa && wb ? `<p class="cmp">${nice(wa.w)} → ${nice(wb.w)} ${U()}</p>` : ''}
      <div class="lbl">Then</div><div class="pstrip">${list.map(p => `<button type="button" data-pa="${p.id}" class="${p === A ? 'on' : ''}"><img alt="" data-src="${p.id}"></button>`).join('')}</div>
      <div class="lbl">Now</div><div class="pstrip">${list.map(p => `<button type="button" data-pb="${p.id}" class="${p === B ? 'on' : ''}"><img alt="" data-src="${p.id}"></button>`).join('')}</div>`;
    $$('img[data-src]', sh).forEach(async img => { img.src = await photoURL(img.dataset.src); });
    const wrap = $('.cmp-wrap', sh);
    const move = ev => { const r = wrap.getBoundingClientRect(), x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left; wrap.style.setProperty('--cut', clamp(x / r.width * 100, 0, 100) + '%'); };
    wrap.addEventListener('pointerdown', ev => { move(ev); wrap.setPointerCapture && wrap.setPointerCapture(ev.pointerId); wrap.onpointermove = move; });
    wrap.addEventListener('pointerup', () => { wrap.onpointermove = null; });
  };
  await draw();
  sh.onclick = e => {
    const a = e.target.closest('[data-pa]'), b = e.target.closest('[data-pb]');
    if (a) { A = list.find(p => p.id === a.dataset.pa); sfx('tap'); draw(); }
    if (b) { B = list.find(p => p.id === b.dataset.pb); sfx('tap'); draw(); }
  };
}

/* ---------------- wins ---------------- */
function renderWins() {
  const el = $('#winsBody'); if (!el) return;
  const L = levelOf(S.xp), a = xpFor(L), b = xpFor(L + 1), all = credits(null, ''), st = weekStreak(), best = Math.max(st, bestWeekStreak());
  const t = today(), start = addDays(weekOf(t), -7 * 11), days = {};
  S.workouts.forEach(w => { if (w.d >= start && doneSets(w)) days[w.d] = (days[w.d] || 0) + 1; });
  const got = BADGES.filter(x => S.wins[x[0]]).length;
  el.innerHTML = `<div class="card hero"><div class="hero-top"><span class="lv-badge big"><small>LEVEL</small><b>${L}</b></span><span><b class="ht">${esc(titleOf(L))}</b><small>${int(S.xp)} XP total</small>${bar((S.xp - a) / (b - a), 'xp')}<small>${int(b - S.xp)} XP to level ${L + 1}${(TITLES.find(x => x[0] > L) || [])[1] ? ` · ${esc(TITLES.find(x => x[0] > L)[1])} at level ${TITLES.find(x => x[0] > L)[0]}` : ''}</small></span></div>
      <div class="statgrid">${STATS.map(([k, em, nm]) => `<div class="sg" style="--c:var(--g-${k})"><span>${em}</span><b>${esc(nm)}</b><em>Lv ${statLevel(all[k])}</em><div class="sg-b"><i style="width:${Math.round(statProg(all[k]) * 100)}%"></i></div></div>`).join('')}</div></div>
    <div class="stats"><div class="stat"><b>🔥 ${st}</b><small>week streak</small></div><div class="stat"><b>${best}</b><small>best streak</small></div><div class="stat"><b>${S.workouts.length}</b><small>workouts</small></div></div>
    <div class="card pad"><h3>Goals <small><button type="button" class="pill ghost" data-a="addgoal">＋ Goal</button></small></h3>
      ${S.goals.length ? S.goals.slice().sort((x, y) => (!!x.done - !!y.done)).map(goalRow).join('') : `<p class="mini">Set something to chase: a lift, a body weight or a streak.</p>`}</div>
    <div class="card pad"><h3>Last 12 weeks</h3><div class="heat">${Array.from({length:84}, (_, i) => { const d = addDays(start, i); return `<i class="${days[d] ? 'on' : ''}${d === t ? ' today' : ''}${d > t ? ' later' : ''}"></i>`; }).join('')}</div>
      <div class="heat-l"><span>12 weeks ago</span><span>This week</span></div></div>
    <div class="card pad"><h3>Badges <small>${got} of ${BADGES.length}</small></h3><div class="badges">${BADGES.map(x => `<div class="badge${S.wins[x[0]] ? ' got' : ''}"><span>${x[1]}</span><b>${esc(x[2])}</b><small>${esc(x[3])}</small></div>`).join('')}</div></div>`;
}
$('#winsBody').addEventListener('click', e => {
  const g = e.target.closest('[data-goal]'); if (g) return goalSheet(g.dataset.goal);
  if (e.target.closest('[data-a="addgoal"]')) newGoalSheet();
});
$('#streakBtn').addEventListener('click', () => {
  const st = weekStreak(), wk = weekOf(today()), cnt = weekCount(wk), tgt = S.profile.target;
  openSheet(`<div class="sum-top"><div class="sum-art">${st ? '🔥' : '🪵'}</div><h2>${st ? `${plural(st, 'week')} in a row` : 'Light the fire'}</h2>
    <p>Your streak counts weeks where you hit ${plural(tgt, 'workout')}. Rest days never break it, so take them.</p>
    <p class="muted">This week: ${cnt} of ${tgt}. ${cnt >= tgt ? 'Done ✓' : `${plural(tgt - cnt, 'more')} to go.`} Best ever: ${Math.max(st, bestWeekStreak())}.</p></div>
    <button type="button" class="btn ghost" data-a="close">Got it</button>`);
});
function goalsSheet() {
  const sh = openSheet(`<h2>🎯 Goals</h2>${S.goals.length ? S.goals.map(goalRow).join('') : '<p class="muted">Nothing set yet.</p>'}<button type="button" class="btn" data-a="add">＋ New goal</button>`);
  sh.onclick = async e => { const g = e.target.closest('[data-goal]'); if (g) { await closeSheet(); goalSheet(g.dataset.goal); } if (e.target.closest('[data-a="add"]')) { await closeSheet(); newGoalSheet(); } };
}
function goalSheet(id) {
  const g = S.goals.find(x => x.id === id); if (!g) return;
  const p = goalProgress(g);
  const sh = openSheet(`<h2>${g.done ? '🎯 ' : ''}${esc(p.label)}</h2><p class="muted">${g.done ? 'Done on ' + monDayYr(dayStr(g.done)) : esc(p.now)}</p>${bar(p.f, g.done ? 'gold' : '')}
    <p class="big-pct">${Math.round(p.f * 100)}%</p>${g.kind === 'lift' ? '<button type="button" class="btn ghost" data-a="hist">See the lift</button>' : ''}
    <button type="button" class="btn ghost red" data-a="del">Remove this goal</button>`);
  sh.onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'hist') { await closeSheet(); exHistory(g.ex); }
    if (b.dataset.a === 'del') { S.goals = S.goals.filter(x => x.id !== id); save(); closeSheet(); renderAll(); }
  };
}
function newGoalSheet(kind = null, exId = null) {
  if (!kind) {
    const sh = openSheet(`<h2>New goal</h2><div class="su-pick">${GOAL_KINDS.map(([k, e, n]) => `<button type="button" class="pk" data-k="${k}"><span>${e}</span><b>${esc(n)}</b></button>`).join('')}</div>`);
    sh.onclick = async e => { const b = e.target.closest('[data-k]'); if (b) { const k = b.dataset.k; await closeSheet(); if (k === 'lift') exPicker(id => newGoalSheet('lift', id), {title:'Which exercise?'}); else newGoalSheet(k); } };
    return;
  }
  let body = '', shows = {};
  if (kind === 'lift') {
    const e = exById(exId), b = bestSet(exId);
    if (e.type === 'w') { const w0 = b ? Math.round((+b.w + (U() === 'kg' ? 10 : 20)) / 5) * 5 : (U() === 'kg' ? 60 : 135); body = stepper('gw', w0, {min:5, max:1500, step:U() === 'kg' ? 2.5 : 5, show:v => `${nice(v)} ${U()}`}) + `<div class="lbl">For how many reps</div>` + stepper('gr', 1, {min:1, max:30}); shows = {gw:v => `${nice(v)} ${U()}`}; }
    else if (e.type === 't') { body = stepper('gs', b ? Math.round((+b.s + 15) / 5) * 5 : 60, {min:5, max:1800, step:5, show:v => dur(v)}); shows = {gs:v => dur(v)}; }
    else { body = stepper('gr', b ? (+b.r || 0) + 3 : 10, {min:1, max:500}); }
    body = `<p class="muted">${esc(e.name)}${b ? ` · best so far ${esc(setText(e, b))}` : ''}</p>` + body;
  } else if (kind === 'weight') { const now = curBW(); body = `<p class="muted">Now: ${nice(now)} ${U()}</p>` + stepper('gw', S.profile.goalW || Math.round(now), {min:60, max:700, step:1, show:v => `${v} ${U()}`}); shows = {gw:v => `${v} ${U()}`}; }
  else if (kind === 'count') { body = stepper('gn', 24, {min:1, max:500, show:v => plural(v, 'workout')}); shows = {gn:v => plural(v, 'workout')}; }
  else { body = stepper('gn', Math.max(4, weekStreak() + 2), {min:2, max:104, show:v => plural(v, 'week')}); shows = {gn:v => plural(v, 'week')}; }
  const sh = openSheet(`<h2>${GOAL_KINDS.find(x => x[0] === kind)[1]} ${esc(GOAL_KINDS.find(x => x[0] === kind)[2])}</h2>${body}<button type="button" class="btn big" data-a="ok">Set this goal</button>`);
  bindSteppers(sh, shows);
  sh.onclick = e => {
    if (!e.target.closest('[data-a="ok"]')) return;
    const g = {id:uid(), kind, created:Date.now()}, has = k => $(`[data-st="${k}"]`, sh);
    if (kind === 'lift') { g.ex = exId; if (has('gw')) g.w = stVal(sh, 'gw'); g.r = has('gr') ? stVal(sh, 'gr') : 1; if (has('gs')) g.s = stVal(sh, 'gs'); }
    if (kind === 'weight') { g.w = stVal(sh, 'gw'); g.from = curBW(); S.profile.goalW = g.w; }
    if (kind === 'count' || kind === 'streak') g.n = stVal(sh, 'gn');
    S.goals.push(g); save(); closeSheet(); sfx('chime'); checkGoals(); renderAll(); toast("Goal set. Let's go 🎯");
  };
}

/* ---------------- more ---------------- */
function standalone() { return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
function renderMore() {
  const el = $('#moreBody'); if (!el) return; const P = S.profile;
  el.innerHTML = (standalone() ? '' : `<div class="install-tip">📲 <b>Put Forge on your home screen.</b> In Safari tap Share, then Add to Home Screen. Use that icon from then on, since Safari keeps its own separate copy.</div>`)
    + `<div class="setlist">
      <button type="button" class="set" data-a="profile"><span>🙂</span><b>You</b><i>${esc(P.name || 'Add your name')}</i></button>
      <button type="button" class="set" data-a="target"><span>🗓️</span><b>Workouts a week</b><i>${P.target}</i></button>
      <button type="button" class="set" data-a="focus"><span>🎯</span><b>What you want to build</b><i>${(P.focus || []).length}</i></button>
      <button type="button" class="set" data-a="unit"><span>⚖️</span><b>Units</b><i>${P.unit}</i></button>
      <button type="button" class="set" data-a="rest"><span>⏱</span><b>Rest timer</b><i>${dur(S.settings.rest)}</i></button>
      <button type="button" class="set" data-a="old"><span>🦁</span><b>Old bests to chase</b><i>${Object.keys(S.old).length}</i></button>
      <button type="button" class="set" data-a="mine"><span>⭐</span><b>Your exercises</b><i>${S.custom.length}</i></button></div>
    <div class="setlist">
      <button type="button" class="set" data-a="backup"><span>💾</span><b>Back up</b><i>Save a file</i></button>
      <label class="set"><span>📂</span><b>Restore a backup</b><i>Pick a file</i><input type="file" id="restoreIn" accept="application/json,.json" hidden></label>
      <button type="button" class="set" data-a="lock"><span>🔒</span><b>Passcode</b><i>${S.settings.lock ? 'On' : 'Off'}</i></button>
      <button type="button" class="set" data-a="motion"><span>🌀</span><b>Motion</b><i>${S.settings.motion === 'calm' ? 'Calm' : 'Full'}</i></button>
      <button type="button" class="set" data-a="update"><span>✨</span><b>Check for updates</b><i>${VERSION}</i></button>
      <button type="button" class="set danger" data-a="erase"><span>🧹</span><b>Erase everything</b></button></div>
    <p class="mini center">Forge ${VERSION}. No account, no tracking. Your workouts, weight and photos never leave this phone.</p>`;
}
$('#moreBody').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'profile') profileSheet();
  else if (a === 'target') targetSheet();
  else if (a === 'focus') focusSheet();
  else if (a === 'unit') unitSheet();
  else if (a === 'rest') restSheet();
  else if (a === 'old') oldListSheet();
  else if (a === 'mine') mineSheet();
  else if (a === 'backup') backupSheet();
  else if (a === 'lock') lockSheet();
  else if (a === 'motion') { S.settings.motion = S.settings.motion === 'calm' ? 'full' : 'calm'; save(); applyLook(); renderMore(); sfx('tap'); }
  else if (a === 'update') checkUpdate();
  else if (a === 'erase') eraseSheet();
});
$('#moreBody').addEventListener('change', e => { if (e.target.id === 'restoreIn' && e.target.files[0]) readBackup(e.target.files[0]); });
function profileSheet() {
  const P = S.profile;
  const sh = openSheet(`<h2>🙂 You</h2><label class="field"><span>Your name</span><input id="pfn" maxlength="30" value="${esc(P.name)}"></label>
    <label class="field"><span>Goal body weight (${U()}, optional)</span><input id="pfg" inputmode="decimal" value="${P.goalW || ''}"></label><button type="button" class="btn" data-a="ok">Save</button>`);
  sh.onclick = e => { if (!e.target.closest('[data-a="ok"]')) return; P.name = $('#pfn').value.trim().slice(0, 30); P.goalW = num($('#pfg').value) || null; save(); closeSheet(); renderAll(); };
}
function targetSheet() {
  const sh = openSheet(`<h2>🗓️ Workouts a week</h2><p class="muted">Your streak counts weeks where you hit this. Pick a number you can keep even on a rough week.</p>${stepper('tg', S.profile.target, {min:1, max:7})}<button type="button" class="btn" data-a="ok">Save</button>`);
  bindSteppers(sh, {});
  sh.onclick = e => { if (!e.target.closest('[data-a="ok"]')) return; S.profile.target = stVal(sh, 'tg'); save(); closeSheet(); renderAll(); };
}
function focusSheet() {
  const f = new Set(S.profile.focus || []);
  const sh = openSheet(`<h2>🎯 What you want to build</h2><p class="muted">Forge keeps an eye on these and tells you when one falls behind.</p>
    <div class="chips wrap">${STATS.map(([k, e, n]) => `<button type="button" class="chip${f.has(k) ? ' on' : ''}" data-f="${k}">${e} ${esc(n)}</button>`).join('')}</div><button type="button" class="btn" data-a="ok">Save</button>`);
  sh.onclick = e => {
    const c = e.target.closest('[data-f]'); if (c) { f.has(c.dataset.f) ? f.delete(c.dataset.f) : f.add(c.dataset.f); c.classList.toggle('on'); sfx('tap'); return; }
    if (e.target.closest('[data-a="ok"]')) { S.profile.focus = STATS.map(s => s[0]).filter(k => f.has(k)); save(); closeSheet(); renderAll(); }
  };
}
function unitSheet() {
  const sh = openSheet(`<h2>⚖️ Units</h2><p class="muted">This only changes the labels. Numbers you already logged stay as they are.</p>
    <div class="seg wide">${['lb', 'kg'].map(u => `<button type="button" data-u="${u}" class="${U() === u ? 'on' : ''}">${u === 'lb' ? 'Pounds (lb)' : 'Kilograms (kg)'}</button>`).join('')}</div>`);
  sh.onclick = e => { const b = e.target.closest('[data-u]'); if (b) { S.profile.unit = b.dataset.u; save(); sfx('tap'); closeSheet(); renderAll(); } };
}
function restSheet() {
  const sh = openSheet(`<h2>⏱ Rest timer</h2><p class="muted">Starts by itself when you tick a set. Heavy sets of 5 like 2 to 3 minutes; lighter sets like 60 to 90 seconds.</p>${stepper('rs', S.settings.rest, {min:15, max:600, step:15, show:v => dur(v)})}<button type="button" class="btn" data-a="ok">Save</button>`);
  bindSteppers(sh, {rs:v => dur(v)});
  sh.onclick = e => { if (!e.target.closest('[data-a="ok"]')) return; S.settings.rest = stVal(sh, 'rs'); save(); closeSheet(); renderMore(); };
}
function oldListSheet() {
  const ids = Object.keys(S.old);
  const sh = openSheet(`<h2>🦁 Old bests</h2><p class="muted">Numbers from your strongest days. Forge throws a party when you match one.</p>
    <div class="rows">${ids.map(id => `<button type="button" class="row" data-ex="${id}"><span>${esc(exById(id).name)}</span><small>${esc(setText(id, S.old[id]))}${S.oldHit[id] ? ' ✓' : ''}</small></button>`).join('') || '<p class="muted">None yet.</p>'}</div>
    <button type="button" class="btn" data-a="add">＋ Add one</button>`);
  sh.onclick = async e => {
    const r = e.target.closest('[data-ex]'); if (r) { await closeSheet(); oldBestSheet(r.dataset.ex); return; }
    if (e.target.closest('[data-a="add"]')) { await closeSheet(); exPicker(id => oldBestSheet(id), {title:'Which exercise?'}); }
  };
}
function mineSheet() {
  const sh = openSheet(`<h2>⭐ Your exercises</h2><div class="rows">${S.custom.map(e => `<button type="button" class="row" data-ex="${e.id}"><span>${esc(e.name)}</span><small>${esc(GROUPS[e.g][0])}</small></button>`).join('') || '<p class="muted">Anything you make or paste in shows up here.</p>'}</div><button type="button" class="btn" data-a="add">＋ Make one</button>`);
  sh.onclick = async e => { const r = e.target.closest('[data-ex]'); if (r) { await closeSheet(); customExSheet(r.dataset.ex); } if (e.target.closest('[data-a="add"]')) { await closeSheet(); customExSheet(null); } };
}

/* ---------------- backups ---------------- */
function blobToData(b) { return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(b); }); }
async function dataToBlob(d) { const r = await fetch(d); return r.blob(); }
function backupSheet() {
  const sh = openSheet(`<h2>💾 Back up</h2><p>Saves a file with your workouts, plans, weigh-ins and wins. Keep it somewhere safe, like Files or iCloud Drive.</p>
    <label class="tog"><input type="checkbox" id="bkp"${S.photos.length ? ' checked' : ''}><span></span><b>Include progress photos (${S.photos.length})</b></label>
    <button type="button" class="btn" data-a="go">Save the backup file</button>`);
  sh.onclick = async e => { if (!e.target.closest('[data-a="go"]')) return; const withP = $('#bkp').checked; await closeSheet(); exportBackup(withP); };
}
async function exportBackup(withPhotos) {
  const out = {app:'forge', version:VERSION, saved:new Date().toISOString(), state:S};
  if (withPhotos && S.photos.length) { toast('Packing photos…', 1500); out.photos = {}; for (const p of S.photos) { const b = await getPhoto(p.id); if (b) out.photos[p.id] = await blobToData(b); } }
  const blob = new Blob([JSON.stringify(out)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `forge-backup-${dayStr(Date.now())}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('Backup file saved 💾');
}
async function readBackup(file) {
  try {
    const j = JSON.parse(await file.text());
    const st = j && j.app === 'forge' ? j.state : null;
    if (!st || !Array.isArray(st.workouts)) throw new Error('not a backup');
    if (j.photos) for (const [id, d] of Object.entries(j.photos)) { try { await putPhoto(id, await dataToBlob(d)); } catch (e) {} }
    S = normalize(st); await saveNow(); applyLook(); renderAll(); sfx('done'); toast('Restored ✨');
  } catch (e) { sfx('error'); toast("That file isn't a Forge backup"); }
}
function eraseSheet() {
  const sh = openSheet(`<h2>Erase everything?</h2><p>This clears your workouts, plans, weigh-ins, photos, wins and settings on this phone. Save a backup file first if you might want it back.</p>
    <button type="button" class="btn red" data-a="go">Erase everything</button><button type="button" class="btn ghost" data-a="close">Keep it</button>`);
  sh.onclick = async e => {
    if (!e.target.closest('[data-a="go"]')) return;
    for (const p of S.photos) await delPhoto(p.id);
    S = blank(); await saveNow(); await closeSheet(); if (liveOpen) hideLive(); applyLook(); renderAll(); showSetup();
  };
}

/* ---------------- passcode ---------------- */
async function hashPin(pin, salt) {
  const s = salt + ':' + pin;
  try { if (crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); } } catch (e) {}
  let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return 'd' + h.toString(16);
}
function padHTML(title, sub) {
  return `<div class="lk-t">${esc(title)}</div><div class="lk-s">${esc(sub || '')}</div><div class="lk-dots"><i></i><i></i><i></i><i></i></div>
    <div class="lk-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(n => n === '' ? '<span></span>' : `<button type="button" data-n="${n}">${n}</button>`).join('')}</div>`;
}
function runPad(root, onDone) {
  let code = '';
  const dots = () => $$('.lk-dots i', root).forEach((d, i) => d.classList.toggle('on', i < code.length));
  root.onclick = async e => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    const n = b.dataset.n; sfx('tap');
    if (n === '⌫') code = code.slice(0, -1); else if (code.length < 4) code += n;
    dots();
    if (code.length === 4) { const c = code; code = ''; await wait(120); const ok = await onDone(c); if (ok === false) { cls($('.lk-dots', root), 'shake', 500); sfx('error'); } dots(); }
  };
}
let locked = false;
function showLock() {
  if (!S.settings.lock) return;
  locked = true; const el = $('#lock'); el.classList.remove('hidden'); el.innerHTML = `<div class="lk-box"><div class="lk-art">🔥</div>${padHTML('Forge', 'Enter your passcode')}</div>`;
  runPad(el, async c => {
    const h = await hashPin(c, S.settings.lock.salt);
    if (h !== S.settings.lock.hash) return false;
    locked = false; el.classList.add('hidden'); el.innerHTML = ''; sfx('chime'); flushAwards(); return true;
  });
}
function lockSheet() {
  if (S.settings.lock) {
    const sh = openSheet(`<h2>🔒 Passcode is on</h2><p class="muted">Forge asks for it when it opens. Forgot it? Erase everything is the only way back in, so keep a backup file.</p>
      <button type="button" class="btn ghost red" data-a="off">Turn the passcode off</button>`);
    sh.onclick = e => { if (e.target.closest('[data-a="off"]')) { S.settings.lock = null; save(); closeSheet(); renderMore(); toast('Passcode off'); } };
    return;
  }
  let first = null;
  const sh = openSheet(`<h2>🔒 Set a passcode</h2><div class="lk-in">${padHTML('Pick 4 numbers', 'Handy if the kids borrow your phone')}</div>`);
  runPad($('.lk-in', sh), async c => {
    if (!first) { first = c; $('.lk-t', sh).textContent = 'Once more to be sure'; return true; }
    if (c !== first) { first = null; $('.lk-t', sh).textContent = "Those didn't match. Pick 4 numbers"; return false; }
    const salt = uid(); S.settings.lock = {salt, hash:await hashPin(c, salt)}; save();
    closeSheet(); renderMore(); toast('Passcode on 🔒'); return true;
  });
}

/* ---------------- first run ---------------- */
let setupStep = 0;
const draftSetup = {name:'', unit:'lb', bw:'', goal:'', target:3, focus:['legs', 'back', 'grip', 'core'], old:{squat:'', bench:'', deadlift:'', pullup:''}, plan:null};
const SU_STEPS = 5;
function suDots() { return `<div class="su-dots">${Array.from({length:SU_STEPS}, (_, i) => `<i class="${i === setupStep ? 'on' : ''}"></i>`).join('')}</div>`; }
function renderSetup() {
  const el = $('#setup'), D = draftSetup;
  let h = '';
  if (setupStep === 0) h = `<div class="su-art">🔥</div><h1>Forge</h1><p>Get back into training and keep going. Log workouts, chase old bests, watch your body change and level up as you go.</p>
    <p class="su-lock">🔒 Everything stays on this phone. No account, nothing sent anywhere.</p>
    <label class="field"><span>What should I call you?</span><input id="suName" maxlength="30" value="${esc(D.name)}" placeholder="Your name"></label>
    <button type="button" class="btn big" data-su="next">Let's go</button>`;
  if (setupStep === 1) h = `<h2>Where you're at</h2><div class="seg wide">${['lb', 'kg'].map(u => `<button type="button" data-u="${u}" class="${D.unit === u ? 'on' : ''}">${u}</button>`).join('')}</div>
    <div class="two"><label class="field"><span>Weight now (optional)</span><input id="suBW" inputmode="decimal" value="${esc(D.bw)}" placeholder="${D.unit === 'kg' ? '80' : '180'}"></label>
    <label class="field"><span>Goal weight (optional)</span><input id="suGoal" inputmode="decimal" value="${esc(D.goal)}" placeholder="${D.unit === 'kg' ? '85' : '190'}"></label></div>
    <div class="su-q"><b>Workouts a week</b><small>Pick what you can keep on a busy week. You can always do more.</small>${stepper('sut', D.target, {min:1, max:7})}</div>
    <button type="button" class="btn big" data-su="next">Next</button>`;
  if (setupStep === 2) h = `<h2>What do you want to build?</h2><p>Pick as many as you like. Forge tells you when one falls behind.</p>
    <div class="chips wrap big">${STATS.map(([k, e, n]) => `<button type="button" class="chip${D.focus.includes(k) ? ' on' : ''}" data-f="${k}">${e} ${esc(n)}</button>`).join('')}</div>
    <button type="button" class="btn big" data-su="next">Next</button>`;
  if (setupStep === 3) h = `<h2>🦁 Your old bests</h2><p>From back when you were at your strongest, if you remember. They become goals, and Forge celebrates when you match them. Skip any you don't know.</p>
    <div class="two">${[['squat', 'Squat', U2()], ['bench', 'Bench', U2()], ['deadlift', 'Deadlift', U2()], ['pullup', 'Pull-ups', 'reps']].map(([k, l, u]) => `<label class="field"><span>${l} (${u})</span><input data-old="${k}" inputmode="decimal" value="${esc(D.old[k])}"></label>`).join('')}</div>
    <button type="button" class="btn big" data-su="next">Next</button>`;
  if (setupStep === 4) {
    const rec = D.plan || (D.focus.includes('legs') ? 'p-legs' : D.focus.includes('grip') && !D.focus.includes('chest') ? 'p-climb' : 'p-comeback');
    D.plan = rec;
    h = `<h2>Pick a plan to start</h2><p>You can change it, edit it or paste in your own any time.</p>
    <div class="su-pick">${STARTERS.map(p => `<button type="button" class="pk${p.id === D.plan ? ' on' : ''}" data-plan="${p.id}"><span>${p.emoji}</span><b>${esc(p.name)}<small>${esc(p.blurb)}</small></b><i>✓</i></button>`).join('')}</div>
    <button type="button" class="btn big" data-su="done">Start my comeback</button>`;
  }
  el.innerHTML = `<div class="su-card" data-step="${setupStep}">${h}${setupStep ? '<button type="button" class="su-back" data-su="back">Back</button>' : ''}${suDots()}</div>`;
}
const U2 = () => draftSetup.unit;
function readSetup() {
  const D = draftSetup;
  if ($('#suName')) D.name = $('#suName').value.trim();
  if ($('#suBW')) { D.bw = $('#suBW').value; D.goal = $('#suGoal').value; }
  const t = $('[data-st="sut"]'); if (t) D.target = +t.dataset.v;
  $$('[data-old]').forEach(i => { D.old[i.dataset.old] = i.value; });
}
function showSetup() { setupStep = 0; $('#setup').classList.remove('hidden'); document.body.classList.add('in-setup'); renderSetup(); }
(() => {
  const el = $('#setup');
  bindSteppers(el, {});
  el.addEventListener('click', e => {
    const D = draftSetup;
    const u = e.target.closest('[data-u]'); if (u) { readSetup(); D.unit = u.dataset.u; sfx('tap'); renderSetup(); return; }
    const f = e.target.closest('[data-f]'); if (f) { const k = f.dataset.f; D.focus = D.focus.includes(k) ? D.focus.filter(x => x !== k) : [...D.focus, k]; f.classList.toggle('on'); sfx('tap'); return; }
    const p = e.target.closest('[data-plan]'); if (p) { D.plan = p.dataset.plan; sfx('tap'); renderSetup(); return; }
    const b = e.target.closest('[data-su]'); if (!b) return;
    readSetup();
    if (b.dataset.su === 'next') { setupStep = Math.min(SU_STEPS - 1, setupStep + 1); sfx('pop'); renderSetup(); }
    else if (b.dataset.su === 'back') { setupStep = Math.max(0, setupStep - 1); sfx('tap'); renderSetup(); }
    else if (b.dataset.su === 'done') finishSetup();
  });
})();
function finishSetup() {
  const D = draftSetup, P = S.profile;
  P.name = D.name.slice(0, 30); P.unit = D.unit; P.target = D.target; P.focus = D.focus.slice();
  const bw = num(D.bw), goal = num(D.goal);
  if (bw && bw > 30) { P.startW = bw; S.weights.push({d:today(), w:bw, t:Date.now()}); }
  if (goal && goal > 30) { P.goalW = goal; S.goals.push({id:uid(), kind:'weight', w:goal, from:bw || goal, created:Date.now()}); }
  [['squat', 'squat'], ['bench', 'bench'], ['deadlift', 'deadlift']].forEach(([k, id]) => { const w = num(D.old[k]); if (w) { S.old[id] = {w, r:1}; S.goals.push({id:uid(), kind:'lift', ex:id, w, r:1, created:Date.now()}); } });
  const pu = num(D.old.pullup); if (pu) { S.old.pullup = {r:Math.round(pu)}; S.goals.push({id:uid(), kind:'lift', ex:'pullup', r:Math.round(pu), created:Date.now()}); }
  S.goals.push({id:uid(), kind:'streak', n:4, created:Date.now()});
  S.planId = D.plan || 'p-comeback'; S.setup = true; S.created = Date.now();
  save(); $('#setup').classList.add('hidden'); document.body.classList.remove('in-setup');
  award('start'); renderAll(); confetti(120); sfx('done');
  setTimeout(() => toast(`You're set${P.name ? ', ' + P.name : ''}. ${nextDay() ? nextDay().name + ' is ready when you are.' : ''}`, 4200), 600);
}

/* ---------------- updates (service worker) ---------------- */
let swReg = null, pendingReload = false, reloading = false;
function maybeReload() { if (pendingReload && !sheetOpen && !reloading && !S.active) doReload(); }
async function doReload() { reloading = true; await saveNow(); location.reload(); }
async function checkUpdate() {
  if (!swReg) { toast('Updates work once the app is on its website'); return; }
  toast('Checking…');
  try { await swReg.update(); } catch (e) { toast("Couldn't check right now. Try again with internet."); return; }
  await wait(1200);
  if (swReg.installing || swReg.waiting || pendingReload) toast('Updating… ✨'); else toast(`You're on the newest version (${VERSION})`);
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    pendingReload = true; maybeReload();
  });
  navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).then(r => { swReg = r; }).catch(() => {});
}

/* ---------------- look: themes, day and night, simple mode ---------------- */
const THEMES = [['ember', 'Ember', '#e0703a', '#fbf1e6'], ['steel', 'Steel', '#4d7ea8', '#eaf0f6'], ['jungle', 'Jungle', '#4f9a5a', '#edf5ea'], ['dusk', 'Dusk', '#7a62b8', '#f2eefb']];
const darkMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
const themeName = () => (THEMES.find(t => t[0] === S.settings.theme) || THEMES[0])[1];
function isNight(st = S.settings) { return st.mode === 'night' || (st.mode !== 'day' && !!(darkMQ && darkMQ.matches)); }
function applyLook(st = S.settings) {
  const b = document.body, th = THEMES.some(t => t[0] === st.theme) ? st.theme : 'ember', night = isNight(st);
  THEMES.forEach(t => b.classList.toggle('th-' + t[0], t[0] === th));
  b.classList.toggle('night', night); b.classList.toggle('simple', !!st.simple); b.classList.toggle('calm', st.motion === 'calm');
  const m = $('meta[name="theme-color"]'), c = getComputedStyle(b).getPropertyValue('--meta').trim();
  if (m && c) m.setAttribute('content', c);
  const bg = getComputedStyle(b).getPropertyValue('--bg1').trim(); if (bg) document.documentElement.style.background = bg;
  try { localStorage.setItem('forge-look', JSON.stringify({theme:th, mode:st.mode, simple:!!st.simple, motion:st.motion})); } catch (e) {}
}
try { const l = JSON.parse(localStorage.getItem('forge-look') || 'null'); if (l) applyLook(Object.assign({}, blank().settings, l)); } catch (e) {}
if (darkMQ && darkMQ.addEventListener) darkMQ.addEventListener('change', () => { applyLook(); if (shelfOpen) renderShelf(); });
function changeLook(fn) {
  const go = () => { fn(); save(); applyLook(); renderShelf(); renderAll(); };
  if (!calm() && document.startViewTransition) document.startViewTransition(go); else go();
}
let shelfOpen = false;
function renderShelf() {
  const p = $('#shelfPanel'); if (!p) return;
  const st = S.settings, night = isNight(), t = THEMES.find(x => x[0] === st.theme) || THEMES[0];
  p.innerHTML = `<div class="lookrow">
    <button type="button" class="look mode" data-l="mode"><span class="lk-i"><span class="sun">☀️</span><span class="moon">🌙</span></span><b>${night ? 'Night' : 'Day'}</b><small>${st.mode === 'auto' ? 'Auto' : 'Hold for auto'}</small></button>
    <button type="button" class="look" data-l="theme"><span class="lk-i sw" style="--a:${t[2]};--b:${t[3]}"></span><b>${t[1]}</b><small>${THEMES.map(x => `<i class="${x === t ? 'on' : ''}"></i>`).join('')}</small></button>
    <button type="button" class="look${st.simple ? ' on' : ''}" data-l="simple"><span class="lk-i aa">Aa</span><b>Simple</b><small>${st.simple ? 'On' : 'Off'}</small></button>
    <button type="button" class="look${st.sound ? ' on' : ''}" data-l="sound"><span class="lk-i">${st.sound ? '🔊' : '🔈'}</span><b>Sound</b><small>${st.sound ? 'On' : 'Off'}</small></button>
  </div><button type="button" class="shelf-grab" data-l="close" aria-label="Close"><i></i></button>`;
}
function openShelf() {
  if (shelfOpen) return;
  shelfOpen = true; renderShelf(); const sh = $('#shelf'); sh.classList.remove('hidden'); void sh.offsetWidth; sh.classList.add('on'); sh.setAttribute('aria-hidden', 'false'); sfx('swish');
}
function closeShelf() {
  if (!shelfOpen) return; shelfOpen = false; const sh = $('#shelf'); sh.classList.remove('on'); sh.setAttribute('aria-hidden', 'true');
  setTimeout(() => { if (!shelfOpen) sh.classList.add('hidden'); }, calm() ? 0 : 320);
}
(() => {
  const sh = $('#shelf'), tab = $('#shelfTab');
  tab.addEventListener('click', () => { sfx('tap'); shelfOpen ? closeShelf() : openShelf(); });
  $('#shelfBg').addEventListener('click', closeShelf);
  let y0 = null;
  const down = ev => { y0 = ev.touches ? ev.touches[0].clientY : null; };
  const move = ev => { if (y0 == null || !ev.touches) return; const dy = ev.touches[0].clientY - y0; if (!shelfOpen && dy > 36 && window.scrollY <= 2) { y0 = null; openShelf(); } else if (shelfOpen && dy < -36) { y0 = null; closeShelf(); } };
  [tab, $('#hello')].forEach(el => { el.addEventListener('touchstart', down, {passive:true}); el.addEventListener('touchmove', move, {passive:true}); });
  sh.addEventListener('touchstart', down, {passive:true}); sh.addEventListener('touchmove', move, {passive:true});
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { closeShelf(); closeSheet(); } });
  let holdT = null, held = false;
  const p = $('#shelfPanel');
  p.addEventListener('pointerdown', ev => {
    if (!ev.target.closest('[data-l="mode"]')) return; held = false;
    holdT = setTimeout(() => { held = true; changeLook(() => { S.settings.mode = 'auto'; }); sfx('chime'); toast(`Day and night now follow your phone ${isNight() ? '🌙' : '☀️'}`, 2600); }, 650);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => p.addEventListener(n, () => clearTimeout(holdT)));
  p.addEventListener('click', ev => {
    const b = ev.target.closest('[data-l]'); if (!b) return;
    const k = b.dataset.l, st = S.settings;
    if (k === 'close') { closeShelf(); return; }
    if (k === 'mode') { if (held) { held = false; return; } const n = !isNight(); changeLook(() => { st.mode = n ? 'night' : 'day'; }); sfx(n ? 'swish' : 'pop'); }
    else if (k === 'theme') { const i = THEMES.findIndex(t => t[0] === st.theme); changeLook(() => { st.theme = THEMES[(i + 1) % THEMES.length][0]; }); sfx('swish'); toast(themeName(), 1400); }
    else if (k === 'simple') { changeLook(() => { st.simple = !st.simple; }); sfx('pop'); }
    else if (k === 'sound') { st.sound = !st.sound; save(); renderShelf(); if (st.sound) sfx('done'); }
    if (!calm()) cls($(`[data-l="${k}"] .lk-i`, p), 'spin', 500);
  });
})();

/* ---------------- start ---------------- */
let hiddenAt = 0;
(async () => {
  const saved = await load();
  S = normalize(saved);
  applyLook();
  document.body.dataset.view = view;
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
  const last = localStorage.getItem('forge-version');
  if (last && last !== VERSION) setTimeout(() => toast(`Updated to ${VERSION} ✨`), 900);
  try { localStorage.setItem('forge-version', VERSION); } catch (e) {}
  if (S.settings.lock) showLock();
  if (!S.setup) showSetup(); else evaluate();
  renderAll();
  if (S.active && S.setup) openLive();
  let lastDay = today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); if (saveTimer) saveNow(); return; }
    if (S.settings.lock && !locked && hiddenAt && Date.now() - hiddenAt > 60000) showLock();
    if (today() !== lastDay) { lastDay = today(); evaluate(); }
    renderAll(); tickLive();
  });
  setInterval(() => { if (document.visibilityState === 'visible' && !sheetOpen && !liveOpen) renderHeader(); }, 120000);
})();

// tiny hook for tests
window.__forge = {get S() { return S; }, set S(v) { S = v; }, normalize, parsePlan, matchEx, score, e1rm, bestScore, bestSet, histFor, levelOf, xpFor, weekStreak, bestWeekStreak, weekCount,
  credits, statLevel, evaluate, goalProgress, coachLines, startWorkout, finishWorkout, checkSet, addExercise, curPlan, nextDay, suggest, plateText, logWeight, today, addDays, weekOf,
  renderAll, setView, finishSetup, draftSetup, exById, STARTERS, PLAN_PROMPT, planToText, lineChart, VERSION};
})();
