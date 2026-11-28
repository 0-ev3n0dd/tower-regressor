// Game state + rules. No DOM here.
import { STATS, STAT_NAMES, SKILLS, CLASSES, COMPANIONS, FLOORS, CHOICES, TALENTS, RARITIES, ITEM_NAMES } from './data.js';
import { simulate, estimate } from './combat.js';
import * as W from './world.js';
import { MATERIALS, FLOOR_MATS, CONSUMABLES, GEAR_RECIPES, MAX_UP, NODE_TYPES, TESTS, buildMap, defaultRoute, nodeEnemies, rematchEnemies, nodeBase, upgradeCost, awakenCost, earlyUnlockCost, keyCost, GIFT_PREFS, BOND_LEVELS, CLIMB_CONS, openNext, gearBase, zoneMats } from './world.js';
import { ZONES, zoneOf, zoneDef, mechOf, CLUES, CLUE_CATS, ENDINGS, TRUE_ENDINGS, SIGILS, SEAL_ORDER, RUIN_FLOORS, ZONE_BOSS_FLOORS, LORE, TUNE, TRUE_NAME, refStats } from './zones.js';

export const SAVE_KEY = 'tower-regressor-save-v1'; // key kept so v1 saves migrate in place
export const SAVE_VERSION = 3;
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
    // v3
    clues: {}, endings: {}, zonesSeen: {}, echoes: 0, dooms: 0, blessMem: {}, cycles: 0, refusals: 0,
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
    // v3: greed, corruption, active party, blessings, throne
    greed: 0, corruption: 0, active: null, blessings: 0, blessOffer: null, throne: null, ending: null, keystone: false, zoneIntro: null, zonesThisRun: {}, top: 0, benched: {},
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
  const b = S.meta.talents.body || 0;
  return (1 + 0.1 * S.meta.regressions) * (1 + 0.1 * Math.min(5, b) + 0.05 * Math.max(0, b - 5)) * (1 + 0.01 * S.meta.bestFloor) * ironWill();
}
// Iron Will: every Blessing you refuse makes you permanently a little stronger (max +50%).
export const ironWill = () => 1 + Math.min(0.5, 0.02 * (S.meta.refusals || 0));
// Tower Attunement: each floor past 10 cleared this run makes you stronger; Blessings (+Greed) add more.
export function topCleared() { return S.run.top || 0; }
export function attunement() { return Math.pow(TUNE.attune, Math.max(0, topCleared() - 10)); }
export function runMult() {
  const t = S.meta.talents.tempered || 0;
  return attunement() * Math.pow(TUNE.bless, S.run.blessings || 0) * (1 + 0.08 * t * Math.max(1, S.meta.dooms || 0));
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
  const cor = R.corruption || 0; const rm = runMult();
  const dmgM = (fl.blood ? 1.3 : 1) * (fl.altarComp ? 1.4 : 1) * (1 + 0.05 * cor) * rm;
  const hpM = (fl.blood ? 0.75 : 1) * Math.max(0.3, 1 - 0.05 * cor) * rm;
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
  const p = gearBase(tier) * rar.mult * (0.85 + r() * 0.3);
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
  if (k === 'crate') addItem(genItem(Math.max(1, Math.min(100, R.floor - 1))));
  else msg(`[Purchased: ${it.name}]`);
  changed();
}

// ---------- skills ----------
export const SKILL_MAX = 15;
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
  msg(`[${SKILLS[k].name} reached Lv.${R.skillLv[k]}${R.skillLv[k] > 10 ? ' (Transcended)' : R.skillLv[k] > 5 ? ' (Awakened)' : ''}.]`, R.skillLv[k] > 5 ? 'hidden' : 'sys');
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
export const PARTY_MAX = 3;
// Up to 3 companions fight with you. Choose who in the Party window.
export function activeComps() {
  const j = joinedComps(); const R = S.run; const bench = R.benched || {};
  const a = (R.active || []).filter((id) => j.includes(id)).slice(0, PARTY_MAX);
  for (const id of j) if (a.length < PARTY_MAX && !a.includes(id) && !bench[id]) a.push(id);
  return a;
}
export function toggleActive(id) {
  const R = S.run; if (!joinedComps().includes(id)) return false;
  R.benched = R.benched || {};
  let a = activeComps();
  if (a.includes(id)) { a = a.filter((x) => x !== id); R.benched[id] = true; }
  else {
    delete R.benched[id];
    if (a.length >= PARTY_MAX) { const out = a.pop(); R.benched[out] = true; }
    a.push(id);
  }
  R.active = a; save(); changed(); return true;
}

export function compUnit(id) {
  const c = COMPANIONS[id]; const lives = S.meta.compLives[id] || 0;
  const bl = bondLevel(id);
  const sc = (1 + 0.16 * (S.run.level - 1)) * (1 + 0.15 * (S.meta.talents.bond || 0)) * (1 + 0.1 * lives) * (1 + 0.08 * bl) * runMult() * (1 + 0.01 * S.meta.bestFloor);
  const b = c.base;
  return {
    id, name: c.name, side: 'party', hp: Math.round(b.hp * sc), maxHp: Math.round(b.hp * sc), mp: b.mp, maxMp: b.mp,
    atk: b.atk * sc, mag: b.mag * sc, def: b.def * sc, spd: b.spd + S.run.level * 0.3, crit: 0.08, eva: 0.03,
    tank: !!c.tank, skills: c.skills.map((k) => ({ key: k, lvl: 1 })), tauntLine: 'HIT ME, COWARDS!',
    pastMove: lives > 0 || bl >= 3 ? c.pastMove : null, pastChance: Math.min(0.4, 0.1 * lives + (bl >= 3 ? 0.08 : 0) + (bl >= 5 ? 0.07 : 0)), he: ['daeho', 'gunwoo', 'baek'].includes(id) ? 'he' : 'she',
  };
}

export function curHp() { const max = playerStats().hp; return S.run.hp == null ? max : Math.max(0, Math.min(max, S.run.hp)); }
export function buildParty(full = false) {
  const R = S.run; const p = playerStats(); const b = R.buffs;
  const dm = (b.tonic > 0 ? 1.25 : 1) * (R.map && b.ember === R.map.n ? 1.2 : 1);
  const onFloor = (k) => R.map && b[k] === R.map.n;
  const player = {
    id: 'player', name: 'You', side: 'party', hp: full ? p.hp : curHp(), maxHp: p.hp, mp: p.mp, maxMp: p.mp, atk: p.atk * dm, mag: p.mag * dm, def: p.def * (b.ward > 0 ? 1.35 : 1),
    spd: p.spd, crit: p.crit, eva: p.eva, regs: S.meta.regressions, revive: !!(onFloor('mirror') || onFloor('phoenix')), reviveAt: onFloor('phoenix') ? 0.6 : 0.3,
    skills: skillList().filter((s) => s.unlocked).map((s) => ({ key: s.key, lvl: s.lvl })),
  };
  return [player, ...activeComps().map(compUnit)];
}
// Zone mechanics in fights
export function fightOpts(n, climbing = true) {
  const R = S.run; const o = {};
  if (n > 12) o.armorK = 60 * (refStats(n).atk / 140) * TUNE.armor;
  if (climbing && mechOf(n) === 'time' && n > 12 && !(R.map && R.buffs.hourglass === n)) o.enrage = { every: 8, amt: 0.1 };
  return o;
}
function copyOfYou(name, frac, id, n) {
  const p = playerStats();
  // copies keep your offence, but their armour is capped to the floor's level (otherwise high-DEF builds stalemate)
  const dcap = n > 12 ? refStats(n).def * 2 : Infinity;
  return { id, name, side: 'enemy', hp: Math.round(p.hp * frac), maxHp: Math.round(p.hp * frac), mp: 0, maxMp: 0, atk: Math.max(p.atk, p.mag) * frac, mag: 0, def: Math.min(p.def * frac, dcap), spd: p.spd, crit: p.crit, eva: 0.02, skills: [] };
}
function zoneExtras(n, kind) {
  const out = [];
  if (mechOf(n) === 'mirror' && n > 12) out.push(copyOfYou('Your Reflection', 0.3, 'refl', n));
  return out;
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
  // The System does not foresee betrayal. That's the point.
  return estimate(buildParty(), bossFoes(n), fightOpts(n), 40);
}
// The floor boss, with zone mechanics and late consequences of early choices
export function bossFoes(n) {
  const R = S.run; const f = FLOORS[n - 1]; const list = buildEnemies(f);
  if (n === 60 && R.choicesMade[6] === 'f6_gold') for (const e of list) { e.hp = e.maxHp = Math.round(e.maxHp * 1.25); }
  if (n === 60 && R.comps.baek && R.comps.baek.gone === 'defected') list.push({ ...compUnit('baek'), id: 'baekE', side: 'enemy', name: 'Baek (bought)', pastMove: null });
  if (n === 90 && R.flags.sacrificed) { const c = COMPANIONS[R.flags.sacrificed]; list.push({ ...copyOfYou(`Echo of ${c.name}`, 0.5, 'sacE', n), name: `Echo of ${c.name}` }); }
  return [...list, ...zoneExtras(n, 'boss')];
}

// ---------- tower ----------
export const floorDef = (n) => FLOORS[n - 1];
export const mem = (n) => S.meta.memory[n] || null;

export function canSpeedClear(n) {
  const m = mem(n); const f = floorDef(n);
  return !!(m && m.cleared && f.type !== 'choice' && n !== 100 && S.run.floor === n && !S.run.blessOffer && !(S.run.map && S.run.map.n === n && S.run.map.path.length));
}

export function memoryNotes(n) {
  const m = mem(n); const f = floorDef(n); const notes = [];
  if (n === 75 && S.run.flags.leftYuna && !m) notes.push('[Sister Ahn] "I heard what you did on Floor 3. You stepped over a bleeding girl." She won\'t open the door for you.');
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
  if (n === 75 && S.run.flags.leftYuna) notes.push('[Sister Ahn] "I heard what you did on Floor 3. You stepped over a bleeding girl." She won\'t open the door for you. (Unless you remember her name.)');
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
  if (!R.cleared[n] && f.intro && f.boss) pre.push(f.intro);
  if (f.betrayal && sr && sr.joined && !sr.gone && !plan) pre.push((S.meta.compLives.seorin || 0) > 0 ? 'Seo-rin\'s hand is on her dagger. It stays there. "...Not you. Not again."' : 'Seo-rin glances at the hunters, then at you. "Paid them off already. Relax."');
  const bk = R.comps.baek;
  if (n === 60 && bk && bk.joined && !bk.gone && R.greed >= 8) {
    bk.gone = 'defected';
    pre.push('Baek looks at the Tithe-Collector\'s gold, then at you. "You taught me everything has a price." He walks over to the other side.');
    msg('[Companion lost: Baek. Reason: you made greed look good.]', 'danger');
  } else if (n === 60 && bk && bk.joined && !bk.gone) pre.push('The Collector offers Baek a fortune. He spits on it. "Not for sale. Not this time."');
  if (n === 60 && R.choicesMade[6] === 'f6_gold') pre.push('[The Collector opens Mammon\'s ledger to page one. "250 gold, Floor 6. With interest." It grows larger.]');
  if (n === 90 && R.flags.sacrificed) pre.push(`[Something steps out of the Builder's shadow: an echo of ${COMPANIONS[R.flags.sacrificed].name}, the one you gave to the altar on Floor 9.]`);
  const res = simulate(buildParty(), bossFoes(n), { betray: plan, ...fightOpts(n) });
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
    if (c.needsNotLeftYuna && S.run.flags.leftYuna) return false;
    return true;
  });
}

function join(id, trust, quiet) {
  const R = S.run; const lives = S.meta.compLives[id] || 0; const c = COMPANIONS[id];
  if (id === 'gunwoo' && joinedComps().includes('daeho')) { trust += 2; msg('[Dae-ho and Gunwoo bump fists so hard the cave shakes. Gunwoo trusts you because his brother does. Trust +2]', 'unlock'); }
  R.comps[id] = { joined: true, trust: trust + lives, gone: null };
  msg(`[${c.name} (${c.role}) has joined your party.]`, 'unlock');
  if (lives > 0) msg(`[Remnant Memory] ${c.deja[Math.min(lives, 3) - 1]}`, 'memory');
  unlock('party', '[Party window unlocked.]');
}

export function choose(n, id, auto = false) {
  const R = S.run; const f = floorDef(n);
  const list = f.type === 'choice' ? f.choices : f.postChoices || [];
  if (!availableChoices(n, list).includes(id)) return null;
  const isPost = f.type !== 'choice';
  if (!isPost && ((!auto && !atBoss(n)) || R.cleared[n])) return null;
  if (isPost && (!R.cleared[n] || R.choicesMade[n])) return null;
  const seen = seeFloor(n); seen.choice = id; R.choicesMade[n] = id;
  const out = []; let skipTo = null;
  const ps = playerStats();
  switch (id) {
    case 'f3_help': R.gold = Math.max(0, R.gold - 15); out.push('You bind her wounds. It hurts you more than it should.', '"Thank you. You\'re bad at bandages. Sorry."'); join('yuna', 1); break;
    case 'f3_leave': gainGold(40); R.flags.leftYuna = true; out.push('You step over her. Behind you, the Administrator laughs.', '[+40 gold. The System says nothing. Loudly.]'); addGreed(1, 'You left her bleeding.'); break;
    case 'f3_mem': out.push('She freezes when you say her name.', '[Hidden dialogue] Trust established instantly.'); join('yuna', 3); break;
    case 'f6_free': out.push('You smash the chains. He hugs you. Ribs crack.', '"I\'m Dae-ho! I owe you lunch. And my life. Mostly lunch."'); join('daeho', 1); break;
    case 'f6_gold': gainGold(250); out.push('You fill your pockets. The prisoner remembers your face.', '[+250 gold]'); addGreed(2, 'You chose gold over a man in chains.'); break;
    case 'f6_mem': gainGold(250); out.push('Dae-ho pulls a key from his boot, laughing. "How did you know?"', '[Secret route] You take the gold AND the friend.'); join('daeho', 2); break;
    case 'f9_companion': {
      const ids = joinedComps(); const v = ids[ids.length - 1]; const c = COMPANIONS[v];
      R.comps[v].gone = 'sacrificed'; R.flags.altarComp = true; R.flags.sacrificed = v; addGreed(3, `You traded ${c.name} for power.`);
      out.push(`${c.name} steps onto the altar before you can stop them.`, `"Climb, idiot. Make it worth it."`, `[${c.name} is gone. Power surges through you. +40% ATK/MAG]`);
      break;
    }
    case 'f9_blood': R.flags.blood = true; addGreed(1, 'You bled for power.'); out.push('You cut your palm. The altar drinks. And drinks.', '[-25% max HP this run. +30% ATK/MAG]');
      if (!S.meta.classes.bloodKnight) { S.meta.classes.bloodKnight = true; out.push('[Hidden class unlocked: Blood Knight] (Selectable after regression)'); msg('[Hidden class unlocked: Blood Knight]', 'hidden'); }
      break;
    case 'f9_gold':
      if (R.gold < 400) { msg('[Insufficient gold. The altar is offended.]', 'snark'); changed(); seen.choice = null; delete R.choicesMade[n]; return { fail: true }; }
      R.gold -= 400; addGreed(1, 'You paid the altar. It learned your price.'); out.push('The altar eats your gold. It burps.', '[-400 gold]'); break;
    case 'f9_mem': gainGold(200); out.push('You strike the cracked rune. The altar shatters. A hidden stair spirals up past Floor 10.', '[Secret route] Floor 10 bypassed. +200 gold.'); skipTo = 11; break;
    case 'f8_accept': out.push('"Fine. Don\'t slow me down." She doesn\'t say thank you.'); join('seorin', 0); break;
    case 'f8_refuse': out.push('She shrugs and vanishes. You feel watched for the rest of the floor.'); break;
    case 'f8_mem': R.gold = Math.max(0, R.gold - 100); addGreed(1, 'You bought loyalty.'); out.push('Her eyes go cold, then thoughtful. "...Double it, then."', '[Hidden dialogue] -100 gold. Seo-rin\'s loyalty is bought. Properly.'); join('seorin', 3); break;
    default: {
      const c = CHOICES[id] || {};
      if (c.join) {
        const [cid, tr] = c.join;
        join(cid, tr);
        out.push(...joinLines(id));
        if (cid === 'iyeon') grantClue('c2');
        if (id === 'f55_buy') R.flags.baekBought = true;
      } else if (id === 'f55_leave') out.push('You walk past the auction. Somewhere behind you, the rogue laughs. "Your loss!"');
      else if (!c.eff) out.push('You make your choice.');
      if (c.eff) { const e = applyEff(n, c.eff); applyRewards(e.rw); out.push(...(e.notes.length ? [`[${e.notes.join(', ')}]`] : [])); }
    }
  }
  let rewards = null;
  if (!isPost) rewards = clearFloor(n, { skipTo });
  save(); changed();
  return { out, rewards };
}
const JOIN_LINES = {
  f15_take: ['The girl grabs your hand. Her reflection grabs the other. "I\'m Mirae. She\'s also Mirae. We\'re coming."'],
  f15_mem: ['Mirae stares. Her reflection bursts into tears. "...We knew you\'d come back."'],
  f35_dig: ['You dig until your hands bleed. The giant crawls free. "Gunwoo. You smell like my idiot brother\'s friends."'],
  f35_mem: ['He goes still at his brother\'s name, then laughs. "Then I\'ll hold still."'],
  f55_buy: ['You pay. The rogue bows. "Baek. Property of you. For now. Everything has a price, boss."'],
  f55_free: ['The riot is glorious. Baek walks off the block whistling. "Free AND employed? I like you."'],
  f55_mem: ['Baek grins. "Ha! Fine. I always pay my debts. Eventually."'],
  f75_free: ['The lock breaks. The priestess steps out, blinking. "Sister Ahn. Thank you. Ask me anything, except what I believe. I\'m still working that out."'],
  f75_mem: ['Sister Ahn\'s hands shake. "He was a man. I knew it." She walks out of the confessional and never looks back.'],
  f85_help: ['You talk for hours: about the floors, the greed, the System. Finally she opens the box. "Iyeon. Last of the builders. Let\'s not repeat them."'],
  f85_mem: ['Iyeon\'s eyes widen. "That note was real. Then so are you."'],
};
const joinLines = (id) => JOIN_LINES[id] || [];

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

// Memory Ascent (talent): speed-clear every remembered floor in a row, choices and Blessings included.
export function canAscend() {
  const R = S.run; const n = R.floor; const m = mem(n);
  if (!(S.meta.talents.ascent > 0) || R.phase !== 'play' || R.map || R.pendingDeath || R.throne || R.ending) return false;
  if (R.blessOffer) return S.meta.blessMem[R.blessOffer] != null;
  if (!m || !m.cleared || n >= 100) return false;
  const f = floorDef(n);
  if (f.type === 'choice') return !!(m.choice && availableChoices(n, f.choices).includes(m.choice));
  return true;
}
export function ascend() {
  const R = S.run; let count = 0; const start = R.floor;
  for (let guard = 0; guard < 120 && canAscend(); guard++) {
    if (R.blessOffer) { acceptBlessing(!!S.meta.blessMem[R.blessOffer], true); continue; }
    const n = R.floor; const f = floorDef(n);
    if (f.type === 'choice') { seeFloor(n); choose(n, mem(n).choice, true); if (!R.routes[n]) R.routes[n] = (mem(n).route) || defaultRoute(n); }
    else {
      if (f.type === 'puzzle') seeFloor(n).answer = f.answer;
      if (!R.routes[n]) R.routes[n] = (mem(n) && mem(n).route) || defaultRoute(n);
      clearFloor(n, { speed: true, quiet: true });
      const pc = mem(n).choice;
      if (f.postChoices && pc && availableChoices(n, f.postChoices).includes(pc)) choose(n, pc);
    }
    count++;
  }
  if (count) msg(`[Memory Ascent] You climb from Floor ${start} to Floor ${R.floor} on memory alone. ${count} floor${count > 1 ? 's' : ''}.`, 'memory');
  save(); changed();
  return { count, from: start, to: R.floor };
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
  R.top = Math.max(R.top || 0, n);
  if (!opts.quiet) { if (f.quip) msg(f.quip, 'clear'); else msg(`[Floor ${n} cleared.]`, 'clear'); }
  v3OnClear(n, opts);
  if (n === 1) { unlock('skills', '[Skill window unlocked.]'); }
  if (n === 2) { unlock('shop', '[Shop unlocked. Gold now has a purpose.]'); unlock('farm', '[Farming unlocked. Cleared floors auto-run along the route you took.]'); }
  if (n >= 4) unlock('regress', '[A strange option has appeared in your status window: Regression.]');
  if (n === 6 && !S.meta.classes.swordsaint) { S.meta.classes.swordsaint = true; msg('[Milestone: Floor 6. Class "Swordsaint" can be chosen after regression.]', 'hidden'); }
  changed();
  return rw;
}

// ---------- v3: clues, greed, blessings, zones ----------
const GLITCH_AT = { 30: 'g2', 50: 'g3', 70: 'g4', 90: 'g5' };
export function grantClue(id, quiet) {
  const M = S.meta; if (!CLUES[id] || M.clues[id]) return false;
  M.clues[id] = Date.now();
  unlock('journal', '[Journal unlocked. Clues, ruins and memories are recorded there.]');
  const c = CLUES[id];
  if (!quiet) {
    if (c.cat === 'glitch') msg(c.text, 'glitch');
    msg(`[Journal: ${c.name}]`, c.cat === 'glitch' ? 'glitch' : 'memory');
  }
  checkClassUnlocks();
  changed(); return true;
}
export const hasClue = (id) => !!S.meta.clues[id];
export function loreStage() {
  const M = S.meta;
  if (M.clues.dm2 || M.clues.g4) return 'truth';
  if (M.clues.g1 || M.bestFloor >= 31) return 'cracks';
  return 'worship';
}
export function addGreed(k, why) {
  const R = S.run; R.greed = (R.greed || 0) + k;
  const st = loreStage();
  const tail = st === 'worship' ? 'The System approves.' : st === 'cracks' ? 'The System\'s window flickers.' : '[...careful.]';
  msg(`[Greed +${k}: ${R.greed}] ${why || ''} ${tail}`.trim(), 'greed');
}
function checkClassUnlocks() {
  const M = S.meta; const R = S.run;
  const give = (id, why) => { if (M.classes[id]) return; M.classes[id] = true; msg(`[${why}] Class "${CLASSES[id].name}" can be chosen after regression.`, 'hidden'); };
  const ruins = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9'].filter((k) => M.clues[k]).length;
  if (ruins >= 9) give('heir', 'Hidden class unlocked');
  if ((M.echoes || 0) >= 5) give('echoWalker', 'Hidden class unlocked');
  let hz = 0; for (let n = 31; n <= 40; n++) if ((M.memory[n] && M.memory[n].hiddenFound) || (R.seen[n] && R.seen[n].hiddenFound)) hz++;
  if (hz >= 3) give('shadowblade', 'Hidden class unlocked');
}
function v3OnClear(n, opts) {
  const R = S.run; const M = S.meta; const f = floorDef(n);
  if (n === 3) unlock('journal', '[Journal unlocked. The System keeps notes. So should you.]');
  if (f.sigil) grantClue(f.sigil, opts.quiet);
  if (GLITCH_AT[n]) grantClue(GLITCH_AT[n], opts.quiet);
  const ms = { 20: 'mirrorKnight', 30: 'plagueDoctor', 50: 'chronomancer' };
  if (ms[n] && !M.classes[ms[n]]) { M.classes[ms[n]] = true; msg(`[Milestone: Floor ${n}. Class "${CLASSES[ms[n]].name}" can be chosen after regression.]`, 'hidden'); }
  if (n === 60 && (R.greed || 0) === 0 && !M.classes.ascetic) { M.classes.ascetic = true; msg('[Hidden class unlocked: Ascetic] You reached Floor 60 wanting nothing. The System has no idea what to do with you.', 'hidden'); }
  if (n === 55) { const s = R.comps.seorin; if (s && s.joined && !s.gone && s.trust >= 3) { msg('Seo-rin stops you in the market. "There\'s something I should have told you on Floor 10."', 'memory'); grantClue('c1', opts.quiet); } }
  if (ZONE_BOSS_FLOORS.includes(n) && n < 100) {
    R.blessOffer = n;
    if (!opts.quiet) msg(`[Zone cleared: ${zoneDef(n).name}. The System offers a Blessing.]`, 'unlock');
  }
  if (n === 100 && !R.throne) { R.throne = { stage: 'choose' }; msg('[The throne is empty. It is waiting for you.]', 'hidden'); }
  checkClassUnlocks();
}
export function blessingText() {
  const st = loreStage();
  if (st === 'worship') return { title: 'System Blessing', body: 'The System is pleased with you. Accept its blessing: +12% HP and ATK/MAG for the rest of this life.', yes: 'Accept the gift (+2 Greed)', no: 'Refuse' };
  if (st === 'cracks') return { title: 'System Blessing?', body: 'The window glitches as it offers: +12% HP and ATK/MAG for this life. Under the text, faintly: [d̷o̷n̷\'̷t̷]', yes: 'Accept anyway (+2 Greed)', no: 'Refuse' };
  return { title: 'Bait', body: 'You know what this is now. Power, offered to see if you\'ll take it. +12% HP and ATK/MAG for this life. The System says nothing at all.', yes: 'Take the bait (+2 Greed)', no: 'Refuse' };
}
export function acceptBlessing(yes, quiet) {
  const R = S.run; const n = R.blessOffer; if (!n) return false;
  R.blessOffer = null; S.meta.blessMem[n] = !!yes;
  if (yes) { R.blessings = (R.blessings || 0) + 1; addGreed(2, 'You accepted a Blessing.'); if (!quiet) msg(`[Blessed ×${R.blessings}. Power floods in. It feels wonderful. That is the point.]`, 'level'); }
  else { S.meta.refusals = (S.meta.refusals || 0) + 1; if (!quiet) msg(`[Blessing refused. The window lingers, then closes. Was that... relief?] Iron Will: +${Math.round((ironWill() - 1) * 100)}% (permanent).`, 'memory'); }
  save(); changed(); return true;
}
// zone intros (first time ever) and a feed line each run
function enterZone(n) {
  const R = S.run; const z = zoneOf(n); const Z = ZONES[z - 1];
  if (n !== Z.from && R.zonesThisRun[z]) return;
  if (R.zonesThisRun[z]) return;
  R.zonesThisRun[z] = true;
  if (z === 1) return;
  if (!S.meta.zonesSeen[z]) { S.meta.zonesSeen[z] = true; R.zoneIntro = z; }
  msg(`[Zone ${z}: ${Z.name}] ${Z.mech ? `Mechanic: ${Z.mechName}.` : ''}`, 'zone');
}
export function dismissZoneIntro() { S.run.zoneIntro = null; save(); changed(); }

// ---------- migration ----------
function migrate() {
  const R = S.run;
  if ((S.v || 1) < 2) {
    for (const k of Object.keys(R.cleared)) if (R.cleared[k] && !R.routes[k]) R.routes[k] = defaultRoute(+k);
    if (R.farm && !R.routes[R.farm]) R.farm = null;
    R.farmProg = { i: 0, t: 0, laps: 0 };
    S.v = 2;
    msg('[System update v2] Floors are now branching maps with their own materials. Your cleared floors were given a default farming route. Clear them again to save a better one.', 'hidden');
  }
  if ((S.v || 1) < 3) {
    const M = S.meta;
    for (const k of ['clues', 'endings', 'zonesSeen', 'blessMem']) M[k] = M[k] || {};
    for (const k of ['echoes', 'dooms', 'cycles', 'refusals']) M[k] = M[k] || 0;
    for (const [k, v] of Object.entries({ greed: 0, corruption: 0, blessings: 0, keystone: false, zonesThisRun: {}, benched: {} })) if (R[k] == null) R[k] = v;
    R.top = Math.max(0, ...Object.keys(R.cleared).filter((k) => R.cleared[k]).map(Number));
    // greed you already earned in earlier choices
    const g = { f3_leave: 1, f6_gold: 2, f8_mem: 1, f9_companion: 3, f9_blood: 1, f9_gold: 1 };
    for (const id of Object.values(R.choicesMade || {})) R.greed += g[id] || 0;
    if (R.floor > 12 && R.cleared[12]) R.floor = 13;
    S.v = SAVE_VERSION;
    msg('[System update v3] The tower now has 100 floors in 10 zones. A Journal records clues. Some choices you made are now counted as Greed. The System is... watching more closely.', 'hidden');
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
    enterZone(n);
    if (n >= 11 && S.meta.regressions >= 1) grantClue('g1');
    if (n > 12 && mechOf(n) === 'dark') msg('[Darkness] You can only see one step ahead.', 'zone');
    if (!isUnlocked('maps')) { unlock('maps'); msg('[Each floor is a map. Pick a path upward. HP carries between stops; rest spots heal. The floor boss waits at the top.]', 'unlock'); }
    if (hiddenRevealed(n)) msg(`[Memory] You remember a hidden path on Floor ${n}.`, 'memory');
  }
  changed();
  return true;
}
export function endClimb() {
  const R = S.run; const c = R.map; if (!c) return;
  if (R.buffs.ember === c.n) delete R.buffs.ember;
  for (const k of ['mirror', 'antidote', 'lantern', 'hourglass', 'lens', 'phoenix']) if (R.buffs[k] === c.n) delete R.buffs[k];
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
  const ids = (c.pos == null ? [...m.start] : [...m.nodes[c.pos].next]).filter((id) => !m.nodes[id].rubble);
  if (hiddenRevealed(c.n) && c.pos === m.nodes.h.from && !c.path.includes('h')) ids.push('h');
  return ids;
}
export function mapView(n) {
  const m = buildMap(n); const c = S.run.map && S.run.map.n === n ? S.run.map : null;
  const next = c ? nextNodes() : [];
  const curRow = c && c.pos ? m.nodes[c.pos].row : -1;
  const reveal = mapRevealed(n); const showHidden = hiddenRevealed(n);
  const mm = mem(n); const memRoute = (mm && mm.route) || []; const saved = S.run.routes[n] || [];
  const mech = n > 12 ? mechOf(n) : null; const R = S.run;
  const lit = !!(c && (R.buffs.lantern === n || R.buffs.lens === n));
  const memVisited = (mm && mm.visited) || []; const seenVisited = (R.seen[n] && R.seen[n].visited) || [];
  const adj = c ? (c.pos == null ? m.start : m.nodes[c.pos].next) : [];
  const nodes = Object.values(m.nodes).filter((x) => !x.hidden || showHidden).map((x) => {
    let state = 'locked';
    if (c && c.path.includes(x.id)) state = c.pos === x.id ? 'current' : 'visited';
    else if (next.includes(x.id)) state = 'available';
    let known = reveal || x.type === 'boss' || x.row <= curRow + 1 || state !== 'locked';
    if (mech === 'dark' && !lit) known = x.type === 'boss' || x.row <= curRow + 1 || state !== 'locked' || memRoute.includes(x.id) || (x.hidden && showHidden);
    let type = x.type;
    const remembered = memVisited.includes(x.id) || seenVisited.includes(x.id) || R.cleared[n];
    if (x.fake && !remembered && !lit && state !== 'visited' && state !== 'current') type = x.fake;
    if (x.rubble) { const spotted = reveal || lit || adj.includes(x.id); type = 'rubble'; known = spotted; state = 'blocked'; }
    return { ...x, type, realType: x.type, state, known, memRoute: memRoute.includes(x.id), saved: saved.includes(x.id) };
  });
  return { ...m, nodes, climb: c, mech };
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
    case 'echo': rw.gold = B.gold * 0.8; rw.xp = B.xp * 1.0; add('f', range(2, 3)); add('b', chance(o.farm ? 0.15 : 0.5)); break;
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
  c.pos = id; c.path.push(id); c.resolved = false; c.loot = null;
  const seen = seeFloor(c.n); seen.visited = [...new Set([...(seen.visited || []), id])];
  const out = { node, type: node.type };
  if (node.fake) out.lie = node.fake;
  const mech = c.n > 12 ? mechOf(c.n) : null;
  const drain = mech === 'poison' && R.buffs.antidote !== c.n ? 0.04 : mech === 'collapse' ? 0.02 : 0;
  if (drain && node.type !== 'rest') {
    const max = playerStats().hp; const d = Math.round(max * drain); R.hp = Math.max(1, curHp() - d);
    out.drain = { amt: d, why: mech === 'poison' ? 'Poison' : 'Falling stone' };
  }
  switch (node.type) {
    case 'treasure': case 'gather': case 'hidden':
      out.rewards = grantNode(c.n, node); c.resolved = true;
      if (node.type === 'hidden') {
        seen.hiddenFound = true; msg('[Hidden node] Your memories led you somewhere the System did not intend.', 'memory');
        if (RUIN_FLOORS[c.n]) { out.ruin = RUIN_FLOORS[c.n]; grantClue(RUIN_FLOORS[c.n]); }
        checkClassUnlocks();
      }
      if (node.type === 'treasure' && mech === 'greed') c.loot = out.rewards;
      break;
    case 'merchant': c.resolved = true; break;
    case 'boss':
      if (!R.cleared[c.n]) {
        const max = playerStats().hp; R.hp = Math.min(max, curHp() + Math.round(max * 0.25));
        msg(c.n > 12 ? `[${floorDef(c.n).guardian} waits for you to catch your breath. +25% HP.]` : '[The Administrator lets you catch your breath. +25% HP. "I want this to be fair. Ish."]');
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
  if (node.type === 'boss') return bossFoes(c.n);
  if (node.type === 'echo') {
    const k = (S.meta.echoes || 0);
    return [copyOfYou(k ? `Echo of You (life ${Math.max(1, S.meta.regressions)})` : 'Echo of You', 0.8, 'echo', S.run.map ? S.run.map.n : 0)];
  }
  return [...toFoes(nodeEnemies(c.n, node)), ...zoneExtras(c.n, node.type)];
}
export function nodeOdds() { return estimate(buildParty(), nodeFoes(), fightOpts(S.run.map ? S.run.map.n : 1), 40); }
function afterFight(res) {
  const R = S.run; const p = res.units.find((u) => u.id === 'player');
  R.hp = res.win ? Math.max(1, Math.ceil(p.hp)) : 0;
  if (p.revived) { if (R.buffs.phoenix === (R.map && R.map.n)) delete R.buffs.phoenix; else delete R.buffs.mirror; msg('[Your draught shattered. You refused to die.]', 'memory'); }
  if (R.buffs.tonic > 0) R.buffs.tonic--;
  if (R.buffs.ward > 0) R.buffs.ward--;
}
export function fightNode() {
  const R = S.run; const c = R.map;
  if (!c || c.resolved || R.pendingDeath) return null;
  const node = curNode();
  if (!['fight', 'elite', 'boss', 'echo'].includes(node.type)) return null;
  if (node.type === 'boss' && !R.cleared[c.n]) return fight(c.n);
  const pre = [];
  if (node.type === 'echo') pre.push('A figure steps out of the dust wearing your face, your stance, your scars. One of the lives you lost.');
  const res = simulate(buildParty(), nodeFoes(), fightOpts(c.n));
  afterFight(res);
  let rewards = null; let ejected = false;
  const n = c.n; const mech = n > 12 ? mechOf(n) : null;
  if (res.win) {
    if (node.type === 'boss') rewards = finishReplay(n);
    else {
      rewards = grantNode(n, node); c.resolved = true;
      if (mech === 'greed') c.loot = rewards;
      if (node.type === 'echo') { S.meta.echoes = (S.meta.echoes || 0) + 1; msg(`[Echo defeated (${S.meta.echoes}). It smiles before it fades. "Do better than me."]`, 'memory'); checkClassUnlocks(); }
      if (node.type === 'elite' && mech === 'corrupt') { R.corruption = (R.corruption || 0) + 1; msg(`[Corruption +1 (${R.corruption}). The crusade's zeal seeps into you: -5% max HP, +5% damage per stack.]`, 'danger'); }
    }
  } else if (c.replay) {
    endClimb(); ejected = true;
    msg('[Defeated. You are thrown out of the replay. No death: this floor already belongs to you.]', 'danger');
  } else die(n, 'combat');
  save(); changed();
  return { ...res, pre, rewards, ejected, canTakeAll: !!(c.loot && R.map) };
}
// Gilded Market: double the last loot for +1 Greed
export function canTakeAll() { const c = S.run.map; return !!(c && c.loot && !c.loot.taken && c.resolved); }
export function takeAll() {
  const R = S.run; const c = R.map; if (!canTakeAll()) return null;
  const l = c.loot; l.taken = true;
  const rw = applyRewards({ gold: l.gold, xp: l.xp, mats: { ...l.mats }, items: [] });
  addGreed(1, 'You took it all.');
  c.loot = null; save(); changed(); return rw;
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
  const { rw, notes } = applyEff(c.n, opt.eff);
  S.meta.testMem[node.test] = { ...(S.meta.testMem[node.test] || {}), choice: i };
  c.resolved = true;
  applyRewards(rw); rw.notes = notes;
  save(); changed();
  return { ok: true, rewards: rw };
}
// Shared effect handler for dilemmas and generated choices
function applyEff(n, e) {
  const R = S.run; const B = nodeBase(n); const max = playerStats().hp;
  const rw = { gold: 0, xp: 0, mats: {}, items: [] }; const notes = [];
  if (e.gold > 0) rw.gold = B.gold * e.gold;
  if (e.gold < 0) { const cost = Math.min(R.gold, Math.round(B.gold * -e.gold)); R.gold -= cost; notes.push(`-${cost} gold`); }
  if (e.xp) rw.xp = B.xp * 0.5 * e.xp;
  if (e.mat) rw.mats[FLOOR_MATS[n][e.mat[0]]] = e.mat[1];
  if (e.heal) { R.hp = Math.min(max, curHp() + Math.round(max * e.heal)); notes.push(`+${Math.round(max * e.heal)} HP`); }
  if (e.hurt) { const d = Math.round(max * e.hurt); R.hp = Math.max(1, curHp() - d); notes.push(`-${d} HP`); }
  if (e.greed) { addGreed(e.greed, ''); notes.push(`+${e.greed} Greed`); }
  if (e.corrupt) { R.corruption = (R.corruption || 0) + e.corrupt; notes.push(`+${e.corrupt} Corruption`); }
  if (e.cleanse) { R.corruption = 0; notes.push('Corruption cleansed'); }
  return { rw, notes };
}
export function restNode(choice) {
  const R = S.run; const c = R.map; const node = curNode();
  if (!c || c.resolved || !node || node.type !== 'rest') return null;
  const max = playerStats().hp; let text;
  if (choice === 'heal') { const h = Math.round(max * 0.4); R.hp = Math.min(max, curHp() + h); text = `You sleep on cold stone. +${h} HP.`; }
  else if (choice === 'cleanse') { if (!(R.corruption > 0)) return null; R.corruption = 0; text = 'You pray, or something like it. The zeal drains out of you. Corruption cleansed.'; }
  else if (STATS.includes(choice)) { const g = 2 + Math.floor(Math.min(c.n, 12) / 3); R.stats[choice] += g; text = `You train until your hands shake. +${g} ${STAT_NAMES[choice]}.`; }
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
export const needsClimb = (id) => CLIMB_CONS.includes(id);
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
  if (id === 'antidote') { R.buffs.antidote = R.map.n; R.hp = Math.min(max, curHp() + Math.round(max * 0.2)); }
  if (id === 'lantern') R.buffs.lantern = R.map.n;
  if (id === 'hourglass') R.buffs.hourglass = R.map.n;
  if (id === 'lens') R.buffs.lens = R.map.n;
  if (id === 'phoenix') R.buffs.phoenix = R.map.n;
  if (id === 'salt') { if (!(R.corruption > 0)) { msg('[You are not corrupted. Yet.]', 'snark'); changed(); return false; } R.corruption = 0; }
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
  for (const [k, l] of [['antidote', 'Antidote'], ['lantern', 'Lantern'], ['hourglass', 'Hourglass'], ['lens', 'Lens'], ['phoenix', 'Phoenix']]) if (R.map && b[k] === R.map.n) out.push(l);
  if (R.corruption > 0) out.push(`Corruption ×${R.corruption}`);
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
export function rematchOdds(n) { return estimate(buildParty(true), rematchFoes(n), fightOpts(n, false), 40); }
export function rematch(n) {
  const R = S.run;
  if (!R.cleared[n] || !(R.keys[n] > 0) || R.map || R.pendingDeath) return null;
  R.keys[n]--;
  const res = simulate(buildParty(true), rematchFoes(n), fightOpts(n, false));
  if (R.buffs.tonic > 0) R.buffs.tonic--;
  if (R.buffs.ward > 0) R.buffs.ward--;
  let rewards = null;
  if (res.win) {
    const FM = FLOOR_MATS[n]; const f = floorDef(n); const B = nodeBase(n);
    const it = genItem(Math.min(102, n + 2), 'epic');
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
  const v = { g: 1, f: 2, b: 6 }[m.kind] * (1 + 0.3 * (Math.min(15, m.floor) - 1)) * (p.kind === m.kind ? 2 : 1) * (p.floors.includes(m.floor) ? 1.5 : 1);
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
  // higher floors are worth much more: best + best^2/40
  let g = Math.max(1, best + Math.floor((best * best) / 40) + Math.floor(R.level / 4));
  if (R.ending) g = Math.round(g * (R.ending.doom ? 1.5 : 2));
  return g;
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
  if (R.ending && !R.ending.doom) M.cycles = (M.cycles || 0) + 1;
  unlock('regress');
  S.run = newRun(M);
  S.log = [];
  msg(reason === 'death' ? '[Death confirmed. Regression initiated.]' : reason === 'doom' ? '[The world ended. Regression forced. You remember the fire.]' : reason === 'ending' ? '[A new cycle begins. The tower is different this time. You are too.]' : '[Voluntary regression accepted. Bold.]', 'memory');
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

// ---------- v3: the throne, doomsday and endings ----------
export const KEYSTONE_COST = { archiveSeal: 1, rotPearl: 1, lanternHeart: 1, chronoCore: 1, titheCrown: 1, zealotBrand: 1, prophetHalo: 1, builderSigil: 1, crownFragment: 1 };
export function keystoneStatus() {
  const M = S.meta; const ruins = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9'].every((k) => M.clues[k]);
  return { known: !!M.clues.r10, ruins, dm3: !!M.clues.dm3, mats: hasMats(KEYSTONE_COST), have: !!S.run.keystone };
}
export function craftKeystone() {
  const R = S.run; const k = keystoneStatus();
  if (!k.known || k.have) return false;
  if (!k.ruins || !k.dm3) { msg('[The keystone crumbles in your hands. It won\'t hold without the whole story: every ruin, and the builders\' end.]', 'danger'); changed(); return false; }
  if (!k.mats) { msg('[Not enough materials: one trophy from every zone past the first.]', 'snark'); changed(); return false; }
  spendMats(KEYSTONE_COST); R.keystone = true;
  msg('[Forged: Charter Keystone. "The Tower shall serve, not rule."]', 'loot-legendary');
  save(); changed(); return true;
}
const strongBonds = () => activeComps().filter((id) => bondLevel(id) >= 3 || (S.run.comps[id].trust || 0) >= 8).length;
export function throneOptions() {
  const M = S.meta; const R = S.run; const c = M.clues;
  const name = c.g1 && c.g2 && c.g3; const seals = ['s1', 's2', 's3', 's4', 's5'].every((k) => c[k]);
  return [
    { id: 'claim', label: 'Claim the throne', ok: true, hint: 'Take the power. Everything you climbed for.' },
    { id: 'name', label: `Speak his name${name ? `: "${TRUE_NAME}"` : ''}`, ok: !!(name && seals), hint: name ? (seals ? 'Then turn the five seals.' : 'You know his name, but you hold too few seal fragments.') : 'You don\'t know his name.' },
    { id: 'keystone', label: 'Set the Charter Keystone', ok: !!R.keystone, hint: R.keystone ? 'Change what the tower is for.' : (c.r10 ? 'You haven\'t forged the keystone this life.' : 'There is a slot beside the throne. It is empty.') },
    { id: 'refuse', label: 'Refuse regression and sit the throne', ok: !!(c.dm2 && c.g4 && c.g5), hint: c.dm2 && c.g4 && c.g5 ? 'One life. No loops. Take his place, and end the cycle.' : 'The throne would just make you the next prisoner. You don\'t understand his loops yet.' },
  ];
}
export function throneHints() {
  const M = S.meta; if (!M.clues.dm1) return [];
  const h = ['The world ends when the throne is claimed with hungry hands. There must be other ways to sit here.'];
  if (!(M.clues.g1 && M.clues.g2 && M.clues.g3)) h.push('The System had a name once. It slips out in pieces: in the Archive, after the Mother of Rot, after Chronarch Vex.');
  h.push('Seal fragments drop from the bosses of Floors 20, 40, 60, 80 and 90. The doomsday showed the order they break.');
  if (M.clues.r10) h.push('The Charter Keystone needs every ruin, a trophy from every zone, and the memory of how the builders ended.');
  else h.push('Hidden paths in every zone hold the builders\' ruins. The last one is near the very top.');
  if (M.clues.dm2) h.push('To take his place without becoming him, you must understand his loops (Floors 70 and 90) and refuse the gift that tortured him.');
  h.push('Every path is weighed against your Greed. Empty hands go further.');
  return h;
}
function epilogue() {
  const R = S.run; const out = [];
  for (const [id, c] of Object.entries(R.comps)) {
    if (!c.joined) continue; const n = COMPANIONS[id].name;
    if (c.gone === 'sacrificed') out.push(`You think of ${n}, who stepped onto an altar so you could get here.`);
    else if (c.gone === 'betrayed') out.push(`${n} is somewhere in the world, still counting exits. Maybe one day she\'ll stop running.`);
    else if (c.gone === 'defected') out.push(`${n} got rich. He sends a letter, years later: "Was it worth it? Asking for me."`);
    else if (c.gone) out.push(`${n} is not here.`);
    else if (bondLevel(id) >= 3) out.push(`${n} stays beside you. Of course they do.`);
    else out.push(`${n} nods at you, and goes their own way.`);
  }
  return out;
}
function finishThrone(id, extra = []) {
  const R = S.run; const M = S.meta; const E = ENDINGS[id];
  const doom = E.path === 'doom';
  M.endings[id] = (M.endings[id] || 0) + 1;
  const lines = [...extra, ...E.lines];
  if (doom) {
    M.dooms = (M.dooms || 0) + 1;
    grantClue('dm1', true);
    if (M.dooms >= 2) grantClue('dm2', true);
    if (M.dooms >= 3 || (R.greed || 0) >= 15) grantClue('dm3', true);
  } else lines.push(...epilogue());
  R.throne = { stage: 'done', choice: id };
  R.ending = { id, doom, name: E.name, path: E.path, lines, greed: R.greed || 0 };
  msg(`[${doom ? 'DOOMSDAY' : 'ENDING'}: ${E.name}]`, doom ? 'danger' : 'hidden');
  save(); changed();
  return R.ending;
}
export function claimThrone() {
  const R = S.run; if (!R.throne || R.throne.stage !== 'choose') return null;
  const M = S.meta;
  const id = (R.greed || 0) >= 15 ? 'doom_ripe' : (M.dooms || 0) === 0 ? 'doom_hunger' : 'doom_again';
  return finishThrone(id);
}
export function speakName(order) {
  const R = S.run; if (!R.throne || R.throne.stage !== 'choose') return null;
  const o = throneOptions().find((x) => x.id === 'name'); if (!o.ok) return null;
  const right = Array.isArray(order) && order.length === 5 && order.every((k, i) => k === SEAL_ORDER[i]);
  const pre = [`You say it out loud: "${TRUE_NAME}." The blue windows freeze.`, `You turn the seals: ${(order || []).map((k) => SIGILS[k] ? SIGILS[k].name : '?').join(', ')}.`];
  if (!right) return finishThrone('doom_wrongseal', pre);
  if ((R.greed || 0) > 5) return finishThrone('doom_greed', pre);
  const M = S.meta;
  if (M.clues.dm2 && strongBonds() >= 2) return finishThrone('dawn');
  if (M.clues.dm2) return finishThrone('quietfall');
  return finishThrone('unforgiven');
}
export function setKeystone() {
  const R = S.run; if (!R.throne || R.throne.stage !== 'choose' || !R.keystone) return null;
  const g = R.greed || 0;
  if (g > 10) return finishThrone('doom_greed', ['You set the keystone. It cracks under the weight of everything you took.']);
  if (g <= 5 && activeComps().includes('iyeon') && S.meta.clues.c2) return finishThrone('lighthouse');
  if (g <= 5) return finishThrone('garden');
  return finishThrone('kindercage');
}
export function refuseRegression() {
  const R = S.run; if (!R.throne || R.throne.stage !== 'choose') return null;
  if (!throneOptions().find((x) => x.id === 'refuse').ok) return null;
  const g = R.greed || 0;
  if (g > 8) return finishThrone('doom_greed', ['You sit. The tower pours hunger into you, and finds plenty already there.']);
  if (g <= 3 && strongBonds() >= 3) return finishThrone('lastadmin');
  if (g <= 3) return finishThrone('lonelywatch');
  return finishThrone('hollowcrown');
}
// After a doomsday: forced regression. After a true ending: begin a new cycle (same thing, better reward).
export function endingContinue() {
  const R = S.run; if (!R.ending) return null;
  return regress(R.ending.doom ? 'doom' : 'ending');
}
export function endingsFound() { return Object.keys(S.meta.endings || {}); }
export function journal() {
  const M = S.meta; const st = loreStage();
  const stages = ['worship', 'cracks', 'truth']; const upto = stages.indexOf(st);
  const lore = stages.slice(0, upto + 1).map((k) => LORE[k]);
  const cats = {};
  for (const [id, c] of Object.entries(CLUES)) {
    (cats[c.cat] = cats[c.cat] || { name: CLUE_CATS[c.cat], items: [] }).items.push({ id, found: !!M.clues[id], name: M.clues[id] ? c.name : '???', text: M.clues[id] ? c.text : c.hint });
  }
  const found = Object.keys(M.clues).length;
  return { stage: st, lore, cats, found, total: Object.keys(CLUES).length, greed: S.run.greed || 0, endings: Object.keys(ENDINGS).map((id) => ({ id, name: M.endings[id] ? ENDINGS[id].name : '???', path: ENDINGS[id].path, found: !!M.endings[id], times: M.endings[id] || 0 })), trueFound: TRUE_ENDINGS.filter((k) => M.endings[k]).length, trueTotal: TRUE_ENDINGS.length, hints: throneHints() };
}

// ---------- debug helpers (only exposed when ?debug=1) ----------
export const debug = {
  jump(n) {
    const R = S.run; if (R.phase !== 'play') return false;
    endClimb(); R.pendingDeath = null;
    for (let k = 1; k < n; k++) { R.cleared[k] = true; seeFloor(k).cleared = true; if (!R.routes[k]) R.routes[k] = defaultRoute(k); }
    R.floor = n; R.top = Math.max(R.top || 0, n - 1); R.blessOffer = null; S.meta.bestFloor = Math.max(S.meta.bestFloor, n - 1);
    for (const k of ['tower', 'skills', 'shop', 'farm', 'regress', 'party', 'craft', 'journal', 'maps']) unlock(k);
    msg(`[DEBUG] Jumped to Floor ${n}.`, 'hidden'); save(); changed(); return true;
  },
  clue(id) { if (id === 'all') { for (const k of Object.keys(CLUES)) grantClue(k, true); } else grantClue(id); save(); changed(); return true; },
  greed(v) { S.run.greed = v; save(); changed(); return true; },
  god(mult = 50) { const R = S.run; for (const k of STATS) R.stats[k] += 200 * mult; save(); changed(); return true; },
  join(id, bond = 3) { join(id, 5); S.run.bond[id] = BOND_LEVELS[bond]; save(); changed(); return true; },
  mats(q = 20) { for (const id of Object.keys(MATERIALS)) S.run.mats[id] = matCount(id) + q; unlock('craft'); save(); changed(); return true; },
};
export { ZONES, CLUES, ENDINGS, TRUE_ENDINGS, SIGILS, SEAL_ORDER, TRUE_NAME, zoneOf, zoneDef, mechOf, ZONE_BOSS_FLOORS };
