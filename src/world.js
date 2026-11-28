// Floor maps, floor materials, recipes, consumables, keys. Pure data + deterministic generators.
import { FLOORS } from './data.js';
import { ZONES, zoneOf, mechOf, refStats, ZONE_TESTS, zoneFloorTests, ZONE_GEAR, NEW_GIFT_PREFS, TUNE } from './zones.js';

// ---------- materials (3 per floor: gathered, fought for, trophy) ----------
// kind: g = gathered (gathering/treasure spots), f = fought for (fights/elites), b = trophy (elite/boss/hidden)
const MAT_DEFS = [
  [1, [['gateMoss', 'Gate Moss', 'Grows on the first door. Smells like beginnings.'], ['goblinScrap', 'Goblin Scrap', 'Bent metal, still warm. Goblins hoard it for no reason.'], ['gobBowtie', "Gatekeeper's Bowtie", 'Tiny. Formal. Somehow intimidating.']]],
  [2, [['riddleDust', 'Riddle Dust', 'Powdered question marks. Sneeze and you forget an answer.'], ['stoneTongue', 'Stone Tongue', 'Pried from a talking statue. It still mutters.'], ['sphinxWhisker', 'Sphinx Whisker', 'Twitches when someone lies nearby.']]],
  [3, [['mercyHerb', 'Mercy Herb', 'Only grows where someone chose to help.'], ['wraithLinen', 'Wraith Linen', 'Bandages from things that died unbandaged.'], ['vellsTear', "Vell's Tear", 'An Administrator cried once. It crystallized.']]],
  [4, [['denBone', 'Den Bone', 'Gnawed clean. Strong enough to forge.'], ['wolfPelt', 'Wolf Pelt', 'Thick grey fur. Warm. Smells like a fight.'], ['greyfangFang', "Greyfang's Fang", 'The alpha\'s canine. Still sharp. Still angry.']]],
  [5, [['truthstone', 'Truthstone', 'Glows in honest hands. Flickers in yours.'], ['liarsCoin', "Liar's Coin", 'Heads on both sides. Tails on both sides.'], ['duoSeal', 'Duo Seal', 'Two faces, one wax. The guards\' badge of office.']]],
  [6, [['vaultLeaf', 'Vault Gold Leaf', 'Flakes of gold too thin to spend, perfect to forge.'], ['chainLink', 'Prisoner\'s Chain Link', 'Heavy iron. Someone yelled about lunch in these.'], ['mammonLedger', "Mammon's Ledger", 'Every debt in the tower. Your name is on page one.']]],
  [7, [['chestSplinter', 'Chest Splinter', 'Lid wood from a chest that wasn\'t a chest.'], ['mimicTooth', 'Mimic Tooth', 'Hollow, like a coin purse. Bites.'], ['mimicTongue', 'Grand Mimic Tongue', 'Long, sticky, valuable. Do not lick back.']]],
  [8, [['cipherInk', 'Cipher Ink', 'Writes backwards. Reads forwards. Mostly.'], ['glyphShard', 'Glyph Shard', 'A chip of the wall. The letters rearrange when you blink.'], ['rosetta', 'Rosetta Fragment', 'Translates anything. Including threats.']]],
  [9, [['ashSalt', 'Ash Salt', 'Grey crystals from the altar\'s fire. Tastes like regret.'], ['emberBone', 'Ember Bone', 'Bones of the offered. Warm forever.'], ['altarHeart', 'Altar Heart', 'It still beats. Slowly. Waiting for more.']]],
  [10, [['hunterRope', "Hunter's Rope", 'Guild-issue. Rated for one ranker.'], ['guildBadge', 'Guild Badge', 'Proof you beat a hunter. Or robbed one.'], ['rhoInsignia', "Captain's Insignia", 'Rho\'s rank pin. Heavier than it looks.']]],
  [11, [['mirrorShard', 'Mirror Shard', 'Shows you, but more confident.'], ['wispGlass', 'Reflection Wisp', 'A leftover reflection. It copies your moves.'], ['judgeEye', "Judge's Glass Eye", 'It has seen every version of you. Unimpressed.']]],
  [12, [['sysFragment', 'System Fragment', 'A shard of the blue windows themselves.'], ['adminCode', 'Admin Code', 'Lines of glowing text. Executable. Dangerous.'], ['hwanAuthority', "Hwan's Authority", 'Permission to change the rules. Briefly.']]],
];
export const MATERIALS = {};
export const FLOOR_MATS = {};
for (const [n, list] of MAT_DEFS) {
  const kinds = ['g', 'f', 'b'];
  FLOOR_MATS[n] = {};
  list.forEach(([id, name, desc], i) => { MATERIALS[id] = { id, name, desc, floor: n, kind: kinds[i] }; FLOOR_MATS[n][kinds[i]] = id; });
}
// v3: zone materials (zones 2-10) are shared by every floor of the zone past Floor 12
for (const z of ZONES) {
  if (!z.mats) continue;
  const kinds = ['g', 'f', 'b']; const ids = {};
  z.mats.forEach(([id, name, desc], i) => { MATERIALS[id] = { id, name, desc, floor: z.from + 4, zone: z.z, kind: kinds[i] }; ids[kinds[i]] = id; });
  for (let n = Math.max(13, z.from); n <= z.to; n++) FLOOR_MATS[n] = ids;
}
export const zoneMats = (z) => FLOOR_MATS[Math.max(13, ZONES[z - 1].from)] || FLOOR_MATS[12];
export const KIND_LABEL = { g: 'gathered', f: 'combat drop', b: 'trophy' };
const M = (n, k) => FLOOR_MATS[n][k];

// ---------- per-floor flavour for map nodes ----------
export const THEMES = {
  1: { minions: ['Goblin Grunt', 'Gate Rat', 'Goblin Intern'], elite: 'Goblin Bouncer', guardian: 'Gatekeeper Gob' },
  2: { minions: ['Mumbling Statue', 'Question Moth', 'Stone Hound'], elite: 'Riddle Golem', guardian: 'Administrator Sphinxa' },
  3: { minions: ['Bandage Wraith', 'Hungry Crow', 'Stair Leech'], elite: 'Plague Nurse', guardian: 'Administrator Vell' },
  4: { minions: ['Wolf', 'Den Pup', 'Mangy Wolf'], elite: 'Scarred Packleader', guardian: 'Alpha Greyfang' },
  5: { minions: ['Lying Squire', 'Honest Squire', 'Doorknight'], elite: 'Two-Faced Warden', guardian: 'Administrator Duo' },
  6: { minions: ['Vault Guard', 'Gold Golem', 'Chain Ghoul'], elite: 'Debt Collector', guardian: 'Administrator Mammon' },
  7: { minions: ['Mimic Pup', 'Coin Mimic', 'Barrel Mimic'], elite: 'Wardrobe Mimic', guardian: 'Grand Mimic' },
  8: { minions: ['Glyph Wisp', 'Ink Shade', 'Script Golem'], elite: 'Living Cipher', guardian: 'Administrator Glyph' },
  9: { minions: ['Ash Acolyte', 'Ember Skeleton', 'Altar Moth'], elite: 'High Acolyte', guardian: 'Administrator Ash' },
  10: { minions: ['Guild Hunter', 'Tracker', 'Crossbowman'], elite: 'Hunter Lieutenant', guardian: 'Guild Captain Rho' },
  11: { minions: ['Reflection', 'Mirror Shard Swarm', 'Smug Double'], elite: 'Your Better Half', guardian: 'Administrator Reflex' },
  12: { minions: ['System Daemon', 'Deleted Ranker', 'Firewall'], elite: 'Admin Process', guardian: 'Administrator Hwan' },
};

// ---------- test nodes (mini puzzles / dilemmas), 2 per floor ----------
// riddle: one try. wrong = lose 15% HP, no reward. dilemma: pick one.
export const TESTS = {
  t1a: { kind: 'riddle', title: 'A Polite Goblin', q: 'A goblin blocks the corridor. "What gets wetter the more it dries?"', options: ['A sponge', 'A towel', 'A river', 'Gold'], answer: 1 },
  t1b: { kind: 'dilemma', title: 'Lost Coin Purse', q: 'A coin purse lies on the floor. A goblin child is crying nearby.', options: [{ t: 'Keep it. (+gold)', eff: { gold: 1.2 } }, { t: 'Return it. (+EXP, the goblin gives you moss)', eff: { xp: 1, mat: ['g', 2] } }] },
  t2a: { kind: 'riddle', title: 'Whispering Door', q: 'The more you take, the more you leave behind. What are they?', options: ['Footsteps', 'Coins', 'Breaths', 'Memories'], answer: 0 },
  t2b: { kind: 'riddle', title: 'Statue Quiz', q: 'What has keys but can\'t open locks?', options: ['A jailer', 'A piano', 'A map', 'A tower'], answer: 1 },
  t3a: { kind: 'dilemma', title: 'Two Bleeding Strangers', q: 'Two climbers, one bandage.', options: [{ t: 'Help the one who can pay. (+gold)', eff: { gold: 1.5 } }, { t: 'Help the one who is worse off. (+heal, +herbs)', eff: { heal: 0.3, mat: ['g', 3] } }] },
  t3b: { kind: 'riddle', title: 'Healer\'s Question', q: 'What can you catch but not throw?', options: ['A cold', 'A ball', 'A fish', 'A break'], answer: 0 },
  t4a: { kind: 'dilemma', title: 'The Wolf Cub', q: 'An injured wolf cub growls at you.', options: [{ t: 'Put it down. (+pelts)', eff: { mat: ['f', 3] } }, { t: 'Feed it. (+EXP. The pack hesitates later: +10% max HP heal)', eff: { xp: 1.5, heal: 0.1 } }] },
  t4b: { kind: 'riddle', title: 'Howl Echo', q: 'I have a head and a tail but no body. What am I?', options: ['A snake', 'A coin', 'A comet', 'A wolf'], answer: 1 },
  t5a: { kind: 'riddle', title: 'The Third Guard', q: 'A guard says: "I am lying right now." Is he telling the truth?', options: ['Yes', 'No', 'It\'s a paradox', 'He\'s asleep'], answer: 2 },
  t5b: { kind: 'dilemma', title: 'A Bribe', q: 'A squire offers to tell you the map\'s secret for a price.', options: [{ t: 'Pay him. (-gold, +truthstones)', eff: { gold: -0.6, mat: ['g', 4] } }, { t: 'Shake him down. (+coins, hurts)', eff: { mat: ['f', 3], hurt: 0.12 } }] },
  t6a: { kind: 'dilemma', title: 'Loose Vault Brick', q: 'A brick in the vault wall wiggles.', options: [{ t: 'Pry it out. (+gold leaf)', eff: { mat: ['g', 4] } }, { t: 'Leave it. Vaults are traps. (+EXP)', eff: { xp: 1.5 } }] },
  t6b: { kind: 'riddle', title: 'Accountant\'s Riddle', q: 'What has to be broken before you can use it?', options: ['A promise', 'An egg', 'A chain', 'A vault'], answer: 1 },
  t7a: { kind: 'riddle', title: 'Honest Chest', q: 'Three chests. Gold says "Not here". Silver says "Not in gold". Lead says "It\'s here". Exactly one tells the truth. Where\'s the prize?', options: ['Gold', 'Silver', 'Lead', 'Nowhere'], answer: 0 },
  t7b: { kind: 'dilemma', title: 'Suspicious Chest', q: 'A chest. Definitely a chest. Ninety percent sure.', options: [{ t: 'Open it. (+teeth, it bites)', eff: { mat: ['f', 4], hurt: 0.15 } }, { t: 'Kick it first. (+splinters)', eff: { mat: ['g', 3] } }] },
  t8a: { kind: 'riddle', title: 'Second Cipher', q: 'Decode with A=Z, B=Y: "ILFMW"', options: ['ROUND', 'ROUTE', 'BOUND', 'FOUND'], answer: 0 },
  t8b: { kind: 'dilemma', title: 'Ink Well', q: 'A well of cipher ink. It whispers your name.', options: [{ t: 'Fill your flasks. (+ink)', eff: { mat: ['g', 4] } }, { t: 'Drink. (+EXP, -HP)', eff: { xp: 2, hurt: 0.1 } }] },
  t9a: { kind: 'dilemma', title: 'Small Altar', q: 'A smaller altar. It wants a little blood.', options: [{ t: 'Give it. (-HP, +ember bones)', eff: { hurt: 0.2, mat: ['f', 4] } }, { t: 'Refuse. (+ash salt)', eff: { mat: ['g', 2] } }] },
  t9b: { kind: 'riddle', title: 'Ash Inscription', q: 'Feed me and I live. Give me a drink and I die. What am I?', options: ['A plant', 'Fire', 'A vampire', 'Greed'], answer: 1 },
  t10a: { kind: 'dilemma', title: 'Captured Hunter', q: 'A wounded hunter begs for mercy.', options: [{ t: 'Take his badge. (+badges)', eff: { mat: ['f', 3] } }, { t: 'Let him go. (+EXP, he tips you off: heal)', eff: { xp: 1.5, heal: 0.2 } }] },
  t10b: { kind: 'riddle', title: 'Guild Password', q: 'What goes up but never comes down?', options: ['Rank', 'Smoke', 'Your age', 'A tower'], answer: 2 },
  t11a: { kind: 'riddle', title: 'Mirror Riddle', q: 'If you have me, you want to share me. If you share me, you don\'t have me.', options: ['Gold', 'A secret', 'Power', 'A mirror'], answer: 1 },
  t11b: { kind: 'dilemma', title: 'Your Reflection Offers a Deal', q: '"Let me fight the next one for you. I\'ll take a cut."', options: [{ t: 'Deal. (+heal, -gold)', eff: { heal: 0.4, gold: -0.5 } }, { t: 'No. (+mirror shards)', eff: { mat: ['g', 4] } }] },
  t12a: { kind: 'riddle', title: 'System Prompt', q: '[Query] What can run but never walks, has a mouth but never talks?', options: ['A river', 'A program', 'A ghost', 'A clock'], answer: 0 },
  t12b: { kind: 'dilemma', title: 'Corrupted Window', q: 'A glitched System window offers: [Accept] [Accept].', options: [{ t: '[Accept] (+code, -HP)', eff: { mat: ['f', 4], hurt: 0.15 } }, { t: '[Accept] (+fragments)', eff: { mat: ['g', 4] } }] },
};
Object.assign(TESTS, ZONE_TESTS);
export const floorTests = (n) => (n > 12 ? zoneFloorTests(n) : [`t${n}a`, `t${n}b`]);
for (const z of ZONES) if (z.minions) for (let n = Math.max(13, z.from); n <= z.to; n++) THEMES[n] = { minions: z.minions, elite: z.elite, guardian: FLOORS[n - 1].guardian };

// ---------- deterministic map generator ----------
function mulberry32(a) {
  return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const NODE_TYPES = {
  fight: { ico: '⚔', label: 'Fight', t: 12 },
  elite: { ico: '☠', label: 'Elite', t: 22 },
  test: { ico: '‽', label: 'Test', t: 8 },
  rest: { ico: '♨', label: 'Rest', t: 6 },
  merchant: { ico: '◆', label: 'Merchant', t: 6 },
  treasure: { ico: '✦', label: 'Treasure', t: 8 },
  gather: { ico: '✿', label: 'Gathering', t: 10 },
  hidden: { ico: '◈', label: 'Hidden', t: 10 },
  boss: { ico: '♛', label: 'Boss', t: 25 },
  echo: { ico: '◐', label: 'Echo', t: 20 },
  rubble: { ico: '▦', label: 'Rubble', t: 0 },
};

const mapCache = {};
export function buildMap(n) {
  if (mapCache[n]) return mapCache[n];
  const rnd = mulberry32(n * 9973 + 17);
  const rows = Math.min(8, 4 + Math.ceil(n / 2.2));
  const lanes = n <= 3 ? 3 : 4;
  const grid = [];
  const nodes = {};
  for (let r = 0; r < rows; r++) {
    const count = r === 0 ? 2 + (lanes > 3 && rnd() < 0.5 ? 1 : 0) : 2 + Math.floor(rnd() * (lanes - 1));
    const all = [...Array(lanes).keys()];
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    const ls = all.slice(0, count).sort((a, b) => a - b);
    grid.push(ls.map((lane) => { const id = `${r}-${lane}`; nodes[id] = { id, row: r, lane, type: null, next: [] }; return nodes[id]; }));
  }
  // edges, nearest-lane, no crossings: walk both rows left to right
  for (let r = 0; r < rows - 1; r++) {
    const A = grid[r]; const B = grid[r + 1];
    const near = (a) => B.reduce((best, b) => (Math.abs(b.lane - a.lane) < Math.abs(best.lane - a.lane) ? b : best), B[0]);
    for (const a of A) a.next.push(near(a).id);
    for (const a of A) {
      if (rnd() < 0.45) {
        const cand = B.filter((b) => !a.next.includes(b.id) && Math.abs(b.lane - a.lane) <= 1);
        if (cand.length) a.next.push(cand[Math.floor(rnd() * cand.length)].id);
      }
    }
    for (const b of B) {
      if (!A.some((a) => a.next.includes(b.id))) {
        const a = A.reduce((best, x) => (Math.abs(x.lane - b.lane) < Math.abs(best.lane - b.lane) ? x : best), A[0]);
        a.next.push(b.id);
      }
    }
    for (const a of A) a.next.sort((x, y) => nodes[x].lane - nodes[y].lane);
  }
  const boss = { id: 'boss', row: rows, lane: (lanes - 1) / 2, type: 'boss', next: [] };
  nodes.boss = boss;
  for (const a of grid[rows - 1]) a.next.push('boss');
  // node types
  for (const a of grid[0]) a.type = 'fight';
  const last = grid[rows - 1];
  last[Math.floor(rnd() * last.length)].type = 'rest';
  const mid = [];
  for (let r = 1; r < rows; r++) for (const a of grid[r]) if (!a.type) mid.push(a);
  for (let i = mid.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [mid[i], mid[j]] = [mid[j], mid[i]]; }
  const required = ['elite', 'merchant', 'test', 'gather', 'treasure', 'gather', 'test', 'elite'];
  if (rows >= 7) required.push('rest');
  const okFor = (a, t) => !(t === 'elite' && a.row < 2) && !(t === 'merchant' && a.row < 2);
  for (const t of required) {
    const a = mid.find((x) => !x.type && okFor(x, t));
    if (a) a.type = t;
  }
  const W = [['fight', 38], ['gather', 14], ['elite', 10], ['test', 12], ['treasure', 7], ['rest', 6]];
  const tot = W.reduce((s, [, w]) => s + w, 0);
  for (const a of mid) {
    if (a.type) continue;
    let roll = rnd() * tot; let t = 'fight';
    for (const [k, w] of W) { roll -= w; if (roll <= 0) { t = k; break; } }
    if (!okFor(a, t)) t = 'fight';
    const cnt = (k) => mid.filter((x) => x.type === k).length + (k === 'rest' ? 1 : 0);
    if ((t === 'elite' || t === 'rest') && cnt(t) >= 3) t = 'fight';
    a.type = t;
  }
  // tests get content
  let ti = 0; const tl = floorTests(n);
  for (const r of grid) for (const a of r) if (a.type === 'test') a.test = tl[ti++ % tl.length];
  // hidden node: a side path revealed by memory
  const h = 1 + Math.floor(rnd() * Math.max(1, rows - 3));
  const used = grid[h].map((a) => a.lane);
  const free = [...Array(lanes).keys()].filter((l) => !used.includes(l));
  const hl = free.length ? free[Math.floor(rnd() * free.length)] : -0.6;
  const parent = grid[h - 1].reduce((best, x) => (Math.abs(x.lane - hl) < Math.abs(best.lane - hl) ? x : best), grid[h - 1][0]);
  const childRow = grid[Math.min(rows - 1, h + 1)];
  const child = childRow.reduce((best, x) => (Math.abs(x.lane - hl) < Math.abs(best.lane - hl) ? x : best), childRow[0]);
  const hidden = { id: 'h', row: h, lane: hl, type: 'hidden', hidden: true, next: [child.id], from: parent.id };
  nodes.h = hidden;
  const map = { n, rows, lanes, nodes, start: grid[0].map((a) => a.id), grid: grid.map((r) => r.map((a) => a.id)) };
  if (n > 12) zoneTwist(map, grid, rnd, mechOf(n));
  mapCache[n] = map;
  return map;
}

// Zone mechanics that change the map itself (seeded, so still fixed per floor)
function zoneTwist(map, grid, rnd, mech) {
  const mid = []; for (let r = 1; r < grid.length; r++) for (const a of grid[r]) mid.push(a);
  if (mech === 'echo') {
    const c = mid.filter((a) => a.type === 'fight' && a.row >= 2);
    const a = c.length ? c[Math.floor(rnd() * c.length)] : mid.find((x) => x.row >= 2) || mid[0];
    a.type = 'echo';
  }
  if (mech === 'lies') {
    const c = mid.filter((a) => a.type === 'fight' || a.type === 'elite');
    for (let i = 0; i < 3 && c.length; i++) { const a = c.splice(Math.floor(rnd() * c.length), 1)[0]; a.fake = a.type === 'elite' ? 'rest' : 'treasure'; }
  }
  if (mech === 'collapse') {
    const h = map.nodes.h; const c = mid.filter((a) => a.row < grid.length - 1 && !['rest', 'merchant'].includes(a.type) && a.id !== h.from && !h.next.includes(a.id)); let made = 0;
    while (c.length && made < 3) {
      const a = c.splice(Math.floor(rnd() * c.length), 1)[0];
      a.rubble = true;
      if (pathsOk(map)) made++; else a.rubble = false;
    }
  }
}
// every open node is reachable from an open start and can still reach the boss
function pathsOk(map) {
  const N = map.nodes; const open = (id) => !N[id].rubble;
  const reach = new Set(); const stack = map.start.filter(open);
  if (!stack.length) return false;
  while (stack.length) { const id = stack.pop(); if (reach.has(id)) continue; reach.add(id); for (const x of N[id].next) if (open(x)) stack.push(x); }
  const good = new Set(['boss']);
  const ids = Object.keys(N).filter((id) => id !== 'h' && id !== 'boss').sort((a, b) => N[b].row - N[a].row);
  for (const id of ids) if (open(id) && N[id].next.some((x) => good.has(x))) good.add(id);
  return ids.every((id) => !open(id) || (reach.has(id) && good.has(id)));
}
export const openNext = (node, map) => node.next.filter((id) => !map.nodes[id].rubble);

// A default route (used for save migration): always take the first open option.
export function defaultRoute(n) {
  const m = buildMap(n); const route = [m.start.find((id) => !m.nodes[id].rubble)];
  while (route[route.length - 1] !== 'boss') route.push(openNext(m.nodes[route[route.length - 1]], m)[0]);
  return route;
}

// ---------- recipes ----------
const SLOTS = ['weapon', 'armor', 'trinket'];
const GEAR_NAMES = {
  1: 'Gob-Forged Cleaver', 2: 'Riddlestone Vest', 3: 'Mercy Charm', 4: 'Greyfang Blade', 5: 'Truthsteel Plate', 6: 'Ledger Signet',
  7: 'Mimicmaw Edge', 8: 'Cipherweave Cloak', 9: 'Altar Heart Amulet', 10: 'Hunter-Captain Glaive', 11: 'Mirrorplate', 12: 'Admin Key Ring',
};
export const GEAR_RECIPES = {};
for (let n = 1; n <= 12; n++) {
  const cost = { [M(n, 'g')]: 6, [M(n, 'f')]: 4, [M(n, 'b')]: 1 };
  if (n > 1) cost[M(n - 1, 'f')] = 4;
  if (n > 3) cost[M(n - 3, 'g')] = 3;
  GEAR_RECIPES[n] = { n, slot: SLOTS[(n - 1) % 3], name: GEAR_NAMES[n], cost, gold: Math.round(30 * Math.pow(n, 1.5)) };
}
// zones 2-10: three recipes per zone, needing the previous zone's materials too
const ZM = (z, k) => (z <= 1 ? FLOOR_MATS[12][k] : zoneMats(z)[k]);
for (let z = 2; z <= 10; z++) {
  [10 * z - 6, 10 * z - 3, 10 * z].forEach((n, i) => {
    const cost = { [ZM(z, 'g')]: 6 + i * 2, [ZM(z, 'f')]: 4 + i * 2, [ZM(z, 'b')]: 1 + i, [ZM(z - 1, 'f')]: 4 + i, [ZM(z - 1, 'g')]: 3 + i };
    if (z === 2) cost[FLOOR_MATS[11].f] = 3;
    GEAR_RECIPES[n] = { n, slot: SLOTS[i], name: ZONE_GEAR[z][i], cost, gold: Math.round(30 * Math.pow(12, 1.5) * Math.pow(TUNE.rewG, n - 12)) };
  });
}
// gear power: linear to Floor 12, then grows per floor like the tower does
export const tierMult = (t) => (t <= 12 ? 1 : Math.pow(1.03, t - 12));
export const gearBase = (t) => (2 + Math.min(12, t) * 1.6) * tierMult(t);
export const MAX_UP = 5;
export function upgradeCost(n, up) {
  if (n > 12) {
    const z = zoneOf(n); const c = { [ZM(z, 'f')]: 3 + up * 2, [ZM(z, 'g')]: 2 + up, [ZM(z - 1, 'g')]: 2 + up };
    if (up >= 2) c[ZM(z, 'b')] = up - 1;
    return c;
  }
  const c = { [M(n, 'f')]: 3 + up * 2, [M(n, 'g')]: 2 + up };
  if (n > 1) c[M(n - 1, 'g')] = 2 + up;
  if (up >= 2) c[M(n, 'b')] = up - 1;
  return c;
}

// Skill awakening: levels 6-10 need materials. Early unlock for level-gated skills.
export function awakenCost(lvlTo) {
  if (lvlTo > 10) { // Lv11-15: Transcendence, zone materials of zones 2, 4, 6, 8, 10
    const t = lvlTo - 10; const z = 2 * t;
    return { [ZM(z, 'g')]: 4 + t, [ZM(z, 'f')]: 3 + t, [ZM(z, 'b')]: t };
  }
  const t = lvlTo - 5; // 1..5
  const fa = Math.min(12, 2 * t - 1); const fb = Math.min(12, 2 * t);
  const c = { [M(fa, 'f')]: 3 + t, [M(fb, 'g')]: 3 + t };
  if (t >= 2) c[M(fb, 'b')] = t - 1;
  return c;
}
export function earlyUnlockCost(lv) {
  if (lv <= 3) return { [M(1, 'f')]: 5, [M(2, 'g')]: 3 };
  return { [M(3, 'f')]: 5, [M(4, 'f')]: 4, [M(4, 'b')]: 1 };
}

// Consumables
export const CONSUMABLES = {
  salve: { name: 'Mercy Salve', desc: 'Heal 50% HP during a climb.', cost: { mercyHerb: 3, gateMoss: 2 } },
  tonic: { name: 'Wolfblood Tonic', desc: '+25% ATK/MAG for your next 3 fights.', cost: { wolfPelt: 3, stoneTongue: 2 } },
  ward: { name: 'Truthstone Ward', desc: '+35% DEF for your next 3 fights.', cost: { truthstone: 3, denBone: 2 } },
  greed: { name: 'Mimic Lure', desc: 'Double materials from the next 5 map stops.', cost: { mimicTooth: 2, vaultLeaf: 3 } },
  ember: { name: 'Ember Elixir', desc: '+20% damage for the rest of this floor.', cost: { emberBone: 3, cipherInk: 2 } },
  mirror: { name: 'Mirror Draught', desc: 'Survive one lethal blow this floor (revive at 30% HP).', cost: { mirrorShard: 3, guildBadge: 2, altarHeart: 1 } },
  antidote: { name: 'Bog Antidote', desc: 'No poison drain for the rest of this floor. Heals 20%.', cost: { bogLotus: 3, inkedPage: 1 } },
  lantern: { name: 'Glowcap Lantern', desc: 'Lights up the whole map of this floor (Darkness, False Windows).', cost: { glowcap: 3, drownedBone: 2 } },
  hourglass: { name: 'Brass Hourglass', desc: 'Enemies don\'t enrage for the rest of this floor.', cost: { brassGear: 3, oreShard: 2 } },
  salt: { name: 'Purifying Salt', desc: 'Remove all Corruption.', cost: { ironRelic: 2, goldDust: 3 } },
  lens: { name: "Liar's Lens", desc: 'See through False Windows and spot Rubble on this floor.', cost: { candleWax: 3, crusaderAsh: 2 } },
  phoenix: { name: 'Phoenix Draught', desc: 'Survive one lethal blow this floor, revive at 60% HP.', cost: { echoDust: 2, prophetHalo: 1, ancientMortar: 3 } },
};
export const CLIMB_CONS = ['salve', 'ember', 'mirror', 'antidote', 'lantern', 'hourglass', 'lens', 'phoenix'];

// Boss rematch keys
export function keyCost(n) { return { [M(n, 'b')]: 2, [M(n, 'f')]: 5, [M(n, 'g')]: 5 }; }

// Companion gift preferences: favourite material kind, plus a favourite floor.
export const GIFT_PREFS = {
  yuna: { kind: 'g', floors: [3], line: 'Yuna turns the gift over in her hands. "You remembered I like these? ...Sorry. I\'m happy."' },
  daeho: { kind: 'f', floors: [4, 6], line: 'Dae-ho bites it to test it. "GOOD gift! Brother!"' },
  seorin: { kind: 'b', floors: [7, 10], line: 'Seo-rin pockets it without a word. Her shoulders loosen. Slightly.' },
};
Object.assign(GIFT_PREFS, NEW_GIFT_PREFS);
export const BOND_LEVELS = [0, 8, 24, 56, 110, 200];

// ---------- enemy reference stats per floor (from the boss data) ----------
function bossRef(f) {
  const s = f.scale || 1;
  return {
    hp: f.enemies.reduce((a, e) => a + e.hp * s, 0),
    atk: Math.max(...f.enemies.map((e) => e.atk)) * Math.pow(s, 0.8),
    def: Math.max(...f.enemies.map((e) => e.def)) * Math.sqrt(s),
    spd: f.enemies.reduce((a, e) => a + e.spd, 0) / f.enemies.length,
  };
}
const REF = {};
(() => {
  const combat = FLOORS.filter((f) => f.type === 'combat').map((f) => [f.n, bossRef(f)]);
  for (let n = 13; n <= FLOORS.length; n++) REF[n] = refStats(n);
  for (let n = 1; n <= 12; n++) {
    const exact = combat.find(([k]) => k === n);
    if (exact) { REF[n] = exact[1]; continue; }
    const lo = [...combat].reverse().find(([k]) => k < n); const hi = combat.find(([k]) => k > n);
    const t = (n - lo[0]) / (hi[0] - lo[0]);
    const g = (a, b) => a * Math.pow(b / a, t);
    REF[n] = { hp: g(lo[1].hp, hi[1].hp), atk: g(lo[1].atk, hi[1].atk), def: g(lo[1].def, hi[1].def), spd: lo[1].spd + (hi[1].spd - lo[1].spd) * t };
  }
})();
export const floorRef = (n) => REF[n];

// Map fight enemies (final stats, scale already applied). tuning: share of the boss's strength
export const FIGHT_TUNE = { fight: { hp: 0.28, atk: 0.55 }, elite: { hp: 0.5, atk: 0.75 }, rematch: { hp: 1.5, atk: 1.25 } };
const EASE = { 1: 0.7, 2: 0.75, 3: 0.75, 4: 0.9 }; // gentler early floors (first life, solo)
export function nodeEnemies(n, node, kind = node.type) {
  const e = EASE[n] || 1; const r0 = REF[n]; const ref = { ...r0, hp: r0.hp * e, atk: r0.atk * e }; const th = THEMES[n];
  const seed = mulberry32(n * 131 + node.row * 17 + Math.round(node.lane * 3));
  const mk = (name, hp, atk, def, spd, skills) => ({ name, hp: Math.max(8, Math.round(hp)), atk, def, spd, skills: skills || [] });
  if (kind === 'elite') {
    const tu = FIGHT_TUNE.elite;
    return [mk(th.elite, ref.hp * tu.hp * 0.8, ref.atk * tu.atk, ref.def * 0.8, ref.spd, ['e_heavy']), mk(th.minions[0], ref.hp * tu.hp * 0.2, ref.atk * tu.atk * 0.6, ref.def * 0.5, ref.spd + 1)];
  }
  const tu = FIGHT_TUNE.fight;
  const k = n <= 2 ? 1 + (seed() < 0.5 ? 1 : 0) : 2 + (seed() < 0.4 ? 1 : 0);
  const out = [];
  for (let i = 0; i < k; i++) out.push(mk(th.minions[Math.floor(seed() * th.minions.length)], (ref.hp * tu.hp) / k, (ref.atk * tu.atk) / Math.sqrt(k), ref.def * 0.6, ref.spd * (0.85 + seed() * 0.3)));
  return out;
}
export function rematchEnemies(n) {
  const f = FLOORS[n - 1]; const tu = FIGHT_TUNE.rematch;
  if (f.type === 'combat') {
    const s = (f.scale || 1) * tu.hp;
    return f.enemies.map((e) => ({ name: e.name, hp: Math.round(e.hp * s), atk: e.atk * Math.pow(s, 0.8), def: e.def * Math.sqrt(s), spd: e.spd, skills: e.skills || [] }));
  }
  const ref = REF[n];
  return [{ name: THEMES[n].guardian, hp: Math.round(ref.hp * tu.hp), atk: ref.atk * tu.atk, def: ref.def, spd: ref.spd + 1, skills: ['e_heavy', 'e_sweep'] }];
}

// Node rewards base (xp/gold scale per floor)
export const nodeBase = (n) => (n <= 12 ? { xp: 5 * Math.pow(n, 1.4), gold: 7 * Math.pow(n, 1.45) } : { xp: 5 * Math.pow(12, 1.4) * Math.pow(TUNE.rewG, n - 12), gold: 7 * Math.pow(12, 1.45) * Math.pow(TUNE.rewG, n - 12) });
