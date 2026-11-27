// Game state + rules. No DOM here.
import { STATS, STAT_NAMES, SKILLS, CLASSES, COMPANIONS, FLOORS, CHOICES, TALENTS, RARITIES, ITEM_NAMES } from './data.js';
import { simulate, estimate } from './combat.js';

export const SAVE_KEY = 'tower-regressor-save-v1';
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
    memory: {}, compLives: {}, bestFloor: 0, pokes: 0, deaths: 0, unlocked: {}, itemId: 1,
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
  };
}

export function newGame() {
  const meta = newMeta();
  S = { v: 1, lastTick: Date.now(), meta, run: newRun(meta), log: [], logId: 1 };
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
  } catch (e) { newGame(); return null; }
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

function snapshotGains() { const R = S.run; return { gold: R.gold, level: R.level, xp: R.xp, stats: { ...R.stats }, items: R.inv.length }; }
function diffGains(a, b) {
  const d = { gold: Math.floor(b.gold - a.gold), levels: b.level - a.level, items: Math.max(0, b.items - a.items), stats: {} };
  for (const k of STATS) if (b.stats[k] !== a.stats[k]) d.stats[k] = b.stats[k] - a.stats[k];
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

function gainXp(x) {
  const R = S.run; R.xp += x;
  let ups = 0;
  while (R.xp >= xpNeed(R.level)) {
    R.xp -= xpNeed(R.level); R.level++; R.sp++; ups++;
    const g = CLASSES[R.cls].growth;
    for (const k of STATS) R.stats[k] += g[k];
  }
  if (ups) msg(`[Level up! Lv.${R.level}. +${ups} skill point${ups > 1 ? 's' : ''}.]`, 'level');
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

export function farmRate(n) {
  const greed = 1 + 0.25 * (S.meta.talents.greed || 0);
  const c = 1 + 0.25 * S.run.shop.contract;
  return { gold: 0.35 * Math.pow(n, 1.45) * greed * c, xp: 0.25 * Math.pow(n, 1.35) };
}

export function setFarm(n) {
  if (!S.run.cleared[n]) return;
  S.run.farm = S.run.farm === n ? null : n;
  if (S.run.farm) msg(`[Farming Floor ${n}. The monsters respawn. They are not happy about it.]`);
  changed();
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
  if (R.farm && R.cleared[R.farm]) {
    const fr = farmRate(R.farm);
    R.gold += fr.gold * dt;
    gainXp(fr.xp * dt);
    R.farmDropAcc += dt;
    while (R.farmDropAcc >= 150) {
      R.farmDropAcc -= 150;
      addItem(genItem(R.farm), quiet);
    }
  }
}

// ---------- items ----------
export function genItem(tier) {
  const slot = pick(['weapon', 'armor', 'trinket']);
  let roll = r() * 100; let ri = 0;
  for (; ri < RARITIES.length - 1; ri++) { roll -= RARITIES[ri].w; if (roll <= 0) break; }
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
    const spare = R.inv.filter((i) => !eqIds.includes(i.id)).sort((a, b) => itemScore(a) - itemScore(b))[0];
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
export function skillList() {
  const R = S.run; if (!R.cls) return [];
  return CLASSES[R.cls].skills.map((k) => ({ key: k, def: SKILLS[k], lvl: R.skillLv[k] || 1, unlocked: R.level >= SKILLS[k].lv }));
}
export function upgradeSkill(k) {
  const R = S.run;
  if (!R.skillLv[k] || R.sp < 1 || R.skillLv[k] >= 5 || R.level < SKILLS[k].lv) return;
  R.sp--; R.skillLv[k]++;
  msg(`[${SKILLS[k].name} reached Lv.${R.skillLv[k]}.]`);
  changed();
}

// ---------- party building ----------
export function joinedComps() {
  return Object.entries(S.run.comps).filter(([, c]) => c.joined && !c.gone).map(([id]) => id);
}

export function compUnit(id) {
  const c = COMPANIONS[id]; const lives = S.meta.compLives[id] || 0;
  const sc = (1 + 0.16 * (S.run.level - 1)) * (1 + 0.15 * (S.meta.talents.bond || 0)) * (1 + 0.1 * lives);
  const b = c.base;
  return {
    id, name: c.name, side: 'party', hp: Math.round(b.hp * sc), maxHp: Math.round(b.hp * sc), mp: b.mp, maxMp: b.mp,
    atk: b.atk * sc, mag: b.mag * sc, def: b.def * sc, spd: b.spd + S.run.level * 0.3, crit: 0.08, eva: 0.03,
    tank: !!c.tank, skills: c.skills.map((k) => ({ key: k, lvl: 1 })), tauntLine: 'HIT ME, COWARDS!',
    pastMove: lives > 0 ? c.pastMove : null, pastChance: Math.min(0.3, 0.1 * lives), he: id === 'daeho' ? 'he' : 'she',
  };
}

export function buildParty() {
  const R = S.run; const p = playerStats();
  const player = {
    id: 'player', name: 'You', side: 'party', hp: p.hp, maxHp: p.hp, mp: p.mp, maxMp: p.mp, atk: p.atk, mag: p.mag, def: p.def,
    spd: p.spd, crit: p.crit, eva: p.eva, regs: S.meta.regressions,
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
  return !!(m && m.cleared && f.type !== 'choice' && S.run.floor === n);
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

export function enterFloor(n) {
  const R = S.run;
  if (n !== R.floor || !floorDef(n)) return false;
  seeFloor(n);
  changed();
  return true;
}

export function lockLeft(n) { return Math.max(0, ((S.run.lockUntil[n] || 0) - Date.now()) / 1000); }

export function fight(n) {
  const R = S.run; const f = floorDef(n);
  if (n !== R.floor || f.type !== 'combat' || R.pendingDeath) return null;
  seeFloor(n);
  const plan = f.betrayal ? betrayalPlan() : null;
  const sr = R.comps.seorin;
  const pre = [];
  if (f.betrayal && sr && sr.joined && !sr.gone && !plan) pre.push((S.meta.compLives.seorin || 0) > 0 ? 'Seo-rin\'s hand is on her dagger. It stays there. "...Not you. Not again."' : 'Seo-rin glances at the hunters, then at you. "Paid them off already. Relax."');
  const res = simulate(buildParty(), buildEnemies(f), { betray: plan });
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
  if (n !== R.floor || f.type !== 'puzzle' || lockLeft(n) > 0) return null;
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
  if (!isPost && n !== R.floor) return null;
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
  msg(`[Memory] You've done this before. Floor ${n} speed-cleared.`, 'memory');
  const rewards = clearFloor(n, { speed: true });
  save();
  return { rewards };
}

function clearFloor(n, opts = {}) {
  const R = S.run; const f = floorDef(n);
  R.cleared[n] = true; seeFloor(n).cleared = true;
  R.floor = opts.skipTo || n + 1;
  if (opts.skipTo) for (let k = n + 1; k < opts.skipTo; k++) R.cleared[k] = R.cleared[k] || false;
  const rw = { xp: f.reward.xp, gold: Math.round(f.reward.gold * (1 + 0.25 * (S.meta.talents.greed || 0))), items: [] };
  gainXp(rw.xp); gainGold(f.reward.gold);
  if (f.reward.drop && r() < f.reward.drop) { const it = genItem(n); addItem(it); rw.items.push(it); }
  for (const id of joinedComps()) R.comps[id].trust++;
  S.meta.bestFloor = Math.max(S.meta.bestFloor, n);
  if (f.quip) msg(f.quip, 'clear'); else msg(`[Floor ${n} cleared.]`, 'clear');
  if (n === 1) { unlock('skills', '[Skill window unlocked.]'); }
  if (n === 2) { unlock('shop', '[Shop unlocked. Gold now has a purpose.]'); unlock('farm', '[Cleared floors can now be farmed for resources.]'); }
  if (n >= 4) unlock('regress', '[A strange option has appeared in your status window: Regression.]');
  if (n === 6 && !S.meta.classes.swordsaint) { S.meta.classes.swordsaint = true; msg('[Milestone: Floor 6. Class "Swordsaint" can be chosen after regression.]', 'hidden'); }
  if (n === FLOORS.length) msg('[You have reached the top of this version. Regress for a stronger run, or keep farming.]', 'unlock');
  changed();
  return rw;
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
