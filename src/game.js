// Game state + rules. No DOM here.
import { STATS, STAT_NAMES, SKILLS, CLASSES, COMPANIONS, FLOORS, CHOICES, TALENTS, RARITIES, ITEM_NAMES } from './data.js';
import { simulate, estimate } from './combat.js';
import * as W from './world.js';
import { MATERIALS, FLOOR_MATS, CONSUMABLES, GEAR_RECIPES, MAX_UP, NODE_TYPES, TESTS, buildMap, defaultRoute, nodeEnemies, rematchEnemies, nodeBase, upgradeCost, awakenCost, earlyUnlockCost, keyCost, GIFT_PREFS, BOND_LEVELS } from './world.js';

export const SAVE_KEY = 'tower-regressor-save-v1'; // key kept so v1 saves migrate in place
export const SAVE_VERSION = 2;
export const OFFLINE_CAP = 8 * 3600; // seconds
const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
export const DEBUG = params.get('debug') === '1';
export const SPEED = DEBUG ? Number(params.get('speed') || 20) : 1;

let S = null;
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const changed = (what = 'all') => listeners.forEach((f) => f(what));
export const state = () => S;

const r = Math.random;
const pick = (a) => a[Math.floor(r() * a.length)];

function newMeta() {
  return {
    regressions: 0, rp: 0, rpTotal: 0, talents: {}, classes: { warrior: true, mage: true, scout: true },
    memory: {}, compLives: {}, bestFloor: 0, pokes: 0, deaths: 0, unlocked: {}, itemId: 1, testMem: {},
  };
}

function newRun(meta) {
  const head = (meta.talents.headstart || 0) * 2;
  return {
    phase: meta.regressions > 0 ? 'class' : 'intro', cls: null, level: 1 + head, xp: 0, sp: head,
    stats: { str: 0, agi: 0, int: 0, vit: 0 }, trained: { str: 0, agi: 0, int: 0, vit: 0 },
    train: { stat: null, prog: 0 }, gold: 0, floor: 1, cleared: {}, seen: {}, flags: {}, comps: {},
    inv: [], eq: { weapon: null, armor: null, trinket: null }, skillLv: {}, farm: null, farmDropAcc: 0,
    shop: { crate: 0, manual: 0, contract: 0 }, tries: {}, lockUntil: {}, choicesMade: {},
    pendingDeath: null, trainCount: 0,
    // v2: maps, materials, crafting, routes
    map: null, hp: null, routes: {}, mats: {}, cons: {}, buffs: {}, bond: {}, skillUnlocked: {}, keys: {},
    farmProg: { i: 0, t: 0, laps: 0 },
  };
}

export function newGame() {
  const meta = newMeta();
  S = { v: SAVE_VERSION, lastTick: Date.now(), meta, run: newRun(meta), log: [], logId: 1 };
  return S;
}

export function msg(text, kind = 'sys') {
  S.log.push({ id: S.logId++, text, kind, t: Date.now() });
  if (S.log.length > 80) S.log.splice(0, S.log.length - 80);
  changed('log');
}

// ---------- save/load ----------
export function save() {
  if (!S) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ }
}

export function load() {
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { /* blocked */ }
  if (!raw) { newGame(); return null; }
  try {
    S = JSON.parse(raw);
    const base = newMeta();
    S.meta = { ...base, ...S.meta };
    S.run = { ...newRun(S.meta), ...S.run };
    migrate();
  } catch (e) { console.error(e); newGame(); return null; }
  // offline progress
  const dt = Math.min(OFFLINE_CAP, Math.max(0, (Date.now() - (S.lastTick || Date.now())) / 1000));
  S.lastTick = Date.now();
  if (dt > 30 && S.run.phase === 'play') {
    const before = snapshotGains();
    tick(dt * SPEED, true);
    const after = snapshotGains();
    const sum = diffGains(before, after);
    sum.seconds = dt;
    msg(`[While you were away (${fmtTime(dt)}), you kept working. The System noticed.]`, 'sys');
    return sum;
  }
  return null;
}

export function hardReset() { newGame(); save(); changed(); }

function snapshotGains() { const R = S.run; return { gold: R.gold, level: R.level, xp: R.xp, stats: { ...R.stats }, items: R.inv.length, mats: { ...R.mats }, laps: R.farmProg.laps }; }
function diffGains(a, b) {
  const d = { gold: Math.floor(b.gold - a.gold), levels: b.level - a.level, items: Math.max(0, b.items - a.items), stats: {} };
  for (const k of STATS) if (b.stats[k] !== a.stats[k]) d.stats[k] = b.stats[k] - a.stats[k];
  d.mats = {};
  for (const [k, v] of Object.entries(b.mats)) { const g = v - (a.mats[k] || 0); if (g > 0) d.mats[k] = g; }
  d.laps = b.laps - a.laps;
  return d;
}

export function fmtTime(s) {
  s = Math.floor(s);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}
export const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : Math.floor(n).toString());

// ---------- unlocks ----------
export const isUnlocked = (k) => !!S.meta.unlocked[k];
function unlock(k, text) {
  if (S.meta.unlocked[k]) return;
  S.meta.unlocked[k] = true;
  if (text) msg(text, 'unlock');
}

// ---------- intro ----------
export function poke() {
  const m = S.meta; m.pokes++;
  const lines = { 3: '[Please stop touching the System.]', 6: '[This is harassment. It has been logged.]', 8: '[I am warning you.]' };
  if (lines[m.pokes]) msg(lines[m.pokes], 'snark');
  if (m.pokes === 10 && !m.classes.glitch) {
    m.classes.glitch = true;
    msg('[...FINE. Take this and leave me alone.]', 'snark');
    msg('[Hidden class unlocked: Glitch]', 'hidden');
  }
  changed();
}

export function accept() {
  if (S.run.phase !== 'intro') return;
  S.run.phase = 'class';
  msg('[Checking qualifications... Barely acceptable.]');
  msg('[Choose your class.]');
  changed();
}

export function pickClass(id) {
  const R = S.run;
  if (R.phase !== 'class' || !S.meta.classes[id]) return;
  const c = CLASSES[id];
  R.cls = id; R.phase = 'play';
  R.stats = { ...c.base };
  for (let l = 2; l <= R.level; l++) for (const k of STATS) R.stats[k] += c.growth[k];
  for (const k of c.skills) R.skillLv[k] = 1;
  msg(`[Class registered: ${c.name}]`);
  if (S.meta.regressions > 0) msg(`[Regression #${S.meta.regressions}. Welcome back. Try not to die this time.]`, 'snark');
  unlock('status', '[Status window unlocked.]');
  unlock('training', '[Training ground unlocked. Tap a stat to begin.]');
  if (!isUnlocked('tower')) msg('[Tutorial quest: Train 3 times.]');
  changed();
}

// ---------- derived stats ----------
export function metaMult() {
  return (1 + 0.05 * S.meta.regressions) * (1 + 0.1 * (S.meta.talents.body || 0));
}

function gearTotals() {
  const t = { atk: 0, mag: 0, def: 0, hp: 0, spd: 0, crit: 0 };
  for (const slot of Object.keys(S.run.eq)) {
    const it = S.run.inv.find((i) => i.id === S.run.eq[slot]);
    if (it) for (const k in it.st) t[k] += it.st[k];
  }
  return t;
}

export function playerStats() {
  const R = S.run; const st = R.stats; const m = metaMult(); const g = gearTotals();
  const fl = R.flags;
  const dmgM = (fl.blood ? 1.3 : 1) * (fl.altarComp ? 1.4 : 1);
  const hpM = fl.blood ? 0.75 : 1;
  return {
    hp: Math.round(((40 + st.vit * 10 + R.level * 6) * m + g.hp) * hpM),
    mp: Math.round(15 + R.level * 2 + st.int * 2 + (CLASSES[R.cls].main === 'atk' ? st.str * 0.6 + st.agi * 0.4 : st.int)),
    atk: Math.round(((st.str * 2.5 + R.level * 1.5) * m + g.atk) * dmgM),
    mag: Math.round(((st.int * 2.5 + R.level * 1.5) * m + g.mag) * dmgM),
    def: Math.round(st.vit * 1.2 * m + g.def),
    spd: Math.round(8 + st.agi * 0.9 * m + g.spd),
    crit: Math.min(0.5, 0.05 + st.agi * 0.004 + g.crit),
    eva: Math.min(0.25, st.agi * 0.002),
  };
}

export function power() {
  const p = playerStats();
  return Math.round(p.hp / 4 + Math.max(p.atk, p.mag) * 2 + p.def * 2 + p.spd * 2);
}

export const xpNeed = (l) => Math.round(20 * Math.pow(1.4, l - 1));

function gainXp(x, quietLvl) {
  const R = S.run; R.xp += x;
  let ups = 0;
  while (R.xp >= xpNeed(R.level)) {
    R.xp -= xpNeed(R.level); R.level++; R.sp++; ups++;
    const g = CLASSES[R.cls].growth;
    for (const k of STATS) R.stats[k] += g[k];
  }
  if (ups && !quietLvl) msg(`[Level up! Lv.${R.level}. +${ups} skill point${ups > 1 ? 's' : ''}.]`, 'level');
}

function gainGold(g) { S.run.gold += g * (1 + 0.25 * (S.meta.talents.greed || 0)); }

// ---------- training & farming (idle) ----------
export function trainSpeed() {
  return (1 + 0.25 * (S.meta.talents.study || 0)) * (1 + 0.15 * S.run.shop.manual) * (1 + 0.03 * S.meta.regressions);
}
export const trainNeed = (stat) => 3 * Math.pow(1.12, S.run.trained[stat]);

export function setTraining(stat) {
  if (!STATS.includes(stat)) return;
  const R = S.run;
  if (R.train.stat !== stat) { R.train.stat = stat; R.train.prog = 0; }
  changed();
}

const SNARK = [
  '[Your muscles are crying. The System is not.]', '[Impressive. For a beginner.]', '[Keep going. The tower does not grade on a curve.]',
  '[Stat increased. Ego increased more.]', '[The System is mildly impressed. Do not get used to it.]',
];

// Farming = auto-running a cleared floor's map along its saved route.
export function farmMult() { return (1 + 0.25 * (S.meta.talents.greed || 0)) * (1 + 0.25 * S.run.shop.contract); }
export function routeTime(n, route = S.run.routes[n]) { return (route || []).reduce((a, id) => a + NODE_TYPES[buildMap(n).nodes[id].type].t, 0); }
export function routeYield(n, route = S.run.routes[n]) {
  // expected yield of one lap (gold, xp, materials) — used for the UI
  const out = { gold: 0, xp: 0, mats: {}, time: routeTime(n, route), nodes: {} };
  for (const id of route || []) {
    const node = buildMap(n).nodes[id];
    out.nodes[node.type] = (out.nodes[node.type] || 0) + 1;
    const rw = nodeRewards(n, node, { farm: true, expected: true });
    out.gold += rw.gold; out.xp += rw.xp;
    for (const [k, v] of Object.entries(rw.mats)) out.mats[k] = (out.mats[k] || 0) + v;
  }
  return out;
}
export function setFarm(n) {
  const R = S.run;
  if (!R.cleared[n] || !R.routes[n]) return;
  R.farm = R.farm === n ? null : n;
  R.farmProg = { i: 0, t: 0, laps: R.farmProg.laps || 0 };
  if (R.farm) msg(`[Farming Floor ${n} along your saved route (${R.routes[n].length} stops). The monsters respawn. They are not happy about it.]`);
  changed();
}
function farmStep(n, node, quiet) {
  const R = S.run;
  const rw = nodeRewards(n, node, { farm: true });
  R.gold += rw.gold; gainXp(rw.xp, quiet);
  for (const [k, v] of Object.entries(rw.mats)) addMat(k, v, true);
  for (const it of rw.items) addItem(it, quiet);
}

export function tick(dt, offline = false) {
  const R = S.run;
  if (R.phase !== 'play' || R.pendingDeath) return;
  let quiet = offline;
  if (R.train.stat && isUnlocked('training')) {
    R.train.prog += dt * trainSpeed();
    let guard = 0;
    while (R.train.prog >= trainNeed(R.train.stat) && guard++ < 100000) {
      R.train.prog -= trainNeed(R.train.stat);
      const k = R.train.stat;
      R.stats[k] += 1; R.trained[k] += 1; R.trainCount++;
      gainXp(2);
      if (!quiet) {
        if (R.trainCount % 12 === 0) msg(pick(SNARK), 'snark');
      }
      if (!isUnlocked('tower') && R.trainCount >= 3) {
        unlock('tower', '[Quest complete. The Tower\'s door has opened. Floor 1 awaits.]');
        changed();
      }
    }
  }
  if (R.farm && R.cleared[R.farm] && R.routes[R.farm]) {
    const n = R.farm; const route = R.routes[n]; const m = buildMap(n); const P = R.farmProg;
    P.t += dt;
    let guard = 0;
    while (guard++ < 200000) {
      if (P.i >= route.length) P.i = 0;
      const node = m.nodes[route[P.i]];
      const need = NODE_TYPES[node.type].t;
      if (P.t < need) break;
      P.t -= need;
      farmStep(n, node, quiet || guard > 3);
      P.i++;
      if (P.i >= route.length) { P.i = 0; P.laps++; }
    }
  }
}

// ---------- items ----------
export function genItem(tier, minRarity) {
  const slot = pick(['weapon', 'armor', 'trinket']);
  let roll = r() * 100; let ri = 0;
  for (; ri < RARITIES.length - 1; ri++) { roll -= RARITIES[ri].w; if (roll <= 0) break; }
  if (minRarity) ri = Math.max(ri, RARITIES.findIndex((x) => x.id === minRarity));
  const rar = RARITIES[ri];
  const p = (2 + tier * 1.6) * rar.mult * (0.85 + r() * 0.3);
  const st = {};
  if (slot === 'weapon') {
    const main = S.run.cls ? CLASSES[S.run.cls].main : 'atk';
    st[main] = Math.round(p * 0.9);
    if (r() < 0.4) st.crit = +(0.01 * (ri + 1)).toFixed(2);
  } else if (slot === 'armor') {
    st.def = Math.round(p * 0.5); st.hp = Math.round(p * 3.5);
  } else {
    st.spd = Math.max(1, Math.round(p * 0.25)); st.crit = +(0.01 + 0.01 * ri).toFixed(2);
    if (r() < 0.5) st.hp = Math.round(p * 1.5);
  }
  const value = Math.round(p * 2);
  return { id: S.meta.itemId++, slot, rarity: rar.id, name: `${pick(ITEM_NAMES[slot])} +${tier}`, st, value };
}

function itemScore(it) { const s = it.st; return (s.atk || 0) * 2 + (s.mag || 0) * 2 + (s.def || 0) * 2 + (s.hp || 0) / 4 + (s.spd || 0) * 2 + (s.crit || 0) * 200; }

function addItem(it, quiet) {
  const R = S.run;
  R.inv.push(it);
  if (!R.eq[it.slot]) R.eq[it.slot] = it.id;
  if (!quiet) msg(`[Item acquired: ${RARITIES.find((x) => x.id === it.rarity).name} ${it.name}]`, 'loot-' + it.rarity);
  if (R.inv.length > 24) {
    const eqIds = Object.values(R.eq);
    const spare = R.inv.filter((i) => !eqIds.includes(i.id) && !i.craft).sort((a, b) => itemScore(a) - itemScore(b))[0];
    if (spare) { R.inv = R.inv.filter((i) => i !== spare); R.gold += spare.value; }
  }
  unlock('bag', '[Inventory unlocked.]');
}

export function equip(id) {
  const it = S.run.inv.find((i) => i.id === id); if (!it) return;
  S.run.eq[it.slot] = it.id; changed();
}
export function sell(id) {
  const R = S.run; const it = R.inv.find((i) => i.id === id); if (!it) return;
  if (Object.values(R.eq).includes(id)) return;
  R.inv = R.inv.filter((i) => i.id !== id); R.gold += it.value; changed();
}

// ---------- shop ----------
export const SHOP = {
  crate: { name: 'Gear Crate', desc: 'A random item. Could be junk. Could be legendary. Probably junk.', cost: (n) => Math.round(50 * Math.pow(1.3, n)) },
  manual: { name: 'Training Manual', desc: '+15% training speed this run.', cost: (n) => Math.round(80 * Math.pow(1.7, n)) },
  contract: { name: 'Farm Contract', desc: '+25% farming yield this run.', cost: (n) => Math.round(120 * Math.pow(1.8, n)) },
};
export function buy(k) {
  const R = S.run; const it = SHOP[k]; if (!it) return;
  const c = it.cost(R.shop[k]);
  if (R.gold < c) { msg('[Insufficient gold. The System recommends being richer.]', 'snark'); changed(); return; }
  R.gold -= c; R.shop[k]++;
  if (k === 'crate') addItem(genItem(Math.max(1, Math.min(12, R.floor - 1))));
  else msg(`[Purchased: ${it.name}]`);
  changed();
}

// ---------- skills ----------
export const SKILL_MAX = 10;
export function skillList() {
  const R = S.run; if (!R.cls) return [];
  return CLASSES[R.cls].skills.map((k) => ({ key: k, def: SKILLS[k], lvl: R.skillLv[k] || 1, unlocked: R.level >= SKILLS[k].lv || !!R.skillUnlocked[k], early: !!R.skillUnlocked[k] && R.level < SKILLS[k].lv }));
}
export function skillUpCost(k) {
  const lv = S.run.skillLv[k] || 1;
  if (lv >= SKILL_MAX) return null;
  return { sp: 1, mats: lv >= 5 ? awakenCost(lv + 1) : null };
}
export function upgradeSkill(k) {
  const R = S.run; const s = skillList().find((x) => x.key === k);
  if (!s || !s.unlocked || R.sp < 1) return false;
  const c = skillUpCost(k); if (!c) return false;
  if (c.mats && !hasMats(c.mats)) { msg('[Not enough materials to awaken this skill.]', 'snark'); changed(); return false; }
  if (c.mats) spendMats(c.mats);
  R.sp--; R.skillLv[k] = (R.skillLv[k] || 1) + 1;
  msg(`[${SKILLS[k].name} reached Lv.${R.skillLv[k]}${R.skillLv[k] > 5 ? ' (Awakened)' : ''}.]`, R.skillLv[k] > 5 ? 'hidden' : 'sys');
  changed(); return true;
}
export function unlockSkillEarly(k) {
  const R = S.run; const s = skillList().find((x) => x.key === k);
  if (!s || s.unlocked) return false;
  const c = earlyUnlockCost(SKILLS[k].lv);
  if (!hasMats(c)) { msg('[Not enough materials.]', 'snark'); changed(); return false; }
  spendMats(c); R.skillUnlocked[k] = true;
  msg(`[Skill unlocked early: ${SKILLS[k].name}. The System did not approve this.]`, 'hidden');
  changed(); return true;
}

// ---------- party building ----------
export function joinedComps() {
  return Object.entries(S.run.comps).filter(([, c]) => c.joined && !c.gone).map(([id]) => id);
}

export function compUnit(id) {
  const c = COMPANIONS[id]; const lives = S.meta.compLives[id] || 0;
  const bl = bondLevel(id);
  const sc = (1 + 0.16 * (S.run.level - 1)) * (1 + 0.15 * (S.meta.talents.bond || 0)) * (1 + 0.1 * lives) * (1 + 0.08 * bl);
  const b = c.base;
  return {
    id, name: c.name, side: 'party', hp: Math.round(b.hp * sc), maxHp: Math.round(b.hp * sc), mp: b.mp, maxMp: b.mp,
    atk: b.atk * sc, mag: b.mag * sc, def: b.def * sc, spd: b.spd + S.run.level * 0.3, crit: 0.08, eva: 0.03,
    tank: !!c.tank, skills: c.skills.map((k) => ({ key: k, lvl: 1 })), tauntLine: 'HIT ME, COWARDS!',
    pastMove: lives > 0 || bl >= 3 ? c.pastMove : null, pastChance: Math.min(0.4, 0.1 * lives + (bl >= 3 ? 0.08 : 0) + (bl >= 5 ? 0.07 : 0)), he: id === 'daeho' ? 'he' : 'she',
  };
}

export function curHp() { const max = playerStats().hp; return S.run.hp == null ? max : Math.max(0, Math.min(max, S.run.hp)); }
export function buildParty(full = false) {
  const R = S.run; const p = playerStats(); const b = R.buffs;
  const dm = (b.tonic > 0 ? 1.25 : 1) * (R.map && b.ember === R.map.n ? 1.2 : 1);
  const player = {
    id: 'player', name: 'You', side: 'party', hp: full ? p.hp : curHp(), maxHp: p.hp, mp: p.mp, maxMp: p.mp, atk: p.atk * dm, mag: p.mag * dm, def: p.def * (b.ward > 0 ? 1.35 : 1),
    spd: p.spd, crit: p.crit, eva: p.eva, regs: S.meta.regressions, revive: !!(R.map && b.mirror === R.map.n),
    skills: skillList().filter((s) => s.unlocked).map((s) => ({ key: s.key, lvl: s.lvl })),
  };
  return [player, ...joinedComps().map(compUnit)];
}

export function buildEnemies(f, scale = f.scale || 1) {
  return f.enemies.map((e, i) => ({
    id: 'e' + i, name: e.name, side: 'enemy', hp: Math.round(e.hp * scale), maxHp: Math.round(e.hp * scale), mp: 0, maxMp: 0, atk: e.atk * Math.pow(scale, 0.8), mag: 0, def: e.def * Math.sqrt(scale),
    spd: e.spd, crit: 0.05, eva: 0.02, skills: (e.skills || []).map((k) => ({ key: k, lvl: 1 })),
  }));
}

function betrayalPlan() {
  const R = S.run; const s = R.comps.seorin;
  if (!s || !s.joined || s.gone) return null;
  if (s.trust >= 3 || (S.meta.compLives.seorin || 0) > 0) return null;
  return { id: 'seorin', at: 4 };
}

export function odds(n) {
  const f = FLOORS[n - 1];
  // The System does not foresee betrayal. That's the point.
  return estimate(buildParty(), buildEnemies(f), {}, 40);
}

// ---------- tower ----------
export const floorDef = (n) => FLOORS[n - 1];
export const mem = (n) => S.meta.memory[n] || null;

export function canSpeedClear(n) {
  const m = mem(n); const f = floorDef(n);
  return !!(m && m.cleared && f.type !== 'choice' && S.run.floor === n && !(S.run.map && S.run.map.n === n && S.run.map.path.length));
}

export function memoryNotes(n) {
  const m = mem(n); const f = floorDef(n); const notes = [];
  if (!m) return notes;
  if (f.type === 'puzzle') {
    if (m.answer != null) notes.push(`[Memory] The answer is "${f.options[m.answer]}".`);
    else if (m.wrong && m.wrong.length) notes.push(`[Memory] It was NOT: ${m.wrong.map((w) => `"${f.options[w]}"`).join(', ')}.`);
  }
  if (f.type === 'choice' && m.choice) notes.push(`[Memory] Last life you chose: "${CHOICES[m.choice].text.replace(/\s*\(.*\)$/, '')}"`);
  if (m.died) notes.push(`[Memory] You died here. ${m.died > 1 ? `${m.died} times.` : 'Once.'}`);
  if (m.betrayed) notes.push('[Memory] Seo-rin stabbed you in the back here.');
  if (m.cleared && f.type !== 'choice') notes.push('[Memory] You have beaten this. Speed-clear available.');
  if (f.type === 'choice' && f.choices.some((c) => CHOICES[c].memory)) notes.push('[Memory] Something here feels familiar...');
  return notes;
}

function seeFloor(n) { S.run.seen[n] = S.run.seen[n] || {}; return S.run.seen[n]; }

export function enterFloor(n) { return startClimb(n); }

export function lockLeft(n) { return Math.max(0, ((S.run.lockUntil[n] || 0) - Date.now()) / 1000); }

export function fight(n) {
  const R = S.run; const f = floorDef(n);
  if (!atBoss(n) || f.type !== 'combat' || R.pendingDeath || R.map.done) return null;
  if (R.cleared[n]) return fightNode();
  seeFloor(n);
  const plan = f.betrayal ? betrayalPlan() : null;
  const sr = R.comps.seorin;
  const pre = [];
  if (f.betrayal && sr && sr.joined && !sr.gone && !plan) pre.push((S.meta.compLives.seorin || 0) > 0 ? 'Seo-rin\'s hand is on her dagger. It stays there. "...Not you. Not again."' : 'Seo-rin glances at the hunters, then at you. "Paid them off already. Relax."');
  const res = simulate(buildParty(), buildEnemies(f), { betray: plan });
  afterFight(res);
  if (plan && res.units.find((u) => u.id === 'seorin' && u.left)) {
    sr.gone = 'betrayed'; R.seen[n].betrayed = true;
    msg('[Companion lost: Seo-rin. Reason: betrayal.]', 'danger');
  }
  let rewards = null;
  if (res.win) rewards = clearFloor(n);
  else die(n, 'combat');
  save();
  return { ...res, pre, rewards };
}

export function answer(n, idx) {
  const R = S.run; const f = floorDef(n);
  if (!atBoss(n) || R.cleared[n] || f.type !== 'puzzle' || lockLeft(n) > 0) return null;
  const seen = seeFloor(n);
  if (idx === f.answer) { seen.answer = idx; const rewards = clearFloor(n); return { ok: true, rewards }; }
  seen.wrong = [...new Set([...(seen.wrong || []), idx])];
  R.tries[n] = (R.tries[n] || 0) + 1;
  let locked = false;
  if (R.tries[n] >= 3) {
    R.tries[n] = 0; R.lockUntil[n] = Date.now() + (60 / SPEED) * 1000; locked = true;
    msg(`[Floor ${n}: Test failed. You have been ejected. Retry in ${Math.round(60 / SPEED)}s.]`, 'danger');
  } else msg(`[Wrong. ${3 - R.tries[n]} attempt${3 - R.tries[n] > 1 ? 's' : ''} left.]`, 'danger');
  changed();
  return { ok: false, locked, left: 3 - (R.tries[n] || 0) };
}

export function availableChoices(n, list) {
  return list.filter((id) => {
    const c = CHOICES[id];
    if (c.memory && !mem(c.memory)) return false;
    if (c.needsBetrayalMemory && !(mem(10) && mem(10).betrayed)) return false;
    if (id === 'f9_companion' && !joinedComps().length) return false;
    return true;
  });
}

function join(id, trust, quiet) {
  const R = S.run; const lives = S.meta.compLives[id] || 0; const c = COMPANIONS[id];
  R.comps[id] = { joined: true, trust: trust + lives, gone: null };
  msg(`[${c.name} (${c.role}) has joined your party.]`, 'unlock');
  if (lives > 0) msg(`[Remnant Memory] ${c.deja[Math.min(lives, 3) - 1]}`, 'memory');
  unlock('party', '[Party window unlocked.]');
}

export function choose(n, id) {
  const R = S.run; const f = floorDef(n);
  const list = f.type === 'choice' ? f.choices : f.postChoices || [];
  if (!availableChoices(n, list).includes(id)) return null;
  const isPost = f.type !== 'choice';
  if (!isPost && (!atBoss(n) || R.cleared[n])) return null;
  if (isPost && (!R.cleared[n] || R.choicesMade[n])) return null;
  const seen = seeFloor(n); seen.choice = id; R.choicesMade[n] = id;
  const out = []; let skipTo = null;
  const ps = playerStats();
  switch (id) {
    case 'f3_help': R.gold = Math.max(0, R.gold - 15); out.push('You bind her wounds. It hurts you more than it should.', '"Thank you. You\'re bad at bandages. Sorry."'); join('yuna', 1); break;
    case 'f3_leave': gainGold(40); R.flags.leftYuna = true; out.push('You step over her. Behind you, the Administrator laughs.', '[+40 gold. The System says nothing. Loudly.]'); break;
    case 'f3_mem': out.push('She freezes when you say her name.', '[Hidden dialogue] Trust established instantly.'); join('yuna', 3); break;
    case 'f6_free': out.push('You smash the chains. He hugs you. Ribs crack.', '"I\'m Dae-ho! I owe you lunch. And my life. Mostly lunch."'); join('daeho', 1); break;
    case 'f6_gold': gainGold(250); out.push('You fill your pockets. The prisoner remembers your face.', '[+250 gold]'); break;
    case 'f6_mem': gainGold(250); out.push('Dae-ho pulls a key from his boot, laughing. "How did you know?"', '[Secret route] You take the gold AND the friend.'); join('daeho', 2); break;
    case 'f9_companion': {
      const ids = joinedComps(); const v = ids[ids.length - 1]; const c = COMPANIONS[v];
      R.comps[v].gone = 'sacrificed'; R.flags.altarComp = true;
      out.push(`${c.name} steps onto the altar before you can stop them.`, `"Climb, idiot. Make it worth it."`, `[${c.name} is gone. Power surges through you. +40% ATK/MAG]`);
      break;
    }
    case 'f9_blood': R.flags.blood = true; out.push('You cut your palm. The altar drinks. And drinks.', '[-25% max HP this run. +30% ATK/MAG]');
      if (!S.meta.classes.bloodKnight) { S.meta.classes.bloodKnight = true; out.push('[Hidden class unlocked: Blood Knight] (Selectable after regression)'); msg('[Hidden class unlocked: Blood Knight]', 'hidden'); }
      break;
    case 'f9_gold':
      if (R.gold < 400) { msg('[Insufficient gold. The altar is offended.]', 'snark'); changed(); seen.choice = null; delete R.choicesMade[n]; return { fail: true }; }
      R.gold -= 400; out.push('The altar eats your gold. It burps.', '[-400 gold]'); break;
    case 'f9_mem': gainGold(200); out.push('You strike the cracked rune. The altar shatters. A hidden stair spirals up past Floor 10.', '[Secret route] Floor 10 bypassed. +200 gold.'); skipTo = 11; break;
    case 'f8_accept': out.push('"Fine. Don\'t slow me down." She doesn\'t say thank you.'); join('seorin', 0); break;
    case 'f8_refuse': out.push('She shrugs and vanishes. You feel watched for the rest of the floor.'); break;
    case 'f8_mem': R.gold = Math.max(0, R.gold - 100); out.push('Her eyes go cold, then thoughtful. "...Double it, then."', '[Hidden dialogue] -100 gold. Seo-rin\'s loyalty is bought. Properly.'); join('seorin', 3); break;
  }
  let rewards = null;
  if (!isPost) rewards = clearFloor(n, { skipTo });
  save(); changed();
  return { out, rewards };
}

export function speedClear(n) {
  if (!canSpeedClear(n)) return null;
  seeFloor(n);
  const f = floorDef(n);
  if (f.type === 'puzzle') seeFloor(n).answer = f.answer;
  S.run.map = null;
  if (!S.run.routes[n]) S.run.routes[n] = (mem(n) && mem(n).route) || defaultRoute(n);
  msg(`[Memory] You've done this before. Floor ${n} speed-cleared.`, 'memory');
  const rewards = clearFloor(n, { speed: true });
  save();
  return { rewards };
}

function clearFloor(n, opts = {}) {
  const R = S.run; const f = floorDef(n);
  R.cleared[n] = true; seeFloor(n).cleared = true;
  R.floor = opts.skipTo || n + 1;
  const bossMats = {};
  if (R.map && R.map.n === n) {
    R.routes[n] = [...R.map.path];
    seeFloor(n).route = [...R.map.path];
    bossMats[FLOOR_MATS[n].b] = 1; bossMats[FLOOR_MATS[n].f] = 2;
    endClimb(true);
    msg(`[Route saved for Floor ${n}: ${R.routes[n].length} stops. Farming will follow it.]`, 'unlock');
  }
  for (const [k, v] of Object.entries(bossMats)) addMat(k, v);
  if (opts.skipTo) for (let k = n + 1; k < opts.skipTo; k++) R.cleared[k] = R.cleared[k] || false;
  const rw = { xp: f.reward.xp, gold: Math.round(f.reward.gold * (1 + 0.25 * (S.meta.talents.greed || 0))), items: [], mats: bossMats };
  gainXp(rw.xp); gainGold(f.reward.gold);
  if (f.reward.drop && r() < f.reward.drop) { const it = genItem(n); addItem(it); rw.items.push(it); }
  for (const id of joinedComps()) R.comps[id].trust++;
  S.meta.bestFloor = Math.max(S.meta.bestFloor, n);
  if (f.quip) msg(f.quip, 'clear'); else msg(`[Floor ${n} cleared.]`, 'clear');
  if (n === 1) { unlock('skills', '[Skill window unlocked.]'); }
  if (n === 2) { unlock('shop', '[Shop unlocked. Gold now has a purpose.]'); unlock('farm', '[Farming unlocked. Cleared floors auto-run along the route you took.]'); }
  if (n >= 4) unlock('regress', '[A strange option has appeared in your status window: Regression.]');
  if (n === 6 && !S.meta.classes.swordsaint) { S.meta.classes.swordsaint = true; msg('[Milestone: Floor 6. Class "Swordsaint" can be chosen after regression.]', 'hidden'); }
  if (n === FLOORS.length) msg('[You have reached the top of this version. Regress for a stronger run, or keep farming.]', 'unlock');
  changed();
  return rw;
}

// ---------- migration ----------
function migrate() {
  const R = S.run;
  if ((S.v || 1) < 2) {
    for (const k of Object.keys(R.cleared)) if (R.cleared[k] && !R.routes[k]) R.routes[k] = defaultRoute(+k);
    if (R.farm && !R.routes[R.farm]) R.farm = null;
    R.farmProg = { i: 0, t: 0, laps: 0 };
    S.v = SAVE_VERSION;
    msg('[System update v2] Floors are now branching maps with their own materials. Your cleared floors were given a default farming route. Clear them again to save a better one.', 'hidden');
  }
  if (!R.farmProg) R.farmProg = { i: 0, t: 0, laps: 0 };
}

// ---------- materials ----------
export const matCount = (id) => Math.floor(S.run.mats[id] || 0);
export function hasMats(c) { return Object.entries(c || {}).every(([k, v]) => matCount(k) >= v); }
function spendMats(c) { for (const [k, v] of Object.entries(c || {})) S.run.mats[k] = matCount(k) - v; }
function addMat(id, q) {
  if (!(q > 0)) return;
  S.run.mats[id] = matCount(id) + q;
  unlock('craft', '[Floor material acquired. Craft window unlocked: forge gear, awaken skills, brew consumables, cut boss keys.]');
}
export const THEMES = W.THEMES; export const KIND_LABEL = W.KIND_LABEL;
export { MATERIALS, FLOOR_MATS, CONSUMABLES, GEAR_RECIPES, MAX_UP, NODE_TYPES, TESTS, buildMap, upgradeCost, awakenCost, earlyUnlockCost, keyCost, GIFT_PREFS, BOND_LEVELS };
export const matsText = (c) => Object.entries(c || {}).map(([k, v]) => `${MATERIALS[k].name} ×${v}`).join(', ');

// ---------- floor maps / climbing ----------
export const climb = () => S.run.map;
export function atBoss(n) { const m = S.run.map; return !!(m && m.n === n && m.pos === 'boss'); }
export function canClimb(n) {
  const R = S.run;
  if (R.pendingDeath || R.phase !== 'play' || !floorDef(n) || !isUnlocked('tower')) return false;
  if (R.map) return R.map.n === n;
  return n === R.floor || !!R.cleared[n];
}
export function startClimb(n) {
  const R = S.run;
  if (!canClimb(n)) return false;
  if (!R.map) {
    R.map = { n, pos: null, path: [], resolved: true, replay: !!R.cleared[n] };
    R.hp = null;
    if (!R.cleared[n]) seeFloor(n);
    if (!isUnlocked('maps')) { unlock('maps'); msg('[Each floor is a map. Pick a path upward. HP carries between stops; rest spots heal. The floor boss waits at the top.]', 'unlock'); }
    if (hiddenRevealed(n)) msg(`[Memory] You remember a hidden path on Floor ${n}.`, 'memory');
  }
  changed();
  return true;
}
export function endClimb() {
  const R = S.run; const c = R.map; if (!c) return;
  if (R.buffs.ember === c.n) delete R.buffs.ember;
  if (R.buffs.mirror === c.n) delete R.buffs.mirror;
  R.map = null; R.hp = null;
}
export function retreat() {
  if (!S.run.map) return;
  endClimb();
  msg('[You retreat to the stairs. Floor progress lost. Wounds healed. Pride: not healed.]', 'snark');
  save(); changed();
}
export function hiddenRevealed(n) {
  const m = mem(n);
  if (!m) return false;
  return n < 7 || (S.meta.talents.cartographer || 0) >= 1;
}
export function mapRevealed(n) { return !!mem(n) || !!S.run.cleared[n] || (S.meta.talents.cartographer || 0) >= 2; }
export function nextNodes() {
  const c = S.run.map; if (!c || !c.resolved) return [];
  const m = buildMap(c.n);
  const ids = c.pos == null ? [...m.start] : [...m.nodes[c.pos].next];
  if (hiddenRevealed(c.n) && c.pos === m.nodes.h.from && !c.path.includes('h')) ids.push('h');
  return ids;
}
export function mapView(n) {
  const m = buildMap(n); const c = S.run.map && S.run.map.n === n ? S.run.map : null;
  const next = c ? nextNodes() : [];
  const curRow = c && c.pos ? m.nodes[c.pos].row : -1;
  const reveal = mapRevealed(n); const showHidden = hiddenRevealed(n);
  const mm = mem(n); const memRoute = (mm && mm.route) || []; const saved = S.run.routes[n] || [];
  const nodes = Object.values(m.nodes).filter((x) => !x.hidden || showHidden).map((x) => {
    let state = 'locked';
    if (c && c.path.includes(x.id)) state = c.pos === x.id ? 'current' : 'visited';
    else if (next.includes(x.id)) state = 'available';
    const known = reveal || x.type === 'boss' || x.row <= curRow + 1 || state !== 'locked';
    return { ...x, state, known, memRoute: memRoute.includes(x.id), saved: saved.includes(x.id) };
  });
  return { ...m, nodes, climb: c };
}
export const curNode = () => { const c = S.run.map; return c && c.pos ? buildMap(c.n).nodes[c.pos] : null; };

export function nodeRewards(n, node, o = {}) {
  const B = nodeBase(n); const FM = FLOOR_MATS[n]; const f = floorDef(n);
  const rw = { gold: 0, xp: 0, mats: {}, items: [] };
  const add = (k, q) => { if (q > 0) rw.mats[FM[k]] = (rw.mats[FM[k]] || 0) + q; };
  const chance = (p) => (o.expected ? p : r() < p ? 1 : 0);
  const range = (a, b) => (o.expected ? (a + b) / 2 : a + Math.floor(r() * (b - a + 1)));
  const item = (p) => { if (!o.expected && r() < p) rw.items.push(genItem(n)); };
  switch (node.type) {
    case 'fight': rw.gold = B.gold * 0.3; rw.xp = B.xp * 0.3; add('f', range(1, 2)); break;
    case 'elite': rw.gold = B.gold * 0.7; rw.xp = B.xp * 0.7; add('f', range(2, 3)); add('b', chance(o.farm ? 0.2 : 0.35)); item(o.farm ? 0.12 : 0.45); break;
    case 'gather': rw.xp = B.xp * 0.1; add('g', range(3, 4)); add('f', chance(0.2)); break;
    case 'treasure': rw.gold = B.gold; add('g', range(1, 2)); add('f', 1); add('b', chance(0.15)); item(o.farm ? 0.08 : 0.35); break;
    case 'test': rw.xp = B.xp * 0.5; add('g', 1); break;
    case 'hidden': rw.gold = B.gold * 0.8; rw.xp = B.xp * 0.5; add('b', 1); add('g', 2); add('f', 2); break;
    case 'boss': if (o.farm) { rw.gold = (f.reward.gold || B.gold) * 0.6; rw.xp = f.reward.xp * 0.5; add('b', chance(0.2)); add('f', 2); item(0.15); } break;
    default: break;
  }
  rw.gold *= o.farm ? farmMult() : 1 + 0.25 * (S.meta.talents.greed || 0);
  return rw;
}
function applyRewards(rw, quiet) {
  const R = S.run;
  if (R.map && R.buffs.greed > 0 && Object.keys(rw.mats).length) { for (const k in rw.mats) rw.mats[k] *= 2; R.buffs.greed--; rw.doubled = true; }
  rw.gold = Math.round(rw.gold); rw.xp = Math.round(rw.xp);
  R.gold += rw.gold; gainXp(rw.xp);
  for (const [k, v] of Object.entries(rw.mats)) addMat(k, v);
  for (const it of rw.items) addItem(it, quiet);
  return rw;
}
function grantNode(n, node) { return applyRewards(nodeRewards(n, node)); }

export function visitNode(id) {
  const R = S.run; const c = R.map;
  if (!c || R.pendingDeath || !nextNodes().includes(id)) return null;
  const node = buildMap(c.n).nodes[id];
  c.pos = id; c.path.push(id); c.resolved = false;
  const seen = seeFloor(c.n); seen.visited = [...new Set([...(seen.visited || []), id])];
  const out = { node, type: node.type };
  switch (node.type) {
    case 'treasure': case 'gather': case 'hidden':
      out.rewards = grantNode(c.n, node); c.resolved = true;
      if (node.type === 'hidden') { seen.hiddenFound = true; msg('[Hidden node] Your memories led you somewhere the System did not intend.', 'memory'); }
      break;
    case 'merchant': c.resolved = true; break;
    case 'boss':
      if (!R.cleared[c.n]) {
        const max = playerStats().hp; R.hp = Math.min(max, curHp() + Math.round(max * 0.25));
        msg('[The Administrator lets you catch your breath. +25% HP. "I want this to be fair. Ish."]');
      } else if (floorDef(c.n).type !== 'combat') {
        out.rewards = finishReplay(c.n); out.replayDone = true;
      }
      break;
    default: break;
  }
  save(); changed();
  return out;
}

function toFoes(list) { return buildEnemies({ enemies: list }, 1); }
export function nodeFoes() {
  const c = S.run.map; const node = curNode(); if (!node) return [];
  if (node.type === 'boss') return buildEnemies(floorDef(c.n));
  return toFoes(nodeEnemies(c.n, node));
}
export function nodeOdds() { return estimate(buildParty(), nodeFoes(), {}, 40); }
function afterFight(res) {
  const R = S.run; const p = res.units.find((u) => u.id === 'player');
  R.hp = res.win ? Math.max(1, Math.ceil(p.hp)) : 0;
  if (p.revived) { delete R.buffs.mirror; msg('[Mirror Draught shattered. You refused to die.]', 'memory'); }
  if (R.buffs.tonic > 0) R.buffs.tonic--;
  if (R.buffs.ward > 0) R.buffs.ward--;
}
export function fightNode() {
  const R = S.run; const c = R.map;
  if (!c || c.resolved || R.pendingDeath) return null;
  const node = curNode();
  if (!['fight', 'elite', 'boss'].includes(node.type)) return null;
  if (node.type === 'boss' && !R.cleared[c.n]) return fight(c.n);
  const res = simulate(buildParty(), nodeFoes(), {});
  afterFight(res);
  let rewards = null; let ejected = false;
  const n = c.n;
  if (res.win) {
    if (node.type === 'boss') rewards = finishReplay(n);
    else { rewards = grantNode(n, node); c.resolved = true; }
  } else if (c.replay) {
    endClimb(); ejected = true;
    msg('[Defeated. You are thrown out of the replay. No death: this floor already belongs to you.]', 'danger');
  } else die(n, 'combat');
  save(); changed();
  return { ...res, pre: [], rewards, ejected };
}
function finishReplay(n) {
  const R = S.run; const f = floorDef(n); const B = nodeBase(n);
  const FM = FLOOR_MATS[n];
  const rw = applyRewards({ gold: (f.reward.gold || B.gold) * 0.5, xp: f.reward.xp * 0.5, mats: { [FM.b]: 1, [FM.f]: 2 }, items: [] });
  R.routes[n] = [...R.map.path];
  endClimb();
  msg(`[Floor ${n} replayed. New route saved: ${R.routes[n].length} stops.]`, 'clear');
  return rw;
}
// tests
export function answerTest(idx) {
  const R = S.run; const c = R.map; const node = curNode();
  if (!c || c.resolved || !node || node.type !== 'test') return null;
  const t = TESTS[node.test]; if (t.kind !== 'riddle') return null;
  const tm = S.meta.testMem[node.test] = S.meta.testMem[node.test] || {};
  c.resolved = true;
  if (idx === t.answer) {
    tm.answer = idx;
    const rw = nodeRewards(c.n, node); rw.mats[FLOOR_MATS[c.n].g] = (rw.mats[FLOOR_MATS[c.n].g] || 0) + 1;
    applyRewards(rw); save(); changed();
    return { ok: true, rewards: rw };
  }
  tm.wrong = [...new Set([...(tm.wrong || []), idx])];
  const dmg = Math.round(playerStats().hp * 0.15); R.hp = Math.max(1, curHp() - dmg);
  msg(`[Wrong. The floor punishes you: -${dmg} HP.]`, 'danger');
  save(); changed();
  return { ok: false, dmg };
}
export function chooseDilemma(i) {
  const R = S.run; const c = R.map; const node = curNode();
  if (!c || c.resolved || !node || node.type !== 'test') return null;
  const t = TESTS[node.test]; const opt = t.options[i]; if (t.kind !== 'dilemma' || !opt) return null;
  const B = nodeBase(c.n); const e = opt.eff; const max = playerStats().hp;
  const rw = { gold: 0, xp: 0, mats: {}, items: [] }; const notes = [];
  if (e.gold > 0) rw.gold = B.gold * e.gold;
  if (e.gold < 0) { const cost = Math.min(R.gold, Math.round(B.gold * -e.gold)); R.gold -= cost; notes.push(`-${cost} gold`); }
  if (e.xp) rw.xp = B.xp * 0.5 * e.xp;
  if (e.mat) rw.mats[FLOOR_MATS[c.n][e.mat[0]]] = e.mat[1];
  if (e.heal) { R.hp = Math.min(max, curHp() + Math.round(max * e.heal)); notes.push(`+${Math.round(max * e.heal)} HP`); }
  if (e.hurt) { const d = Math.round(max * e.hurt); R.hp = Math.max(1, curHp() - d); notes.push(`-${d} HP`); }
  S.meta.testMem[node.test] = { ...(S.meta.testMem[node.test] || {}), choice: i };
  c.resolved = true;
  applyRewards(rw); rw.notes = notes;
  save(); changed();
  return { ok: true, rewards: rw };
}
export function restNode(choice) {
  const R = S.run; const c = R.map; const node = curNode();
  if (!c || c.resolved || !node || node.type !== 'rest') return null;
  const max = playerStats().hp; let text;
  if (choice === 'heal') { const h = Math.round(max * 0.4); R.hp = Math.min(max, curHp() + h); text = `You sleep on cold stone. +${h} HP.`; }
  else if (STATS.includes(choice)) { const g = 2 + Math.floor(c.n / 3); R.stats[choice] += g; text = `You train until your hands shake. +${g} ${STAT_NAMES[choice]}.`; }
  else return null;
  c.resolved = true;
  save(); changed();
  return { text };
}
export function merchantOffers(n) {
  const FM = FLOOR_MATS[n];
  return [
    { id: 'ration', name: 'Field Ration', desc: 'Heal 35% HP.', gold: Math.round(8 * Math.pow(n, 1.3)) },
    { id: 'matG', name: `${MATERIALS[FM.g].name} ×3`, desc: 'Local goods. Overpriced.', gold: Math.round(10 * Math.pow(n, 1.5)) },
    { id: 'matF', name: `${MATERIALS[FM.f].name} ×2`, desc: 'Barely used.', gold: Math.round(16 * Math.pow(n, 1.5)) },
    { id: 'trade', name: `Trade: ${MATERIALS[FM.f].name} ×4 → ${MATERIALS[FM.b].name} ×1`, desc: 'The merchant knows a guy.', mats: { [FM.f]: 4 } },
  ];
}
export function merchantBuy(id) {
  const R = S.run; const c = R.map; const node = curNode();
  if (!c || !node || node.type !== 'merchant') return false;
  const o = merchantOffers(c.n).find((x) => x.id === id); if (!o) return false;
  if (o.gold && R.gold < o.gold) { msg('[Insufficient gold. The merchant sighs.]', 'snark'); changed(); return false; }
  if (o.mats && !hasMats(o.mats)) { msg('[Not enough materials to trade.]', 'snark'); changed(); return false; }
  if (o.gold) R.gold -= o.gold;
  if (o.mats) spendMats(o.mats);
  const FM = FLOOR_MATS[c.n];
  if (id === 'ration') { const max = playerStats().hp; R.hp = Math.min(max, curHp() + Math.round(max * 0.35)); }
  if (id === 'matG') addMat(FM.g, 3);
  if (id === 'matF') addMat(FM.f, 2);
  if (id === 'trade') addMat(FM.b, 1);
  msg(`[Purchased: ${o.name}]`);
  save(); changed(); return true;
}

// ---------- crafting: gear ----------
function craftedStats(n, up, slot, main) {
  const p = (2 + n * 1.6) * 2.2 * (1 + 0.15 * up);
  if (slot === 'weapon') return { [main]: Math.round(p * 0.9), crit: 0.03 };
  if (slot === 'armor') return { def: Math.round(p * 0.5), hp: Math.round(p * 3.5) };
  return { spd: Math.max(1, Math.round(p * 0.25)), crit: 0.03, hp: Math.round(p * 1.5) };
}
export function craftGear(n) {
  const R = S.run; const rec = GEAR_RECIPES[n]; if (!rec) return null;
  if (!hasMats(rec.cost)) { msg('[Not enough materials.]', 'snark'); changed(); return null; }
  if (R.gold < rec.gold) { msg('[Not enough gold for the forge fee.]', 'snark'); changed(); return null; }
  spendMats(rec.cost); R.gold -= rec.gold;
  const main = R.cls ? CLASSES[R.cls].main : 'atk';
  const it = { id: S.meta.itemId++, slot: rec.slot, rarity: 'epic', name: rec.name, st: craftedStats(n, 0, rec.slot, main), value: Math.round(rec.gold / 2), craft: n, up: 0, main };
  addItem(it);
  msg(`[Forged: ${rec.name}]`, 'loot-epic');
  save(); changed(); return it;
}
export function upgradeGear(id) {
  const R = S.run; const it = R.inv.find((i) => i.id === id);
  if (!it || !it.craft || it.up >= MAX_UP) return false;
  const c = upgradeCost(it.craft, it.up);
  if (!hasMats(c)) { msg('[Not enough materials to upgrade.]', 'snark'); changed(); return false; }
  spendMats(c); it.up++;
  it.st = craftedStats(it.craft, it.up, it.slot, it.main || 'atk');
  it.name = `${GEAR_RECIPES[it.craft].name} +${it.up}`;
  it.rarity = it.up >= MAX_UP ? 'legendary' : 'epic';
  it.value = Math.round(GEAR_RECIPES[it.craft].gold * (0.5 + 0.25 * it.up));
  msg(`[Upgraded: ${it.name}]`, 'loot-' + it.rarity);
  save(); changed(); return true;
}

// ---------- consumables ----------
export function brew(id) {
  const R = S.run; const c = CONSUMABLES[id]; if (!c) return false;
  if (!hasMats(c.cost)) { msg('[Not enough materials to brew.]', 'snark'); changed(); return false; }
  spendMats(c.cost); R.cons[id] = (R.cons[id] || 0) + 1;
  msg(`[Brewed: ${c.name}]`);
  save(); changed(); return true;
}
export const needsClimb = (id) => ['salve', 'ember', 'mirror'].includes(id);
export function useCons(id) {
  const R = S.run; const c = CONSUMABLES[id];
  if (!c || !(R.cons[id] > 0)) return false;
  if (needsClimb(id) && !R.map) { msg('[Use that during a climb.]', 'snark'); changed(); return false; }
  const max = playerStats().hp;
  if (id === 'salve') R.hp = Math.min(max, curHp() + Math.round(max * 0.5));
  if (id === 'tonic') R.buffs.tonic = (R.buffs.tonic || 0) + 3;
  if (id === 'ward') R.buffs.ward = (R.buffs.ward || 0) + 3;
  if (id === 'greed') R.buffs.greed = (R.buffs.greed || 0) + 5;
  if (id === 'ember') R.buffs.ember = R.map.n;
  if (id === 'mirror') R.buffs.mirror = R.map.n;
  R.cons[id]--;
  msg(`[Used: ${c.name}]`);
  save(); changed(); return true;
}
export function buffList() {
  const R = S.run; const b = R.buffs; const out = [];
  if (b.tonic > 0) out.push(`Wolfblood ×${b.tonic}`);
  if (b.ward > 0) out.push(`Ward ×${b.ward}`);
  if (b.greed > 0) out.push(`Lure ×${b.greed}`);
  if (R.map && b.ember === R.map.n) out.push('Ember');
  if (R.map && b.mirror === R.map.n) out.push('Mirror');
  return out;
}

// ---------- boss rematch keys ----------
export function craftKey(n) {
  const R = S.run; const c = keyCost(n);
  if (!R.cleared[n]) return false;
  if (!hasMats(c)) { msg('[Not enough materials to cut that key.]', 'snark'); changed(); return false; }
  spendMats(c); R.keys[n] = (R.keys[n] || 0) + 1;
  msg(`[Crafted: Floor ${n} Rematch Key]`);
  save(); changed(); return true;
}
export const rematchFoes = (n) => toFoes(rematchEnemies(n));
export function rematchOdds(n) { return estimate(buildParty(true), rematchFoes(n), {}, 40); }
export function rematch(n) {
  const R = S.run;
  if (!R.cleared[n] || !(R.keys[n] > 0) || R.map || R.pendingDeath) return null;
  R.keys[n]--;
  const res = simulate(buildParty(true), rematchFoes(n), {});
  if (R.buffs.tonic > 0) R.buffs.tonic--;
  if (R.buffs.ward > 0) R.buffs.ward--;
  let rewards = null;
  if (res.win) {
    const FM = FLOOR_MATS[n]; const f = floorDef(n); const B = nodeBase(n);
    const it = genItem(Math.min(14, n + 2), 'epic');
    rewards = applyRewards({ gold: (f.reward.gold || B.gold) * 3, xp: f.reward.xp * 1.5, mats: { [FM.b]: 3, [FM.f]: 4, [FM.g]: 2 }, items: [it] });
    msg(`[Rematch won: ${THEMES_GUARD(n)} drops bonus loot.]`, 'clear');
  } else msg('[Rematch lost. The guardian lets you crawl away. The key is gone.]', 'danger');
  save(); changed();
  return { ...res, pre: [], rewards, rematch: true };
}
const THEMES_GUARD = (n) => W.THEMES[n].guardian;

// ---------- companion gifts ----------
export function bondLevel(id) { const x = S.run.bond[id] || 0; let l = 0; for (let i = 1; i < BOND_LEVELS.length; i++) if (x >= BOND_LEVELS[i]) l = i; return l; }
export function giftValue(cid, matId) {
  const m = MATERIALS[matId]; const p = GIFT_PREFS[cid];
  const v = { g: 1, f: 2, b: 6 }[m.kind] * (1 + 0.3 * (m.floor - 1)) * (p.kind === m.kind ? 2 : 1) * (p.floors.includes(m.floor) ? 1.5 : 1);
  return Math.max(1, Math.round(v));
}
export function giftMat(cid, matId) {
  const R = S.run; const c = R.comps[cid];
  if (!c || !c.joined || c.gone || matCount(matId) < 1) return null;
  const before = bondLevel(cid); const v = giftValue(cid, matId);
  const liked = GIFT_PREFS[cid].kind === MATERIALS[matId].kind || GIFT_PREFS[cid].floors.includes(MATERIALS[matId].floor);
  R.mats[matId] = matCount(matId) - 1; R.bond[cid] = (R.bond[cid] || 0) + v;
  const after = bondLevel(cid);
  if (after > before) {
    c.trust += after - before;
    msg(`[Bond with ${COMPANIONS[cid].name} deepened: Lv.${after}. Trust +${after - before}.]`, 'unlock');
    if (after >= 3 && before < 3) msg(`[${COMPANIONS[cid].name} learned a Bond Art: ${COMPANIONS[cid].pastMove.name}]`, 'hidden');
  }
  save(); changed();
  return { v, level: after, up: after > before, line: liked ? GIFT_PREFS[cid].line : `${COMPANIONS[cid].name} accepts it politely. "...Thanks? I'll find a use for it."` };
}

// ---------- death & regression ----------
function die(n, cause) {
  const R = S.run;
  seeFloor(n).died = (seeFloor(n).died || 0) + 1;
  R.pendingDeath = { floor: n, cause };
  S.meta.deaths++;
  unlock('regress');
  msg('[You have died.]', 'danger');
  changed();
}

export function rpPreview() {
  const R = S.run;
  const best = Math.max(0, ...Object.keys(R.cleared).filter((k) => R.cleared[k]).map(Number));
  return Math.max(1, best + Math.floor(R.level / 4));
}

export function regress(reason = 'choice') {
  const R = S.run; const M = S.meta;
  if (R.phase !== 'play') return null;
  const gain = rpPreview();
  const floorsRemembered = Object.keys(R.seen).length;
  // merge memories of this life into permanent memory
  for (const [k, v] of Object.entries(R.seen)) {
    const m = M.memory[k] || {};
    M.memory[k] = {
      seen: true, cleared: m.cleared || !!v.cleared, answer: v.answer != null ? v.answer : m.answer,
      wrong: [...new Set([...(m.wrong || []), ...(v.wrong || [])])], choice: v.choice || m.choice,
      died: (m.died || 0) + (v.died || 0), betrayed: m.betrayed || !!v.betrayed,
      route: v.route || m.route || null, visited: [...new Set([...(m.visited || []), ...(v.visited || [])])], hiddenFound: m.hiddenFound || !!v.hiddenFound,
    };
  }
  const remembered = [];
  for (const [id, c] of Object.entries(R.comps)) if (c.joined) { M.compLives[id] = (M.compLives[id] || 0) + 1; remembered.push(COMPANIONS[id].name); }
  M.regressions++; M.rp += gain; M.rpTotal += gain;
  unlock('regress');
  S.run = newRun(M);
  S.log = [];
  msg(reason === 'death' ? '[Death confirmed. Regression initiated.]' : '[Voluntary regression accepted. Bold.]', 'memory');
  msg(`[You have been selected. Again.]`);
  msg(`[Memories preserved: ${floorsRemembered} floor${floorsRemembered === 1 ? '' : 's'}. Regression Points +${gain}.]`, 'memory');
  if (remembered.length) msg(`[${remembered.join(', ')} will not remember you. Not fully.]`, 'memory');
  msg('[Choose your class.]');
  save(); changed();
  return { gain, floorsRemembered, remembered };
}

export function buyTalent(id) {
  const t = TALENTS.find((x) => x.id === id); const M = S.meta;
  if (!t) return;
  const rank = M.talents[id] || 0;
  if (rank >= t.max) return;
  if (t.req && !(M.talents[t.req] > 0)) return;
  const c = t.cost(rank);
  if (M.rp < c) return;
  M.rp -= c; M.talents[id] = rank + 1;
  msg(`[Talent acquired: ${t.name} ${rank + 1}/${t.max}]`, 'memory');
  if (id === 'returner') { M.classes.returner = true; msg('[Class unlocked: Returner] (Selectable after regression)', 'hidden'); }
  if (id === 'headstart' && S.run.phase !== 'play') { /* applied at next run */ }
  save(); changed();
}

export { STATS, STAT_NAMES, SKILLS, CLASSES, COMPANIONS, FLOORS, CHOICES, TALENTS, RARITIES };
