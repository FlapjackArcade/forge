/* Forge: get back into training and keep going. Workouts, plans, streaks, levels,
   weight, progress photos and records. Everything lives only on this phone. */
(() => {
'use strict';
const VERSION = '1.4.0-core.1';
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
  shoulders:['Shoulders', 'shoulders'], arms:['Arms', 'arms'], grip:['Grip & forearms', 'grip'], core:['Core', 'core'], cardio:['Cardio', 'engine'],
  neck:['Neck', 'armor'], tibs:['Shins & tibs', 'armor'], mob:['Mobility', 'core']};
const STATS = [['legs', '🦵', 'Legs'], ['back', '🧗', 'Back'], ['chest', '🛡️', 'Chest'], ['shoulders', '⛰️', 'Shoulders'], ['arms', '💪', 'Arms'], ['grip', '✊', 'Grip'], ['core', '🎯', 'Core'], ['engine', '🫁', 'Engine'], ['armor', '🦴', 'Armor']];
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
  /* 1.1: more lifts, fight and conditioning work, armor and mobility */
  ['boxsquat', 'Box squat', 'quads', 'w', ['hams'], 1], ['pausesquat', 'Pause squat', 'quads', 'w', ['core'], 1], ['hacksquat', 'Hack squat', 'quads', 'w'],
  ['cossack', 'Cossack squat', 'quads', 'b', ['hams', 'mob']], ['sissy', 'Sissy squat', 'quads', 'b'], ['jumpsquat', 'Jump squats', 'quads', 'b', ['cardio']],
  ['boxjump', 'Box jumps', 'quads', 'b', ['calves']], ['revlunge', 'Reverse lunge', 'quads', 'w', ['hams']], ['horse', 'Horse stance', 'quads', 't', ['hams']],
  ['revnordic', 'Reverse Nordic', 'quads', 'b'], ['trapdl', 'Trap bar deadlift', 'hams', 'w', ['quads', 'grip'], 1], ['sumo', 'Sumo deadlift', 'hams', 'w', ['quads', 'grip'], 1],
  ['goodmorning', 'Good morning', 'hams', 'w', ['back'], 1], ['slrdl', 'Single-leg RDL', 'hams', 'w', ['core']],
  ['floorpress', 'Floor press', 'chest', 'w', ['arms'], 1], ['inclinedb', 'Incline dumbbell press', 'chest', 'w', ['shoulders']], ['fingertip', 'Fingertip push-ups', 'chest', 'b', ['grip']],
  ['clappush', 'Clap push-ups', 'chest', 'b', ['arms']], ['declinepush', 'Decline push-ups', 'chest', 'b', ['shoulders']],
  ['arnold', 'Arnold press', 'shoulders', 'w', ['arms']], ['landmine', 'Landmine press', 'shoulders', 'w', ['chest', 'core']], ['reardelt', 'Rear delt fly', 'shoulders', 'w', ['back']],
  ['pullapart', 'Band pull-apart', 'shoulders', 'b', ['back']], ['hspu', 'Handstand push-ups', 'shoulders', 'b', ['arms']], ['ytw', 'Y-T-W raises', 'shoulders', 'b', ['back']],
  ['pendlay', 'Pendlay row', 'back', 'w', ['hams', 'arms'], 1], ['csrow', 'Chest-supported row', 'back', 'w', ['arms']], ['sealrow', 'Seal row', 'back', 'w', ['arms'], 1],
  ['tbarrow', 'T-bar row', 'back', 'w', ['arms']], ['rackpull', 'Rack pull', 'back', 'w', ['hams', 'grip'], 1], ['muscleup', 'Muscle-ups', 'back', 'b', ['chest', 'arms']],
  ['ropeclimb', 'Rope climb', 'back', 'b', ['grip', 'arms']],
  ['preacher', 'Preacher curl', 'arms', 'w'], ['ohtri', 'Overhead tricep extension', 'arms', 'w'], ['benchdip', 'Bench dips', 'arms', 'b'], ['zottman', 'Zottman curl', 'arms', 'w', ['grip']],
  ['wristroller', 'Wrist roller', 'grip', 't'], ['ricebucket', 'Rice bucket', 'grip', 't'], ['gripper', 'Hand gripper', 'grip', 'b'], ['towelhang', 'Towel hang', 'grip', 't', ['back']],
  ['knuckleplank', 'Knuckle plank', 'grip', 't', ['core']],
  ['pallof', 'Pallof press', 'core', 'b'], ['copenhagen', 'Copenhagen plank', 'core', 't', ['hams']], ['dragonflag', 'Dragon flag', 'core', 'b'], ['getup', 'Turkish get-up', 'core', 'w', ['shoulders']],
  ['suitcase', 'Suitcase carry', 'core', 't', ['grip']], ['vup', 'V-ups', 'core', 'b'], ['woodchop', 'Cable woodchop', 'core', 'w', ['shoulders']],
  ['neckcurl', 'Neck curl', 'neck', 'b'], ['neckext', 'Neck extension', 'neck', 'b'], ['neckside', 'Neck side raise', 'neck', 'b'], ['neckharness', 'Neck harness', 'neck', 'w'],
  ['tibraise', 'Tibialis raise', 'tibs', 'b'], ['tibbar', 'Tib bar raise', 'tibs', 'w'], ['shinroll', 'Shin rolling', 'tibs', 't'], ['shinkick', 'Shin kicks on the bag', 'tibs', 'b', ['hams', 'core']],
  ['sprint', 'Sprints', 'cardio', 'c', ['quads', 'hams']], ['sled', 'Sled push', 'cardio', 'c', ['quads']], ['sledge', 'Sledgehammer strikes', 'cardio', 'b', ['core', 'shoulders', 'grip']],
  ['kicks', 'Bag kicks', 'cardio', 'c', ['hams', 'core']], ['padwork', 'Pad work', 'cardio', 'c', ['shoulders']], ['sparring', 'Sparring rounds', 'cardio', 'c', ['core']],
  ['kata', 'Forms (kata)', 'cardio', 'c', ['core']], ['battlerope', 'Battle ropes', 'cardio', 'c', ['shoulders']], ['airbike', 'Air bike', 'cardio', 'c', ['quads']], ['hike', 'Hike', 'cardio', 'c', ['quads']],
  ['deepsquat', 'Deep squat hold', 'mob', 't', ['quads']], ['couch', 'Couch stretch', 'mob', 't', ['quads']], ['pigeon', 'Pigeon stretch', 'mob', 't', ['hams']],
  ['hipair', 'Hip airplanes', 'mob', 'b', ['hams']], ['thoracic', 'Thoracic extension', 'mob', 'b', ['back']], ['anklerock', 'Ankle rocks', 'mob', 'b', ['calves']],
  ['splits', 'Split stretch', 'mob', 't', ['hams']], ['dislocates', 'Shoulder dislocates', 'mob', 'b', ['shoulders']], ['ninety', '90/90 hip switches', 'mob', 'b', ['hams']], ['catcow', 'Cat-cow', 'mob', 'b', ['back']],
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
  'box squats':'boxsquat', 'paused squat':'pausesquat', 'pause squats':'pausesquat', 'hack squats':'hacksquat', 'cossack squats':'cossack', 'jump squat':'jumpsquat', 'box jump':'boxjump',
  'reverse lunges':'revlunge', 'trap bar deadlifts':'trapdl', 'hex bar deadlift':'trapdl', 'sumo deadlifts':'sumo', 'good mornings':'goodmorning', 'single leg rdl':'slrdl',
  'floor presses':'floorpress', 'incline db press':'inclinedb', 'arnold presses':'arnold', 'landmine presses':'landmine', 'rear delt flys':'reardelt', 'reverse fly':'reardelt',
  'band pull aparts':'pullapart', 'handstand pushups':'hspu', 'pendlay rows':'pendlay', 'chest supported rows':'csrow', 'seal rows':'sealrow', 't bar row':'tbarrow', 'rack pulls':'rackpull',
  'muscle ups':'muscleup', 'preacher curls':'preacher', 'overhead extension':'ohtri', 'overhead tricep extensions':'ohtri', 'bench dip':'benchdip', 'zottman curls':'zottman',
  'wrist rollers':'wristroller', 'grippers':'gripper', 'pallof presses':'pallof', 'copenhagen planks':'copenhagen', 'dragon flags':'dragonflag', 'turkish get ups':'getup', 'get ups':'getup',
  'suitcase carries':'suitcase', 'woodchops':'woodchop', 'neck curls':'neckcurl', 'neck extensions':'neckext', 'tib raises':'tibraise', 'tibialis raises':'tibraise', 'tib bar':'tibbar',
  'shin conditioning':'shinroll', 'shin kicks':'shinkick', 'sprint':'sprint', 'sled pushes':'sled', 'sledgehammer':'sledge', 'tire slams':'sledge', 'kicks':'kicks', 'kicking':'kicks',
  'mitts':'padwork', 'pads':'padwork', 'sparring':'sparring', 'kata':'kata', 'forms':'kata', 'battle rope':'battlerope', 'assault bike':'airbike', 'echo bike':'airbike', 'hiking':'hike',
  'deep squat':'deepsquat', 'couch stretches':'couch', 'pigeon pose':'pigeon', 'hip airplane':'hipair', 'thoracic extensions':'thoracic', 'ankle mobility':'anklerock', 'splits':'splits',
  'dislocates':'dislocates', '90 90':'ninety', 'cat cow':'catcow', 'knuckle planks':'knuckleplank', 'fist plank':'knuckleplank',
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
  {id:'p-armor', emoji:'🦴', name:'Iron body', blurb:'Strength plus the armor work a fighter needs: neck, shins, knuckles and grip. Conditioning starts light and builds over months, never through pain.', days:[
    {id:'ib1', name:'Strength + neck', items:[it('trapdl', 3, 5), it('landmine', 3, 8), it('csrow', 3, 10), it('neckcurl', 2, 15), it('neckext', 2, 15), it('tibraise', 2, 20)]},
    {id:'ib2', name:'Strikes + shins', items:[cm('rope', 5), cm('kicks', 8), it('sledge', 3, 15), tm('horse', 3, 45), tm('shinroll', 2, 60), tm('knuckleplank', 3, 30)]},
    {id:'ib3', name:'Strength + grip', items:[it('squat', 3, 5), it('bench', 3, 5), it('pullup', 3, 6), tm('farmer', 3, 40), tm('ricebucket', 2, 60), tm('copenhagen', 2, 20)]}]},
  {id:'p-tall', emoji:'📏', name:'Long-limb mobility', blurb:'Ten to fifteen minutes before you lift. Built for tall, long-legged lifters who fight their hips and ankles in the squat.', days:[
    {id:'m1', name:'Before lifting', items:[it('anklerock', 2, 10), tm('couch', 2, 45), it('hipair', 2, 6), it('thoracic', 2, 10), it('dislocates', 2, 12), tm('deepsquat', 2, 45)]}]},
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
    settings:{sound:true, motion:'full', theme:'ember', mode:'auto', simple:false, rest:90, lock:null, voice:'drill', labs:true},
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
  S2.profile.height = +S2.profile.height > 0 ? +S2.profile.height : null;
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
  const wk = credits(null, weekOf(today())); if (STATS.filter(s => s[0] !== 'armor').every(s => wk[s[0]] > 0)) award('balanced');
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
/* three ways to be talked to. Drill is the default: blunt, no excuses. Raw swears. */
const VOICES = [['warm', 'Warm', 'Kind and encouraging.'], ['drill', 'Drill', 'Blunt. No excuses, no fluff.'], ['raw', 'Raw', 'Blunt with swearing. No filter at all.']];
const voice = () => VOICES.some(v => v[0] === S.settings.voice) ? S.settings.voice : 'drill';
const say = o => { const p = o[voice()] || o.drill; return Array.isArray(p) ? pick(p) : p; };
function coachLines() {
  const out = [], ds = daysSince(), t = today(), wk = weekOf(t), cnt = weekCount(wk), tgt = S.profile.target, st = weekStreak(), nd = nextDay();
  const name = S.profile.name ? `, ${S.profile.name}` : '', nx = nd ? nd.name : 'the next one';
  if (ds === null) out.push(say({warm:[`The first one is the hardest${name}. Keep it short today and just show up.`, `Day one${name}. Go light, learn the moves, and leave a little in the tank.`],
    drill:[`Day one${name}. Stop planning and start lifting.`, `Nobody gets strong reading an app. Pick up the bar.`],
    raw:[`Day one${name}. Shut up and lift.`, `Stop overthinking it. Go get the first one over with.`]}));
  else if (ds === 0) out.push(say({warm:[`Done for today. Eat well and sleep: that's when the muscle gets built.`, `That's a day in the bank. Rest up, you earned it.`],
    drill:[`Done. Now eat protein and sleep. Growth happens in recovery.`, `One more in the bank. Don't undo it with junk and no sleep.`],
    raw:[`Done. Hell yes. Eat, sleep, repeat.`, `That's how it's done. Go eat like you mean it.`]}));
  else if (ds <= 2) out.push(say({warm:[`You're rested and ready. ${nd ? nx + ' is up next.' : ''}`, `Good timing for the next one${name}. Keep the rhythm going.`],
    drill:[`${nx} is waiting. Get it done.`, `You're rested. No more excuses. ${nx} today.`, `You know you want this. Go.`],
    raw:[`${nx}. Shut the fuck up and get it done.`, `You know you want this. Just get it over with.`, `Stop faking. Go lift.`]}));
  else if (ds <= 6) out.push(say({warm:`It's been ${ds} days. Even 20 minutes keeps the fire lit.`,
    drill:[`${ds} days off. That's long enough. Twenty minutes, today.`, `${ds} days. Excuses don't build muscle. Go.`],
    raw:[`${ds} days? Stop faking. Get your ass in there.`, `${ds} days off. Quit the bullshit and do twenty minutes.`]}));
  else out.push(say({warm:`Welcome back${name}. No guilt, just start a bit lighter than last time and build from there.`,
    drill:[`Back${name}. Start lighter than you want and earn the rest.`, `You fell off. Everyone does. Winners get back on. Today.`],
    raw:[`You fell off. So what. Get back on the damn bar.`, `Long break. Start light, but start today. No more talking.`]}));
  const left = tgt - cnt, dleft = 6 - daysBetween(wk, t);
  if (ds !== 0 && left > 0 && left <= dleft + 1 && st > 0) out.push(say({warm:`${plural(left, 'more workout')} this week keeps your ${plural(st, 'week')} streak alive.`,
    drill:`${plural(left, 'more workout')} this week or your ${plural(st, 'week')} streak dies. Your call.`, raw:`${plural(left, 'more workout')} or the ${plural(st, 'week')} streak is dead. Don't let it die.`}));
  else if (cnt >= tgt && ds !== 0) out.push(say({warm:`Weekly goal already hit. Anything more is a bonus.`, drill:`Weekly goal hit. Extra work is a bonus, not an excuse to skip next week.`, raw:`Weekly goal crushed. Anything else is gravy.`}));
  const c = credits(null, addDays(t, -13)), f = S.profile.focus || [];
  if (S.workouts.length >= 3) {
    const lows = STATS.map(s => s[0]).filter(k => f.includes(k)).sort((a, b) => c[a] - c[b]);
    const top = STATS.map(s => s[0]).sort((a, b) => c[b] - c[a])[0];
    if (lows.length && c[top] >= 6 && c[lows[0]] < c[top] / 2) {
      const lo = statName(lows[0]);
      out.push(say({warm:`${lo} could use some love: ${nice(c[lows[0]])} sets in two weeks, next to ${nice(c[top])} for ${statName(top).toLowerCase()}.`,
        drill:`${lo}: ${nice(c[lows[0]])} sets in two weeks. ${statName(top)}: ${nice(c[top])}. Stop skipping what you hate.`,
        raw:`${lo}: ${nice(c[lows[0]])} sets in two weeks. Stop dodging it. ${lows[0] === 'legs' ? "Leg day is not optional." : 'Fix it.'}`}));
    }
  }
  return out;
}
const DONE_POOL = {warm:['That counts. Every single one counts.', 'Showed up and put in the work. That is the whole secret.', "Stronger than the you who didn't go today.", 'Nice work. Go eat something good.'],
  drill:['Done. That is how it gets built.', 'Another brick. Keep stacking.', 'No excuses today. Good.', 'You did the work. Now recover like you mean it.', 'The comeback is written one session at a time.'],
  raw:['Hell yes. That was the job.', 'Done. Nobody can take that one back.', 'You stopped faking and did it. Respect.', 'Badass. Now go eat.', 'That is how you fucking do it.']};
const doneLine = () => say(DONE_POOL);
const restLine = () => say({warm:'Rest is up. Next set 💪', drill:['Rest is over. Up.', 'Time. Next set.'], raw:['Rest is over. Get up.', 'Quit resting. Next set.']});
const oldLine = n => say({warm:`You matched your old best on ${n}. You're back 🦁`, drill:`Old best on ${n}: matched. You're back 🦁`, raw:`Old best on ${n}: smashed. Hell yes, you're back 🦁`});

/* a short science note a day, for the anatomy nerd */
const LAB_NOTES = [
  ["Wolff's law", 'Bone remodels to handle the loads you put on it. Steady, gradual loading thickens bone. Sudden pounding cracks it.'],
  ['Muscle protein synthesis', 'A hard session raises muscle building for about 24 to 48 hours. Spread protein over 3 or 4 meals to use that window.'],
  ['Progressive overload', 'Muscles adapt to what they already do. Add a rep, a set or a little weight over time, or nothing changes.'],
  ['Muscle memory', 'Muscle fibers keep extra nuclei after you stop training. That is why coming back is faster than starting.'],
  ['Sleep', 'Most growth hormone is released in deep sleep. Short nights mean slower recovery and weaker lifts.'],
  ['Tendons', 'Tendons adapt slower than muscle, over months. That is why your strength can outrun your elbows when you come back.'],
  ['Davis\'s law', 'Soft tissue remodels along the lines of stress. Shins, knuckles and neck toughen with patient, repeated, light work.'],
  ['The stretch reflex', 'A muscle stretched fast contracts harder. That is the bounce out of a squat. Control it, do not crash into it.'],
  ['Bracing', 'A big breath held against tight abs raises pressure inside the trunk and stiffens the spine like a full can.'],
  ['Femur length', 'Long thighs move the hips back in a squat to keep balance over the foot. More forward lean is mechanics, not a flaw.'],
  ['Type II fibers', 'Fast-twitch fibers make power and grow the most. Heavy lifting and sprints recruit them. Long easy cardio mostly does not.'],
  ['The rotator cuff', 'Four small muscles keep the ball of the shoulder in its socket. Face pulls and rear delt work keep them strong.'],
  ['Hydration', 'Losing 2 percent of body weight in water can drop strength and focus. Drink before you are thirsty.'],
  ['The neck', 'A stronger neck slows how fast the head can whip after a hit. Fighters train it for a reason.'],
  ['Creatine', 'Your muscles store creatine phosphate for the first seconds of all-out effort. It is one of the most studied supplements there is.'],
  ['Mind-muscle connection', 'Thinking about the muscle you work can raise how hard it fires on light sets. Feel it, do not just move it.'],
  ['DOMS', 'Soreness a day or two after a new lift is normal and fades as you adapt. It is not a sign the workout was good or bad.'],
  ['Collagen', 'Ligaments and tendons are mostly collagen. Vitamin C and steady loading help them repair.'],
  ['Heart', 'Regular cardio grows the heart\'s left ventricle so each beat moves more blood. Your resting pulse drops.'],
  ['Grip', 'Grip strength is linked to overall health in big studies. Hangs, carries and rice buckets all count.'],
];
const labNote = () => LAB_NOTES[Math.floor(Date.parse(today() + 'T12:00:00') / 864e5) % LAB_NOTES.length];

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
  const R = [[/neck/, 'neck'], [/tib|shin/, 'tibs'], [/stretch|mobility|yoga|pigeon|splits/, 'mob'], [/leg curl|hamstring|glute|hip|deadlift|good morning|bridge/, 'hams'], [/calf|calves/, 'calves'], [/squat|lunge|leg|quad|step/, 'quads'], [/curl|tricep|bicep|arm/, 'arms'],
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
    + `<div class="coach v-${voice()}"><span class="co-av">${themeAv()}</span><div class="co-b">${lines.map(l => `<p>${esc(l)}</p>`).join('')}</div></div>`
    + (S.settings.labs ? (() => { const n = labNote(); return `<div class="card lab"><span class="lab-k">🔬 Lab notes</span><b>${esc(n[0])}</b><p>${esc(n[1])}</p></div>`; })() : '')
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
  S.active.items.push({ex:id, sets:makeSets(id, null).map(s => Object.assign(s, {x:1}))}); save(); renderLive();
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
    <div class="exc-h"><button type="button" class="exc-n" data-a="hist">${esc(e.name)}</button><span class="gchip">${statEmoji(statOf(e.g))} ${esc(GROUPS[e.g][0])}</span><button type="button" class="exc-f" data-a="form" aria-label="Form guide">🎯</button><button type="button" class="exc-m" data-a="menu" aria-label="More">⋯</button></div>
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
    if (left <= 0) { a.rest = null; save(); r.classList.remove('on'); sfx('bell'); buzz([200, 100, 200]); toast(restLine(), 2200); return; }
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
  else { const r = setXP(e, s, liveCtx(a, x)); sfx('clank'); buzz(15); popText(pt, `+${r.xp} XP · ${r.tag}`); }
  const old = S.old[x.ex];
  if (old && !S.oldHit[x.ex] && sc >= score(e, old) - 1e-6) {
    S.oldHit[x.ex] = Date.now(); save(); award('oldself');
    setTimeout(() => { confetti(160); sfx('level'); toast(oldLine(e.name), 5000); }, 500);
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
  else if (a === 'addset') { const x = A.items[i], last = x.sets[x.sets.length - 1] || {}; x.sets.push({x:1, w:null, r:null, s:null, dist:null, done:false, pr:false, tw:last.w ?? last.tw ?? null, tr:last.r ?? last.tr ?? null, ts:last.s ?? last.ts ?? null}); save(); sfx('tap'); renderLive(); }
  else if (a === 'setmenu') setMenu(i, +b.closest('.setrow').dataset.s);
  else if (a === 'menu') exMenu(i);
  else if (a === 'hist') exHistory(A.items[i].ex);
  else if (a === 'form') formSheet(A.items[i].ex);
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
    if (b.dataset.a === 'dup') { const s = x.sets[j]; x.sets.splice(j + 1, 0, Object.assign({}, s, {x:1, done:false, pr:false, tw:s.w ?? s.tw, tr:s.r ?? s.tr, ts:s.s ?? s.ts, w:null, r:null, s:null})); }
    else x.sets.splice(j, 1);
    save(); closeSheet(); renderLive();
  };
}
function exMenu(i) {
  const A = S.active, x = A.items[i], e = exById(x.ex);
  const sh = openSheet(`<h2>${esc(e.name)}</h2><div class="rows">
    <button type="button" class="row" data-a="form"><span>🎯 Form guide</span></button>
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
    if (k === 'form') { formSheet(x.ex); return; }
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
    items:A.items.map(x => ({ex:x.ex, sets:x.sets.filter(s => s.done).map(s => ({w:s.w, r:s.r, s:s.s, dist:s.dist, done:true, pr:s.pr, tr:s.tr, x:s.x}))})).filter(x => x.sets.length)};
  w.prs = w.items.filter(x => x.sets.some(s => s.pr)).map(x => ({ex:x.ex, set:x.sets.reduce((b, s) => score(x.ex, s) > score(x.ex, b) ? s : b, x.sets[0])}));
  const parts = workoutXP(w, A);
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
function summarySheet(w, parts, lv) {
  const L = levelOf(S.xp), a = xpFor(L), b = xpFor(L + 1), up = lv.after > lv.before;
  const vol = volume(w);
  const sh = openSheet(`<div class="sum-top"><div class="sum-art">${up ? '🏆' : w.prs.length ? '⚡' : '💪'}</div>
      <h2>${up ? `Level up! You're level ${L}` : 'Workout done'}</h2><p class="muted">${esc(up ? titleOf(L) + '. ' + doneLine() : doneLine())}</p></div>
    <div class="stats"><div class="stat"><b>${hm(w.end - w.start)}</b><small>time</small></div><div class="stat"><b>${doneSets(w)}</b><small>sets</small></div>
      <div class="stat"><b>${vol ? int(vol) : w.items.length}</b><small>${vol ? U() + ' moved' : 'exercises'}</small></div></div>
    ${w.prs.length ? `<div class="card pad prs"><h3>⚡ New records</h3>${w.prs.map(p => `<div class="pr-row"><b>${esc(exById(p.ex).name)}</b><span>${esc(setText(p.ex, p.set))}</span></div>`).join('')}</div>` : ''}
    <div class="card pad"><h3>XP earned <small>+${w.xp}</small></h3>${parts.map(p => `<div class="xp-row"><span>${esc(p[0])}</span><b>+${p[1]}</b></div>`).join('')}
      <div class="xpbig"><span class="lv-badge sm"><small>LV</small><b>${L}</b></span>${bar((S.xp - a) / (b - a), 'xp')}</div><button type="button" class="link" data-a="xphelp">How XP works</button></div>
    <h3>How did it feel?</h3><div class="feels">${FEELS.map(f => `<button type="button" data-feel="${f[0]}"><span>${f[1]}</span><b>${f[2]}</b></button>`).join('')}</div>
    <label class="field"><span>Notes for next time</span><input id="wnote" maxlength="200" placeholder="Felt strong on squats, go heavier"></label>
    <button type="button" class="btn big" data-a="ok">Done</button>`, {cls:'summary', onClose:() => { const n = $('#wnote'); if (n && n.value.trim()) { w.note = n.value.trim(); save(); } }});
  setTimeout(() => { if (up) { sfx('level'); confetti(170); } else { sfx('done'); confetti(w.prs.length ? 130 : 80); } }, 250);
  sh.onclick = e => {
    const f = e.target.closest('[data-feel]');
    if (f) { w.feel = f.dataset.feel; save(); $$('[data-feel]', sh).forEach(x => x.classList.toggle('on', x === f)); sfx('tap'); return; }
    if (e.target.closest('[data-a="xphelp"]')) { xpGuide(); return; }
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
    <button type="button" class="btn" data-a="form">🎯 Form guide</button>
    <button type="button" class="btn ghost" data-a="old">${old ? 'Change your old best' : 'Add an old best to chase'}</button>
    ${isMine ? '<button type="button" class="btn ghost" data-a="edit">Edit this exercise</button>' : ''}`);
  sh.onclick = async ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'form') { formSheet(id); return; }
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
const MEAS = [['weight', '⚖️', 'Weight'], ['waist', '📏', 'Waist'], ['neck', '🦒', 'Neck'], ['chest', '🛡️', 'Chest'], ['shoulders', '🏔️', 'Shoulders'], ['arms', '💪', 'Arms'], ['thighs', '🦵', 'Thighs'], ['calves', '🦶', 'Calves']];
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
    ${bodyK === 'weight' || bodyK === 'waist' || bodyK === 'neck' ? bodyCard() : ''}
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
  if (a === 'height') heightSheet();
  if (a === 'mguide') measGuide();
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
  const sh = openSheet(`<h2>${m[1]} ${esc(m[2])}</h2><p class="muted">${esc(MEAS_HOW[k] || 'Measure in the same spot each time.')} Tape snug on the skin, not pressing in.</p>
    ${stepper('mv', last ? last.v : ({waist:34, neck:16, chest:40, shoulders:48, arms:14, thighs:22, calves:15}[k] || 20) * (U() === 'kg' ? 2.5 : 1), {min:1, max:300, step:.25, show:v => `${nice(v)} ${measUnit()}`})}
    <button type="button" class="btn big" data-a="ok">Save</button>`);
  bindSteppers(sh, {mv:v => `${nice(v)} ${measUnit()}`});
  sh.onclick = e => { if (!e.target.closest('[data-a="ok"]')) return; const d = today(); S.meas = S.meas.filter(x => !(x.k === k && x.d === d)); S.meas.push({d, k, v:stVal(sh, 'mv')}); if (!S.daily[d]) S.daily[d] = {}; if (!S.daily[d].m) { S.daily[d].m = 1; addXP(5, 'Measurements'); } save(); closeSheet(); renderAll(); sfx('chime'); const bf = (k === 'waist' || k === 'neck') && navyBF(); toast(bf ? `Saved. Body fat estimate: ${nice(bf)}%` : 'Saved'); };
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

/* ---------------- smart XP (1.3) ----------------
   Every set is worth XP by how hard it was for YOU right now, not a flat 5.
   "Right now" = your best effort on that exercise in the last 8 weeks, at your current body weight.
   An empty-bar warm-up stays about 5. A set at your current best is about 17. Beating it pays more,
   and records, old-self bests, extra sets, extra reps and longer sessions all add on top. */
const XP_RECENT = 56;
/* body weight on a given day (the weigh-in on or before it) */
function bwAt(d) {
  let w = null; for (const x of S.weights) { if (x.d <= d) w = x.w; else break; }
  return w ?? (S.weights[0] ? S.weights[0].w : curBW());
}
/* one effort number per set, comparable across days: estimated max for lifts, body plus load for body-weight moves */
function effortOf(e, s, d) {
  const w = +s.w || 0, r = +s.r || 0, sec = +s.s || 0, bw = bwAt(d || today());
  if (e.type === 'w') return e1rm(s);
  if (e.type === 'b') return r > 0 ? (bw + w) * (1 + Math.min(r, 30) / 30) : 0;
  if (e.type === 't') return sec * (bw + w) / bw;
  return sec;
}
/* what your body is used to on this exercise: best effort in the last 8 weeks, or a bit under your older best */
function refEffort(id, skip) {
  const e = exById(id), h = histFor(id, skip), cut = addDays(today(), -XP_RECENT);
  let recent = 0, older = 0;
  h.forEach(x => x.sets.forEach(s => { const v = effortOf(e, s, x.d); if (x.d >= cut) recent = Math.max(recent, v); else older = Math.max(older, v); }));
  return recent || older * .9 || 0;
}
/* strong-for-your-size marks (estimated max ÷ body weight) for the big barbell lifts */
const STRONG = {squat:1.25, fsquat:1, deadlift:1.5, rdl:1, hipthrust:1.5, bench:1, incline:.85, ohp:.6, row:.9};
const effortTag = rel => rel >= 1.005 ? 'Past your best' : rel >= .95 ? 'All out' : rel >= .8 ? 'Heavy' : rel >= .6 ? 'Working' : 'Light';
/* XP for one finished set. ctx: {ref, top, d, plan} */
function setXP(e, s, ctx = {}) {
  const extra = [];
  if (e.type === 'c') {
    const min = (+s.s || 0) / 60, used = ctx.ref || 0;
    let xp = Math.min(40, Math.round(min));
    if (used && min >= used * 1.2 && min >= 10) { xp += 10; extra.push('Longer than usual'); }
    return {xp, tag:min >= 20 ? 'Long one' : 'Cardio', rel:used ? min / used : 1, extra};
  }
  const eff = effortOf(e, s, ctx.d), ref = ctx.ref || ctx.top || eff, rel = ref > 0 ? eff / ref : 1;
  let xp = 5 + Math.round(12 * Math.pow(clamp((rel - .5) / .5, 0, 1.25), 1.4));
  const tr = +s.tr || 0, r = +s.r || 0;
  if (e.type !== 't' && tr && r > tr && rel >= .6) { const n = Math.min(5, r - tr); xp += n; extra.push(`+${n} reps past the target`); }
  if (s.x && ctx.plan) { xp += 3; extra.push('Extra set'); }
  const k = STRONG[e.id]; if (k && e.type === 'w' && rel >= .8 && e1rm(s) >= k * bwAt(ctx.d || today())) { xp += 3; extra.push('Strong for your size'); }
  return {xp, tag:effortTag(rel), rel, extra};
}
/* the context a set is judged in during a live workout */
function liveCtx(A, x) {
  const e = exById(x.ex), top = Math.max(0, ...x.sets.filter(o => o.done).map(o => effortOf(e, o, A.d)));
  const ref = e.type === 'c' ? usualMinutes(x.ex, A.id) : refEffort(x.ex, A.id);
  return {ref, top, d:A.d, plan:!!A.planId};
}
function usualMinutes(id, skip) {
  const h = histFor(id, skip).slice(0, 6); if (!h.length) return 0;
  return h.reduce((m, x) => m + x.sets.reduce((k, s) => k + (+s.s || 0), 0) / 60, 0) / h.length;
}
const median = a => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
/* the whole workout: returns the parts shown on the summary, each with its XP */
function workoutXP(w, A) {
  const parts = [['Finished a workout', 40]], tally = {}, prev = S.workouts.filter(o => o.id !== w.id && doneSets(o)).slice(-6);
  let sets = 0, reps = 0, extraSets = 0, strong = 0, longer = 0;
  w.items.forEach(x => {
    const e = exById(x.ex), ctx = {ref:e.type === 'c' ? usualMinutes(x.ex, w.id) : refEffort(x.ex, w.id), d:w.d, plan:!!A.planId};
    ctx.top = Math.max(0, ...x.sets.map(s => effortOf(e, s, w.d)));
    x.sets.forEach(s => {
      const r = setXP(e, s, ctx); let base = r.xp;
      r.extra.forEach(t => { if (t === 'Extra set') { extraSets += 3; base -= 3; } else if (t === 'Strong for your size') { strong += 3; base -= 3; } else if (t === 'Longer than usual') { longer += 10; base -= 10; } else { const n = +t.match(/\d+/)[0]; reps += n; base -= n; } });
      sets += base; tally[r.tag] = (tally[r.tag] || 0) + 1; s.xp = r.xp;
    });
  });
  const order = ['Past your best', 'All out', 'Heavy', 'Working', 'Light', 'Long one', 'Cardio'];
  parts.push([`${plural(doneSets(w), 'set')} by effort: ${order.filter(k => tally[k]).map(k => `${tally[k]} ${k.toLowerCase()}`).join(', ')}`, sets]);
  if (reps) parts.push(['Reps past your targets', reps]);
  if (extraSets) parts.push(['Extra sets beyond the plan', extraSets]);
  if (strong) parts.push(['Heavy for your body weight', strong]);
  if (longer) parts.push(['Cardio longer than usual', longer]);
  if (w.prs.length) parts.push([plural(w.prs.length, 'new record'), w.prs.length * 25]);
  const old = w.items.filter(x => S.oldHit[x.ex] && S.oldHit[x.ex] >= A.start).length;
  if (old) parts.push([old > 1 ? `Back to ${old} of your old bests` : 'Back to one of your old bests', old * 40]);
  const mins = (w.end - w.start) / 6e4, usual = median(prev.map(o => (o.end - o.start) / 6e4).filter(m => m > 5));
  if (prev.length >= 3 && mins >= 20 && mins >= usual * 1.2) parts.push(['Trained longer than your usual', 15]);
  const vol = volume(w), uv = median(prev.map(volume).filter(v => v > 0));
  if (prev.length >= 3 && uv && vol >= uv * 1.15) parts.push(['Moved more weight than usual', 20]);
  return parts.filter(p => p[1] > 0);
}

/* ---------------- body measurements (1.3) ---------------- */
const inch = v => U() === 'kg' ? v / 2.54 : v;
const lastMeas = k => { const a = S.meas.filter(m => m.k === k).sort((x, y) => x.d < y.d ? -1 : 1); return a.length ? a[a.length - 1] : null; };
/* US Navy tape estimate (men): needs height, neck and waist at the belly button. Typically within 3 to 4 points of a DEXA scan */
function navyBF(h = S.profile.height, neck = (lastMeas('neck') || {}).v, waist = (lastMeas('waist') || {}).v) {
  if (!h || !neck || !waist) return null;
  const d = inch(waist) - inch(neck); if (d <= 0) return null;
  const bf = 86.01 * Math.log10(d) - 70.041 * Math.log10(inch(h)) + 36.76;
  return bf > 2 && bf < 60 ? Math.round(bf * 10) / 10 : null;
}
const weekAvgW = (end = today()) => { const a = S.weights.filter(x => x.d > addDays(end, -7) && x.d <= end).map(x => x.w); return a.length ? a.reduce((m, v) => m + v, 0) / a.length : null; };
function bodyCard() {
  const bf = navyBF(), bw = weekAvgW() || (S.weights.length ? S.weights[S.weights.length - 1].w : null), lean = bf != null && bw ? bw * (1 - bf / 100) : null;
  const prev = weekAvgW(addDays(today(), -7)), wk = bw && prev ? bw - prev : null;
  const need = [!S.profile.height && 'height', !lastMeas('neck') && 'neck', !lastMeas('waist') && 'waist'].filter(Boolean);
  return `<div class="card pad bodycomp"><h3>🧬 Body composition <small>tape and scale</small></h3>
    <div class="stats"><div class="stat"><b>${bw ? nice(Math.round(bw * 10) / 10) : '–'}</b><small>7-day avg (${U()})</small></div>
      <div class="stat"><b>${bf != null ? nice(bf) + '%' : '–'}</b><small>body fat est.</small></div>
      <div class="stat"><b>${lean ? nice(Math.round(lean)) : '–'}</b><small>lean mass (${U()})</small></div></div>
    ${wk != null ? `<p class="mini">${Math.abs(wk) < .3 ? 'Holding steady this week.' : `${wk > 0 ? 'Up' : 'Down'} ${nice(Math.abs(Math.round(wk * 10) / 10))} ${U()} on last week's average.`}</p>` : ''}
    ${need.length ? `<p class="mini">Add your ${need.join(', ').replace(/, ([^,]*)$/, ' and $1')} to see body fat and lean mass.</p>` : `<p class="mini">Navy tape method. It moves slower than the scale and is best read as a trend.</p>`}
    <div class="row2">${!S.profile.height ? `<button type="button" class="btn ghost small" data-a="height">📐 Set height</button>` : ''}<button type="button" class="btn ghost small" data-a="mguide">📏 How to measure</button></div></div>`;
}
function heightSheet() {
  const cm = U() === 'kg', start = S.profile.height || (cm ? 180 : 71);
  const show = v => cm ? `${nice(v)} cm` : `${Math.floor(v / 12)}′ ${nice(Math.round((v % 12) * 2) / 2)}″`;
  const sh = openSheet(`<h2>📐 Your height</h2><p class="muted">Used for the body fat estimate. Stays on this phone.</p>${stepper('ht', start, {min:cm ? 120 : 48, max:cm ? 230 : 90, step:cm ? .5 : .5, show})}<button type="button" class="btn big" data-a="ok">Save</button>`);
  bindSteppers(sh, {ht:show});
  sh.onclick = e => { if (!e.target.closest('[data-a="ok"]')) return; S.profile.height = stVal(sh, 'ht'); save(); closeSheet(); renderAll(); sfx('chime'); toast('Height saved'); };
}
const MEAS_HOW = {
  waist:'Standing relaxed, tape level around your belly button. Breathe out normally and measure before you breathe in.',
  neck:'Just below the Adam\'s apple, tape angled slightly down toward the front. Look straight ahead, shoulders down.',
  chest:'Under the armpits across the nipples, arms down, after a normal breath out.',
  shoulders:'Around the widest point of your shoulders and upper arms, arms relaxed at your sides.',
  arms:'Biceps flexed, around the peak, same arm every time.',
  thighs:'Halfway between the hip crease and the top of the kneecap, standing with weight even.',
  calves:'Around the widest part, standing with weight even.'
};
function measGuide() {
  openSheet(`<h2>📏 Measuring that you can trust</h2>
    <p class="muted">Scanners at gyms (the stand-on, hold-the-handles kind) read the water in your body. One glass of water or a workout can move them several points, so they're poor for tracking. These do better:</p>
    <div class="tip"><b>⚖️ Scale, done right</b><p>Weigh every morning after the bathroom, before food or water, same scale on a hard floor. Go by the 7-day average, not one day. Daily swings of 2 to 4 ${U()} are just water and food.</p></div>
    <div class="tip"><b>📏 Tape, weekly</b><p>Same day each week, morning, before training. Take each spot twice and use the average. A cheap body tape with a lock (like a Myotape) makes it repeatable on your own.</p></div>
    <ul class="cues more">${Object.entries(MEAS_HOW).map(([k, t]) => `<li><b>${esc((MEAS.find(m => m[0] === k) || [k, '', k])[2])}:</b> ${esc(t)}</li>`).join('')}</ul>
    <div class="tip"><b>🧬 Body fat from the tape</b><p>Height, neck and waist give the US Navy estimate. It's usually within 3 to 4 points of a lab scan and, more important, it moves the right way when you lose fat. Your waist going down while your weight holds is the best sign of all: less fat, more muscle.</p></div>
    <div class="tip"><b>📸 Photos</b><p>Front, side and back, same spot, same light, every 2 to 4 weeks. They catch changes the numbers miss.</p></div>
    <div class="tip"><b>🏥 If you want a lab number</b><p>A DEXA scan is the most trusted test outside a research lab. Many cities have clinics that do them for roughly $40 to $150. One every 3 to 6 months is plenty. Calipers from a skilled trainer are a cheaper middle ground.</p></div>
    <p class="mini">Your XP uses your body weight on the day you trained, so push-ups and pull-ups count for more as you get heavier, and big lifts earn a bonus once they're heavy for your size.</p>
    <button type="button" class="btn" data-a="close">Got it</button>`);
}
function xpGuide() {
  openSheet(`<h2>⭐ How XP works</h2>
    <p class="muted">Every set is judged against what your body can do right now: your best on that exercise in the last 8 weeks, at today's body weight.</p>
    <div class="rows">${[['Light (warm-ups, the empty bar)', '5'], ['Working (60 to 80% of your best)', '6 to 11'], ['Heavy (80 to 95%)', '11 to 15'], ['All out (at your best)', '15 to 17'], ['Past your best', '17 to 20+']].map(r => `<div class="row"><span>${esc(r[0])}</span><small>${r[1]} XP</small></div>`).join('')}</div>
    <div class="lbl">On top of that</div>
    <div class="rows">${[['Each rep past the target', '+1 (up to 5 a set)'], ['Each set you add beyond the plan', '+3'], ['Heavy for your body weight on a big lift', '+3'], ['New record on an exercise', '+25'], ['Back to one of your old bests', '+40'], ['Trained longer than your usual', '+15'], ['Moved more weight than usual', '+20'], ['Finished the workout', '+40'], ['Back after a week away', '+50'], ['Hit your weekly goal', '+100']].map(r => `<div class="row"><span>${esc(r[0])}</span><small>${r[1]}</small></div>`).join('')}</div>
    <p class="mini">The first time you log an exercise, your top set that day becomes the mark. Cardio earns a point a minute (up to 40), plus 10 when you go longer than usual.</p>
    <button type="button" class="btn" data-a="close">Got it</button>`);
}

/* ---------------- wins ---------------- */
function renderWins() {
  const el = $('#winsBody'); if (!el) return;
  const L = levelOf(S.xp), a = xpFor(L), b = xpFor(L + 1), all = credits(null, ''), st = weekStreak(), best = Math.max(st, bestWeekStreak());
  const t = today(), start = addDays(weekOf(t), -7 * 11), days = {};
  S.workouts.forEach(w => { if (w.d >= start && doneSets(w)) days[w.d] = (days[w.d] || 0) + 1; });
  const got = BADGES.filter(x => S.wins[x[0]]).length;
  el.innerHTML = `<div class="card hero"><div class="hero-top"><span class="lv-badge big"><small>LEVEL</small><b>${L}</b></span><span><b class="ht">${esc(titleOf(L))}</b><small>${int(S.xp)} XP total</small>${bar((S.xp - a) / (b - a), 'xp')}<small>${int(b - S.xp)} XP to level ${L + 1}${(TITLES.find(x => x[0] > L) || [])[1] ? ` · ${esc(TITLES.find(x => x[0] > L)[1])} at level ${TITLES.find(x => x[0] > L)[0]}` : ''}</small></span></div>
      <div class="statgrid">${STATS.map(([k, em, nm]) => `<div class="sg" style="--c:var(--g-${k})"><span>${em}</span><b>${esc(nm)}</b><em>Lv ${statLevel(all[k])}</em><div class="sg-b"><i style="width:${Math.round(statProg(all[k]) * 100)}%"></i></div></div>`).join('')}</div><button type="button" class="link" data-a="xphelp">How XP works</button></div>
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
  if (e.target.closest('[data-a="xphelp"]')) xpGuide();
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
      <button type="button" class="set" data-a="voice"><span>📣</span><b>Coach voice</b><i>${esc((VOICES.find(v => v[0] === voice()) || VOICES[1])[1])}</i></button>
      <button type="button" class="set" data-a="looks"><span>🎨</span><b>Look</b><i>${esc(themeName())}</i></button>
      <button type="button" class="set" data-a="labs"><span>🔬</span><b>Lab notes on Today</b><i>${S.settings.labs ? 'On' : 'Off'}</i></button>
      <button type="button" class="set" data-a="old"><span>🦁</span><b>Old bests to chase</b><i>${Object.keys(S.old).length}</i></button>
      <button type="button" class="set" data-a="mine"><span>⭐</span><b>Your exercises</b><i>${S.custom.length}</i></button></div>
    <div class="setlist">
      <button type="button" class="set" data-a="backup"><span>💾</span><b>Back up</b><i>Save a file</i></button>
      <label class="set"><span>📂</span><b>Restore a backup</b><i>Pick a file</i><input type="file" id="restoreIn" accept="application/json,.json" hidden></label>
      <button type="button" class="set" data-a="lock"><span>🔒</span><b>Passcode</b><i>${S.settings.lock ? 'On' : 'Off'}</i></button>
      <button type="button" class="set" data-a="motion"><span>🌀</span><b>Motion</b><i>${S.settings.motion === 'calm' ? 'Calm' : 'Full'}</i></button>
      <button type="button" class="set" data-a="update"><span>✨</span><b>Check for updates</b><i>${VERSION}</i></button>
      <button type="button" class="set danger" data-a="erase"><span>🧹</span><b>Erase everything</b></button></div>
    <div class="setlist">
      <button type="button" class="set" data-a="core"><span>🧭</span><b>Summary for Flapjack Core</b><i>Plan and week only</i></button></div>
    <p class="mini center">Forge ${VERSION}. No account, no tracking. Your workouts, weight and photos never leave this phone.</p>`;
}
$('#moreBody').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'profile') profileSheet();
  else if (a === 'target') targetSheet();
  else if (a === 'focus') focusSheet();
  else if (a === 'unit') unitSheet();
  else if (a === 'rest') restSheet();
  else if (a === 'voice') voiceSheet();
  else if (a === 'looks') themeSheet();
  else if (a === 'labs') { S.settings.labs = !S.settings.labs; save(); renderMore(); renderToday(); sfx('tap'); }
  else if (a === 'old') oldListSheet();
  else if (a === 'mine') mineSheet();
  else if (a === 'backup') backupSheet();
  else if (a === 'lock') lockSheet();
  else if (a === 'motion') { S.settings.motion = S.settings.motion === 'calm' ? 'full' : 'calm'; save(); applyLook(); renderMore(); sfx('tap'); }
  else if (a === 'update') checkUpdate();
  else if (a === 'erase') eraseSheet();
  else if (a === 'core') coreSheet();
});
$('#moreBody').addEventListener('change', e => { if (e.target.id === 'restoreIn' && e.target.files[0]) readBackup(e.target.files[0]); });
/* ---------------- summary for Flapjack Core (1.4.0-core.1) ----------------
   A small, read-only summary that Morning Prep's Companion can show: what's next in
   your plan, what you finished today, your last session and this week's count.
   No weights, reps, body weight, measurements, photos, notes or exercise history.
   Building it changes nothing. */
const CORE_KIND = 'flapjack-health-summary';
const coreMins = w => w.end && w.end > w.start ? Math.min(600, Math.round((w.end - w.start) / 6e4)) : null;
const coreSession = w => w ? {date:w.d, name:String(w.name || 'Workout').slice(0, 60), sets:Math.min(500, doneSets(w)), minutes:coreMins(w)} : null;
function coreSummary() {
  const t = today(), p = curPlan(), nd = nextDay(p), wk = weekOf(t);
  const done = S.workouts.filter(w => w.d === t && doneSets(w));
  const before = [...S.workouts].reverse().find(w => w.d < t && doneSets(w)) || null;
  return {kind:CORE_KIND, v:1, app:'forge', appVersion:VERSION, exportedAt:new Date().toISOString(), day:t,
    plan:nd ? {name:String(p.name).slice(0, 60), next:String(nd.name).slice(0, 60), exercises:Math.min(60, nd.items.length), sets:Math.min(500, nd.items.reduce((n, x) => n + (x.sets || 0), 0))} : null,
    today:done.length ? coreSession(done[done.length - 1]) : null, doneToday:Math.min(20, done.length),
    active:!!(S.active && S.active.d === t),
    last:coreSession(before),
    week:{done:Math.min(7, weekCount(wk)), target:S.profile.target, streak:Math.min(520, weekStreak())}};
}
const coreText = () => JSON.stringify(coreSummary());
function coreSheet() {
  const x = coreSummary();
  const line = w => `${esc(w.name)} · ${plural(w.sets, 'set')}${w.minutes ? ' · ' + w.minutes + ' min' : ''}`;
  const sh = openSheet(`<h2>🧭 Summary for Flapjack Core</h2>
    <p class="muted">Morning Prep can show today's workout next to your plan. This copies a small summary you paste into Morning Prep (Companion, then Sources), or saves it as a file.</p>
    <div class="card pad core-prev">
      ${x.today ? `<b>Done today: ${line(x.today)}</b>` : x.plan ? `<b>Up next: ${esc(x.plan.next)} · ${plural(x.plan.exercises, 'exercise')}</b>` : '<b>No plan picked yet</b>'}
      <small>This week ${x.week.done} of ${x.week.target}${x.week.streak ? ' · ' + plural(x.week.streak, 'week') + ' in a row' : ''}</small>
      ${x.last ? `<small>Last time: ${monDay(x.last.date)} · ${line(x.last)}</small>` : ''}</div>
    <p class="mini">It includes the plan and day names, set counts, minutes and this week's count. No weights, reps, body weight, measurements or photos. Nothing is sent anywhere.</p>
    <button type="button" class="btn" data-a="ccopy">Copy summary</button>
    <button type="button" class="btn ghost" data-a="csave">Save as a file</button>`);
  sh.onclick = async e => {
    if (e.target.closest('[data-a="ccopy"]')) copyText(coreText(), 'Summary copied. Paste it in Morning Prep');
    else if (e.target.closest('[data-a="csave"]')) {
      const blob = new Blob([coreText()], {type:'application/json'});
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `forge-core-summary-${dayStr(Date.now())}.json`;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast('Summary file saved');
    }
  };
}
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
const THEMES = [['ember', 'Ember', '#e0703a', '#fbf1e6', '🔥', 'Warm and simple'], ['steel', 'Steel', '#4d7ea8', '#eaf0f6', '⚙️', 'Cool and clean'],
  ['jungle', 'Jungle', '#4f9a5a', '#edf5ea', '🌿', 'Green and calm'], ['dusk', 'Dusk', '#7a62b8', '#f2eefb', '🌙', 'Soft purple'],
  ['anatomy', 'Anatomy', '#a8322a', '#f6eedc', '🫀', 'Old anatomy plate, proportions and bone'], ['xray', 'X-ray', '#1b8fb0', '#eaf3f7', '🦴', 'Spine and ribs glowing on film'],
  ['dojo', 'Dojo', '#b3261e', '#f8f3e8', '🥋', 'Ink brush, paper and a red seal'], ['iron', 'Iron', '#d6451f', '#e7e8e9', '⛓️', 'Diamond plate and a 45 on the floor'],
  ['lab', 'Lab', '#14a37f', '#f3f8fb', '🧪', 'Graph paper, molecules and a heartbeat']];
const themeAv = () => (THEMES.find(t => t[0] === S.settings.theme) || THEMES[0])[4];
function themeSheet() {
  const cur = THEMES.some(t => t[0] === S.settings.theme) ? S.settings.theme : 'ember';
  const sh = openSheet(`<h2>Pick your look</h2><p class="muted">Each one has a day and a night side. Your phone decides which, or set it from the top shelf.</p>
    <div class="looks">${THEMES.map(t => `<button type="button" class="lk th-${t[0]}${t[0] === cur ? ' on' : ''}" data-th="${t[0]}"><span class="lk-a">${t[4]}</span><span class="lk-dot"></span><span class="lk-n">${esc(t[1])}</span><small>${esc(t[5])}</small></button>`).join('')}</div>`);
  sh.onclick = e => {
    const b = e.target.closest('[data-th]'); if (!b) return;
    changeLook(() => { S.settings.theme = b.dataset.th; });
    $$('.lk', sh).forEach(x => x.classList.toggle('on', x === b)); sfx('swish');
  };
}
function voiceSheet() {
  const ex = {warm:'"Good timing for the next one. Keep the rhythm going."', drill:'"You\'re rested. No more excuses. Legs today."', raw:'"Stop faking. Shut up and get it done."'};
  const sh = openSheet(`<h2>📣 Coach voice</h2><p class="muted">How the coach talks to you on Today and when you finish a workout.</p>
    <div class="voices">${VOICES.map(v => `<button type="button" class="voice${voice() === v[0] ? ' on' : ''}" data-v="${v[0]}"><b>${esc(v[1])}</b><small>${esc(v[2])}</small><i>${esc(ex[v[0]])}</i></button>`).join('')}</div>`);
  sh.onclick = e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    S.settings.voice = b.dataset.v; save(); sfx('tap');
    $$('.voice', sh).forEach(x => x.classList.toggle('on', x === b)); renderAll();
  };
}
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
    else if (k === 'theme') { closeShelf(); themeSheet(); return; }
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
  if (last && last !== VERSION) setTimeout(() => (/^1\.0\./.test(last) ? toast('Forge 1.1: form guides on every exercise, five new looks and a tougher coach. Tap 🎨 Look to pick one.', 6500, {label:'Pick a look', fn:themeSheet}) : toast(`Updated to ${VERSION} ✨`)), 900);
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

/* ---------------- the form figure: a side-view lifter built from real body proportions ---------------- */
/* Units are about a centimetre, for a lifter about 188 cm tall with long legs. Angles are degrees, 0 = to the right, 90 = straight up.
   The figure always faces right: lying on the back means head to the left, lying face down means head to the right.
   Knees and elbows only ever bend the way a real joint bends. Standing lifts are balanced so the weight sits over the middle of the foot. */
const FLOOR = 184, ANK_H = 8;
const LEN = {sh:46, th:47, tr:52, ua:34, fa:27, gr:6, nk:4, hd:15};
const MID_X = 108, ANK = [101, FLOOR - ANK_H];
const PLATE_R = 22.5, BENCH_TOP = FLOOR - 44;
const rad = d => d * Math.PI / 180;
const vec = (a, l) => [Math.cos(rad(a)) * l, -Math.sin(rad(a)) * l];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const sub2 = (p, q) => [p[0] - q[0], p[1] - q[1]];
const mul = (p, k) => [p[0] * k, p[1] * k];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const nrm = p => { const L = Math.hypot(p[0], p[1]) || 1; return [p[0] / L, p[1] / L]; };
const dot = (p, q) => p[0] * q[0] + p[1] * q[1];
const angOf = (p, q) => Math.atan2(-(q[1] - p[1]), q[0] - p[0]) * 180 / Math.PI;
/* the front of a limb and the front of the trunk, from the direction the bone runs (the figure faces right) */
const limbAnt = d => [d[1], -d[0]];
const trunkAnt = d => [-d[1], d[0]];
/* two-bone reach that only bends a joint the way it really bends: elbows flex to the front of the arm (+1), knees to the back of the thigh (-1) */
function reach(root, tgt, l1, l2, flex) {
  const d = clamp(dist(root, tgt), Math.abs(l1 - l2) + .01, (l1 + l2) * .9995);
  const base = Math.atan2(tgt[1] - root[1], tgt[0] - root[0]);
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  let best = null;
  [1, -1].forEach(s => {
    const m = [root[0] + Math.cos(base + s * a) * l1, root[1] + Math.sin(base + s * a) * l1];
    const sc = dot(nrm(sub2(tgt, m)), limbAnt(nrm(sub2(m, root)))) * flex;
    if (!best || sc > best.sc + 1e-9) best = {m, sc};
  });
  return [best.m, add(best.m, mul(nrm(sub2(tgt, best.m)), l2))];
}
/* a pose to joint positions */
function joints(P) {
  const J = {}, t = P.t ?? 90;
  J.hip = P.hip; J.t = t; J.tc = P.tc || 0;
  J.sho = add(J.hip, vec(t, LEN.tr));
  J.hd = P.hd ?? t;
  J.neck = add(J.sho, vec(t, LEN.nk));
  J.head = add(J.neck, vec(J.hd, LEN.hd));
  const leg = (ft, th, sh) => {
    if (ft) return reach(J.hip, ft, LEN.th, LEN.sh, -1);
    const k = add(J.hip, vec(th ?? -90, LEN.th)); return [k, add(k, vec(sh ?? (th ?? -90), LEN.sh))];
  };
  [J.knee, J.ank] = leg(P.ft, P.th, P.sh);
  if (P.ft2 || P.th2 != null) [J.knee2, J.ank2] = leg(P.ft2, P.th2, P.sh2); else { J.knee2 = J.knee; J.ank2 = J.ank; }
  const footDir = (knee, ank, fd, pf) => {
    if (fd != null) return fd;
    if (ank[1] >= FLOOR - ANK_H - .6 && pf == null) return 0;
    return angOf([0, 0], limbAnt(nrm(sub2(ank, knee)))) - (pf ?? 12);
  };
  J.fd = footDir(J.knee, J.ank, P.fd, P.pf); J.fd2 = footDir(J.knee2, J.ank2, P.fd2 ?? (P.ft2 || P.th2 != null ? null : P.fd), P.pf2 ?? P.pf);
  /* a foot never goes through the floor: turn it the least amount that keeps every part on or above it */
  const ground = (ank, fd) => {
    const low = d => Math.max(...footPts(ank, d).map(q => q[1]));
    if (low(fd) <= FLOOR + .4) return fd;
    for (let s = 2; s <= 120; s += 2) for (const d of [fd + s, fd - s]) if (low(d) <= FLOOR + .4) return d;
    return fd;
  };
  if (!P.air) { J.fd = ground(J.ank, J.fd); J.fd2 = ground(J.ank2, J.fd2); }
  /* targets: [x, y], {s:[dx, dy]} from the shoulder, {h:[dx, dy]} from the hip, {tr:[along, out]} on the trunk (along 0 = hip, 1 = shoulder; out + = in front), {bar:1} */
  const td = nrm(sub2(J.sho, J.hip)), ta = trunkAnt(td);
  const target = h => !h ? null : Array.isArray(h) ? h : h.mx ? (() => { const A = target(h.mx[0]), B = target(h.mx[1]); return A && B ? add(A, mul(sub2(B, A), h.mx[2])) : A || B; })() : h.s ? add(J.sho, h.s) : h.h ? add(J.hip, h.h) : h.tr ? add(add(J.hip, mul(td, h.tr[0] * LEN.tr)), mul(ta, h.tr[1])) : h.bar ? J.bar : null;
  J.bar = P.barT ? target(P.barT) : null;
  const arm = (hn, el, ua, fa, sfx) => {
    const tg = target(hn), elT = target(el);
    let e, w;
    if (tg && elT) { e = elT; w = tg; }
    else if (tg) [e, w] = reach(J.sho, tg, LEN.ua, LEN.fa + LEN.gr, 1);
    else { e = add(J.sho, vec(ua ?? -90, LEN.ua)); w = add(e, vec(fa ?? (ua ?? -90), LEN.fa + LEN.gr)); }
    /* an elbow only bends one way: if a blend of two positions would bend it backwards, mirror it to the real side */
    const u = sub2(e, J.sho), v = sub2(w, e), bend = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI;
    if (bend > 6 && bend < 150) {
      if (tg && !elT) {} else if (tg) { const L = sub2(w, J.sho), n = nrm(L), r = sub2(e, J.sho), along = n[0] * r[0] + n[1] * r[1]; e = sub2(mul(add(J.sho, mul(n, along)), 2), e); }
      else { const a2 = 2 * (ua ?? -90) - (fa ?? (ua ?? -90)); w = add(e, vec(a2, LEN.fa + LEN.gr)); }
    }
    J['elb' + sfx] = e; J['hand' + sfx] = w;
  };
  arm(P.hn, P.el, P.ua, P.fa, '');
  if (P.hn2 || P.ua2 != null) arm(P.hn2, P.el2, P.ua2, P.fa2, '2'); else { J.elb2 = J.elb; J.hand2 = J.hand; }
  if (!J.bar && P.barH) J.bar = J.hand;
  return J;
}
/* the body's centre of mass, with any weight it carries (w = weight as a share of body weight) */
function comOf(J, load) {
  const segs = [[.081, J.head], [.497, add(J.hip, mul(sub2(J.sho, J.hip), .55))]];
  [['', ''], ['2', '2']].forEach(([s, f]) => {
    segs.push([.028, add(J.sho, mul(sub2(J['elb' + s], J.sho), .436))], [.022, add(J['elb' + s], mul(sub2(J['hand' + s], J['elb' + s]), .55))],
      [.1, add(J.hip, mul(sub2(J['knee' + s], J.hip), .433))], [.0465, add(J['knee' + s], mul(sub2(J['ank' + s], J['knee' + s]), .433))],
      [.0145, add(J['ank' + s], vec(J['fd' + f], 6))]);
  });
  if (load && load.w) segs.push([load.w, load.at(J)]);
  const W = segs.reduce((a, s) => a + s[0], 0);
  return segs.reduce((a, s) => add(a, mul(s[1], s[0] / W)), [0, 0]);
}
/* find x in [lo, hi] where f(x) = 0 (f changes sign across the range) */
function solve(f, lo, hi) {
  let a = lo, b = hi, fa = f(a);
  for (let i = 0; i < 48; i++) { const m = (a + b) / 2, fm = f(m); if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; }
  return (a + b) / 2;
}
/* blend two poses: numbers, number arrays and {s:[]}/{h:[]} targets; functions are kept from whichever end is nearer */
function mixVal(a, b, k) {
  if (a == null) return b; if (b == null) return a;
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => mixVal(v, b[i], k));
  const tk = v => Array.isArray(v) ? 'a' : isObj(v) ? ['s', 'h', 'tr', 'bar', 'mx'].find(x => x in v) : null;
  if ((tk(a) || tk(b)) && tk(a) !== tk(b) && (isObj(a) || isObj(b))) return {mx:[a, b, k]};
  if (isObj(a) && isObj(b)) { const o = {}; new Set([...Object.keys(a), ...Object.keys(b)]).forEach(x => { o[x] = mixVal(a[x], b[x], k); }); return o; }
  return k < .5 ? a : b;
}
const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

/* ---------------- drawing ---------------- */
const f1 = n => Math.round(n * 10) / 10;
const pt = p => `${f1(p[0])},${f1(p[1])}`;
/* a smooth closed (or open) curve through points; a third value of 0 marks a sharp corner */
function smooth(pts, closed = true) {
  const n = pts.length; if (n < 2) return '';
  const P = i => pts[closed ? (i + n) % n : clamp(i, 0, n - 1)];
  let d = `M${pt(pts[0])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const t1 = p1[2] === 0 ? 0 : 1 / 6, t2 = p2[2] === 0 ? 0 : 1 / 6;
    d += `C${pt([p1[0] + (p2[0] - p0[0]) * t1, p1[1] + (p2[1] - p0[1]) * t1])} ${pt([p2[0] - (p3[0] - p1[0]) * t2, p2[1] - (p3[1] - p1[1]) * t2])} ${pt(p2)}`;
  }
  return d + (closed ? 'Z' : '');
}
/* body segments: [along the bone 0..1, front thickness, back thickness] */
const PROF = {
  trunk:[[-.19, 2.5, 5], [-.13, 7, 8.6], [0, 10.4, 10], [.18, 9.8, 7.6], [.36, 9.9, 8.4], [.55, 10.8, 9.6], [.74, 12.2, 10.8], [.9, 10.6, 10.2], [1.02, 7.8, 8.8], [1.09, 3.5, 5.5]],
  thigh:[[-.1, 6, 6], [0, 9.4, 9], [.15, 9.4, 9.2], [.4, 8.7, 8], [.65, 7.6, 6.8], [.85, 6.3, 5.7], [1, 5.3, 5], [1.07, 2.6, 2.6]],
  shank:[[-.06, 4.2, 4.2], [0, 5.4, 5.2], [.12, 4.8, 6.9], [.28, 4.6, 7.5], [.48, 4, 6.1], [.72, 3.2, 4], [.95, 3.1, 3.4], [1.04, 2, 2]],
  uarm:[[-.06, 3.6, 3.6], [0, 5.4, 5.4], [.3, 5.3, 5.8], [.55, 5, 5.2], [.85, 4, 4], [1, 3.7, 3.6], [1.06, 2.4, 2.4]],
  farm:[[-.06, 2.8, 2.8], [0, 3.9, 3.8], [.18, 4.6, 4.3], [.5, 3.7, 3.4], [.9, 2.7, 2.5], [1, 2.4, 2.3], [1.05, 1.4, 1.4]],
  neck:[[-.1, 6, 6.8], [.5, 5, 5.6], [1, 4.8, 5.2], [1.15, 4.2, 4.4]],
  delt:[[-.26, .4, .4], [-.15, 5.2, 5.6], [.02, 7, 7.2], [.22, 6.7, 6.8], [.4, 5.9, 6], [.56, 5.2, 5.4], [.62, 3, 3]],
};
/* where each muscle sits on a segment: [along, edge 1, edge 2], edges as a share of the thickness, + front and - back */
const MUSC = {
  thigh:{quads:[[.04, .72, .84], [.13, .14, .94], [.4, .05, .95], [.7, .12, .94], [.9, .5, .86], [.97, .74, .8]],
    hams:[[.12, -.42, -.82], [.25, -.08, -.94], [.55, -.05, -.95], [.82, -.24, -.92], [.95, -.6, -.8]],
    adductors:[[.04, .12, -.06], [.16, .34, -.3], [.42, .22, -.2], [.62, .05, -.03]],
    hipflex:[[-.04, .5, .86], [.06, .18, .95], [.24, .42, .88]]},
  shank:{tibs:[[.06, .3, .8], [.15, .08, .92], [.5, .08, .92], [.8, .2, .86], [.9, .5, .7]],
    calves:[[.03, -.3, -.75], [.12, -.05, -.95], [.3, -.04, -.96], [.55, -.1, -.92], [.78, -.4, -.85], [.9, -.6, -.75]]},
  trunk:{abs:[[.02, .5, .9], [.1, .24, .96], [.35, .2, .97], [.55, .24, .96], [.63, .5, .9]],
    chest:[[.6, .36, .84], [.66, .06, .96], [.8, .02, .97], [.92, .2, .93], [.98, .62, .8]],
    obliques:[[.06, -.12, .2], [.25, -.26, .24], [.45, -.2, .22], [.6, -.02, .1]],
    lowback:[[-.06, -.4, -.86], [.04, -.18, -.96], [.3, -.16, -.97], [.45, -.3, -.92], [.53, -.56, -.84]],
    lats:[[.34, -.3, -.6], [.48, -.08, -.9], [.66, -.05, -.92], [.8, -.14, -.76], [.86, -.3, -.5]],
    upperback:[[.6, -.56, -.86], [.71, -.24, -.97], [.86, -.22, -.97], [.93, -.46, -.9]],
    traps:[[.86, -.62, -.9], [.95, -.16, -.97], [1.04, -.08, -.92], [1.08, -.3, -.64]]},
  neck:{neck:[[-.05, -.86, .86], [.5, -.9, .9], [1.08, -.84, .84]], traps:[[-.08, -.3, -.96], [.35, -.45, -.95], [.6, -.7, -.92]]},
  uarm:{biceps:[[.24, .42, .8], [.34, .1, .95], [.65, .06, .95], [.85, .2, .9], [.95, .5, .8]],
    triceps:[[.14, -.3, -.85], [.26, -.06, -.96], [.6, -.05, -.96], [.85, -.2, -.9], [.96, -.5, -.76]]},
  farm:{forearms:[[.02, -.5, .6], [.14, -.9, .92], [.45, -.85, .9], [.75, -.6, .7], [.86, -.3, .4]]},
  delt:{delts:[[-.18, .04, .6], [-.08, 0, .94], [.12, 0, .95], [.32, 0, .93], [.52, .1, .6]],
    reardelts:[[-.18, -.04, -.6], [-.08, 0, -.94], [.12, 0, -.95], [.32, 0, -.93], [.52, -.1, -.6]]},
};
/* muscles you can't see from the side light up only when they are working */
const HIDDEN = {adductors:1, obliques:0};
/* a segment's axis: straight for limbs, gently bowed for the spine (bend > 0 rounds the back) */
function axisFn(p, q, bend, ant) {
  const d = nrm(sub2(q, p)), L = dist(p, q), n = ant(d), back = mul(n, -1);
  const c = add(add(p, mul(sub2(q, p), .5)), mul(back, bend * 2));
  return u => {
    if (!bend || u < 0 || u > 1) {
      const base = u < 0 ? p : u > 1 ? q : null;
      if (base) { const tang = u < 0 ? nrm(sub2(c, p)) : nrm(sub2(q, c)); const ext = (u < 0 ? u : u - 1) * L; return {o:add(base, mul(bend ? tang : d, ext)), n:ant(bend ? tang : d)}; }
      return {o:add(p, mul(sub2(q, p), u)), n};
    }
    const a = mul(p, (1 - u) * (1 - u)), b = mul(c, 2 * u * (1 - u)), e = mul(q, u * u);
    const tang = nrm(add(mul(sub2(c, p), 2 * (1 - u)), mul(sub2(q, c), 2 * u)));
    return {o:add(add(a, b), e), n:ant(tang)};
  };
}
const lerpProf = (pr, u) => {
  if (u <= pr[0][0]) return pr[0]; if (u >= pr[pr.length - 1][0]) return pr[pr.length - 1];
  for (let i = 1; i < pr.length; i++) if (u <= pr[i][0]) { const a = pr[i - 1], b = pr[i], k = (u - a[0]) / (b[0] - a[0]); return [u, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
};
function segPts(ax, pr, sc = 1) {
  const us = []; pr.forEach((r, i) => { us.push(r[0]); if (i < pr.length - 1) us.push((r[0] + pr[i + 1][0]) / 2); });
  const front = [], back = [];
  us.forEach(u => { const w = lerpProf(pr, u), A = ax(u); front.push(add(A.o, mul(A.n, w[1] * sc))); back.push(add(A.o, mul(A.n, -w[2] * sc))); });
  return front.concat(back.reverse());
}
function muscPts(ax, pr, spec, sc = 1) {
  const e1 = [], e2 = [];
  const off = (w, f) => f >= 0 ? f * w[1] * sc : f * w[2] * sc;
  spec.forEach(([u, a, b]) => { const w = lerpProf(pr, u), A = ax(u); e1.push(add(A.o, mul(A.n, off(w, a)))); e2.push(add(A.o, mul(A.n, off(w, b)))); });
  return e1.concat(e2.reverse());
}
/* the head in profile: forward, up */
const HEAD = [[-7.5, -6.5], [-10.6, -.5], [-9.4, 6.4], [-4.2, 10.8], [2.6, 10.6], [7.4, 6.8], [9.2, 2.8], [8.8, 1], [10.9, -1.6], [9.1, -2.6], [9.4, -4.3], [8.6, -7.4], [5.6, -9.4], [.6, -8.6], [-3, -5.2]];
const HAIR = [[-7.4, -4.2], [-10.6, -.5], [-9.4, 6.4], [-4.2, 10.8], [2.6, 10.6], [7.2, 6.9], [7.8, 5.4], [3, 6.8], [-2.2, 6.2], [-4.6, 3.4], [-6.4, -1.6]];
const FOOT = [[-3.4, 3.6], [-5.8, -1.4], [-6.2, -5.4], [-4.6, -8, 0], [3, -8], [14, -8], [19.4, -7.4], [21.2, -6], [20.4, -4.6], [14, -3.4], [7, -1], [2.8, 3.2]];
const FIST = [[-4.6, 3.2], [-1, 4.4], [3.2, 4.2], [4.9, 2.4], [5, -2.4], [3, -4.3], [-1, -4.4], [-4.6, -3.2]];
const local = (o, fwd, up, pts, s = 1) => pts.map(p => { const q = add(add(o, mul(fwd, p[0] * s)), mul(up, p[1] * s)); if (p[2] === 0) q.push(0); return q; });
function headPts(J) { const up = nrm(sub2(J.head, J.neck)), fwd = trunkAnt(up); return {up, fwd, outline:local(J.head, fwd, up, HEAD), hair:local(J.head, fwd, up, HAIR)}; }
const footPts = (ank, fd) => { const f = vec(fd, 1), up = limbAnt(f); return local(ank, f, up, FOOT); };
const fistPts = (elb, hand) => { const f = nrm(sub2(hand, elb)), up = limbAnt(f); return local(hand, f, up, FIST); };
const wristOf = (elb, hand) => add(hand, mul(nrm(sub2(hand, elb)), -LEN.gr));
const ellipsePts = (c, a, rx, ry, n = 16) => { const u = vec(a, 1), v = limbAnt(u); const o = []; for (let i = 0; i < n; i++) { const th = i / n * Math.PI * 2; o.push(add(add(c, mul(u, Math.cos(th) * rx)), mul(v, Math.sin(th) * ry))); } return o; };
function glutePts(J) {
  const tr = nrm(sub2(J.sho, J.hip)), th = nrm(sub2(J.knee, J.hip));
  const bk = nrm(add(mul(trunkAnt(tr), -1), mul(limbAnt(th), -1)));
  const c = add(add(J.hip, mul(bk, 3.2)), mul(th, 3.4));
  return ellipsePts(c, angOf([0, 0], th), 9.8, 7.6);
}
/* shapes for one side's leg and arm, and the trunk */
function legShapes(hip, knee, ank, fd, w = 1) {
  const ax1 = axisFn(hip, knee, 0, limbAnt), ax2 = axisFn(knee, ank, 0, limbAnt);
  return {ax1, ax2, thigh:segPts(ax1, PROF.thigh, w), shank:segPts(ax2, PROF.shank, w), knee:ellipsePts(knee, 0, 5.3 * w, 5.3 * w, 12), foot:footPts(ank, fd)};
}
function armShapes(sho, elb, hand, w = 1) {
  const wr = wristOf(elb, hand), ax1 = axisFn(sho, elb, 0, limbAnt), ax2 = axisFn(elb, wr, 0, limbAnt);
  return {ax1, ax2, wr, delt:segPts(ax1, PROF.delt, w), uarm:segPts(ax1, PROF.uarm, w), elbow:ellipsePts(elb, 0, 3.9 * w, 3.9 * w, 10), farm:segPts(ax2, PROF.farm, w), fist:fistPts(elb, hand)};
}
/* one union of shapes: outline first, fill on top, so only the outside edge shows */
const union = (shapes, cls) => `<g class="${cls}"><g class="ol">${shapes.map(s => `<path d="${smooth(s)}"/>`).join('')}</g><g class="fl">${shapes.map(s => `<path d="${smooth(s)}"/>`).join('')}</g></g>`;
function figureBody(J, heat) {
  const hc = k => heat[k] === 'p' ? 'mu hot' : heat[k] === 's' ? 'mu warm' : 'mu';
  const show = k => !(k in HIDDEN) || HIDDEN[k] || heat[k];
  const musc = (ax, pr, set) => Object.entries(set).filter(([k]) => show(k)).map(([k, sp]) => `<path class="${hc(k)}" d="${smooth(muscPts(ax, pr, sp))}"/>`).join('');
  const o = [];
  const far = dist(J.knee2, J.knee) > .5 || dist(J.ank2, J.ank) > .5 || Math.abs((J.fd2 ?? 0) - (J.fd ?? 0)) > 1;
  const farA = dist(J.elb2, J.elb) > .5 || dist(J.hand2, J.hand) > .5;
  if (farA) { const A = armShapes(J.sho, J.elb2, J.hand2, .97); o.push(union([A.delt, A.uarm, A.elbow, A.farm, A.fist], 'body far')); }
  if (far) { const L = legShapes(J.hip, J.knee2, J.ank2, J.fd2, .97); o.push(union([L.thigh, L.knee, L.shank, L.foot], 'body far')); }
  const tAx = axisFn(J.hip, J.sho, J.tc, trunkAnt), H = headPts(J);
  const nAx = axisFn(add(add(J.neck, mul(nrm(sub2(J.sho, J.hip)), -3)), mul(trunkAnt(nrm(sub2(J.sho, J.hip))), -1.2)), add(J.head, mul(H.up, -4.5)), 0, trunkAnt);
  const L = legShapes(J.hip, J.knee, J.ank, J.fd), G = glutePts(J);
  o.push(union([segPts(tAx, PROF.trunk), segPts(nAx, PROF.neck), H.outline, L.thigh, L.knee, L.shank, L.foot, G], 'body'));
  o.push(`<g class="mus">${musc(tAx, PROF.trunk, MUSC.trunk)}${musc(nAx, PROF.neck, MUSC.neck)}${musc(L.ax1, PROF.thigh, MUSC.thigh)}${musc(L.ax2, PROF.shank, MUSC.shank)}
    <path class="${hc('glutes')}" d="${smooth(G)}"/></g>`);
  /* the front of the thigh, so a deep squat still reads */
  o.push(`<path class="ln" d="${smooth(segPts(L.ax1, PROF.thigh).slice(0, 7), false)}"/>`);
  o.push(`<path class="hair" d="${smooth(H.hair)}"/><ellipse class="ln ear" cx="${f1(add(J.head, mul(H.fwd, -1.6))[0])}" cy="${f1(add(J.head, mul(H.fwd, -1.6))[1])}" rx="2" ry="3" transform="rotate(${f1(-angOf([0, 0], H.up) + 90)} ${pt(add(J.head, mul(H.fwd, -1.6)))})"/>`);
  const A = armShapes(J.sho, J.elb, J.hand);
  o.push(union([A.delt, A.uarm, A.elbow, A.farm, A.fist], 'body arm'));
  o.push(`<g class="mus">${musc(A.ax1, PROF.uarm, MUSC.uarm)}${musc(A.ax2, PROF.farm, MUSC.farm)}${musc(A.ax1, PROF.delt, MUSC.delt)}</g>`);
  return o.join('');
}
/* which muscles light up */
function segHeat(m, m2) {
  const h = {};
  (m2 || []).forEach(x => { h[x] = 's'; });
  (m || []).forEach(x => { h[x] = 'p'; });
  return h;
}

/* ---------------- equipment ---------------- */
const plate = (c, r = PLATE_R, cls = 'eq-pl') => `<g class="${cls}"><circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${r}"/><circle class="rim" cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1(r * .8)}"/><circle class="hub" cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1(Math.max(2.2, r * .13))}"/></g>`;
const dbell = (c, r = 7.5) => `<g class="eq-db"><circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${r}"/><circle class="hub" cx="${f1(c[0])}" cy="${f1(c[1])}" r="2"/></g>`;
function drawEq(eq, J, P, layer) {
  if (!eq) return '';
  const out = [], h = J.hand, h2 = J.hand2;
  String(eq).split(' ').forEach(k => {
    if (layer === 'back') { if (k === 'bb' || k === 'bbBack' || k === 'bbFront') out.push(plate(J.bar || h, PLATE_R, 'eq-pl far')); return; }
    if (k === 'bb' || k === 'bbBack' || k === 'bbFront') out.push(plate(J.bar || h));
    else if (k === 'bbs') out.push(plate(h, 13));
    else if (k === 'ez') out.push(plate(h, 11));
    else if (k === 'db') { out.push(dbell(h)); }
    else if (k === 'db1') out.push(dbell(h));
    else if (k === 'kb') { const d = nrm(sub2(h, J.elb)); const c = add(h, mul(d, 9)); out.push(`<g class="eq-kb"><path d="M${pt(add(h, mul(limbAnt(d), 4)))}Q${pt(add(h, mul(d, -3)))} ${pt(add(h, mul(limbAnt(d), -4)))}"/><circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="8.5"/></g>`); }
    else if (k === 'kbChest') { const c = add(h, [0, 6]); out.push(`<g class="eq-kb"><circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="8.5"/></g>`); }
    else if (k === 'plateHold') out.push(plate(h, 12));
    else if (k === 'hammer') { const d = nrm(sub2(h, J.elb)), e = add(h, mul(d, 40)); out.push(`<line class="eq-line thick" x1="${f1(add(h, mul(d, -6))[0])}" y1="${f1(add(h, mul(d, -6))[1])}" x2="${f1(e[0])}" y2="${f1(e[1])}"/><rect class="eq" x="${f1(e[0] - 7)}" y="${f1(e[1] - 5)}" width="14" height="10" rx="2" transform="rotate(${f1(-angOf([0, 0], d) + 90)} ${pt(e)})"/>`); }
    else if (k === 'stick') { const a = angOf(J.elb, h) + 90; const e1 = add(h, vec(a, 16)), e2 = add(h, vec(a, -16)); out.push(`<line class="eq-line thick" x1="${f1(e1[0])}" y1="${f1(e1[1])}" x2="${f1(e2[0])}" y2="${f1(e2[1])}"/>`); }
    else if (k === 'harness') { const c = add(J.head, mul(nrm(sub2(J.head, J.neck)), 0)); out.push(`<path class="eq-line" d="M${pt(c)}L${pt([c[0], c[1] + 36])}"/>${plate([c[0], c[1] + 42], 9)}`); }
    else if (k === 'rope' && P.ropeTo) out.push(`<path class="eq-rope" d="M${pt(h)}Q${f1((h[0] + P.ropeTo[0]) / 2)},${f1(Math.max(h[1], P.ropeTo[1]) + 6)} ${pt(P.ropeTo)}"/>`);
    else if (k === 'lm' && P.lmTo) out.push(`<line class="eq-line thick" x1="${f1(h[0])}" y1="${f1(h[1])}" x2="${P.lmTo[0]}" y2="${P.lmTo[1]}"/>${plate(add(h, mul(nrm(sub2(h, P.lmTo)), 6)), 12)}`);
    else if (k === 'wheel') out.push(`<g class="pr"><circle class="wheel" cx="${f1(h[0])}" cy="${f1(FLOOR - 9)}" r="9"/><circle class="pad" cx="${f1(h[0])}" cy="${f1(FLOOR - 9)}" r="2.6"/></g>`);
    else if (k === 'lpplate' && P.lpAng != null) { const c = add(J.ank, vec(J.fd - 90, -6)), d = vec(P.lpAng, 22); out.push(`<g class="pr"><line class="padl" x1="${f1(c[0] - d[0])}" y1="${f1(c[1] - d[1])}" x2="${f1(c[0] + d[0])}" y2="${f1(c[1] + d[1])}"/></g>`); }
    else if (k === 'cable' && P.cableTo) out.push(`<line class="eq-line" x1="${f1(h[0])}" y1="${f1(h[1])}" x2="${P.cableTo[0]}" y2="${P.cableTo[1]}"/><circle class="eq" cx="${P.cableTo[0]}" cy="${P.cableTo[1]}" r="3.2"/>`);
    else if (k === 'band' && P.cableTo) out.push(`<line class="eq-band" x1="${f1(h[0])}" y1="${f1(h[1])}" x2="${P.cableTo[0]}" y2="${P.cableTo[1]}"/>`);
    else if (k === 'roller') { const y2 = Math.min(FLOOR - 10, h[1] + (P.cord || 40)); out.push(`<line class="eq-line thick" x1="${f1(h[0] - 15)}" y1="${f1(h[1])}" x2="${f1(h[0] + 15)}" y2="${f1(h[1])}"/><line class="eq-line" x1="${f1(h[0])}" y1="${f1(h[1])}" x2="${f1(h[0])}" y2="${f1(y2)}"/>${plate([h[0], y2 + 3], 7)}`); }
    else if (k === 'shinpin') out.push(`<rect class="eq" x="${f1(h[0] - 9)}" y="${f1(h[1] - 2.2)}" width="18" height="4.4" rx="2.2" transform="rotate(${f1(-angOf(J.elb, h))} ${pt(h)})"/>`);
  });
  return out.join('');
}
/* the room: benches, boxes, bars and walls, in floor units */
function drawProps(props) {
  return (props || []).map(p => {
    const [k, ...a] = p;
    if (k === 'bench') { const [x, y, w, legs] = a; return `<g class="pr"><rect class="pad" x="${x}" y="${y}" width="${w}" height="7" rx="3"/>${legs !== 0 ? `<rect x="${x + 8}" y="${y + 7}" width="4" height="${FLOOR - y - 7}"/><rect x="${x + w - 12}" y="${y + 7}" width="4" height="${FLOOR - y - 7}"/><rect x="${x + 4}" y="${FLOOR - 3}" width="12" height="3" rx="1"/><rect x="${x + w - 16}" y="${FLOOR - 3}" width="12" height="3" rx="1"/>` : ''}</g>`; }
    if (k === 'incl') { const [x1, y1, x2, y2] = a, mx = (x1 + x2) / 2, my = (y1 + y2) / 2; return `<g class="pr"><line class="padl" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><rect x="${mx - 2}" y="${my + 3}" width="4" height="${FLOOR - my - 3}"/></g>`; }
    if (k === 'bar') { const [x1, x2, y] = a; return `<g class="pr"><line class="bar" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/></g>`; }
    if (k === 'rack') { const [x, y] = a; return `<g class="pr"><rect x="${x}" y="${y}" width="5" height="${FLOOR - y}"/><rect x="${x - 6}" y="${y + 24}" width="11" height="3"/></g>`; }
    if (k === 'box') { const [x, y, w] = a; return `<g class="pr"><rect class="pad" x="${x}" y="${y}" width="${w}" height="${FLOOR - y}" rx="3"/></g>`; }
    if (k === 'wall') return `<g class="pr"><rect class="wall" x="${a[0] - 3}" y="${a[1] ?? 0}" width="6" height="${FLOOR - (a[1] ?? 0)}"/></g>`;
    if (k === 'bag') return `<g class="pr"><line class="chain" x1="${a[0] + 12}" y1="${a[1] - 22}" x2="${a[0] + 12}" y2="${a[1]}"/><rect class="bag" x="${a[0]}" y="${a[1]}" width="24" height="${a[2]}" rx="10"/></g>`;
    if (k === 'step') return `<g class="pr"><rect class="pad" x="${a[0]}" y="${FLOOR - a[1]}" width="${a[2]}" height="${a[1]}" rx="2"/></g>`;
    if (k === 'ropeV') return `<g class="pr"><line class="bar" style="stroke-width:2.6" x1="${a[0]}" y1="${a[1]}" x2="${a[0]}" y2="${FLOOR}"/></g>`;
    if (k === 'roll') return `<g class="pr"><circle class="pad" cx="${a[0]}" cy="${a[1]}" r="${a[2] || 7}"/></g>`;
    if (k === 'bucket') return `<g class="pr"><path class="pad" d="M${a[0]},${a[1]}L${a[0] + 36},${a[1]}L${a[0] + 32},${FLOOR}L${a[0] + 4},${FLOOR}Z"/></g>`;
    if (k === 'sled') return `<g class="pr"><path class="pad" d="M${a[0] - 4},${FLOOR - 3}L${a[0] + 46},${FLOOR - 3}L${a[0] + 46},${FLOOR - 16}L${a[0] + 36},${FLOOR - 16}L${a[0] + 36},${FLOOR - 64}L${a[0] + 30},${FLOOR - 64}L${a[0] + 30},${FLOOR - 16}L${a[0]},${FLOOR - 16}Z"/></g>`;
    if (k === 'plat') { const [x, y, w, ang] = a; return `<g class="pr"><rect class="pad" x="${x}" y="${y}" width="${w}" height="6" rx="2" transform="rotate(${ang || 0} ${x} ${y})"/></g>`; }
    if (k === 'erg') return `<g class="pr"><rect class="pad" x="${a[0]}" y="${FLOOR - 14}" width="${a[1]}" height="5" rx="2"/><circle class="pad" cx="${a[0] + a[1] + 4}" cy="${FLOOR - 22}" r="12"/></g>`;
    if (k === 'ped') return `<g class="pr"><rect class="pad" x="${a[0] - 7}" y="${a[1] - 3}" width="14" height="6" rx="2"/></g>`;
    if (k === 'bikef') return `<g class="pr"><circle class="wheel" cx="${a[0]}" cy="${FLOOR - 24}" r="22"/><line class="bar" x1="${a[0]}" y1="${FLOOR - 24}" x2="${a[1]}" y2="${a[2]}"/><line class="bar" x1="${a[0]}" y1="${FLOOR - 24}" x2="${a[3]}" y2="${a[4]}"/></g>`;
    return '';
  }).join('');
}

/* ---------------- pose builders: lifts that balance the way a real body has to ---------------- */
const ARM_L = LEN.ua + LEN.fa + LEN.gr;
const BAL_X = ANK[0] + 5;   // where your weight sits standing with nothing in your hands
/* legs from the floor up: shin leaning forward phi degrees, knee bent k degrees */
function legsAt(phi, k, ank = ANK) {
  const knee = add(ank, [Math.sin(rad(phi)) * LEN.sh, -Math.cos(rad(phi)) * LEN.sh]);
  return {knee, hip:add(knee, [Math.sin(rad(phi - k)) * LEN.th, -Math.cos(rad(phi - k)) * LEN.th])};
}
const ld = (w, at) => w ? {w, at} : null;
const atBar = J => J.bar || J.hand;
/* how the hands and the bar sit for each kind of squat */
const RACK = {
  high:{barT:{tr:[1.05, -9.6]}, hn:{bar:1}, el:{tr:[.64, -9]}},
  front:{barT:{tr:[1.07, 8.4]}, hn:{bar:1}, el:{tr:[.95, 24]}},
  goblet:{barT:{tr:[.8, 18]}, hn:{bar:1}, el:{tr:[.5, 14]}},
  none:{hn:{s:[60, 2]}},
  hips:{hn:{h:[6, 4]}},
};
/* a squat at knee bend k and shin angle phi; the trunk leans as far as it must to keep the weight over midfoot */
function squatPose(k, phi, mode = 'high', o = {}) {
  const {hip} = legsAt(phi, k);
  const base = Object.assign({hip, ft:ANK}, RACK[mode], o);
  const w = o.w ?? (mode === 'none' || mode === 'hips' ? 0 : mode === 'goblet' ? .3 : .8);
  const goal = w ? MID_X - .5 : BAL_X;
  const t = solve(tt => comOf(joints(Object.assign({}, base, {t:tt})), ld(w, atBar))[0] - goal, 10, 100);
  return Object.assign(base, {t, hd:o.hd ?? t + 8});
}
/* bent over with the arms hanging straight down (rows): trunk at alpha above the floor, knee bend k; the shins move so you balance */
function bentPose(alpha, k, o = {}) {
  const mk = phi => Object.assign({hip:legsAt(phi, k).hip, ft:ANK, t:alpha, hd:alpha + 10, hn:{s:[0, ARM_L - .6]}, barH:1}, o);
  const phi = solve(ph => comOf(joints(mk(ph)), ld(o.w ?? .45, atBar))[0] - (MID_X - .5), -20, 40);
  return mk(phi);
}
/* the front of the near leg at height y */
function legFrontX(J, y) {
  const L = legShapes(J.hip, J.knee, J.ank, J.fd), pts = L.thigh.slice(0, 15).concat(L.shank.slice(0, 15));
  let best = -1e9;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) best = Math.max(best, a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); }
  return best;
}
/* a hinge where the bar hangs from straight arms and slides down the legs (Romanian deadlift, stiff-leg): knee bend k, bar at height barY */
function slidePose(k, barY, o = {}) {
  const mk = phi => {
    const hip = legsAt(phi, k).hip, base = Object.assign({hip, ft:ANK}, o);
    /* trunk angle where arms hang straight down to barY */
    const t = solve(tt => { const J = joints(Object.assign({}, base, {t:tt})); return J.sho[1] + ARM_L - .6 - barY; }, 92, -10);
    const J = joints(Object.assign({}, base, {t}));
    return Object.assign(base, {t, hd:t + 10, hn:[legFrontX(J, barY) + 1.6, barY], barH:1});
  };
  const phi = solve(ph => comOf(joints(mk(ph)), ld(o.w ?? .6, atBar))[0] - (MID_X - .5), -14, 30);
  return mk(phi);
}
/* deadlift start, worked out the way a coach sets it up: bar over midfoot, shins touching it, shoulder blades just past it, arms straight */
function pullStart(barY = FLOOR - PLATE_R, o = {}) {
  const shin = LEN.sh * (ANK[1] - barY) / LEN.sh;
  const phi = Math.atan2(MID_X - 1.4 - 3.4 - ANK[0], ANK[1] - barY) * 180 / Math.PI;
  const knee = add(ANK, [Math.sin(rad(phi)) * LEN.sh, -Math.cos(rad(phi)) * LEN.sh]);
  const sx = MID_X + (o.ahead ?? 3.5), sho = [sx, barY - Math.sqrt((ARM_L - .6) ** 2 - (sx - MID_X) ** 2)];
  const d = dist(knee, sho), a = (LEN.th ** 2 - LEN.tr ** 2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, LEN.th ** 2 - a * a));
  const u = nrm(sub2(sho, knee)), base = add(knee, mul(u, a));
  const c1 = add(base, mul([-u[1], u[0]], hh)), c2 = add(base, mul([u[1], -u[0]], hh));
  const hip = c1[0] < c2[0] ? c1 : c2, t = angOf(hip, sho);
  void shin;
  return Object.assign({hip, ft:ANK, t, hd:t + 16, hn:[MID_X, barY], barH:1}, o);
}
/* standing tall with the bar against the thighs */
function lockout(o = {}) {
  const hip = legsAt(1, 2).hip, t = o.t ?? 93, J = joints({hip, ft:ANK, t});
  const x = legFrontX(J, J.sho[1] + 60) + 1.6, y = J.sho[1] + Math.sqrt((ARM_L - .6) ** 2 - (x - J.sho[0]) ** 2);
  return Object.assign({hip, ft:ANK, t, hd:t - 2, hn:[legFrontX(J, y) + 1.6, y], barH:1}, o);
}
/* standing tall, weight in balance */
function standPose(o = {}) {
  const mk = x => Object.assign({hip:[x, ANK[1] - LEN.sh - LEN.th + .4], ft:ANK, t:90, ua:-91, fa:-88}, o);
  const x = solve(xx => comOf(joints(mk(xx)), o.w ? ld(o.w, o.at || atBar) : null)[0] - (o.w ? MID_X - .5 : BAL_X), 80, 125);
  return mk(x);
}
/* lying on a flat bench, head to the left: the upper back and glutes on the pad, a small arch, feet planted behind the knees */
const LIE_HIP = [126, BENCH_TOP - 10.2];
const LIE = {hip:LIE_HIP, t:180, tc:-2.4, hd:176, ft:[160, ANK[1]]};
/* hanging from a bar at (x, y) */
const HANG_Y = FLOOR - 16 - (ARM_L + LEN.tr + LEN.th + LEN.sh);
const hangPose = (x, y, o = {}) => Object.assign({hip:[x - 3, y + ARM_L - 1 + LEN.tr], t:93, hd:96, ft:[x + 4, y + ARM_L + LEN.tr + LEN.th + LEN.sh - 3], pf:30, hn:[x, y]}, o);
/* face down on the hands (push-up, plank): hands at x on the floor, arms straight under the shoulders, a straight line to the heels */
function proneLine(hx, o = {}) {
  const hand = [hx, FLOOR - 4.6], sho = [hx - 1.5, hand[1] - (o.arm ?? ARM_L - .6)];
  const mk = b => { const hip = add(sho, vec(b + 180, LEN.tr)); const ank = add(hip, vec(b + 180 + (o.pike || 0), LEN.th + LEN.sh - .5)); return {hip, ank}; };
  const b = solve(bb => mk(bb).ank[1] - (FLOOR - 11.5), -2, 60);
  const {hip, ank} = mk(b);
  return Object.assign({hip, t:b, hd:b - 6, ft:ank, pf:-2, hn:hand}, o);
}
/* sitting on a box or bench whose top is at y */
const seatPose = (x, y, o = {}) => Object.assign({hip:[x, y - 10], t:90, ft:[x + 40, ANK[1]]}, o);

/* ---------------- every movement pattern ---------------- */
const PATTERNS = {};
const def = (id, p) => { PATTERNS[id] = p; };
const NOTE = (f, j, dx, dy, t) => ({f, j, dx, dy, t});
const BAR_MID = {vline:MID_X, label:'Bar over midfoot'};

/* ---- squats ---- */
def('squat', {a:squatPose(6, 2), b:squatPose(128, 36), eq:'bbBack', guides:[BAR_MID],
  notes:[NOTE('a', 'head', 30, -6, 'Big breath, brace'), NOTE('b', 'knee', 26, -22, 'Knees out over toes'), NOTE('b', 'hip', -30, 20, 'Hip crease below the knee')],
  bad:{f:'b', o:P => { const q = squatPose(128, 36, 'high', {tc:7}); return {t:q.t - 20, tc:7, hd:q.t - 6, barT:{tr:[1.05, -9.6]}}; }, t:'Chest dropping and back rounding'}});
def('rowbb', {a:bentPose(24, 24), b:Object.assign(bentPose(24, 24), {hn:{tr:[.56, 13.6]}, hd:30}), eq:'bb',
  guides:[{angle:['hip', 'sho'], label:'Back {d}° off the floor', show:0}],
  notes:[NOTE('a', 'hip', -30, -20, 'Hinge until your back is 20 to 45 degrees off the floor'), NOTE('b', 'elb', -10, -30, 'Drive elbows back past your body'), NOTE('b', 'hand', 26, 18, 'Bar touches your upper belly')],
  bad:{f:'b', o:P => Object.assign({}, bentPose(58, 12), {hn:{tr:[.5, 13.4]}, tc:5}), t:'Standing up and rounding to cheat it'}});
def('hinge', {a:pullStart(), b:lockout(), eq:'bb', guides:[BAR_MID],
  notes:[NOTE('a', 'sho', 4, -30, 'Shoulder blades over the bar'), NOTE('a', 'hip', -30, -22, 'Hips above knees, back flat'), NOTE('b', 'hip', -32, 6, 'Stand tall, squeeze glutes')],
  bad:{f:'a', o:{tc:8, hd:20}, t:'Rounded back'}});
def('rdl', {a:lockout(), b:slidePose(20, FLOOR - 52), eq:'bb', guides:[BAR_MID],
  notes:[NOTE('b', 'hip', -30, -22, 'Push hips back'), NOTE('b', 'knee', 24, 16, 'Soft knees, not a squat'), NOTE('b', 'sho', 6, -30, 'Long flat back')],
  bad:{f:'b', o:{tc:8, hd:-30}, t:'Rounded back'}});
def('bench', {a:Object.assign({}, LIE, {hn:{s:[0, -ARM_L + 1.4]}, el:{s:[0, -ARM_L + 1.4 + LEN.fa + LEN.gr]}, barH:1}),
  b:Object.assign({}, LIE, {hn:{tr:[.7, 14.2]}, el:{tr:[.7, -20]}, barH:1}), eq:'bb', props:[['bench', 46, BENCH_TOP, 112]],
  guides:[{path:'bar', label:'Bar path', at:16, dx:10, dy:-2}],
  notes:[NOTE('b', 'elb', -26, 12, 'Elbows about 45 degrees from your sides'), NOTE('b', 'hand', 16, -24, 'Touch the low chest'), NOTE('a', 'ank', -6, -36, 'Feet planted, drive the floor')],
  bad:{f:'b', o:{hn:{tr:[1.02, 14]}, el:{tr:[1.02, -22]}, hip:[126, BENCH_TOP - 22], t:186}, t:'Bar to the neck, hips off the bench'}});
def('ohp', {a:standPose({w:.5, hn:{tr:[1.03, 9.6]}, el:{tr:[.82, 22]}, barH:1, t:92, hd:100}),
  b:standPose({w:.5, hn:{s:[0, -ARM_L + 1.4]}, el:{s:[0, -ARM_L + 1.4 + LEN.fa + LEN.gr]}, barH:1, t:90, hd:88}), eq:'bb',
  guides:[{path:'bar', label:'Straight up', at:8, dx:10, dy:0}],
  notes:[NOTE('a', 'hand', 26, 8, 'Bar on front delts, forearms vertical'), NOTE('b', 'head', 26, -4, 'Head through at the top'), NOTE('a', 'hip', -34, 6, 'Glutes tight, no lean back')],
  bad:{f:'b', o:{t:108, hd:112}, t:'Leaning way back'}});
def('pullup', {a:hangPose(104, HANG_Y), b:hangPose(104, HANG_Y, {hip:[103, HANG_Y + 14 + LEN.tr], hd:96, ft:[110, HANG_Y + 14 + LEN.tr + LEN.th + LEN.sh - 4], el:{s:[-5, 23]}}), props:[['bar', 70, 140, HANG_Y]],
  notes:[NOTE('a', 'sho', -34, -12, 'Start from a dead hang'), NOTE('b', 'head', 28, -6, 'Chin over the bar'), NOTE('b', 'elb', -30, 10, 'Pull elbows to your ribs')]});
def('pushup', {a:proneLine(150), b:Object.assign(proneLine(150, {arm:16}), {el:{s:[-14, 12]}}),
  notes:[NOTE('a', 'hip', -6, -30, 'One straight line, head to heels'), NOTE('b', 'elb', -12, -26, 'Elbows back about 45 degrees, not flared')],
  bad:{f:'a', o:P => { const q = proneLine(150); return {hip:add(q.hip, [0, 12]), tc:-6}; }, t:'Hips sagging'}});

/* ---- more builders ---- */
const SUP_Y = FLOOR - 10;          // hip height lying on the floor
const KNEE_Y = FLOOR - 5.5;        // knee resting on the floor
/* lying face up on the floor, head to the left, knees up */
const supine = (o = {}) => Object.assign({hip:[116, SUP_Y], t:180, hd:180, ft:[154, ANK[1]], ua:-2, fa:-2}, o);
/* kneeling tall on both knees at x, thigh and trunk leaning a degrees (90 = straight up) */
function kneelLine(x, a, o = {}) {
  const knee = [x, KNEE_Y], hip = add(knee, vec(a, LEN.th));
  return Object.assign({hip, t:a, hd:a, th:a + 180, sh:180, fd:-168}, o);
}
/* hands and knees: knees under the hips, hands under the shoulders */
function allFours(kx, o = {}) {
  const hip = [kx, KNEE_Y - LEN.th], hy = FLOOR - 4.6;
  const t = solve(tt => (add(hip, vec(tt, LEN.tr))[1] + ARM_L - .8) - hy, -30, 40);
  const sho = add(hip, vec(t, LEN.tr));
  return Object.assign({hip, t, hd:t + 4, th:-90, sh:180, fd:-168, hn:[sho[0] + 1, hy]}, o);
}
/* on the forearms (plank): elbows under the shoulders */
function proneElbow(ex, o = {}) {
  const el = [ex, FLOOR - 4.6], sho = [ex - 1, el[1] - LEN.ua - 1];
  const mk = b => { const hip = add(sho, vec(b + 180, LEN.tr)); return {hip, ank:add(hip, vec(b + 180, LEN.th + LEN.sh - .5))}; };
  const b = solve(bb => mk(bb).ank[1] - (FLOOR - 11.5), -2, 40), {hip, ank} = mk(b);
  return Object.assign({hip, t:b, hd:b - 4, ft:ank, pf:-2, el, hn:[ex + LEN.fa + 2, FLOOR - 4]}, o);
}
/* a straight body from a fixed point, pointing at angle a: returns hip and trunk angle (legs hang behind on the same line) */
function lineFrom(base, a, fromFeet) {
  if (fromFeet) { const hip = add(base, vec(a, LEN.th + LEN.sh)); return {hip, t:a, ft:base}; }
  const hip = add(base, vec(a, LEN.tr)); return {hip, t:a + 180};
}
/* a hinge with the bar on your back (good morning): trunk at alpha, knees soft */
function gmPose(alpha, k) {
  const mk = phi => Object.assign({hip:legsAt(phi, k).hip, ft:ANK, t:alpha, hd:alpha + 14}, RACK.high);
  const phi = solve(ph => comOf(joints(mk(ph)), ld(.5, atBar))[0] - (MID_X - .5), -20, 40);
  return mk(phi);
}
/* standing on one leg, the other leg reaching back in line with the trunk */
function oneLeg(alpha, o = {}) {
  const mk = x => { const hip = [x, ANK[1] - LEN.sh - LEN.th + .6 + (90 - alpha) * .02]; return Object.assign({hip, ft:ANK, t:alpha, hd:alpha + 8, th2:alpha + 180, sh2:alpha + 180, pf2:-60, hn:{s:[0, ARM_L - .6]}}, o); };
  const x = solve(xx => comOf(joints(mk(xx)), ld(o.w ?? .15, atBar))[0] - (ANK[0] + 6), 40, 140);
  return mk(x);
}
/* hinging over to grab handles at your sides at height y, arms hanging straight (trap bar) */
function gripAt(y, k) {
  const mk = phi => { const hip = legsAt(phi, k).hip, t = solve(tt => add(hip, vec(tt, LEN.tr))[1] + ARM_L - .6 - y, 92, 0); return {hip, ft:ANK, t, hd:t + 18, hn:{s:[0, ARM_L - .6]}, barH:1}; };
  const phi = solve(ph => { const P = mk(ph); return joints(P).sho[0] - (MID_X - 2); }, -10, 45);
  return mk(phi);
}
/* the back pad of a bench under a trunk lying at angle t from hip */
function padUnder(P, off = 9.5, ext = 4) {
  const J = joints(P), d = nrm(sub2(J.sho, J.hip)), back = mul(trunkAnt(d), -off);
  const a = add(add(J.hip, back), mul(d, -6)), b = add(add(J.sho, back), mul(d, ext));
  return ['incl', f1(a[0]), f1(a[1]), f1(b[0]), f1(b[1])];
}
const stride = (front, back, o = {}) => Object.assign({ft:front, ft2:back, pf2:back[1] < ANK[1] - 1 ? 40 : 30}, o);

/* ---- squats and legs ---- */
def('fsquat', {a:squatPose(6, 2, 'front'), b:squatPose(128, 32, 'front'), eq:'bbFront', guides:[BAR_MID],
  notes:[NOTE('a', 'elb', 22, -14, 'Elbows high, bar on your shoulders'), NOTE('b', 'sho', -32, -8, 'Chest tall the whole way'), NOTE('b', 'knee', 26, -22, 'Knees travel forward, that\'s fine')],
  bad:{f:'b', o:P => ({t:P.t - 18, el:{tr:[.9, 10]}, barT:{tr:[1.06, 9]}}), t:'Elbows dropping, bar rolling forward'}});
def('goblet', {a:squatPose(6, 2, 'goblet'), b:squatPose(132, 32, 'goblet'), eq:'kbChest',
  notes:[NOTE('a', 'hand', 24, -6, 'Bell tight to your chest'), NOTE('b', 'elb', 16, 18, 'Elbows inside the knees'), NOTE('b', 'hip', -30, 16, 'Sit between your heels')]});
def('bwsquat', {a:squatPose(6, 2, 'none', {hn:{s:[2, ARM_L - .8]}}), b:squatPose(124, 30, 'none'),
  notes:[NOTE('b', 'hand', 0, -22, 'Arms forward to balance'), NOTE('b', 'knee', 24, 18, 'Knees follow your toes'), NOTE('b', 'hip', -30, 16, 'Thighs to parallel or lower')]});
{ const bb = squatPose(100, 18), Jb = joints(bb);
  def('boxsquat', {a:squatPose(6, 2), b:bb, eq:'bbBack', props:[['box', f1(Jb.hip[0] - 24), f1(Jb.hip[1] + 9.5), 30]], guides:[BAR_MID],
    notes:[NOTE('b', 'hip', -36, -10, 'Sit back, touch the box, don\'t flop'), NOTE('b', 'ank', 22, -16, 'Shins close to vertical')]}); }
{ const hip = [ANK[0] - LEN.th + 1, ANK[1] - LEN.sh + 1];
  def('wallsit', {a:{hip, ft:ANK, t:91, hd:92, ua:-88, fa:-88}, b:{hip, ft:ANK, t:91, hd:92, ua:-88, fa:-88}, still:1, props:[['wall', f1(hip[0] - 13), 0]],
    notes:[NOTE('b', 'hip', -4, 22, 'Thighs flat, knees over ankles'), NOTE('b', 'sho', -30, -6, 'Whole back on the wall')]}); }
def('horse', {front:1, a:{legs:26, kn:0, ua:-60, fa:-140}, b:{legs:44, kn:44, ua:-60, fa:-140}, still:1,
  notes:[NOTE('b', 'knee', 16, -14, 'Knees push out over your toes'), NOTE('b', 'hip', 0, -40, 'Back straight, sit down')]});
def('deepsquat', {a:squatPose(150, 40, 'none', {hn:{s:[40, 26]}}), b:squatPose(150, 40, 'none', {hn:{s:[40, 26]}}), still:1,
  notes:[NOTE('b', 'hip', -30, 10, 'Heels down, relax into the bottom'), NOTE('b', 'elb', 6, 24, 'Elbows press the knees out')]});
{ const sx = (sh, lean) => { const knee = add(ANK, vec(90 - sh, LEN.sh)), hip = add(knee, vec(90 + lean, LEN.th)); return {hip, ft:ANK, t:90 + lean, hd:90 + lean - 6, pf:sh * .7, hn:{s:[22, 16]}}; };
  def('sissy', {a:sx(2, 1), b:sx(58, 28),
    notes:[NOTE('b', 'knee', 20, 4, 'Knees forward, heels come up'), NOTE('b', 'hip', -30, -14, 'Hips stay open, one line knee to head')]}); }
{ const lb = {hip:[92, 124], t:88, hd:90, ft:[132, ANK[1]], ft2:[54, ANK[1] - 4], pf2:62, hn:{s:[0, ARM_L - .6]}};
  def('lunge', {a:Object.assign(standPose(), {ft2:ANK, hn:{s:[0, ARM_L - .6]}}), b:lb, eq:'db',
    notes:[NOTE('b', 'knee2', -20, 16, 'Back knee kisses the floor'), NOTE('b', 'knee', 22, -18, 'Front knee over the ankle'), NOTE('b', 'sho', -30, -10, 'Torso tall')]}); }
def('bss', {a:{hip:[96, 88], t:86, hd:88, ft:[118, ANK[1]], ft2:[42, BENCH_TOP - 6], fd2:-170, hn:{s:[0, ARM_L - .6]}},
  b:{hip:[90, 128], t:80, hd:84, ft:[120, ANK[1]], ft2:[42, BENCH_TOP - 6], fd2:-170, hn:{s:[0, ARM_L - .6]}}, eq:'db', props:[['bench', 6, BENCH_TOP, 44]],
  notes:[NOTE('b', 'knee', 22, -18, 'Front shin close to vertical'), NOTE('b', 'hip', -30, -18, 'Slight lean, sink straight down'), NOTE('a', 'ank2', -4, -26, 'Laces flat on the bench')]});
{ const top = FLOOR - 46;
  def('stepup', {a:{hip:[92, 106], t:84, hd:88, ft:[124, top - ANK_H], ft2:[84, ANK[1]], pf2:34, hn:{s:[0, ARM_L - .6]}},
    b:{hip:[120, top - ANK_H - LEN.th - LEN.sh + .6], t:90, hd:90, ft:[123, top - ANK_H], ft2:[112, top - 26], pf2:40, hn:{s:[0, ARM_L - .6]}}, eq:'db', props:[['box', 104, top, 50]],
    notes:[NOTE('a', 'knee', 20, -20, 'Whole foot on the box'), NOTE('b', 'hip', -34, -4, 'Drive through the front heel, no push-off')]}); }

/* ---- hinges ---- */
def('trapdl', {a:gripAt(FLOOR - 30, 74), b:Object.assign(lockout(), {hn:{s:[0, ARM_L - .6]}}), eq:'bb',
  notes:[NOTE('a', 'hip', -32, -16, 'Sit a little lower than a deadlift'), NOTE('a', 'sho', 10, -30, 'Chest up, arms long'), NOTE('b', 'hip', -32, 6, 'Stand tall, squeeze glutes')]});
{ const s = slidePose(14, FLOOR - 64);
  def('rack', {a:s, b:lockout(), eq:'bb', props:[['rack', MID_X + 14, FLOOR - 64 - 20]], guides:[BAR_MID],
    notes:[NOTE('a', 'sho', 6, -30, 'Shoulders slightly in front of the bar'), NOTE('a', 'hip', -30, -20, 'Back flat, lats tight'), NOTE('b', 'hip', -32, 6, 'Finish tall, don\'t lean back')]}); }
def('gm', {a:squatPose(6, 2), b:gmPose(24, 18), eq:'bbBack', guides:[{angle:['hip', 'sho'], label:'Back {d}° off the floor', show:1}],
  notes:[NOTE('b', 'hip', -30, -20, 'Hips back, back flat'), NOTE('b', 'knee', 24, 16, 'Soft knees')],
  bad:{f:'b', o:{tc:8, hd:0}, t:'Rounded back'}});
def('slrdl', {a:oneLeg(88, {th2:-92, sh2:-92, pf2:20}), b:oneLeg(10), eq:'db1',
  notes:[NOTE('b', 'ank2', -4, -26, 'Back leg and chest move as one'), NOTE('b', 'knee', 22, 10, 'Standing knee soft'), NOTE('b', 'hip', -4, -30, 'Hips square to the floor')]});
def('swing', {a:{hip:[66, 112], t:30, hd:20, ft:ANK, hn:[98, 146]}, b:standPose({w:.2, hn:{s:[ARM_L - 1, 4]}}), eq:'kb',
  notes:[NOTE('a', 'hip', -28, -20, 'Hike it back high between your legs'), NOTE('b', 'hip', -32, 6, 'Snap the hips, arms just guide'), NOTE('b', 'hand', 2, -22, 'Float to chest height')]});
{ const hipT = [116, BENCH_TOP - 8], tT = angOf(hipT, [62, BENCH_TOP - 4]), hipB = [104, 164], tB = angOf(hipB, [62, BENCH_TOP - 4]);
  const th = (hip, t) => ({hip, t, hd:t - 34, ft:[hip[0] + LEN.th - 2, ANK[1]], hn:{h:[3, -7]}, barH:1, ua:0, fa:0});
  def('thrust', {a:th(hipB, tB), b:th(hipT, tT), eq:'bb', keep:'sho', props:[['bench', 20, BENCH_TOP, 44]],
    notes:[NOTE('b', 'knee', 4, -28, 'Shins vertical at the top'), NOTE('b', 'head', -14, -26, 'Chin tucked, ribs down'), NOTE('b', 'hip', -4, 30, 'Squeeze glutes, don\'t arch')],
    bad:{f:'b', o:{hd:tT, tc:-6}, t:'Arching the low back to fake the lockout'}}); }
def('bridge', {keep:'sho', a:supine({ua:-4, fa:-4}), b:supine({hip:[118, 150], t:angOf([118, 150], [66, FLOOR - 10]), hd:180, ua:-4, fa:-4}),
  notes:[NOTE('b', 'hip', 4, -26, 'Squeeze glutes at the top'), NOTE('b', 'sho', -6, -24, 'Ribs down, no arching')]});
{ const lc = sh => ({hip:[62, BENCH_TOP - 9.5], t:2, hd:-8, th:180, sh, fd:sh - 90, hn:{s:[8, 18]}});
  def('legcurl', {a:lc(178), b:lc(84), props:[['bench', 14, BENCH_TOP, 132]],
    notes:[NOTE('b', 'ank', 14, -8, 'Hips stay down on the pad'), NOTE('a', 'knee', -6, -24, 'All the way straight, slow')]}); }
def('nordic', {keep:'knee', a:kneelLine(80, 90, {hn:{s:[10, 22]}}), b:kneelLine(80, 28, {hn:{s:[26, 30]}}), props:[['roll', 40, KNEE_Y - 8, 6]],
  notes:[NOTE('b', 'hip', -16, -30, 'Lower as slow as you can, hips straight'), NOTE('b', 'hand', 14, -10, 'Catch yourself, push back up')],
  bad:{f:'b', o:P => kneelLine(80, 60, {t:20, hd:16, hn:{s:[26, 30]}}), t:'Bending at the hips to cheat it'}});
def('revnordic', {a:kneelLine(100, 90, {hn:{h:[2, 4]}}), b:kneelLine(100, 120, {hn:{h:[-2, 4]}}),
  notes:[NOTE('b', 'sho', -32, -6, 'Lean back as one straight line'), NOTE('b', 'knee', 6, -24, 'Feel it in the front of the thighs')]});
{ const cv = (rise, fd) => { const ft = [101, FLOOR - 8 - ANK_H - rise]; return Object.assign({hip:[100, ft[1] - LEN.sh - LEN.th + .6], ft, fd, t:90, hd:90}, RACK.high); };
  def('calf', {a:cv(2, 22), b:cv(14, -40), eq:'bbBack', props:[['step', 108, 8, 34]],
    notes:[NOTE('a', 'ank', -26, -2, 'Heels drop below the step'), NOTE('b', 'ank', -26, -6, 'All the way up, pause')]}); }
{ const sc = (rise, fd) => ({hip:[80, FLOOR - 46 - 10], t:90, hd:90, ft:[124, ANK[1] - rise], fd, hn:{h:[44, -4]}});
  def('scalf', {a:sc(0, 8), b:sc(10, -38), eq:'', props:[['box', 56, FLOOR - 46, 40]],
    notes:[NOTE('b', 'ank', 18, -22, 'Slow up, slow down'), NOTE('b', 'knee', 4, -22, 'Weight on top of the knees')]}); }
{ const tb = fd => ({hip:[82, 84], t:97, hd:94, ft:[108, ANK[1]], fd, ua:-94, fa:-92});
  def('tib', {a:tb(0), b:tb(32), props:[['wall', 66, 0]], notes:[NOTE('b', 'ank', 24, -18, 'Pull toes to shins'), NOTE('b', 'sho', -28, -4, 'Back on the wall, heels close')]}); }

/* ---- pushing ---- */
{ const P0 = {hip:[124, 128], t:146, hd:150, ft:[160, ANK[1]]};
  def('incline', {a:Object.assign({}, P0, {hn:{s:[0, -ARM_L + 1.4]}, barH:1}), b:Object.assign({}, P0, {hn:{tr:[.96, 13.5]}, el:{tr:[.86, -16]}, barH:1}), eq:'bb', props:[padUnder(P0, 9.5, 10), ['box', 104, 134, 30]],
    guides:[{path:'bar', label:'Bar path', at:16, dx:10, dy:0}],
    notes:[NOTE('b', 'hand', 18, -16, 'Touch the upper chest'), NOTE('b', 'elb', -10, 26, 'Elbows under the bar'), NOTE('a', 'ank', -4, -34, 'Feet planted')]}); }
{ const P0 = supine({hip:[124, SUP_Y], ft:[160, ANK[1]]}); delete P0.ua; delete P0.fa;
  def('floorpress', {a:Object.assign({}, P0, {hn:{s:[0, -ARM_L + 1.4]}, barH:1}), b:Object.assign({}, P0, {el:{s:[14, 5]}, hn:{s:[15, -27]}, barH:1}), eq:'bb',
    notes:[NOTE('b', 'elb', -20, 18, 'Pause when your elbows touch the floor'), NOTE('a', 'hand', 18, 4, 'Press straight up')]}); }
def('fly', {a:Object.assign({}, LIE, {hn:{s:[0, -ARM_L + 2]}}), b:Object.assign({}, LIE, {el:{s:[-3, 12]}, hn:{s:[-6, -10]}}), eq:'db', props:[['bench', 46, BENCH_TOP, 112]],
  notes:[NOTE('b', 'elb', 12, 18, 'Soft elbows, wide arc, stretch the chest'), NOTE('a', 'hand', 18, -4, 'Hug a tree at the top')]});
def('skull', {a:Object.assign({}, LIE, {el:{s:[-2, -LEN.ua]}, hn:{s:[-2, -ARM_L + 1.4]}}), b:Object.assign({}, LIE, {el:{s:[-8, -LEN.ua + 1]}, hn:{s:[-38, -16]}}), eq:'ez', props:[['bench', 46, BENCH_TOP, 112]],
  notes:[NOTE('b', 'elb', 14, -18, 'Upper arms stay still, elbows point up'), NOTE('b', 'hand', -6, -20, 'Lower to just behind your head')]});
def('plank', {a:proneElbow(150), b:proneElbow(150), still:1,
  notes:[NOTE('b', 'hip', -10, -26, 'Squeeze glutes, ribs down'), NOTE('b', 'elb', 6, -30, 'Elbows under shoulders')],
  bad:{f:'b', o:P => ({hip:add(P.hip, [0, 10]), tc:-5}), t:'Hips sagging'}});
{ const pl = proneLine(150), J = joints(pl);
  def('climbers', {a:pl, b:Object.assign({}, pl, {ft:[J.hand[0] - 34, FLOOR - 16], pf:30, ft2:pl.ft}),
    notes:[NOTE('b', 'knee', 6, -24, 'Drive the knee to your chest'), NOTE('b', 'hip', -8, -26, 'Hips stay level')]}); }
def('burpee', {a:proneLine(150), b:standPose({hip:[100, 70], ft:[101, ANK[1] - 13], pf:40, hn:{s:[4, -ARM_L + 1]}}),
  notes:[NOTE('a', 'hip', -10, -24, 'Chest to the floor, then snap the feet in'), NOTE('b', 'hand', 14, -4, 'Jump and reach')]});
{ const dp = (sy, lean) => { const hand = [114, 78], sho = [hand[0] - 3 - (90 - lean) * .1, sy]; return {hip:add(sho, vec(lean + 180, LEN.tr)), t:lean, hd:lean + 2, th:-112, sh:-168, pf:30, hn:hand}; };
  def('dips', {a:dp(78 - ARM_L + 1.4, 86), b:dp(78 - 30, 70), props:[['bar', 98, 136, 78]],
    notes:[NOTE('b', 'elb', -30, -10, 'Shoulders down, slight lean forward'), NOTE('b', 'sho', 18, -20, 'Stop when upper arms are level')]}); }
{ const bd = sy => { const hand = [96, BENCH_TOP - 2], sho = [hand[0] + 3, sy]; return {hip:add(sho, vec(266, LEN.tr)), t:86, hd:88, ft:[176, ANK[1]], hn:hand}; };
  def('benchdip', {a:bd(BENCH_TOP - 2 - ARM_L + 1.4), b:bd(BENCH_TOP - 34), props:[['bench', 56, BENCH_TOP, 46]],
    notes:[NOTE('b', 'elb', -26, -18, 'Elbows straight back'), NOTE('b', 'hip', -24, 6, 'Hips close to the bench')]}); }
def('dbpress', {a:standPose({w:.4, at:J => J.hand, hn:{s:[6, -4]}, el:{s:[4, 30]}}), b:standPose({w:.4, at:J => J.hand, hn:{s:[1, -ARM_L + 1.4]}}), eq:'db',
  notes:[NOTE('a', 'hand', 18, 4, 'Start at the shoulders, palms forward'), NOTE('b', 'hand', 16, 4, 'Press up, not out')]});
{ const lm = {ft:[118, ANK[1]], ft2:[78, ANK[1]], pf2:24, t:84, hd:86, lmTo:[236, FLOOR - 2]};
  def('landmine', {a:standPose(Object.assign({}, lm, {hn:{s:[14, 4]}})), b:standPose(Object.assign({}, lm, {hn:{s:[48, -40]}})), eq:'lm',
    notes:[NOTE('a', 'hand', 18, -4, 'Bar end at your shoulder'), NOTE('b', 'hand', 6, -18, 'Press up and forward, ribs down')]}); }
{ const hs = sy => ({hip:[106, sy - LEN.tr], t:-90, hd:-92, th:90, sh:90, fd:90, hn:[110, FLOOR - 4.6]});
  def('hspu', {a:hs(FLOOR - 4.6 - ARM_L + 1.4), b:hs(FLOOR - 4.6 - 32), props:[['wall', 92, 0]],
    notes:[NOTE('b', 'head', 30, -6, 'Head to the floor, a little in front of the hands'), NOTE('a', 'hip', 24, -6, 'Heels light on the wall, ribs down')]}); }
def('pike', {a:{hip:[86, 86], t:angOf([86, 86], [150, FLOOR - 4.6]), hd:-70, ft:[64, ANK[1]], pf:20, hn:[150, FLOOR - 4.6]},
  b:{hip:[116, 100], t:-63, hd:-80, ft:[64, ANK[1]], pf:20, hn:[150, FLOOR - 4.6]},
  notes:[NOTE('b', 'head', 26, -26, 'Head goes in front of the hands'), NOTE('a', 'hip', -10, -26, 'Hips high, like an upside-down V')]});
def('lateral', {front:1, a:{ua:-82, fa:-80}, b:{ua:-2, fa:2}, eq:'db', notes:[NOTE('b', 'elb', 0, -20, 'Lead with the elbows to shoulder height'), NOTE('b', 'sho', -14, -26, 'Shoulders down, no shrug')]});
def('ytw', {front:1, a:{ua:-70, fa:-70}, b:{ua:45, fa:45}, notes:[NOTE('b', 'hand', 0, -14, 'Thumbs up, squeeze the shoulder blades')]});
def('pullapart', {front:1, a:{ua:-78, fa:-78, fore:.16, band:1}, b:{ua:-2, fa:2, band:1}, eq:'band', notes:[NOTE('b', 'hand', 0, -18, 'Band to your chest, arms straight')]});
def('shrug', {front:1, a:{ua:-88, fa:-90, shr:0}, b:{ua:-88, fa:-90, shr:-5}, eq:'db', notes:[NOTE('b', 'sho', 12, -20, 'Straight up to the ears, pause')]});
def('facepull', {a:standPose({t:92, hn:{s:[ARM_L - 2, -6]}, cableTo:[226, 20]}), b:standPose({t:93, el:{s:[-20, -14]}, hn:{s:[8, -22]}, cableTo:[226, 20]}), eq:'cable',
  notes:[NOTE('b', 'elb', -30, -12, 'Pull to your face, elbows high'), NOTE('b', 'hand', 14, -16, 'Rotate the hands back, thumbs behind')]});

/* ---- pulling ---- */
def('pendlay', {a:bentPose(3, 30), b:Object.assign(bentPose(3, 30), {hn:{tr:[.62, 14]}, hd:-4}), eq:'bb',
  guides:[{angle:['hip', 'sho'], label:'Back flat, {d}°', show:0, dy:-18}],
  notes:[NOTE('a', 'sho', -8, -28, 'Back flat to the floor'), NOTE('b', 'elb', -12, -26, 'Explode up, set it down each rep')]});
{ const P0 = {hip:[64, 104], t:40, hd:32, ft:[90, ANK[1]]};
  def('csrow', {a:Object.assign({}, P0, {hn:{s:[0, ARM_L - .6]}}), b:Object.assign({}, P0, {hn:{tr:[.5, 16]}}), eq:'db', props:[(() => { const J = joints(P0), d = nrm(sub2(J.sho, J.hip)), f = mul(trunkAnt(d), 18.5); const a = add(add(J.hip, f), mul(d, 2)), b = add(add(J.sho, f), mul(d, -4)); return ['incl', f1(a[0]), f1(a[1]), f1(b[0]), f1(b[1])]; })()],
    notes:[NOTE('b', 'elb', -28, -22, 'Chest stays on the pad'), NOTE('a', 'hand', 18, 8, 'Full stretch at the bottom')]}); }
{ const sy = FLOOR - 94, P0 = {hip:[52, sy - 9.5], t:0, hd:-8, th:180, sh:180, fd:-90};
  def('sealrow', {a:Object.assign({}, P0, {hn:{s:[2, ARM_L - .6]}}), b:Object.assign({}, P0, {hn:{tr:[.5, 15]}}), eq:'bb', props:[['bench', 8, sy, 120]],
    notes:[NOTE('b', 'elb', -14, -26, 'No body English at all'), NOTE('a', 'hand', 22, 4, 'Arms fully straight at the bottom')]}); }
{ const P0 = {hip:[66, BENCH_TOP - 6 - LEN.th], t:8, hd:0, ft:[96, ANK[1]], ft2:[24, BENCH_TOP - 6], fd2:-170, th2:-90, el2:null, hn2:[124, BENCH_TOP - 2]};
  def('dbrow', {a:Object.assign({}, P0, {hn:{s:[0, ARM_L - .6]}}), b:Object.assign({}, P0, {hn:{tr:[.36, 15]}}), eq:'db1', props:[['bench', 16, BENCH_TOP, 116]],
    notes:[NOTE('b', 'elb', -22, -24, 'Elbow to your hip pocket'), NOTE('a', 'sho', 4, -26, 'Back flat, no twisting')]}); }
{ const P0 = {hip:[72, FLOOR - 30], ft:[146, FLOOR - 32], fd:72, cableTo:[234, FLOOR - 28]};
  def('cablerow', {a:Object.assign({}, P0, {t:78, hd:80, hn:{s:[ARM_L - 1, 8]}}), b:Object.assign({}, P0, {t:92, hd:92, hn:{tr:[.62, 15]}}), eq:'cable', props:[['box', 48, FLOOR - 20, 40], ['plat', 150, FLOOR - 50, 8, 0]],
    notes:[NOTE('b', 'elb', -30, -12, 'Chest up, squeeze the shoulder blades'), NOTE('a', 'sho', 8, -26, 'Reach forward without rounding')]}); }
{ const bar = [52, 92], ir = sy => { const sho = [bar[0] + 2, sy], ank = [196, ANK[1]], a = angOf(ank, sho), hip = add(ank, vec(a, LEN.th + LEN.sh - .6)); return {hip, t:angOf(hip, sho), hd:angOf(hip, sho) - 8, ft:ank, fd:90, hn:bar}; };
  def('invrow', {a:ir(bar[1] + ARM_L - 1.4), b:ir(bar[1] + 16), props:[['bar', 30, 74, 92]],
    notes:[NOTE('b', 'hip', 4, -26, 'Body stiff like a plank'), NOTE('b', 'sho', -6, -24, 'Chest to the bar')]}); }
def('pulldown', {a:{hip:[100, FLOOR - 46 - 10], t:94, hd:96, ft:[146, ANK[1]], hn:{s:[2, -ARM_L + 1.4]}, cableTo:[104, -40]},
  b:{hip:[100, FLOOR - 46 - 10], t:100, hd:98, ft:[146, ANK[1]], el:{s:[-6, 32]}, hn:{s:[10, 2]}, cableTo:[104, -40]}, eq:'cable', props:[['box', 76, FLOOR - 46, 46]],
  notes:[NOTE('b', 'elb', -28, 4, 'Bar to the upper chest, elbows down'), NOTE('b', 'sho', -30, -20, 'Lean back a little, not a lot')]});
def('hang', {a:hangPose(104, HANG_Y), b:hangPose(104, HANG_Y), still:1, props:[['bar', 70, 140, HANG_Y]], notes:[NOTE('b', 'sho', -34, -8, 'Shoulders active, not shrugged up')]});
def('hlr', {a:hangPose(104, HANG_Y), b:hangPose(104, HANG_Y, {ft:undefined, th:-4, sh:-4, fd:80, t:96}), props:[['bar', 70, 140, HANG_Y]],
  notes:[NOTE('b', 'ank', -4, -20, 'Raise with your abs, no swing'), NOTE('b', 'hip', -30, 4, 'Tilt the pelvis up at the top')]});
def('muscleup', {a:hangPose(104, HANG_Y), b:(() => { const sho = [103, HANG_Y - ARM_L + 4]; return {hip:add(sho, vec(266, LEN.tr)), t:86, hd:90, th:-96, sh:-110, pf:30, hn:[106, HANG_Y]}; })(), props:[['bar', 70, 140, HANG_Y]],
  notes:[NOTE('a', 'sho', -34, -12, 'Pull high and explosive'), NOTE('b', 'sho', 26, -10, 'Turn the wrists over, press to the top')]});
def('ropeclimb', {a:{hip:[100, 84], t:92, hd:96, th:-30, sh:-104, fd:-20, air:1, hn:[112, -22]}, b:{hip:[102, 58], t:92, hd:100, th:-74, sh:-94, fd:-10, air:1, hn:[112, -22]}, props:[['ropeV', 114, -60]],
  notes:[NOTE('a', 'knee', 20, -10, 'Pinch the rope between your feet'), NOTE('b', 'hand', 18, -6, 'Stand up on the feet, then reach')]});

/* ---- arms ---- */
const CURL_A = {hn:{s:[2, ARM_L - .6]}}, CURL_B = {el:{s:[2, LEN.ua]}, hn:{s:[12, LEN.ua - LEN.fa - LEN.gr + 2]}};
def('curl', {a:standPose({w:.15, ...CURL_A}), b:standPose({w:.15, ...CURL_B}), eq:'db',
  notes:[NOTE('b', 'elb', -30, 6, 'Elbows pinned to your sides'), NOTE('b', 'hand', 22, -6, 'Squeeze at the top')],
  bad:{f:'b', o:{t:108, hd:104, el:{s:[18, 26]}, hn:{s:[28, -6]}}, t:'Swinging it up'}});
def('curlbb', {a:standPose({w:.25, ...CURL_A}), b:standPose({w:.25, ...CURL_B}), eq:'bbs',
  notes:[NOTE('b', 'elb', -30, 6, 'Elbows pinned to your sides'), NOTE('a', 'hip', -30, 0, 'No hip swing')]});
{ const P0 = {hip:[92, FLOOR - 46 - 10], t:84, hd:80, ft:[138, ANK[1]]}, sho = joints(P0).sho, el = add(sho, vec(-44, LEN.ua));
  def('preacher', {a:Object.assign({}, P0, {el, hn:add(el, vec(-72, LEN.fa + LEN.gr))}), b:Object.assign({}, P0, {el, hn:add(el, vec(78, LEN.fa + LEN.gr))}), eq:'bbs',
    props:[['box', 68, FLOOR - 46, 46], ['incl', f1(sho[0] - 4), f1(sho[1] + 14), f1(el[0] - 4), f1(el[1] + 10)]],
    notes:[NOTE('a', 'hand', 4, 22, 'All the way down, no bounce'), NOTE('b', 'elb', -20, 18, 'Back of the arm stays on the pad')]}); }
def('pushdown', {a:standPose({t:86, el:{s:[3, LEN.ua]}, hn:{s:[3 + 30, LEN.ua - 14]}, cableTo:[136, -30]}), b:standPose({t:86, el:{s:[3, LEN.ua]}, hn:{s:[5, ARM_L - .8]}, cableTo:[136, -30]}), eq:'cable',
  notes:[NOTE('b', 'elb', -30, 0, 'Elbows locked to your sides'), NOTE('b', 'hand', 18, 4, 'Lock out, squeeze')]});
def('ohtri', {a:standPose({el:{s:[4, -LEN.ua]}, hn:{s:[-9, -LEN.ua + 31]}}), b:standPose({el:{s:[4, -LEN.ua]}, hn:{s:[5, -ARM_L + 1.4]}}), eq:'db1',
  notes:[NOTE('a', 'elb', 20, -12, 'Elbows point up, close to your head'), NOTE('a', 'hand', -24, 8, 'Deep stretch behind the head')]});
{ const P0 = {hip:[92, FLOOR - 46 - 10], t:72, hd:66, ft:[140, ANK[1]]}, J = joints(P0), el = add(J.hip, [22, -10]);
  def('wrist', {a:Object.assign({}, P0, {el, hn:add(el, [LEN.fa + LEN.gr, 4])}), b:Object.assign({}, P0, {el, hn:add(el, [LEN.fa + LEN.gr - 1, -4])}), eq:'bbs', props:[['box', 68, FLOOR - 46, 46]],
    notes:[NOTE('b', 'hand', 12, -20, 'Only the wrists move'), NOTE('a', 'elb', -6, 24, 'Forearms flat on your thighs')]}); }
def('carry', {a:standPose(stride([122, ANK[1]], [80, ANK[1]], {w:.6, at:J => J.hand, hn:{s:[2, ARM_L - .6]}})), b:standPose(stride([84, ANK[1]], [120, ANK[1]], {w:.6, at:J => J.hand, hn:{s:[2, ARM_L - .6]}})), eq:'db',
  notes:[NOTE('a', 'head', 26, -6, 'Tall, shoulders back, short steps'), NOTE('a', 'hand', 18, 8, 'Crush the handles')]});
def('grip', {a:standPose({hn:{s:[2, ARM_L - .6]}}), b:standPose({hn:{s:[2, ARM_L - .6]}}), eq:'db1', still:1, notes:[NOTE('b', 'hand', 18, -8, 'Crush and hold, then open slowly')]});
def('bucket', {a:{hip:[74, 104], t:26, hd:4, ft:[100, ANK[1]], hn:[134, 148]}, b:{hip:[74, 104], t:26, hd:4, ft:[100, ANK[1]], hn:[136, 154]}, props:[['bucket', 116, 138]], still:1,
  notes:[NOTE('b', 'hand', -28, -30, 'Open, close, twist, keep moving')]});
def('rollerwr', {a:standPose({hn:{s:[ARM_L - 2, 6]}, cord:62}), b:standPose({hn:{s:[ARM_L - 2, 6]}, cord:18}), eq:'roller',
  notes:[NOTE('b', 'hand', -10, -18, 'Roll it up, then lower it slow'), NOTE('a', 'sho', -28, -6, 'Arms straight out')]});

/* ---- core ---- */
def('plank2', {a:proneElbow(150), b:proneElbow(150), still:1, notes:[NOTE('b', 'elb', 6, -26, 'Elbow right under the shoulder'), NOTE('b', 'hip', -8, -26, 'Hips up, one straight line head to feet')]});
def('fistplank', {a:proneLine(150), b:proneLine(150), still:1, notes:[NOTE('b', 'hand', 14, -18, 'First two knuckles, wrist straight'), NOTE('b', 'hip', -8, -26, 'Glutes tight, ribs down')]});
def('crunch', {a:supine({el:{s:[-8, -14]}, hn:{s:[-12, -2]}}), b:supine({t:154, tc:-5, hd:140, el:{s:[-8, -14]}, hn:{s:[-12, -2]}}),
  notes:[NOTE('b', 'sho', -6, -26, 'Ribs to hips, slow'), NOTE('b', 'head', -14, -18, 'Hands support the head, don\'t pull it')]});
def('hollow', {a:supine({t:170, hd:160, ft:undefined, th:7, sh:7, fd:80, ua:168, fa:168}), b:supine({t:168, hd:158, ft:undefined, th:10, sh:10, fd:80, ua:166, fa:166}), still:1,
  notes:[NOTE('b', 'hip', -4, -30, 'Low back pressed into the floor'), NOTE('b', 'ank', 4, -20, 'Legs low, only as low as you stay flat')]});
{ const db = {hip:[112, SUP_Y], t:180, hd:180, ft:undefined, th:90, sh:0, fd:80, ua:90, fa:90};
  def('deadbug', {a:db, b:Object.assign({}, db, {th2:12, sh2:8, fd2:80, ua2:176, fa2:176}),
    notes:[NOTE('b', 'hip', -10, -30, 'Back flat, reach long'), NOTE('b', 'ank2', 6, -16, 'Opposite arm and leg, slow')]}); }
{ const tw = (hx, hy) => ({hip:[100, SUP_Y + 1], t:128, hd:120, ft:[150, FLOOR - 26], fd:20, el:{s:[22, 22]}, hn:{s:[hx, hy]}});
  def('twist', {a:tw(34, 22), b:tw(18, 34), eq:'kbChest',
    notes:[NOTE('b', 'sho', -30, -14, 'Turn the shoulders, not just the arms'), NOTE('a', 'ank', 8, -20, 'Feet up for harder')]}); }
{ const knee = [92, KNEE_Y], ab = (a, t) => { const hip = add(knee, vec(a, LEN.th)), sho = add(hip, vec(t, LEN.tr)), hy = FLOOR - 9, dy = hy - sho[1];
    return {hip, t, hd:t - 14, th:a + 180, sh:180, fd:-168, hn:[sho[0] + Math.sqrt(Math.max(0, (ARM_L - 1) ** 2 - dy * dy)), hy]}; };
  def('abwheel', {a:ab(66, 22), b:ab(22, 12), eq:'wheel', keep:'knee',
    notes:[NOTE('b', 'hip', -20, -26, 'Ribs down, don\'t let the hips sag'), NOTE('a', 'hand', 10, -24, 'Roll out only as far as you stay flat')]}); }
def('lsit', {a:{hip:[100, FLOOR - 52], t:94, hd:96, th:2, sh:2, fd:70, air:1, hn:[102, FLOOR - 37]}, b:{hip:[100, FLOOR - 52], t:94, hd:96, th:4, sh:4, fd:70, air:1, hn:[102, FLOOR - 37]}, still:1, props:[['box', 92, FLOOR - 37, 20]],
  notes:[NOTE('b', 'knee', 6, -22, 'Push down, shoulders away from your ears'), NOTE('b', 'ank', 4, -18, 'Toes pointed, legs locked')]});
{ const sho = [64, BENCH_TOP - 8], df = a => ({hip:add(sho, vec(a, LEN.tr)), t:a + 180, hd:a + 180, th:a, sh:a, fd:a, hn:[50, BENCH_TOP + 2]});
  def('dragonflag', {a:df(14), b:df(42), props:[['bench', 46, BENCH_TOP, 120]],
    notes:[NOTE('b', 'hip', 14, 6, 'Body stays straight like a board'), NOTE('b', 'sho', -8, -24, 'Weight on the upper back, not the neck')]}); }
def('vup', {a:supine({t:178, hd:178, ft:undefined, th:3, sh:3, fd:80, ua:176, fa:176}), b:{hip:[110, SUP_Y + 2], t:132, hd:124, th:50, sh:50, fd:50, ua:56, fa:52},
  notes:[NOTE('b', 'hand', 16, -10, 'Hands meet toes'), NOTE('b', 'hip', -24, 10, 'Balance on your seat')]});
def('pallof', {a:standPose({ft:[110, ANK[1]], hn:{s:[12, 26]}, cableTo:[-30, 108]}), b:standPose({ft:[110, ANK[1]], hn:{s:[ARM_L - 4, 14]}, cableTo:[-30, 108]}), eq:'cable',
  notes:[NOTE('b', 'hand', 4, -18, 'Press out, don\'t let it turn you'), NOTE('a', 'hip', -30, 6, 'Squeeze glutes, ribs down')]});
def('getup', {a:supine({ft:[150, ANK[1]], hn:{s:[0, -ARM_L + 1.4]}, hn2:[130, FLOOR - 4.6], el2:[97, FLOOR - 4], th2:-1, sh2:-1, fd2:84}),
  b:supine({t:120, hd:136, ft:[150, ANK[1]], hn:{s:[0, -ARM_L + 1.4]}, hn2:[62, FLOOR - 4.6], el2:[60.7, 146.4], th2:-1, sh2:-1, fd2:84}), eq:'kb',
  notes:[NOTE('b', 'hand', 16, 4, 'Eyes on the bell the whole time'), NOTE('a', 'elb', 18, -6, 'Arm locked straight up')]});
def('chop', {a:standPose({ft:[116, ANK[1]], ft2:[86, ANK[1]], hn:{s:[40, -40]}, cableTo:[226, -60]}), b:standPose({t:84, ft:[116, ANK[1]], ft2:[86, ANK[1]], hn:{s:[34, 44]}, cableTo:[226, -60]}), eq:'cable',
  notes:[NOTE('b', 'hand', 16, 4, 'Turn through the hips'), NOTE('a', 'hand', 12, -12, 'Arms long, high to low')]});

/* ---- neck ---- */
{ const P0 = {hip:[132, BENCH_TOP - 10.2], t:180, ft:[170, ANK[1]], el:{s:[22, -4]}, hn:{s:[30, -10]}};
  def('necklie', {a:Object.assign({}, P0, {hd:212}), b:Object.assign({}, P0, {hd:142}), props:[['bench', 80, BENCH_TOP, 84]],
    notes:[NOTE('b', 'head', -6, -22, 'Chin to chest, slow'), NOTE('a', 'head', -18, 14, 'Small range at first')]}); }
{ const P0 = {hip:[58, BENCH_TOP - 9.5], t:0, th:180, sh:180, fd:-90, hn:{s:[4, 30]}};
  def('neckext', {a:Object.assign({}, P0, {hd:-36}), b:Object.assign({}, P0, {hd:20}), props:[['bench', 20, BENCH_TOP, 92]],
    notes:[NOTE('b', 'head', 6, -24, 'Lift the head back, slow'), NOTE('a', 'head', 14, 16, 'Start light, no jerking')]}); }
def('neckside', {front:1, a:{ua:-88, fa:-90, tilt:0}, b:{ua:-88, fa:-90, tilt:-24}, notes:[NOTE('b', 'head', 20, -12, 'Ear toward shoulder, then back')]});
{ const P0 = {hip:[84, 98], t:48, ft:[108, ANK[1]], hn:{h:[38, 22]}};
  def('harness', {a:Object.assign({}, P0, {hd:-24}), b:Object.assign({}, P0, {hd:46}), eq:'harness',
    notes:[NOTE('b', 'head', 14, -18, 'Start very light'), NOTE('a', 'hand', 16, 8, 'Hands on your thighs, back flat')]}); }

/* ---- conditioning and fighting ---- */
const RUN_ARM = {el:{s:[-16, 26]}, hn:{s:[2, 40]}, el2:{s:[14, 28]}, hn2:{s:[30, 14]}};
def('run', {a:{hip:[100, 84], t:82, hd:86, ft:[128, ANK[1] - 4], fd:-6, ft2:[62, 140], pf2:30, ...RUN_ARM},
  b:{hip:[100, 84], t:82, hd:86, ft:[66, 140], pf:30, ft2:[128, ANK[1] - 4], fd2:-6, el:{s:[14, 28]}, hn:{s:[30, 14]}, el2:{s:[-16, 26]}, hn2:{s:[2, 40]}},
  notes:[NOTE('a', 'head', 24, -4, 'Tall, light, quick feet'), NOTE('a', 'ank', 16, -18, 'Land under your hips')]});
def('walk', {a:standPose(stride([124, ANK[1]], [80, ANK[1]], {el:{s:[-8, 34]}, hn:{s:[-14, 66]}, el2:{s:[6, 34]}, hn2:{s:[18, 64]}})),
  b:standPose(stride([82, ANK[1]], [122, ANK[1]], {el:{s:[6, 34]}, hn:{s:[18, 64]}, el2:{s:[-8, 34]}, hn2:{s:[-14, 66]}})),
  notes:[NOTE('a', 'head', 24, -4, 'Swing the arms, breathe')]});
{ const seat = FLOOR - 26, ft = [150, FLOOR - 24];
  def('rowerg', {a:{hip:[106, seat], t:68, hd:72, ft, fd:70, hn:{s:[ARM_L - 2, 10]}, cableTo:[170, FLOOR - 26]},
    b:{hip:[66, seat], t:108, hd:102, ft, fd:70, hn:{tr:[.74, 12]}, cableTo:[170, FLOOR - 26]}, eq:'cable', props:[['erg', 40, 128], ['ped', ft[0] + 4, ft[1] + 4]],
    notes:[NOTE('b', 'hip', -26, -28, 'Legs, then back, then arms'), NOTE('a', 'knee', 4, -22, 'Shins vertical at the catch')]}); }
def('rope', {a:standPose({ft:[101, ANK[1] - 1], pf:16, el:{s:[2, 32]}, hn:{s:[16, 44]}}), b:standPose({hip:[100, 72], ft:[101, ANK[1] - 10], pf:40, el:{s:[2, 32]}, hn:{s:[16, 44]}}),
  notes:[NOTE('b', 'ank', 22, -12, 'Small hops on the balls of your feet'), NOTE('a', 'hand', 18, 4, 'Turn it with the wrists')]});
const GUARD = {el:{s:[16, 22]}, hn:{s:[24, -4]}, el2:{s:[10, 24]}, hn2:{s:[18, -2]}};
def('fight', {a:{hip:[96, 90], t:86, hd:84, ft:[118, ANK[1]], ft2:[70, ANK[1]], pf2:24, ...GUARD},
  b:{hip:[102, 90], t:80, hd:80, ft:[118, ANK[1]], ft2:[72, ANK[1]], pf2:38, el:{s:[38, -2]}, hn:{s:[ARM_L - 2, -4]}, el2:{s:[10, 24]}, hn2:{s:[18, -2]}},
  props:[['bag', 176, 20, 100]], notes:[NOTE('a', 'hand2', 18, -20, 'Hands up, chin down'), NOTE('b', 'hand', -6, -20, 'Turn the hip into it, snap it back')]});
def('kick', {a:{hip:[96, 90], t:86, hd:84, ft:[104, ANK[1]], ft2:[70, ANK[1]], pf2:24, ...GUARD},
  b:{hip:[96, 92], t:108, hd:96, ft:[100, ANK[1]], fd:-20, th2:14, sh2:4, fd2:-10, ...GUARD},
  props:[['bag', 176, 20, 100]], notes:[NOTE('b', 'knee2', -4, -24, 'Shin is the weapon: build it slowly'), NOTE('b', 'ank', -26, -6, 'Pivot on the standing foot')]});
{ const kn = [84 + 47 * Math.cos(50 * Math.PI / 180), SUP_Y - 47 * Math.sin(50 * Math.PI / 180)], on = s => [kn[0] + 26 * s, kn[1] + 38 * s], sr = s => ({hip:[84, SUP_Y], t:74, hd:50, th:50, sh:-56, fd:0, hn:on(s), hn2:on(s + .14)});
  def('shinroll', {a:sr(.18), b:sr(.62), eq:'shinpin',
    notes:[NOTE('b', 'hand', 10, -24, 'Light pressure, work up over weeks'), NOTE('a', 'knee', -6, -24, 'Roll up and down the shin bone')]}); }
def('sledge', {a:standPose({ft:[116, ANK[1]], ft2:[80, ANK[1]], t:96, el:{s:[-14, -26]}, hn:{s:[-6, -58]}, hn2:{s:[-10, -54]}}),
  b:{hip:[86, 108], t:46, hd:30, ft:[116, ANK[1]], ft2:[78, ANK[1]], hn:{s:[32, 40]}, hn2:{s:[24, 46]}}, eq:'hammer', props:[['box', 148, FLOOR - 30, 54]],
  notes:[NOTE('b', 'hand', -24, 24, 'Slide the top hand down, hips snap'), NOTE('a', 'hand', 14, -10, 'Lift it over your shoulder, not your head')]});
def('battle', {a:{hip:[92, 116], t:80, hd:84, ft:[116, ANK[1]], ft2:[74, ANK[1]], pf2:20, hn:{s:[36, -10]}, ropeTo:[230, FLOOR - 2]},
  b:{hip:[92, 116], t:80, hd:84, ft:[116, ANK[1]], ft2:[74, ANK[1]], pf2:20, hn:{s:[36, 32]}, ropeTo:[230, FLOOR - 2]}, eq:'rope',
  notes:[NOTE('b', 'hip', -30, -10, 'Sit low, fast waves'), NOTE('a', 'hand', 10, -16, 'Whip from the shoulders')]});
def('sled', {a:{hip:[84, 104], t:30, hd:22, ft:[120, ANK[1]], ft2:[46, ANK[1] - 4], pf2:46, hn:[164, 116]},
  b:{hip:[84, 104], t:30, hd:22, ft:[54, ANK[1] - 4], pf:46, ft2:[120, ANK[1]], hn:[164, 116]}, props:[['sled', 131]],
  notes:[NOTE('a', 'hip', -28, -22, 'Low and long, drive through the floor'), NOTE('a', 'sho', 2, -26, 'Arms locked, back flat')]});
{ const crank = [126, FLOOR - 30], ped = a => add(crank, vec(a, 17));
  def('bike', {a:{hip:[88, 98], t:64, hd:58, ft:ped(-70), fd:-6, ft2:ped(110), fd2:-6, hn:[160, 74]}, b:{hip:[88, 98], t:64, hd:58, ft:ped(110), fd:-6, ft2:ped(-70), fd2:-6, hn:[160, 74]},
    props:[['bikef', crank[0], 88, 108, 160, 74]], notes:[NOTE('a', 'knee', 20, -26, 'Smooth circles'), NOTE('a', 'hip', -26, -20, 'Knee slightly bent at the bottom')]}); }
def('swim', {a:{hip:[70, 100], t:2, hd:-6, th:182, sh:182, fd:-90, ua:4, fa:4, ua2:-110, fa2:-140}, b:{hip:[70, 100], t:2, hd:-6, th:178, sh:178, fd:-90, ua:-110, fa:-140, ua2:4, fa2:4},
  notes:[NOTE('a', 'hand', -4, -20, 'Long body, reach'), NOTE('a', 'hip', -10, -22, 'Hips high near the surface')]});

/* ---- mobility ---- */
{ const kn2 = [86, KNEE_Y], hip = add(kn2, vec(66, LEN.th)), cp = t => ({hip, t, hd:t, ft2:[hip[0] + 46, ANK[1]], th:-114, sh:90, fd:90, hn:{h:[34, -4]}});
def('couch', {a:cp(70), b:cp(92), props:[['wall', 80, 60]], still:1,
  notes:[NOTE('b', 'hip', -34, -24, 'Squeeze the back glute, stay tall'), NOTE('b', 'ank', -26, 4, 'Shin up the wall, knee on a pad')]}); }
def('pigeon', {a:{hip:[98, FLOOR - 16], t:84, hd:86, th:-10, sh:184, fd:-96, th2:186, sh2:184, fd2:-170, hn:[132, FLOOR - 4.6]},
  b:{hip:[98, FLOOR - 15], t:22, hd:12, th:-10, sh:184, fd:-96, th2:186, sh2:184, fd2:-170, hn:[166, FLOOR - 4.6]},
  notes:[NOTE('b', 'hip', -24, -24, 'Square the hips, breathe into it'), NOTE('a', 'knee', 12, -16, 'Front shin across, foot near the other hip')]});
def('airplane', {a:oneLeg(18, {hn:{s:[0, ARM_L - .6]}}), b:oneLeg(18, {hn:{s:[0, ARM_L - .6]}, hn2:{s:[0, -ARM_L + 1]}}),
  notes:[NOTE('b', 'ank2', -14, -24, 'Open the hip slowly, stay balanced'), NOTE('b', 'hand2', 14, -4, 'Reach up as you turn open')]});
def('roller', {a:supine({hip:[124, SUP_Y - 6], t:166, hd:176, ft:[160, ANK[1]], el:{s:[-14, -12]}, hn:{s:[-16, 2]}}), b:supine({hip:[124, SUP_Y - 2], t:178, hd:200, ft:[160, ANK[1]], el:{s:[-14, -12]}, hn:{s:[-16, 2]}}), props:[['roll', 90, FLOOR - 8, 8]],
  notes:[NOTE('b', 'sho', -20, -20, 'Arch over the roller, one spot at a time'), NOTE('a', 'hip', 4, -24, 'Hips down for more stretch')]});
def('ankle', {a:{hip:[90, KNEE_Y - LEN.th], t:92, hd:92, ft:[126, ANK[1]], th2:-90, sh2:180, fd2:-168, hn:{h:[30, 0]}, el:{s:[18, 24]}},
  b:{hip:[102, KNEE_Y - LEN.th + 2], t:92, hd:92, ft:[126, ANK[1]], th2:-80, sh2:180, fd2:-168, hn:{h:[30, 0]}, el:{s:[18, 24]}}, props:[['wall', 152, 40]],
  notes:[NOTE('b', 'knee', 20, -20, 'Knee past the toes, heel stays down'), NOTE('a', 'ank', 22, -10, 'Foot a hand width from the wall')]});
def('catcow', {a:allFours(70, {tc:7, hd:-40}), b:allFours(70, {tc:-6, hd:40}),
  notes:[NOTE('b', 'sho', -20, -26, 'Move one bone at a time'), NOTE('a', 'sho', -6, -30, 'Round up, push the floor away')]});
def('dislocate', {a:standPose({ua:-58, fa:-58}), b:standPose({ua:104, fa:104}), eq:'stick',
  notes:[NOTE('b', 'hand', 16, -14, 'Wide grip, arms straight the whole way'), NOTE('a', 'sho', -24, -10, 'Go slow over the top')]});
{ const n9 = {hip:[100, SUP_Y - 2], th:-3, sh:177, fd:200, th2:183, sh2:3, fd2:-30};
def('ninety', {a:Object.assign({t:94, hd:94, hn:{h:[-16, 6]}}, n9), b:Object.assign({t:56, hd:42, hn:{h:[44, 6]}}, n9), still:1,
  notes:[NOTE('b', 'sho', -10, -24, 'Tall chest, lean over the front shin'), NOTE('a', 'knee', 8, -22, 'Both knees bent to 90 degrees')]}); }
def('splits', {front:1, a:{ua:-60, fa:-60, legs:20}, b:{ua:-30, fa:-30, legs:56}, still:1, notes:[NOTE('b', 'hip', 0, -30, 'Ease in, never bounce')]});
def('jacks', {front:1, a:{ua:-82, fa:-82, legs:4}, b:{ua:68, fa:76, legs:20}, notes:[NOTE('b', 'hand', 0, -14, 'Light feet, hands meet overhead')]});

/* ---- machines ---- */
{ const P0 = {hip:[86, 150], t:128, hd:122}, J = joints(P0), d = nrm(sub2(J.sho, J.hip)), sled = [-.6, -.8];
  const lp = r => Object.assign({}, P0, {ft:add(P0.hip, vec(40, r)), fd:40, hn:{h:[6, 2]}, lpAng:130});
  def('legpress', {a:lp(52), b:lp(88), eq:'lpplate', props:[padUnder(P0, 9.5, 6), ['box', 60, 160, 40]],
    notes:[NOTE('a', 'knee', 16, -24, 'Low back stays on the pad'), NOTE('b', 'knee', 10, 22, 'Stop just short of locking the knees')]}); }
{ const hip = [96, FLOOR - 52 - 10], le = sh => ({hip, t:92, hd:92, th:0, sh, fd:sh + 90, hn:{h:[2, 6]}});
  def('legext', {a:le(-86), b:le(-4), props:[['box', 60, FLOOR - 52, 48], ['bench', 60, FLOOR - 52, 48, 0]],
    notes:[NOTE('b', 'knee', 6, -24, 'Squeeze the quads for a second at the top'), NOTE('a', 'ank', 18, 4, 'Lower slow')]}); }
{ const pad = [100, 108], be = a => ({hip:pad, t:a, hd:a + 4, th:204, sh:204, fd:-60, el:{s:[-10, 18]}, hn:{s:[8, 22]}});
  def('backext', {a:be(-62), b:be(20), props:[['box', 84, pad[1] + 6, 26]],
    notes:[NOTE('b', 'hip', -4, -28, 'Stop when your body is straight, no arching past it'), NOTE('a', 'sho', 22, 6, 'Hinge at the hips, back flat')]}); }

/* ---------------- one frame, the frame of view, cues and guide lines ---------------- */
/* give both frames the same kind of arm targets so the in-between frames move smoothly */
function evenUp(pat) {
  if (pat._even) return pat._even;
  const a = Object.assign({}, pat.a), b = Object.assign({}, pat.b), Ja = joints(a), Jb = joints(b);
  [['ft', 'ank'], ['ft2', 'ank2']].forEach(([key, j]) => {
    if (a[key] && !b[key] && Jb[j]) { b[key] = Jb[j]; if (b.fd == null && key === 'ft') b.fd = Jb.fd; if (key === 'ft2' && b.fd2 == null) b.fd2 = Jb.fd2; }
    if (b[key] && !a[key] && Ja[j]) { a[key] = Ja[j]; if (a.fd == null && key === 'ft') a.fd = Ja.fd; if (key === 'ft2' && a.fd2 == null) a.fd2 = Ja.fd2; }
  });
  [['hn', 'hand'], ['el', 'elb'], ['hn2', 'hand2'], ['el2', 'elb2']].forEach(([key, j]) => {
    if (a[key] && !b[key] && Jb[j]) b[key] = {s:sub2(Jb[j], Jb.sho)};
    if (b[key] && !a[key] && Ja[j]) a[key] = {s:sub2(Ja[j], Ja.sho)};
  });
  /* angles take the short way round (180 to -155 turns 25 degrees, not 335) */
  ['t', 'hd', 'th', 'sh', 'th2', 'sh2', 'fd', 'fd2', 'ua', 'fa', 'ua2', 'fa2'].forEach(key => {
    if (typeof a[key] === 'number' && typeof b[key] === 'number') { while (b[key] - a[key] > 180) b[key] -= 360; while (a[key] - b[key] > 180) b[key] += 360; }
  });
  return (pat._even = {a, b});
}
function frameAt(pat, k, o = {}) {
  const E = pat.front ? pat : evenUp(pat), P = mixVal(E.a, E.b, k);
  if (o.over) Object.assign(P, typeof o.over === 'function' ? o.over(P) : o.over);
  const heat = segHeat(o.m, o.m2), eq = o.eq || pat.eq;
  if (pat.front) { const r = frontFigure(P, heat); return {svg:r.svg + frontEq(eq, r.J, P), J:r.J, P}; }
  if (pat.keep && k > 0 && k < 1) {
    /* keep one joint on a straight path between the two ends (a shoulder on the bench, a knee on the floor) */
    const A = joints(E.a)[pat.keep], B = joints(E.b)[pat.keep], want = add(A, mul(sub2(B, A), k)), now = joints(P)[pat.keep];
    P.hip = add(P.hip, sub2(want, now));
  }
  const J = joints(P);
  return {svg:drawEq(eq, J, P, 'back') + figureBody(J, heat) + drawEq(eq, J, P), J, P};
}
/* everything a frame takes up */
function framePts(pat, k, o) {
  const {J} = frameAt(pat, k, o), pts = [];
  ['hip', 'sho', 'head', 'knee', 'ank', 'knee2', 'ank2', 'elb', 'hand', 'elb2', 'hand2'].forEach(n => { if (J[n]) pts.push(J[n]); });
  if (J.head) pts.push(add(J.head, [0, -12]), add(J.head, [12, 0]), add(J.head, [-12, 0]));
  ['ank', 'ank2'].forEach(n => { if (J[n] && J['fd' + (n === 'ank2' ? '2' : '')] != null) pts.push(add(J[n], vec(J[n === 'ank2' ? 'fd2' : 'fd'], 21))); });
  const eq = String(o.eq || pat.eq || '');
  if (/\bbb(Back|Front)?\b/.test(eq)) { const c = J.bar || J.hand; pts.push(add(c, [-PLATE_R, -PLATE_R]), add(c, [PLATE_R, PLATE_R])); }
  return pts;
}
function fitBox(pat, o) {
  if (pat.front) {
    const xs = [0, 100], ys = [0, 222];
    [0, .5, 1].forEach(k => { const {J} = frameAt(pat, k, o); Object.values(J).forEach(v => { if (Array.isArray(v)) { xs.push(v[0] - 8, v[0] + 8); ys.push(v[1] - 10, v[1] + 8); } }); });
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return [f1(x0), f1(y0), f1(x1 - x0), f1(y1 - y0)];
  }
  const xs = [], ys = [FLOOR + 3];
  [0, .25, .5, .75, 1].forEach(k => framePts(pat, k, o).forEach(p => { xs.push(p[0]); ys.push(p[1]); }));
  (pat.props || []).forEach(p => {
    const [k, a1, a2, a3, a4] = p;
    if (k === 'bench' || k === 'box') { xs.push(a1, a1 + a3); ys.push(a2); }
    else if (k === 'bar') { xs.push(a1, a2); ys.push(a3); }
    else if (k === 'rack') { xs.push(a1 - 6, a1 + 5); ys.push(a2); }
    else if (k === 'incl') { xs.push(a1, a3); ys.push(a2, a4); }
    else if (k === 'wall') xs.push(a1);
    else if (k === 'bag') { xs.push(a1, a1 + 24); ys.push(a2 - 22); }
    else if (k === 'step') xs.push(a1, a1 + a3);
    else if (k === 'roll') { xs.push(a1 - (a3 || 7), a1 + (a3 || 7)); ys.push(a2 - (a3 || 7)); }
    else if (k === 'bucket') { xs.push(a1, a1 + 36); ys.push(a2); }
    else if (k === 'sled') { xs.push(a1 - 4, a1 + 46); ys.push(FLOOR - 64); }
    else if (k === 'erg') { xs.push(a1, a1 + a2 + 16); ys.push(FLOOR - 34); }
  });
  (pat.notes || []).forEach(n => { const {J} = frameAt(pat, n.f === 'a' ? 0 : 1, o); const j = J[n.j]; if (j) { const m = noteAt(j, n); xs.push(m[0] - 8, m[0] + 8); ys.push(m[1] - 8, m[1] + 8); } });
  (pat.guides || []).forEach(g => { if (g.vline != null) xs.push(g.vline); });
  let x0 = Math.min(...xs) - 10, x1 = Math.max(...xs) + 10, y0 = Math.min(...ys) - 16, y1 = Math.max(...ys) + 2;
  let w = x1 - x0, h = y1 - y0; const want = 1.15;
  if (w / h < want) { const nw = h * want; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / want; y0 -= nh - h; h = nh; }
  return [f1(x0), f1(y0), f1(w), f1(h)];
}
const noteAt = (j, n) => { const L = Math.hypot(n.dx, n.dy) || 1; return [j[0] + n.dx / L * 15, j[1] + n.dy / L * 15]; };
function notesSVG(pat, k, o, J0) {
  return (pat.notes || []).map((n, i) => {
    const want = n.f === 'a' ? 0 : 1, op = clamp(1 - Math.abs(k - want) * 2.4, 0, 1);
    if (op <= 0) return '';
    const J = J0 || frameAt(pat, k, o).J, j = J[n.j]; if (!j) return '';
    const m = noteAt(j, n);
    return `<g class="note n${i}" style="opacity:${f1(op)}"><line x1="${f1(j[0])}" y1="${f1(j[1])}" x2="${f1(m[0])}" y2="${f1(m[1])}"/><circle class="nd" cx="${f1(j[0])}" cy="${f1(j[1])}" r="1.9"/><circle cx="${f1(m[0])}" cy="${f1(m[1])}" r="6.4"/><text x="${f1(m[0])}" y="${f1(m[1] + 2.7)}" text-anchor="middle">${i + 1}</text></g>`;
  }).join('');
}
/* which cue is showing right now, so the list under the drawing can light up */
const noteOn = (pat, k) => (pat.notes || []).map(n => 1 - Math.abs(k - (n.f === 'a' ? 0 : 1)) * 2.4 > .5);
/* guide lines: a vertical line (bar over midfoot), the path a joint travels, or a live angle */
function guidesSVG(pat, o, vb, J, k, top) {
  const fs = 6.6, out = [];
  (pat.guides || []).forEach(g => {
    if (top && !g.angle) return;
    if (g.vline != null && !top) { const right = g.vline + 3 + g.label.length * fs * .52 > +vb[0] + +vb[2] - 2;
      out.push(`<g class="guide"><line x1="${g.vline}" y1="${f1(+vb[1] + 11)}" x2="${g.vline}" y2="${FLOOR}"/><text x="${right ? g.vline - 3 : g.vline + 3}" y="${f1(+vb[1] + 15)}" text-anchor="${right ? 'end' : 'start'}" font-size="${fs}">${esc(g.label)}</text></g>`); }
    else if (g.path && !top) { const ps = []; for (let i = 0; i <= 16; i++) { const F = frameAt(pat, i / 16, o).J; ps.push(g.path === 'bar' ? (F.bar || F.hand) : F[g.path]); }
      const lp = ps[g.at ?? 0]; out.push(`<g class="guide"><path d="${smooth(ps, false)}"/><text x="${f1(lp[0] + (g.dx ?? 14))}" y="${f1(lp[1] + (g.dy ?? -12))}" font-size="${fs}" text-anchor="${g.anchor || 'start'}">${esc(g.label)}</text></g>`); }
    else if (g.angle && J && top && (g.show == null || Math.abs(k - g.show) < .35)) {
      /* the angle between the trunk (or a limb) and the floor, measured live, drawn over the body */
      const [from, to] = g.angle, a = J[from], b = J[to], ang = angOf(a, b), base = ang > 90 || ang < -90 ? 180 : 0;
      const r = g.r || 18, p1 = add(a, vec(base, r)), p2 = add(a, vec(ang, r)), e1 = add(a, vec(base, r + 8)), e2 = add(a, vec(ang, dist(a, b)));
      const deg = Math.abs(Math.round(base === 180 ? 180 - ang : ang)), sw = (ang < 0) === (base === 0) ? 0 : 1;
      const lp = add(add(a, vec(ang, dist(a, b) * .5)), [g.dx || 0, (g.dy ?? -16)]), txt = (g.label || '{d}°').replace('{d}', deg), w = txt.length * fs * .5 + 6;
      out.push(`<g class="guide ang"><line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(e1[0])}" y2="${f1(e1[1])}"/><line class="tl" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(e2[0])}" y2="${f1(e2[1])}"/><path d="M${pt(p1)}A${r},${r} 0 0 ${sw} ${pt(p2)}"/><rect class="pill" x="${f1(lp[0] - w / 2)}" y="${f1(lp[1] - fs)}" width="${f1(w)}" height="${f1(fs * 1.5)}" rx="${f1(fs * .75)}"/><text x="${f1(lp[0])}" y="${f1(lp[1] + 1.4)}" font-size="${fs}" text-anchor="middle">${esc(txt)}</text></g>`);
    }
  });
  return out.join('');
}
function figureSVG(pid, o = {}, k = 1) {
  const pat = PATTERNS[pid] || PATTERNS.squat, vb = fitBox(pat, o), F = frameAt(pat, k, o);
  const ghost = pat.still || pat.front ? '' : `<g class="ghost">${frameAt(pat, k > .5 ? 0 : 1, o).svg}</g>`;
  const floor = pat.front ? `<line class="floor" x1="${f1(vb[0])}" y1="216.5" x2="${f1(+vb[0] + +vb[2])}" y2="216.5"/>` : `<line class="floor" x1="${f1(vb[0])}" y1="${FLOOR}" x2="${f1(+vb[0] + +vb[2])}" y2="${FLOOR}"/>`;
  return `<svg class="fig${pat.front ? ' front' : ''}" viewBox="${vb.join(' ')}" role="img" aria-label="Form drawing">${floor}${drawProps(pat.props)}
    <g class="guides">${guidesSVG(pat, o, vb, F.J, k)}</g>${ghost}<g class="live">${F.svg}</g><g class="guides top">${guidesSVG(pat, o, vb, F.J, k, 1)}</g><g class="notes">${notesSVG(pat, k, o, F.J)}</g></svg>`;
}
function badSVG(pid, o = {}) {
  const pat = PATTERNS[pid]; if (!pat || !pat.bad) return '';
  const k = pat.bad.f === 'a' ? 0 : 1, vb = fitBox(pat, o);
  const F = frameAt(pat, k, Object.assign({}, o, {over:pat.bad.o, m:[], m2:[]}));
  return `<svg class="fig bad${pat.front ? ' front' : ''}" viewBox="${vb.join(' ')}" role="img" aria-label="What to avoid">${pat.front ? '' : `<line class="floor" x1="${f1(vb[0])}" y1="${FLOOR}" x2="${f1(+vb[0] + +vb[2])}" y2="${FLOOR}"/>`}${drawProps(pat.props)}
    <g class="live">${F.svg}</g></svg>`;
}
/* play a move on a loop: pause at each end, lower slower than you lift */
let figAnim = null;
function playFigure(host, pid, o) {
  stopFigure();
  const pat = PATTERNS[pid] || PATTERNS.squat;
  if (pat.still || calm()) { host.innerHTML = figureSVG(pid, o, 1); return; }
  const vb = fitBox(pat, o), T = pat.tempo || [700, 1500, 700, 1100], tot = T.reduce((a, b) => a + b, 0);
  host.innerHTML = figureSVG(pid, o, 0);
  const live = $('.live', host), notes = $('.notes', host), ghost = $('.ghost', host), guides = $('.guides.top', host);
  let t0 = performance.now(), paused = false, pAt = 0, lastSide = -1;
  const step = now => {
    if (!host.isConnected) { figAnim = null; return; }
    if (!paused) {
      const t = (now - t0) % tot; let k;
      if (t < T[0]) k = 0; else if (t < T[0] + T[1]) k = ease((t - T[0]) / T[1]); else if (t < T[0] + T[1] + T[2]) k = 1; else k = 1 - ease((t - T[0] - T[1] - T[2]) / T[3]);
      const F = frameAt(pat, k, o);
      live.innerHTML = F.svg; notes.innerHTML = notesSVG(pat, k, o, F.J); if (o.onCue) o.onCue(noteOn(pat, k));
      if (guides && (pat.guides || []).some(g => g.angle)) guides.innerHTML = guidesSVG(pat, o, vb, F.J, k, 1);
      const side = k > .5 ? 1 : 0; if (side !== lastSide && ghost) { ghost.innerHTML = frameAt(pat, side ? 0 : 1, o).svg; lastSide = side; }
    }
    figAnim = requestAnimationFrame(step);
  };
  host.onclick = () => { paused = !paused; if (paused) pAt = performance.now(); else t0 += performance.now() - pAt; host.classList.toggle('paused', paused); };
  figAnim = requestAnimationFrame(step);
}
function stopFigure() { if (figAnim) cancelAnimationFrame(figAnim); figAnim = null; }

/* ---------------- the anatomy chart: one front and one back body, drawn as real muscle shapes ----------------
   Drawn on a 100 wide frame, centre line x = 50, floor at y = 216. Each list is the viewer's right half; the left half is its mirror. */
const MIRROR = pts => pts.map(p => [100 - p[0], p[1], p[2]]).reverse();
const BODY = {
  head:[[50, .6], [56.2, 2.2], [59.4, 7.4], [59.8, 13.4], [58.8, 18.6], [55.8, 23.2], [50, 25.8]],
  torso:[[50, 24], [54.6, 25.6], [55.8, 29.4], [61, 32.2], [66.8, 34], [71, 36.2], [70.4, 44], [68.8, 50.4], [68.6, 58], [67.2, 70], [64.8, 84], [66.4, 94], [67.8, 104], [64, 111], [57, 118.4], [50, 121]],
  uarm:[[66.4, 35.2], [72.4, 35.6], [77, 39.8], [78.8, 47.4], [79.6, 60], [79.2, 74], [77.8, 87], [75.4, 91.4], [72.6, 90.4], [71.2, 86], [70.2, 76], [69.2, 64], [68.4, 53], [67.4, 44]],
  farm:[[72, 87], [77.8, 86.4], [79.8, 96], [79.8, 106], [78.2, 120], [77.4, 126], [74.6, 126.4], [73.4, 118], [71.8, 104], [71.2, 94]],
  hand:[[74.2, 124.6], [77.8, 124.8], [79.6, 131], [79.2, 138], [76.8, 142], [74.4, 140.6], [73.4, 133]],
  thigh:[[59, 101], [67.8, 104], [69.4, 114], [68.6, 130], [65.8, 146], [63, 158], [61.6, 164], [55.2, 164], [54.2, 152], [52.6, 136], [51.2, 121], [54, 110]],
  shank:[[55, 158], [62.8, 158.6], [64.8, 168], [64.8, 180], [62.4, 194], [60.8, 206], [56.2, 206.4], [55.4, 198], [54, 186], [53.4, 172]],
  foot:[[55.8, 204.6], [60.8, 204.4], [63.4, 211], [62.8, 215.8], [54.6, 216], [53.6, 211]],
};
const PIV = {sho:[70.4, 41.4], elb:[75.2, 89], wr:[76, 125.4], hip:[59.4, 108], knee:[58.4, 161.4], ank:[58.2, 205.6], neck:[50, 27]};
/* muscles: [key, part, points (right half)] */
const MUS_F = [
  ['neck', 'torso', [[54.6, 24.4], [56.4, 25.8], [54.2, 30], [51.8, 33.4], [50.8, 32.6], [52.4, 28.6]]],
  ['traps', 'torso', [[55.2, 27.6], [60.2, 31], [66.4, 33.8], [60.4, 34.8], [55.6, 32.4]]],
  ['chest', 'torso', [[51, 36.4], [57.6, 35.4], [64.6, 36.2], [68.8, 40.4], [69.6, 46.2], [66.4, 51.8], [60.4, 55.4], [54.6, 55.6], [51.4, 52.6], [50.8, 44]]],
  ['lats', 'torso', [[64.4, 53.4], [68.2, 52.6], [68.4, 60], [66.8, 67], [64.6, 60.6]]],
  ['abs', 'torso', [[50.7, 57.6], [56.8, 58.4], [57.6, 70], [57.2, 84], [56, 96], [52.8, 106], [50.7, 107.6]]],
  ['obliques', 'torso', [[58.8, 58.8], [64.6, 62], [66.4, 70], [64.4, 82], [65.2, 92], [61, 98.4], [57.8, 95], [58.8, 82], [59.4, 70]]],
  ['hipflex', 'torso', [[57.6, 99.6], [61.8, 98.6], [64, 104], [59.6, 112.4], [55.6, 112.2], [56, 105]]],
  ['glutes', 'torso', [[66.4, 95.4], [67.8, 100], [67.4, 106.6], [65.4, 102]]],
  ['delts', 'uarm', [[66.6, 35.2], [71.8, 35.6], [76.6, 39.8], [78.4, 47.2], [77.4, 55.4], [74.4, 58], [71.8, 51.6], [69.2, 44], [66.2, 38.8]]],
  ['biceps', 'uarm', [[70.6, 54.6], [74.2, 57.6], [77.8, 62.6], [78.2, 72.6], [76.4, 82.6], [73.4, 85.6], [71.2, 78.4], [70, 66]]],
  ['forearms', 'farm', [[72, 91], [75.6, 89.6], [79.2, 95.6], [79.2, 106], [77.4, 118], [75.4, 121.4], [73.4, 112], [71.8, 100]]],
  ['quads', 'thigh', [[60.4, 109], [65, 106.4], [68.4, 114.4], [68.2, 128.4], [65.6, 142.4], [62.2, 153.4], [58.6, 156.4], [56, 152], [55, 140], [56.4, 124]]],
  ['quads', 'thigh', [[54.4, 141.6], [57.2, 144.6], [58.6, 153], [56.4, 157.6], [54.2, 153.4]]],
  ['adductors', 'thigh', [[51.6, 120], [55.4, 113.6], [57.4, 118.4], [55.2, 132], [53, 140.6], [51.8, 130]]],
  ['tibs', 'shank', [[59.4, 165.4], [62.2, 166.4], [63.4, 174.4], [62.2, 188], [59.8, 196.4], [58.8, 188], [58.8, 174]]],
  ['calves', 'shank', [[54.8, 165.4], [57.4, 166.4], [57.4, 178.4], [56, 188.4], [54.6, 180]]],
];
const MUS_B = [
  ['neck', 'torso', [[50.8, 18.8], [53.8, 19.6], [53.8, 24.6], [51, 25.8]]],
  ['traps', 'torso', [[50, 18.6], [53.8, 22.4], [55.6, 28], [63.6, 32.4], [70, 36.4], [62, 38.4], [56.2, 44.4], [53, 56.4], [50, 64]]],
  ['upperback', 'torso', [[53.8, 41], [60, 38.6], [66.8, 40.4], [69.4, 46], [66, 52], [59, 54.4], [54.4, 52]]],
  ['lats', 'torso', [[53.4, 56.6], [59, 55.4], [66.4, 52.8], [68.4, 58.4], [66.8, 70], [63.4, 82], [57.2, 90], [53.4, 87.6]]],
  ['lowback', 'torso', [[50.9, 65], [54.2, 64.4], [55.6, 78], [55.8, 92], [54, 100], [50.9, 100.4]]],
  ['obliques', 'torso', [[64.4, 82.6], [66.2, 86.4], [65.8, 94], [62.4, 92.4]]],
  ['glutes', 'torso', [[50.7, 100.6], [57, 97.4], [64.4, 99], [67.8, 106], [67.4, 115.6], [62.4, 120.6], [55.6, 121], [51, 118]]],
  ['reardelts', 'uarm', [[67.8, 35.6], [73.4, 37.4], [77.6, 43], [78.4, 51], [75.6, 55.6], [72.4, 50.2], [69, 42.4]]],
  ['triceps', 'uarm', [[70.4, 54.4], [74.4, 55.4], [78.4, 60.4], [78.6, 72.4], [77, 84.4], [73.8, 86.6], [71, 79.2], [69.8, 66.4]]],
  ['forearms', 'farm', [[72, 91], [75.6, 89.6], [79.2, 95.6], [79.2, 106], [77.4, 118], [75.4, 121.4], [73.4, 112], [71.8, 100]]],
  ['hams', 'thigh', [[53.6, 124.4], [58.4, 123], [64.4, 125.4], [66.8, 134], [65, 147.4], [61.6, 156.4], [58.4, 157.4], [55.6, 152], [53.4, 140]]],
  ['adductors', 'thigh', [[51.4, 121.4], [53.8, 124.6], [53.4, 138.4], [52.2, 143], [51.4, 134]]],
  ['calves', 'shank', [[55.2, 164.4], [58.6, 162.4], [62.2, 165.2], [64.2, 172.4], [63.4, 182.4], [60.4, 190.4], [58.2, 190.2], [55.4, 184.4], [54.2, 173.4]]],
];
/* fine lines that make it read as anatomy: centre line, collarbones, ab lines, kneecaps, shoulder blades, calf split */
const LINES_F = [
  ['torso', [[50, 33], [50, 57]]], ['torso', [[51.4, 33.4], [58, 32.6], [66, 34.6]]], ['torso', [[51, 66.2], [57.4, 66.6]]], ['torso', [[51, 75.4], [57.4, 75.8]]], ['torso', [[51, 85.4], [57, 85.8]]],
  ['torso', [[50, 57.6], [50, 106]]], ['torso', [[64, 104.4], [57, 114.6]]],
  ['thigh', [[55.6, 157.6], [58.4, 160.4], [61.4, 157.6]]],
];
const LINES_B = [
  ['torso', [[50, 25], [50, 112]]], ['torso', [[56, 44], [58.4, 50.4], [63.6, 52]]], ['torso', [[50.2, 110], [55, 117.6]]],
  ['shank', [[58.8, 166], [58.8, 186]]], ['thigh', [[59.4, 128], [59.6, 150]]],
];
const smoothPts = (pts, closed = true) => smooth(pts, closed);
const half = (pts, open) => open ? pts : pts.concat(MIRROR(pts));
/* turn a point about a pivot by deg (screen degrees: + turns clockwise on screen) */
const turn = (p, c, deg) => { const r = deg * Math.PI / 180, x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * Math.cos(r) - y * Math.sin(r), c[1] + x * Math.sin(r) + y * Math.cos(r)]; };
/* how each part moves: returns a function mapping rest points of that part (right side) to the pose */
function frontRig(P) {
  const lift = P.shr || 0, tilt = P.tilt || 0;
  const uaRot = -((P.ua ?? -84) + 84), faRot = -(((P.fa ?? P.ua ?? -84) - (P.ua ?? -84)) + 4.4);
  const thRot = -(P.legs || 0), shRot = P.kn || 0;
  const fo = P.fore ?? 1, foY = (p, c) => [p[0], c[1] + (p[1] - c[1]) * fo];
  const tf = {
    torso:p => { const w = clamp((Math.abs(p[0] - 50) - 4) / 12, 0, 1) * clamp((50 - p[1]) / 16, 0, 1); return [p[0], p[1] + lift * w]; },
    head:p => turn(p, PIV.neck, tilt),
    uarm:p => turn(foY([p[0], p[1] + lift], [PIV.sho[0], PIV.sho[1] + lift]), [PIV.sho[0], PIV.sho[1] + lift], uaRot),
    farm:p => { const e = tf.uarm(PIV.elb); return turn(add(e, sub2(foY(p, PIV.elb), PIV.elb)), e, uaRot + faRot); },
    thigh:p => turn(p, PIV.hip, thRot),
    shank:p => { const k = tf.thigh(PIV.knee); return turn(add(k, sub2([p[0], p[1]], PIV.knee)), k, thRot + shRot); },
  };
  tf.hand = tf.farm; tf.foot = tf.shank;
  /* drop the whole body so the lower foot stands on the floor */
  const lowest = Math.max(...BODY.foot.map(p => tf.foot(p)[1]));
  const dy = 216 - lowest;
  const out = {};
  Object.keys(tf).forEach(k => { out[k] = p => { const q = tf[k](p); return [q[0], q[1] + dy]; }; });
  out.dy = dy;
  return out;
}
/* one body, front or back; heat maps a muscle key to 'p' (worked hardest) or 's' (helps); rig moves the arms and legs */
function bodyArt(view, heat, rig, ox = 0, opts = {}) {
  const R = rig || frontRig({}), mus = view === 'back' ? MUS_B : MUS_F, lines = view === 'back' ? LINES_B : LINES_F;
  const sideFn = (part, side) => side > 0 ? (p => { const q = R[part](p); return [q[0] + ox, q[1]]; }) : (p => { const q = R[part](p); return [100 - q[0] + ox, q[1]]; });
  const shape = (part, side, pts, cls, attrs = '') => `<path class="${cls}"${attrs} d="${smoothPts(pts.map(sideFn(part, side)))}"/>`;
  const cls = k => heat[k] === 'p' ? 'mu hot' : heat[k] === 's' ? 'mu warm' : 'mu';
  const tag = k => opts.tags ? ` data-m="${k}"` : '';
  const o = [];
  /* arms behind when they cross the body are rare here, so: legs, torso, head, arms */
  [1, -1].forEach(s => { o.push(shape('thigh', s, BODY.thigh, 'sk') + shape('shank', s, BODY.shank, 'sk') + shape('foot', s, BODY.foot, 'sk')); });
  const torsoPts = BODY.torso.concat(MIRROR(BODY.torso)).map(p => { const q = R.torso(p); return [q[0] + ox, q[1]]; });
  o.push(`<path class="sk" d="${smoothPts(torsoPts)}"/>`);
  const headPts = BODY.head.concat(MIRROR(BODY.head)).map(p => { const q = R.head(p); return [q[0] + ox, q[1]]; });
  o.push(`<path class="sk" d="${smoothPts(headPts)}"/>`);
  if (view !== 'back') { const e = [[59.4, 11], [61.4, 12], [61, 17], [59, 18.4]]; [1, -1].forEach(s => o.push(shape('head', s, e, 'sk'))); }
  else { const hair = [[50, .4], [56.4, 2.2], [59.6, 7.6], [60, 14], [58, 19], [50, 20.6]]; o.push(`<path class="hair" d="${smoothPts(hair.concat(MIRROR(hair)).map(p => { const q = R.head(p); return [q[0] + ox, q[1]]; }))}"/>`); }
  if (view !== 'back') { const hair = [[50, .3], [56.4, 2], [59.8, 7.6], [58.6, 6.6], [54, 4.6], [50, 4.4]]; o.push(`<path class="hair" d="${smoothPts(hair.concat(MIRROR(hair)).map(p => { const q = R.head(p); return [q[0] + ox, q[1]]; }))}"/>`); }
  mus.filter(m => m[1] !== 'uarm' && m[1] !== 'farm').forEach(([k, part, pts]) => {
    if (k === 'traps' && view === 'back' || k === 'abs' || (k === 'neck' && view === 'back')) o.push(shape(part, 1, half(pts), cls(k), tag(k)));
    else [1, -1].forEach(s => o.push(shape(part, s, pts, cls(k), tag(k))));
  });
  lines.filter(l => l[0] !== 'uarm' && l[0] !== 'farm').forEach(([part, pts]) => [1, -1].forEach(s => { o.push(`<path class="ln" d="${smoothPts(pts.map(sideFn(part, s)), false)}"/>`); }));
  [1, -1].forEach(s => {
    o.push(shape('uarm', s, BODY.uarm, 'sk') + shape('farm', s, BODY.farm, 'sk') + shape('hand', s, BODY.hand, 'sk'));
    mus.filter(m => m[1] === 'uarm' || m[1] === 'farm').forEach(([k, part, pts]) => o.push(shape(part, s, pts, cls(k), tag(k))));
  });
  return o.join('');
}
/* where the joints end up, for notes and equipment */
function frontJoints(R) {
  const J = {};
  [['sho', 'uarm', PIV.sho], ['elb', 'uarm', PIV.elb], ['hand', 'farm', [76.4, 133]], ['hip', 'thigh', PIV.hip], ['knee', 'thigh', PIV.knee], ['ank', 'shank', PIV.ank]].forEach(([n, part, p]) => {
    J[n] = R[part](p); const q = R[part](p); J[n + '2'] = [100 - q[0], q[1]];
  });
  J.sho = [J.sho[0], J.sho[1] - 4];
  J.head = R.head([50, 12]); J.hip = R.torso([50, 106]);
  return J;
}
function frontFigure(P, heat) {
  const R = frontRig(P);
  return {svg:`<g class="fb">${bodyArt('front', heat, R)}</g>`, J:frontJoints(R)};
}
function frontEq(eq, J) {
  if (!eq) return '';
  if (eq === 'db') return dbell(J.hand, 6.2) + dbell(J.hand2, 6.2);
  if (eq === 'band') return `<line class="eq-band" x1="${f1(J.hand2[0])}" y1="${f1(J.hand2[1])}" x2="${f1(J.hand[0])}" y2="${f1(J.hand[1])}"/>`;
  return '';
}
/* the muscle chart on each exercise */
function muscleMap(m, m2) {
  const heat = {}; (m2 || []).forEach(k => { heat[k] = 's'; }); (m || []).forEach(k => { heat[k] = 'p'; });
  return `<svg class="mmap" viewBox="-2 -2 204 232" role="img" aria-label="Muscles worked"><g class="fb">${bodyArt('front', heat, null, 0, {tags:1})}${bodyArt('back', heat, null, 100, {tags:1})}</g>
    <text x="50" y="228" text-anchor="middle">FRONT</text><text x="150" y="228" text-anchor="middle">BACK</text></svg>`;
}

/* ---------------- form guides: what each move works and how to do it right ---------------- */
/* the muscles, with the names an anatomy book uses */
const MUSCLES = {
  quads:['Quads', 'Quadriceps femoris', 'Straighten the knee. They drive you up out of a squat.'],
  glutes:['Glutes', 'Gluteus maximus and medius', 'Open the hip and keep the knee tracking. The biggest muscle you own.'],
  hams:['Hamstrings', 'Biceps femoris, semitendinosus, semimembranosus', 'Bend the knee and pull the hip open. They brake every sprint and kick.'],
  adductors:['Adductors', 'Adductor magnus and longus', 'Pull the thighs together and help you out of a deep squat.'],
  hipflex:['Hip flexors', 'Iliopsoas and rectus femoris', 'Lift the knee. Tight ones pull on your low back when you sit all day.'],
  calves:['Calves', 'Gastrocnemius and soleus', 'Point the foot. They spring you off the ground.'],
  tibs:['Shins', 'Tibialis anterior', 'Lift the toes and guard the knee. Strong tibs mean tougher shins.'],
  abs:['Abs', 'Rectus abdominis and transversus abdominis', 'Brace the spine and pull the ribs to the hips.'],
  obliques:['Obliques', 'Obliquus externus and internus', 'Twist and resist twisting. Power for punches and kicks.'],
  lowback:['Low back', 'Erector spinae', 'Hold the spine straight under load.'],
  lats:['Lats', 'Latissimus dorsi', 'Pull the arm down and back. They give the back its width.'],
  upperback:['Upper back', 'Rhomboids and middle trapezius', 'Pull the shoulder blades together. Good posture lives here.'],
  traps:['Traps', 'Trapezius (upper)', 'Lift and steady the shoulder blades and the neck.'],
  chest:['Chest', 'Pectoralis major and minor', 'Push the arm forward and across the body.'],
  delts:['Shoulders', 'Deltoideus (front and side)', 'Lift the arm forward and out to the side.'],
  reardelts:['Rear shoulders', 'Deltoideus (rear) and rotator cuff', 'Pull the arm back and keep the shoulder joint healthy.'],
  biceps:['Biceps', 'Biceps brachii and brachialis', 'Bend the elbow and turn the palm up.'],
  triceps:['Triceps', 'Triceps brachii', 'Straighten the elbow. Two thirds of your upper arm.'],
  forearms:['Forearms', 'Forearm flexors and extensors', 'Close the hand and hold the wrist steady. Your grip.'],
  neck:['Neck', 'Sternocleidomastoid and splenius', 'Move and brace the head. A thick neck takes a hit better.'],
};
const mList = s => s ? s.split(' ').filter(Boolean) : [];
/* pattern, muscles worked hardest, muscles that help, extra cues, mistakes, more */
const F = (p, m, m2, c = [], x = [], more = {}) => Object.assign({p, m:mList(m), m2:mList(m2), c, x}, more);
const PAIN = 'Sharp pain, numbness or a joint that catches means stop that lift today. Burning muscles are fine. Pain in a joint is not.';
const FORM = {
  /* ---- the big three for you: squat, bench, row ---- */
  squat:F('squat', 'quads glutes', 'adductors lowback abs', [
    'Bar sits on the meat of your upper back, below the bony knob at the base of your neck. Hands just outside your shoulders.',
    'Feet a bit wider than your shoulders, toes out 15 to 30 degrees.',
    'Break at the hips and knees together and keep the bar over the middle of your foot the whole way.',
    'Drive up hard, chest and hips rising at the same speed.'],
    ['Knees caving in on the way up.', 'Heels coming off the floor.', 'Chest dropping so the squat turns into a good morning.', 'Bouncing out of the bottom with a loose back.'],
    {tall:'Long thighs push your hips back and your chest forward. That is your build, not bad form. Take a wider stance with your toes turned out more, and try small plates under your heels or squat shoes. Learn depth on a box squat at a height you own, and use goblet squats to open the hips.', alt:'goblet boxsquat fsquat legpress'}),
  bench:F('bench', 'chest triceps', 'delts lats', [
    'Eyes under the bar. Squeeze your shoulder blades together and down, and keep them pinned the whole set.',
    'Small arch, feet flat and pushing into the floor so your whole body is tight.',
    'Grip so your forearms point straight up at the bottom.',
    'Lower to the low chest, touch, then press back up toward your face.'],
    ['Elbows flared straight out to the sides.', 'Butt lifting off the bench.', 'Bouncing the bar off your chest.', 'Going heavy alone with no safety arms and no spotter.'],
    {tall:'Long arms mean a longer press. A slightly wider grip and a solid arch shorten it. Tuck the elbows to about 45 to 70 degrees to save your shoulders, and set the safety arms just under chest height.', alt:'dbbench floorpress pushup incline'}),
  row:F('rowbb', 'lats upperback', 'biceps reardelts lowback forearms', [
    'Hinge until your back is 20 to 45 degrees off the floor, knees soft. The flatter you go, the harder your low back works, so stay at the top of that range when it tires first.',
    'Pull the bar to your upper belly, elbows driving back past your body.',
    'Squeeze your shoulder blades together at the top, then lower under control.',
    'Brace your trunk like you are about to take a punch.'],
    ['Standing up taller every rep to cheat the weight.', 'Rounding the low back.', 'Yanking the bar with your hips.'],
    {tall:'A long torso puts more strain on your low back when you hinge. Start with Pendlay rows (the bar resets on the floor each rep) or chest-supported rows so your back rests while your lats work. Grip a little wider if your arms hit your thighs.', alt:'pendlay csrow sealrow dbrow'}),
  deadlift:F('hinge', 'glutes hams lowback', 'quads traps forearms lats', [
    'Bar over the middle of your foot, about an inch from your shins.',
    'Grip just outside your legs, then pull the slack out of the bar before it leaves the floor.',
    'Push the floor away and drag the bar up your legs.'],
    ['Hips shooting up first so your back does all the work.', 'Bar drifting out in front of you.', 'Leaning way back at the top.', 'Jerking the bar off the floor.'],
    {tall:'Long legs and arms put your hips higher than the textbook picture, which is fine. If the floor feels too far away, pull from blocks or use a trap bar while you build back.', alt:'trapdl rdl rackpull'}),
  ohp:F('ohp', 'delts triceps', 'traps abs upperback', [
    'Bar on your front shoulders, grip just outside them.',
    'Squeeze your glutes and brace your abs so you stand like a pillar.',
    'Pull your head back, press straight up, then push your head through once the bar passes your face.'],
    ['Leaning back so it turns into a standing bench press.', 'Pressing the bar out in front of you.'],
    {tall:'Long arms make the press travel farther. Keep reps clean and add weight in small jumps. Dumbbells and the landmine press are easier on the shoulders while you build back.', alt:'dbpress landmine pike'}),
  rdl:F('rdl', 'hams glutes', 'lowback forearms', ['Start standing. Unlock the knees a little and keep them there.', 'Push your hips back like closing a car door with your butt.'],
    ['Squatting the weight down.', 'Chasing the floor with a round back.'],
    {tall:'Long hamstrings let you reach far. Stop where your back stops being flat, not where the plates touch the floor.', alt:'slrdl goodmorning bridge'}),
  pullup:F('pullup', 'lats biceps', 'upperback forearms abs', ['Grip a bit wider than your shoulders.', 'Pull your elbows down into your back pockets.', 'Lower all the way to straight arms every rep.'],
    ['Kicking and swinging for reps.', 'Half reps that stop with bent arms.'],
    {tall:'Long arms mean a longer pull, so fewer reps at first is normal. Use a band or slow lowering from the top (negatives) and count only clean reps.', alt:'pulldown invrow chinup'}),

  /* ---- legs ---- */
  fsquat:F('fsquat', 'quads', 'glutes abs upperback', ['Bar rests on your front shoulders, fingertips just holding it.'], ['Elbows dropping so the bar rolls forward.'],
    {tall:'Front squats keep a long torso more upright, so they often feel better than back squats for tall lifters.', alt:'goblet squat'}),
  goblet:F('goblet', 'quads glutes', 'abs upperback adductors', ['Hold the weight against your chest like a big cup.', 'Push your knees out with your elbows at the bottom.'], ['Letting the weight pull you forward.'],
    {tall:'The best squat to relearn depth. The weight in front lets long legs sit down between the hips.', alt:'bwsquat squat'}),
  legpress:F('legpress', 'quads glutes', 'adductors', ['Feet shoulder width in the middle of the plate.'], ['Letting your low back peel off the pad at the bottom.', 'Slamming the knees straight.'], {alt:'squat hacksquat'}),
  bss:F('bss', 'quads glutes', 'adductors hams', ['Back foot laces down on the bench.', 'Front foot far enough out that the knee stays over the foot.'], ['Pushing off the back foot.'],
    {tall:'Long legs need a longer stance. Step out farther than feels normal.', alt:'lunge revlunge'}),
  lunge:F('lunge', 'quads glutes', 'adductors hams', ['Long steps, tall chest.'], ['Front knee caving in.'], {alt:'revlunge bss'}),
  stepup:F('stepup', 'quads glutes', 'hams calves', ['Whole foot on the box.'], ['Pushing off the bottom foot.'], {alt:'lunge bss'}),
  legext:F('legext', 'quads', '', ['Knee lines up with the machine hinge.'], ['Swinging the weight up.'], {alt:'sissy squat'}),
  bwsquat:F('bwsquat', 'quads glutes', 'adductors', ['Sit down between your heels.'], ['Heels lifting.'], {alt:'goblet'}),
  wallsit:F('wallsit', 'quads', 'glutes', ['Back flat on the wall.'], ['Hands pushing on the thighs.'], {alt:'horse'}),
  boxsquat:F('boxsquat', 'quads glutes', 'hams adductors lowback', ['Sit back onto the box, pause without relaxing, then drive up.', 'Start with a box that puts your thighs level with the floor.'], ['Crashing onto the box.', 'Rocking back to get up.'],
    {tall:'The box teaches long legs where depth is and makes every rep the same. Lower the box as your hips loosen up.', alt:'squat goblet'}),
  pausesquat:F('squat', 'quads glutes', 'adductors abs', ['Hold the bottom for two full seconds, stay tight, then drive.'], ['Relaxing in the pause.'],
    {tall:'Pauses build strength in the hole, where long-legged lifters usually stall.', alt:'squat boxsquat'}),
  hacksquat:F('squat', 'quads', 'glutes', ['Feet a little forward on the platform, back flat on the pad.'], ['Knees caving in.'], {eq:'', alt:'legpress squat'}),
  cossack:F('deepsquat', 'adductors quads', 'glutes hams', ['Shift side to side into one deep knee, the other leg straight with toes up.'], ['Heel of the bent leg lifting.'], {alt:'goblet splits'}),
  sissy:F('sissy', 'quads', 'abs', ['Hold something for balance. Rise onto your toes as your knees go forward.'], ['Bending at the hips.'], {alt:'legext revnordic'}),
  jumpsquat:F('bwsquat', 'quads glutes', 'calves', ['Quarter squat, explode, land soft and quiet.'], ['Landing with stiff legs.'], {alt:'boxjump'}),
  boxjump:F('stepup', 'quads glutes', 'calves', ['Jump up, land soft in a squat, step down.', 'Pick a box you clear easily.'], ['Jumping down every rep. It beats up your Achilles.'], {eq:'', alt:'jumpsquat'}),
  revlunge:F('lunge', 'quads glutes', 'hams', ['Step back, drop the back knee, drive through the front heel.'], ['Front knee shooting past the toes with the heel up.'], {alt:'lunge bss'}),
  horse:F('horse', 'quads adductors', 'glutes', ['Feet wide and parallel, sink until the thighs are near level.'], ['Knees caving in.'], {alt:'wallsit deepsquat'}),
  revnordic:F('revnordic', 'quads', 'hipflex abs', ['Kneel tall, lean back in a straight line from knees to head, then come back.'], ['Folding at the hips.'], {alt:'sissy legext'}),

  /* ---- hamstrings and glutes ---- */
  hipthrust:F('thrust', 'glutes', 'hams', ['Upper back on the bench edge, chin tucked.'], ['Arching the low back at the top.'], {alt:'bridge'}),
  legcurl:F('legcurl', 'hams', 'calves', ['Hips pressed into the pad.'], ['Lifting the hips to cheat.'], {alt:'nordic'}),
  bridge:F('bridge', 'glutes', 'hams', ['Push through your heels.'], ['Arching the low back.'], {alt:'hipthrust'}),
  nordic:F('nordic', 'hams', 'glutes', ['Use your hands to catch yourself and push back up.'], ['Bending at the hips to make it easier.'], {alt:'legcurl rdl'}),
  kbswing:F('swing', 'glutes hams', 'lowback abs forearms', ['Hike the bell back between your legs, then snap your hips.', 'Arms are ropes. The hips do the lifting.'], ['Squatting the swing.', 'Lifting the bell with your arms.'], {alt:'rdl'}),
  trapdl:F('trapdl', 'glutes quads hams', 'lowback traps forearms', ['Stand in the middle of the bar, handles in line with your ankles.', 'Push the floor away and stand tall.'], ['Hips shooting up first.'],
    {tall:'The trap bar is the friendliest deadlift for long legs. Use the high handles at first if the low ones feel far away.', alt:'deadlift rackpull'}),
  sumo:F('hinge', 'glutes adductors quads', 'hams lowback forearms', ['Wide stance, toes out, hands straight down inside the knees.', 'Spread the floor apart with your feet.'], ['Knees caving in.', 'Hips too high so it turns into a stiff-leg pull.'],
    {tall:'Sumo shortens the pull for long legs. Many tall lifters pull more this way.', alt:'deadlift trapdl'}),
  goodmorning:F('gm', 'hams lowback', 'glutes', ['Light weight. Hinge with a flat back until you feel a stretch.'], ['Rounding the back.', 'Going heavy too soon.'], {alt:'rdl'}),
  slrdl:F('slrdl', 'hams glutes', 'abs', ['Hips stay square to the floor.'], ['Twisting the hip open.'], {alt:'rdl'}),

  /* ---- calves and shins ---- */
  calf:F('calf', 'calves', '', ['Pause at the bottom stretch, pause at the top.'], ['Bouncing.'], {alt:'scalf'}),
  scalf:F('scalf', 'calves', '', ['Full stretch, full squeeze.'], ['Half reps.'], {alt:'calf'}),
  tibraise:F('tib', 'tibs', '', ['Back on a wall, heels forward. Lift your toes as high as they go.'], ['Rocking your hips.'], {alt:'tibbar'}),
  tibbar:F('tib', 'tibs', '', ['Start with a few pounds. Shins take months to get strong.'], ['Too much weight too soon.'], {alt:'tibraise'}),
  shinroll:F('shinroll', 'tibs', '', ['Roll a smooth bottle or pin up and down the shin with light pressure.', 'Build up slowly over weeks. Bone grows stronger with steady, gentle loading (Wolff\'s law).'], ['Pounding the shins hard.', 'Training through bruises or sharp pain.'], {alt:'tibraise shinkick'}),
  shinkick:F('kick', 'tibs hams', 'abs obliques', ['Light kicks on a soft bag first. Add power over months.'], ['Full power on a hard bag before your shins are ready.'], {alt:'kicks shinroll'}),

  /* ---- chest ---- */
  incline:F('incline', 'chest delts', 'triceps', ['Bench at 30 to 45 degrees.'], ['Bench too steep so it becomes a shoulder press.'], {alt:'inclinedb bench'}),
  dbbench:F('bench', 'chest triceps', 'delts', ['Dumbbells let each shoulder find its own path.'], ['Clanking the bells together at the top.'], {eq:'db', alt:'bench pushup'}),
  pushup:F('pushup', 'chest triceps', 'delts abs', ['Hands under the shoulders, body stiff from heel to head.'], ['Hips sagging.', 'Elbows flared straight out.'], {alt:'knuckle bench'}),
  dips:F('dips', 'chest triceps', 'delts', ['Lean forward a little for chest, stay upright for triceps.'], ['Dropping so deep it hurts the front of the shoulder.'], {alt:'benchdip pushup'}),
  fly:F('fly', 'chest', 'delts', ['Soft elbows, big hug.'], ['Going so deep the shoulders hurt.'], {alt:'dbbench'}),
  knuckle:F('pushup', 'chest triceps', 'forearms', ['Fists on a mat, weight on the first two knuckles, wrists straight.'], ['Bent wrists.'], {alt:'pushup knuckleplank'}),
  floorpress:F('floorpress', 'chest triceps', 'delts', ['Pause when the upper arms touch the floor.'], ['Bouncing the elbows off the floor.'],
    {tall:'The floor stops long arms at a safe depth. A great way to bench again while the shoulders get used to load.', alt:'bench'}),
  inclinedb:F('incline', 'chest delts', 'triceps', ['Press up and slightly in.'], ['Arching off the bench.'], {eq:'db', alt:'incline'}),
  fingertip:F('pushup', 'chest forearms', 'triceps', ['Fingers spread and slightly bent. Start on your knees.'], ['Fingers collapsing flat.'], {alt:'pushup'}),
  clappush:F('pushup', 'chest triceps', 'delts', ['Push hard enough to leave the floor, land with soft elbows.'], ['Landing on locked arms.'], {alt:'pushup'}),
  declinepush:F('pushup', 'chest delts', 'triceps', ['Feet on a bench, body still in one straight line.'], ['Hips piking up.'], {alt:'pushup'}),
  cgbench:F('bench', 'triceps chest', 'delts', ['Hands about shoulder width, elbows close.'], ['Hands so close the wrists bend.'], {alt:'bench skull'}),

  /* ---- shoulders ---- */
  dbpress:F('dbpress', 'delts triceps', 'traps', ['Press up and slightly in.'], ['Arching the low back.'], {alt:'ohp arnold'}),
  lateral:F('lateral', 'delts', 'traps', ['Lead with the elbows, stop at shoulder height.'], ['Swinging the weights up.'], {alt:'facepull'}),
  facepull:F('facepull', 'reardelts upperback', 'traps', ['Pull the rope to your forehead and spread it apart.'], ['Leaning back.'], {alt:'pullapart reardelt'}),
  pike:F('pike', 'delts triceps', 'traps', ['Hips high, head goes in front of the hands.'], ['Dropping the hips into a push-up.'], {alt:'hspu dbpress'}),
  arnold:F('dbpress', 'delts', 'triceps', ['Start palms facing you, turn them out as you press.'], ['Rushing the turn.'], {alt:'dbpress'}),
  landmine:F('landmine', 'delts chest', 'triceps abs', ['Press up and forward along the bar\'s arc.'], ['Twisting the torso.'],
    {tall:'Easy on the shoulders and a good first press after a long break.', alt:'ohp dbpress'}),
  reardelt:F('ytw', 'reardelts upperback', 'traps', ['Light weights, slow, squeeze at the top.'], ['Swinging with the back.'], {alt:'facepull pullapart'}),
  pullapart:F('pullapart', 'reardelts upperback', 'traps', ['Straight arms, pull the band to your chest.'], ['Shrugging up.'], {alt:'facepull'}),
  hspu:F('hspu', 'delts triceps', 'traps abs', ['Against a wall. Learn pike push-ups first.', 'Hands a bit wider than shoulders, head comes down in front of them.'], ['Dropping onto your head.'], {alt:'pike'}),
  ytw:F('ytw', 'reardelts upperback', 'traps', ['Thumbs up for the Y, thumbs up for the T, elbows bent for the W.'], ['Using momentum.'], {alt:'facepull'}),

  /* ---- back ---- */
  chinup:F('pullup', 'lats biceps', 'upperback forearms', ['Palms facing you, shoulder width.'], ['Half reps.'], {alt:'pullup pulldown'}),
  pulldown:F('pulldown', 'lats', 'biceps upperback', ['Lean back a little, pull to the top of your chest.'], ['Pulling behind the neck.'], {alt:'pullup'}),
  dbrow:F('dbrow', 'lats upperback', 'biceps reardelts', ['Pull the bell to your hip, not your chest.'], ['Twisting to lift it.'], {alt:'row csrow'}),
  cablerow:F('cablerow', 'lats upperback', 'biceps', ['Sit tall, pull to your belly.'], ['Rocking back and forth.'], {alt:'row'}),
  invrow:F('invrow', 'upperback lats', 'biceps abs', ['Lower the bar or bend your knees to make it easier.'], ['Hips sagging.'], {alt:'row pullup'}),
  shrug:F('shrug', 'traps', 'forearms', ['Straight up to the ears, hold, straight down.'], ['Rolling the shoulders.'], {alt:'farmer'}),
  backext:F('backext', 'lowback glutes', 'hams', ['Pad just below the hip bones.'], ['Swinging up past straight.'], {alt:'goodmorning'}),
  pendlay:F('pendlay', 'lats upperback', 'lowback hams biceps', ['Back near flat to the floor. Every rep starts from a dead stop on the floor.'], ['Standing up as you pull.'],
    {tall:'The best barbell row for a long back: the bar resets each rep, so your low back gets a breather.', alt:'row csrow'}),
  csrow:F('csrow', 'lats upperback', 'biceps reardelts', ['Chest stays on the pad the whole set.'], ['Lifting the chest to cheat.'],
    {tall:'Takes your low back out of it completely. Great while you build back.', alt:'row sealrow'}),
  sealrow:F('sealrow', 'lats upperback', 'biceps reardelts', ['Lie on a high bench, pull the bar up to the bench.'], ['Kicking the legs.'], {alt:'csrow'}),
  tbarrow:F('rowbb', 'lats upperback', 'biceps lowback', ['Chest up, pull the handle to your chest.'], ['Rounding the back.'], {alt:'row'}),
  rackpull:F('rack', 'traps upperback glutes', 'lowback forearms', ['Bar starts just below the knee in a rack.'], ['Leaning back at the top.'], {alt:'deadlift'}),
  muscleup:F('muscleup', 'lats chest triceps', 'biceps abs', ['Pull high and fast to your belly, then roll over the bar.', 'Build strict pull-ups and dips first.'], ['Kipping with a bent body before you are ready.'], {alt:'pullup dips'}),
  ropeclimb:F('ropeclimb', 'lats biceps forearms', 'abs', ['Pinch the rope between your feet to stand up on it.'], ['Arms only.'], {alt:'pullup towelhang'}),

  /* ---- arms ---- */
  curl:F('curl', 'biceps', 'forearms', ['Elbows pinned at your sides.'], [], {alt:'hammer preacher'}),
  hammer:F('curl', 'biceps forearms', '', ['Thumbs up the whole time.'], ['Swinging.'], {alt:'curl zottman'}),
  pushdown:F('pushdown', 'triceps', '', ['Elbows pinned, squeeze at the bottom.'], ['Leaning over the bar.'], {alt:'skull'}),
  skull:F('skull', 'triceps', '', ['Lower behind your forehead, elbows pointing up.'], ['Elbows flaring out.'], {alt:'pushdown ohtri'}),
  preacher:F('preacher', 'biceps', 'forearms', ['Armpits snug on the pad.'], ['Dropping fast at the bottom. It strains the elbow.'], {alt:'curl'}),
  ohtri:F('ohtri', 'triceps', '', ['Elbows point up and stay close to your head.'], ['Arching the low back.'], {alt:'skull'}),
  benchdip:F('benchdip', 'triceps', 'chest delts', ['Hands on the bench edge, butt close to it.'], ['Going so low the shoulders hurt.'], {alt:'dips'}),
  zottman:F('curl', 'biceps forearms', '', ['Curl palms up, turn palms down at the top, lower slowly.'], ['Rushing the way down.'], {alt:'hammer'}),

  /* ---- grip ---- */
  hang:F('hang', 'forearms', 'lats', ['Active shoulders: pull them slightly down from your ears.'], [], {alt:'towelhang'}),
  hangboard:F('hang', 'forearms', 'lats', ['Big edges first. Fingers and tendons need months.'], ['Small edges too soon.'], {alt:'hang'}),
  farmer:F('carry', 'forearms traps', 'abs glutes', [], ['Leaning to one side.'], {eq:'db', alt:'suitcase'}),
  wristcurl:F('wrist', 'forearms', '', ['Forearms on your thighs, let the bar roll to your fingers.'], [], {alt:'rwrist wristroller'}),
  rwrist:F('wrist', 'forearms', '', ['Light weight. The back of the forearm is weaker.'], [], {alt:'wristcurl'}),
  pinch:F('carry', 'forearms', '', ['Pinch two smooth plates together, fingers on one side, thumb on the other.'], [], {eq:'db', alt:'farmer'}),
  wristroller:F('rollerwr', 'forearms', 'delts', ['Roll the weight up, then down slowly. Both directions.'], ['Shrugging.'], {alt:'wristcurl'}),
  ricebucket:F('bucket', 'forearms', '', ['Open, close, twist and grab in a bucket of rice.'], [], {alt:'gripper'}),
  gripper:F('grip', 'forearms', '', ['Full close, hold a second.'], [], {alt:'ricebucket'}),
  towelhang:F('hang', 'forearms lats', '', ['Towel over the bar, grab each end.'], [], {alt:'hang ropeclimb'}),
  knuckleplank:F('fistplank', 'forearms abs', 'chest', ['On a mat or carpet first. Build time before you go to a harder floor.'], ['Bent wrists.', 'Rushing to hard surfaces.'], {alt:'knuckle plank'}),

  /* ---- core ---- */
  plank:F('plank', 'abs', 'glutes delts', [], ['Hips sagging or piking.'], {alt:'hollow deadbug'}),
  sideplank:F('plank2', 'obliques', 'glutes', ['Body in one line from head to feet.'], ['Hips dropping.'], {alt:'copenhagen'}),
  hlr:F('hlr', 'abs hipflex', 'forearms', ['Curl the pelvis up, not just the legs.'], ['Swinging.'], {alt:'lsit vup'}),
  abwheel:F('abwheel', 'abs', 'lats', ['Start from your knees and only roll as far as you control.'], ['Low back sagging.'], {alt:'plank'}),
  crunch:F('crunch', 'abs', '', [], ['Yanking on your neck.'], {alt:'deadbug'}),
  twist:F('twist', 'obliques', 'abs', ['Turn the ribs, not just the arms.'], [], {alt:'woodchop'}),
  lsit:F('lsit', 'abs hipflex', 'triceps', ['Tuck the knees first.'], [], {alt:'hlr'}),
  hollow:F('hollow', 'abs', 'hipflex', ['Low back glued to the floor.'], ['Back peeling up.'], {alt:'deadbug'}),
  deadbug:F('deadbug', 'abs', 'hipflex', ['Opposite arm and leg, slow.'], [], {alt:'hollow'}),
  climbers:F('climbers', 'abs hipflex', 'delts', [], ['Hips bouncing high.'], {alt:'plank'}),
  pallof:F('pallof', 'obliques abs', '', ['Stand side-on to the band, press straight out and do not let it turn you.'], [], {alt:'suitcase'}),
  copenhagen:F('plank2', 'adductors obliques', '', ['Top leg on a bench, start with the knee on it.'], [], {alt:'sideplank'}),
  dragonflag:F('dragonflag', 'abs', 'lats', ['Grip behind your head, lower as one stiff piece.'], ['Bending at the hips.'], {alt:'hollow abwheel'}),
  getup:F('getup', 'delts abs', 'glutes obliques', ['Learn it with a shoe balanced on your fist before using a weight.', 'Start on your back, bell arm straight up, the knee on that side bent, the other arm and leg out on the floor.', 'Punch up and roll onto your elbow, then onto your hand. The drawing shows this first part.', 'Lift the hips, sweep the straight leg back under you into a half kneel, then stand.', 'Reverse every step slowly to lie back down. That is one rep.'], ['Looking away from the weight.', 'Bending the bell arm.', 'Rushing the steps.'], {eq:'db1', alt:'suitcase'}),
  suitcase:F('carry', 'obliques forearms', 'abs', ['One heavy bell, walk tall without leaning.'], ['Leaning to the side.'], {eq:'db1', alt:'farmer'}),
  vup:F('vup', 'abs hipflex', '', ['Reach for your toes at the top.'], ['Flopping down.'], {alt:'hollow'}),
  woodchop:F('chop', 'obliques', 'delts abs', ['Turn through the hips and chest together.'], ['Pulling with only the arms.'], {alt:'pallof'}),

  /* ---- neck ---- */
  neckcurl:F('necklie', 'neck', '', ['Lie face up, head off the bench. Bring the chin to the chest slowly.', 'Start with no weight. Add a folded towel and small plate over weeks.'], ['Jerking the head.', 'Going heavy fast.'], {alt:'neckext neckside'}),
  neckext:F('neckext', 'neck traps', '', ['Lie face down, head off the bench, lift the head up slowly.'], ['Cranking the head far back.'], {alt:'neckcurl'}),
  neckside:F('neckside', 'neck', 'traps', ['Ear toward the shoulder, slow and short.'], ['Twisting.'], {alt:'neckcurl'}),
  neckharness:F('harness', 'neck traps', '', ['Very light at first. Small range, slow, no jerks.'], ['Heavy weight before months of light work.'], {alt:'neckext'}),

  /* ---- cardio and fighting ---- */
  run:F('run', 'quads hams calves', 'glutes', ['Easy pace you can talk at for most runs.'], ['Overstriding with a hard heel strike.'], {alt:'walk bike'}),
  walk:F('walk', 'calves quads', 'glutes', [], [], {alt:'hike'}),
  bike:F('bike', 'quads', 'calves hams', ['Seat high enough that the knee is only slightly bent at the bottom.'], [], {alt:'airbike'}),
  rower:F('rowerg', 'lats quads', 'hams biceps', ['Legs, then back, then arms. Reverse on the way back.'], ['Pulling with the arms first.'], {alt:'bike'}),
  rope:F('rope', 'calves', 'delts', ['Small hops on the balls of your feet.'], [], {alt:'run'}),
  stairs:F('stepup', 'quads glutes', 'calves', ['Stand tall, light hands on the rails.'], ['Leaning on the rails.'], {eq:'', alt:'stepup'}),
  swim:F('swim', 'lats delts', 'abs', [], [], {alt:'rower'}),
  climb:F('hang', 'forearms lats', 'abs biceps', ['Use your legs. Arms tire long before the legs.'], [], {alt:'ropeclimb'}),
  bag:F('fight', 'delts obliques', 'calves abs', ['Turn the hip and the back foot into every punch.', 'Wrap your hands.'], ['Dropping the hands after a punch.'], {alt:'shadow padwork'}),
  shadow:F('fight', 'delts obliques', 'calves', ['Hands up, chin down, move between punches.'], [], {alt:'bag'}),
  burpee:F('burpee', 'chest quads', 'abs delts', [], ['Sagging in the push-up.'], {alt:'climbers'}),
  sprint:F('run', 'hams glutes quads', 'calves', ['Warm up well first. Short sprints, full rest.'], ['Sprinting cold.'], {alt:'sled'}),
  sled:F('sled', 'quads glutes', 'calves abs', ['Low angle, drive with short powerful steps.'], ['Standing up tall.'], {alt:'sprint'}),
  sledge:F('sledge', 'obliques lats', 'forearms delts abs', ['Slide the top hand down as you swing. Switch sides.'], ['Swinging with only the arms.'], {eq:'hammer', alt:'woodchop'}),
  kicks:F('kick', 'glutes hipflex obliques', 'hams calves', ['Turn the standing foot and hip over.'], ['Leaning back too far.'], {alt:'shinkick'}),
  padwork:F('fight', 'delts obliques', 'calves', ['Snap the punch back to your face.'], [], {alt:'bag'}),
  sparring:F('fight', 'delts obliques', 'calves abs', ['Gloves, mouth guard and a partner you trust. Go light.'], [], {alt:'shadow'}),
  kata:F('fight', 'obliques quads', 'delts', ['Sharp stances, full breaths, every move on purpose.'], [], {alt:'shadow horse'}),
  battlerope:F('battle', 'delts', 'abs forearms', [], ['Standing up tall.'], {alt:'rope'}),
  airbike:F('bike', 'quads delts', 'calves', [], [], {alt:'bike'}),
  hike:F('walk', 'quads glutes', 'calves', [], [], {alt:'walk'}),

  /* ---- mobility ---- */
  deepsquat:F('deepsquat', 'adductors glutes', 'calves', ['Hold something if you need to. Breathe and let the hips drop.'], [], {tall:'Long femurs fight this one. Heels on a small plate is fine at first.', alt:'goblet anklerock'}),
  couch:F('couch', 'hipflex quads', '', ['Back knee near the wall, shin up it. Squeeze the glute on that side.'], ['Arching the low back.'], {tall:'Tall lifters with desk or kitchen hours usually have tight hip flexors. This one pays off in the squat.', alt:'pigeon'}),
  pigeon:F('pigeon', 'glutes', 'hipflex', [], ['Twisting the hips.'], {alt:'ninety'}),
  hipair:F('airplane', 'glutes', 'adductors abs', ['Hold a wall, open and close the hip slowly.'], [], {alt:'ninety'}),
  thoracic:F('roller', 'upperback', 'lats', ['Roller under the mid back, hands behind your head.'], ['Rolling the low back.'], {tall:'A long spine often stiffens in the middle. This helps the bar sit right in the squat.', alt:'catcow'}),
  anklerock:F('ankle', 'calves', 'tibs', ['Heel stays down as the knee travels past the toes.'], [], {tall:'More ankle bend lets long legs squat more upright.', alt:'deepsquat'}),
  splits:F('splits', 'adductors hams', '', ['Ease in. Never bounce.'], [], {alt:'cossack'}),
  dislocates:F('dislocate', 'reardelts delts', 'upperback', ['Wide grip on a band or stick, arms straight over and back.'], ['Grip too narrow.'], {alt:'pullapart'}),
  ninety:F('ninety', 'glutes adductors', 'hipflex', ['Switch the knees side to side with a tall chest.'], [], {alt:'pigeon'}),
  catcow:F('catcow', 'lowback abs', 'upperback', ['Breathe in as you arch, out as you round.'], [], {alt:'thoracic'}),
};
/* exercises you add yourself get a guide from their muscle group */
const GROUP_FORM = {quads:['bwsquat', 'quads glutes'], hams:['rdl', 'hams glutes', 'lowback'], calves:['calf', 'calves'], chest:['pushup', 'chest', 'triceps delts'],
  back:['dbrow', 'lats upperback', 'biceps'], shoulders:['dbpress', 'delts', 'triceps'], arms:['curl', 'biceps triceps', 'forearms'], grip:['grip', 'forearms'],
  core:['plank', 'abs obliques'], cardio:['run', 'quads hams', 'calves'], neck:['necklie', 'neck', 'traps'], tibs:['tib', 'tibs'], mob:['deepsquat', 'glutes adductors', 'hams']};
function formOf(id) {
  if (FORM[id]) return FORM[id];
  const e = exById(id), g = GROUP_FORM[e.g] || GROUP_FORM.core;
  return F(g[0], g[1], g[2] || '', [], [], {eq:''});
}

/* coming back: where to start, from the old best you entered (worked out on this phone, never stored anywhere else) */
function comebackLine(e) {
  if (e.type !== 'w' || !e.bar) return '';
  const o = S.old[e.id];
  if (!o || !o.w) return `<div class="tip"><b>🔁 Coming back</b><p>Start with a weight you could lift for 10 easy reps. Do 3 sets of 5 to 8 and stop two or three reps before you would fail. Add a little each week the reps look clean.</p></div>`;
  const kg = U() === 'kg', step = kg ? 2.5 : 5, bar = kg ? 20 : 45;
  const max = (+o.r || 1) <= 1 ? +o.w : e1rm(o), start = Math.max(bar, Math.round(max * .5 / step) * step);
  return `<div class="tip"><b>🔁 Coming back</b><p>Your old best: ${esc(setText(e, o))}. Start around <b>${nice(start)} ${esc(U())}</b> for 3 sets of 5 to 8, stopping two or three reps before you would fail. Add ${step} ${esc(U())} each week the reps look clean. Muscle remembers. It comes back faster than it was built.</p></div>`;
}

/* trainer's notes: breathing, speed, sets and when to go up, by the kind of exercise */
function howTo(e) {
  const g = e.g, kind = e.type === 'c' ? 'cardio' : g === 'mob' ? 'mob' : e.type === 't' ? 'hold' : ['neck', 'tibs', 'grip'].includes(g) ? 'tissue' : e.bar ? 'big' : e.type === 'b' ? 'bw' : 'acc';
  const up = U() === 'kg' ? '2.5 kg' : '5 lb', upS = U() === 'kg' ? '1 to 2 kg' : '2.5 to 5 lb';
  const T = {
    big:[['Breathe', 'Big breath into your belly before each rep and brace like you are about to be punched. Breathe out at the top, then reset.'],
      ['Speed', 'Lower in about 2 seconds under control, then drive up hard. The bar slows down on its own when it gets heavy.'],
      ['Sets', 'Strength: 3 to 5 sets of 3 to 6, resting 2 to 3 minutes. Size: 3 to 4 sets of 6 to 10, resting about 2 minutes.'],
      ['Go up', `When every set hits the top of your reps with clean form, add ${up} next time. Leave 1 or 2 reps in the tank on most sets.`]],
    acc:[['Breathe', 'Out on the hard part, in on the way back.'], ['Speed', 'Up in 1 to 2 seconds, down in 2 to 3. The slow lowering builds the most muscle.'],
      ['Sets', '2 to 4 sets of 8 to 15, resting 60 to 90 seconds. The last reps should be hard but clean.'], ['Go up', `Add reps first. Once you hit 15 clean, add ${upS} and drop back to 8 to 10.`]],
    bw:[['Breathe', 'Out on the hard part, in on the way back.'], ['Speed', 'Smooth and controlled, a short pause at the hardest point.'],
      ['Sets', '3 to 4 sets, stopping 1 or 2 reps before your form breaks. Rest 60 to 120 seconds.'], ['Go up', 'Add reps, then slow the lowering, then add a backpack or plate. Your body weight counts in your XP.']],
    hold:[['Breathe', 'Slow steady breaths through the nose. Never hold your breath through a hold.'], ['Sets', '2 to 4 holds, resting as long as the hold lasted.'],
      ['Go up', 'Add 5 to 10 seconds a week. Past a minute, make it harder instead of longer.']],
    tissue:[['Start light', 'Tendons, bone and the small neck and shin muscles adapt slower than big muscle. Start lighter than feels needed.'],
      ['Sets', '2 to 3 sets of 15 to 25 slow reps, 2 or 3 times a week.'], ['Go up', `Add a little every 1 to 2 weeks, never through sharp pain. Soreness is fine. Pain is a stop.`]],
    mob:[['Breathe', 'Long slow breaths out. Each breath out, ease a little deeper.'], ['Sets', 'Hold 30 to 60 seconds, or 8 to 10 slow reps, 2 to 3 rounds. Daily is fine.'],
      ['Go up', 'Range comes over weeks. Stretch to tension, never to pain.']],
    cardio:[['Breathe', 'Easy days: a pace you could talk through. Hard days: short bursts, full recovery between.'], ['Sets', 'Most weeks: 2 or 3 easy sessions of 20 to 40 minutes, and at most 1 hard one.'],
      ['Go up', 'Add about 10% more time a week. Your XP rewards going longer than usual.']],
  }[kind];
  return `<div class="howto"><b>📋 Trainer's notes</b><dl>${T.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>`;
}
function formSheet(id) {
  const e = exById(id), Fm = formOf(id), pat = PATTERNS[Fm.p] || PATTERNS.squat;
  const notes = pat.notes || [];
  const o = {m:Fm.m, m2:Fm.m2, eq:Fm.eq};
  const chip = k => MUSCLES[k] ? `<button type="button" class="mchip${Fm.m.includes(k) ? ' hot' : ''}" data-mus="${k}">${esc(MUSCLES[k][0])}</button>` : '';
  const alts = mList(Fm.alt).filter(a => a !== id && EXB.some(x => x.id === a));
  const sh = openSheet(`<h2>🎯 ${esc(e.name)}</h2><p class="muted">${Fm.m.map(k => MUSCLES[k] ? esc(MUSCLES[k][0]) : '').filter(Boolean).join(' · ')}</p>
    <div class="figbox" id="figHost" aria-label="Tap to pause"></div>
    <p class="fig-hint muted">${pat.still ? 'Hold this position.' : 'Tap the drawing to pause. The faint figure is the other end of the move.'}</p>
    ${notes.length ? `<ol class="cues">${notes.map((n, i) => `<li data-n="${i}"><span class="cn">${i + 1}</span>${esc(n.t)}</li>`).join('')}</ol>` : ''}
    ${Fm.c.length ? `<ul class="cues more">${Fm.c.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    ${howTo(e)}
    ${pat.bad || Fm.x.length ? `<div class="avoid"><b>✗ Don't</b>${pat.bad ? `<div class="avoid-fig">${badSVG(Fm.p, o)}<span>${esc(pat.bad.t)}</span></div>` : ''}${Fm.x.length ? `<ul>${Fm.x.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>` : ''}
    ${Fm.tall ? `<div class="tip tall"><b>📏 Built tall</b><p>${esc(Fm.tall)}</p></div>` : ''}
    ${comebackLine(e)}
    <div class="lbl">What it works</div>
    <div class="mapwrap">${muscleMap(Fm.m, Fm.m2)}</div>
    <div class="mchips">${Fm.m.map(chip).join('')}${Fm.m2.map(chip).join('')}</div>
    <div class="mus-info" id="musInfo">${Fm.m[0] && MUSCLES[Fm.m[0]] ? musInfo(Fm.m[0]) : ''}</div>
    ${alts.length ? `<div class="lbl">Easier or swap-in options</div><div class="mchips">${alts.map(a => `<button type="button" class="mchip alt" data-alt="${a}">${esc(exById(a).name)}</button>`).join('')}</div>` : ''}
    <p class="pain muted">⚠️ ${esc(PAIN)}</p>
    <button type="button" class="btn ghost" data-a="hist">📈 History and records</button>`, {onClose:stopFigure, cls:'form'});
  const host = $('#figHost', sh);
  const lis = $$('.cues li[data-n]', sh);
  playFigure(host, Fm.p, Object.assign({}, o, {onCue:on => lis.forEach((li, i) => li.classList.toggle('on', !!on[i]))}));
  if (pat.still || calm()) lis.forEach(li => li.classList.add('on'));
  sh.onclick = async ev => {
    const b = ev.target.closest('[data-mus],[data-alt],[data-a]'); if (!b) return;
    if (b.dataset.mus) { $('#musInfo', sh).innerHTML = musInfo(b.dataset.mus); $$('.mchip', sh).forEach(c => c.classList.toggle('sel', c === b)); return; }
    if (b.dataset.alt) { stopFigure(); formSheet(b.dataset.alt); return; }
    if (b.dataset.a === 'hist') { stopFigure(); exHistory(id); }
  };
}
const musInfo = k => `<b>${esc(MUSCLES[k][0])}</b> <i>${esc(MUSCLES[k][1])}</i><br>${esc(MUSCLES[k][2])}`;


// tiny hook for tests
window.__forge = {get S() { return S; }, set S(v) { S = v; }, normalize, parsePlan, matchEx, score, e1rm, bestScore, bestSet, histFor, levelOf, xpFor, weekStreak, bestWeekStreak, weekCount,
  credits, statLevel, evaluate, goalProgress, coachLines, startWorkout, finishWorkout, checkSet, addExercise, curPlan, nextDay, suggest, plateText, logWeight, today, addDays, weekOf,
  renderAll, setView, finishSetup, draftSetup, exById, STARTERS, coreSummary, PLAN_PROMPT, planToText, lineChart, VERSION,
  setXP, workoutXP, effortOf, refEffort, navyBF, bwAt, EXB, FORM, formOf, PATTERNS, figureSVG, badSVG, muscleMap, formSheet, comebackLine, THEMES, VOICES, voice, say, labNote, themeSheet, voiceSheet, applyLook, MUSCLES};
})();
