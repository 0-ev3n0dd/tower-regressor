// Static game data: classes, skills, companions, floors, talents.
import { NEW_SKILLS, NEW_CLASSES, NEW_COMPANIONS, NEW_CHOICES, HANDMADE, genFloor, refStats, floorReward, zoneOf, TUNE } from './zones.js';

export const STATS = ['str', 'agi', 'int', 'vit'];
export const STAT_NAMES = { str: 'STR', agi: 'AGI', int: 'INT', vit: 'VIT' };

// type: dmg | aoe | heal | buff | taunt | drain
// stat: atk | mag ; mult per hit ; hits ; cost (MP) ; hpCost (fraction of max HP) ; cd (turns) ; lv (unlock level)
export const SKILLS = {
  // Warrior
  powerStrike: { name: 'Power Strike', type: 'dmg', stat: 'atk', mult: 1.8, cost: 3, cd: 2, lv: 1, desc: 'A big, honest swing.' },
  ironWall: { name: 'Iron Wall', type: 'buff', buff: 'def', amt: 0.6, turns: 3, cost: 4, cd: 5, lv: 3, desc: '+60% DEF for 3 turns.' },
  earthsplitter: { name: 'Earthsplitter', type: 'aoe', stat: 'atk', mult: 1.3, cost: 8, cd: 4, lv: 6, desc: 'Hits every enemy.' },
  // Mage
  fireball: { name: 'Fireball', type: 'dmg', stat: 'mag', mult: 2.1, cost: 4, cd: 2, lv: 1, desc: 'Classic. Hot.' },
  manaShield: { name: 'Mana Shield', type: 'shield', stat: 'mag', mult: 1.0, cost: 6, cd: 6, lv: 3, desc: 'Absorbs damage.' },
  meteor: { name: 'Meteor', type: 'aoe', stat: 'mag', mult: 1.7, cost: 12, cd: 4, lv: 6, desc: 'Rocks. From the sky.' },
  // Scout
  twinFang: { name: 'Twin Fang', type: 'dmg', stat: 'atk', mult: 1.0, hits: 2, cost: 3, cd: 1, lv: 1, desc: 'Two fast cuts.' },
  smokeStep: { name: 'Smoke Step', type: 'buff', buff: 'eva', amt: 0.4, turns: 3, cost: 4, cd: 5, lv: 3, desc: '+40% evasion for 3 turns.' },
  assassinate: { name: 'Assassinate', type: 'execute', stat: 'atk', mult: 2.2, cost: 7, cd: 4, lv: 6, desc: 'x2 damage below 40% HP.' },
  // Glitch (hidden)
  nullByte: { name: 'Null Byte', type: 'dmg', stat: 'mag', mult: 1.7, pierce: true, cost: 3, cd: 1, lv: 1, desc: 'Ignores DEF. Ignores rules.' },
  rollback: { name: 'Rollback', type: 'heal', stat: 'mag', mult: 2.2, cost: 6, cd: 4, lv: 3, desc: 'Ctrl+Z on your wounds.' },
  stackOverflow: { name: 'Stack Overflow', type: 'aoe', stat: 'mag', mult: 0.8, hits: 3, cost: 10, cd: 4, lv: 6, desc: 'Too many hits. Error.' },
  // Blood Knight (hidden)
  bloodSlash: { name: 'Blood Slash', type: 'drain', stat: 'atk', mult: 1.9, hpCost: 0.05, cost: 0, cd: 1, lv: 1, desc: 'Costs HP. Heals on hit.' },
  crimsonPact: { name: 'Crimson Pact', type: 'buff', buff: 'atk', amt: 0.5, turns: 3, hpCost: 0.1, cost: 0, cd: 5, lv: 3, desc: '+50% ATK, costs HP.' },
  hemorrhage: { name: 'Hemorrhage', type: 'aoe', stat: 'atk', mult: 1.5, hpCost: 0.08, cost: 0, cd: 4, lv: 6, desc: 'Everyone bleeds. Mostly them.' },
  // Swordsaint (milestone)
  iai: { name: 'Iai', type: 'dmg', stat: 'atk', mult: 2.3, cost: 4, cd: 2, lv: 1, desc: 'Draw. Cut. Sheathe.' },
  flowingStance: { name: 'Flowing Stance', type: 'buff', buff: 'eva', amt: 0.35, turns: 3, cost: 4, cd: 4, lv: 3, desc: '+35% evasion.' },
  thousandCuts: { name: 'Thousand Cuts', type: 'dmg', stat: 'atk', mult: 0.6, hits: 6, cost: 10, cd: 4, lv: 6, desc: 'Not literally a thousand.' },
  // Returner (regression talent)
  dejaVu: { name: 'Deja Vu', type: 'dmg', stat: 'atk', mult: 1.6, regScale: 0.15, cost: 3, cd: 1, lv: 1, desc: 'Stronger each regression.' },
  foreknowledge: { name: 'Foreknowledge', type: 'buff', buff: 'eva', amt: 0.5, turns: 2, cost: 4, cd: 4, lv: 3, desc: 'You saw this coming. Literally.' },
  secondLife: { name: 'Second Life', type: 'heal', stat: 'atk', mult: 3.0, cost: 8, cd: 6, lv: 6, desc: 'Not dying, again.' },
  // Companion skills
  mend: { name: 'Mend', type: 'healAll', stat: 'mag', mult: 1.0, cost: 4, cd: 2, lv: 1, desc: 'Heals the party.' },
  bless: { name: 'Bless', type: 'buffAll', buff: 'atk', amt: 0.25, turns: 3, cost: 5, cd: 5, lv: 1, desc: '+25% ATK to party.' },
  provoke: { name: 'Provoke', type: 'taunt', turns: 3, cost: 3, cd: 4, lv: 1, desc: 'COME AT ME.' },
  shieldBash: { name: 'Shield Bash', type: 'dmg', stat: 'atk', mult: 1.4, cost: 2, cd: 2, lv: 1, desc: 'Rude but effective.' },
  shadowStab: { name: 'Shadow Stab', type: 'execute', stat: 'atk', mult: 2.0, cost: 4, cd: 2, lv: 1, desc: 'From behind. Always.' },
  // Enemy skills
  e_heavy: { name: 'Heavy Blow', type: 'dmg', stat: 'atk', mult: 1.8, cost: 0, cd: 3, lv: 1 },
  e_howl: { name: 'Howl', type: 'buff', buff: 'atk', amt: 0.3, turns: 3, cost: 0, cd: 5, lv: 1 },
  e_sweep: { name: 'Sweep', type: 'aoe', stat: 'atk', mult: 0.9, cost: 0, cd: 3, lv: 1 },
  e_bite: { name: 'Gold Tooth Bite', type: 'drain', stat: 'atk', mult: 1.5, cost: 0, cd: 2, lv: 1 },
  e_judgement: { name: 'Judgement', type: 'aoe', stat: 'atk', mult: 1.3, cost: 0, cd: 3, lv: 1 },
  e_erase: { name: 'Erase', type: 'dmg', stat: 'atk', mult: 2.4, cost: 0, cd: 4, lv: 1 },
};

export const CLASSES = {
  warrior: { name: 'Warrior', desc: 'Hits hard. Gets hit harder. Does not care.', base: { str: 6, agi: 3, int: 1, vit: 6 }, growth: { str: 2, agi: 0.5, int: 0, vit: 1.5 }, main: 'atk', skills: ['powerStrike', 'ironWall', 'earthsplitter'], unlock: 'start' },
  mage: { name: 'Mage', desc: 'Glass cannon. Emphasis on cannon.', base: { str: 1, agi: 3, int: 8, vit: 3 }, growth: { str: 0, agi: 0.6, int: 1.9, vit: 1.2 }, main: 'mag', skills: ['fireball', 'manaShield', 'meteor'], unlock: 'start' },
  scout: { name: 'Scout', desc: 'Fast. Sneaky. Hits twice before you blink.', base: { str: 4, agi: 8, int: 2, vit: 3 }, growth: { str: 1.2, agi: 2, int: 0.3, vit: 1 }, main: 'atk', skills: ['twinFang', 'smokeStep', 'assassinate'], unlock: 'start' },
  glitch: { name: 'Glitch', desc: '[ERROR] Description not found. Stats: yes.', base: { str: 3, agi: 6, int: 7, vit: 4 }, growth: { str: 0.6, agi: 1.2, int: 2, vit: 1.2 }, main: 'mag', skills: ['nullByte', 'rollback', 'stackOverflow'], unlock: 'hidden', hint: '??? (Hidden condition)' },
  bloodKnight: { name: 'Blood Knight', desc: 'Pays in blood. Gets a refund in theirs.', base: { str: 7, agi: 4, int: 1, vit: 7 }, growth: { str: 2.2, agi: 0.6, int: 0, vit: 1.8 }, main: 'atk', skills: ['bloodSlash', 'crimsonPact', 'hemorrhage'], unlock: 'hidden', hint: '??? (Hidden condition)' },
  swordsaint: { name: 'Swordsaint', desc: 'One cut. Usually enough.', base: { str: 7, agi: 7, int: 2, vit: 4 }, growth: { str: 2, agi: 1.6, int: 0.2, vit: 1.1 }, main: 'atk', skills: ['iai', 'flowingStance', 'thousandCuts'], unlock: 'milestone', hint: 'Milestone: clear Floor 6' },
  returner: { name: 'Returner', desc: 'Has done this before. Many times.', base: { str: 6, agi: 6, int: 4, vit: 6 }, growth: { str: 1.6, agi: 1.3, int: 0.8, vit: 1.4 }, main: 'atk', skills: ['dejaVu', 'foreknowledge', 'secondLife'], unlock: 'talent', hint: 'Regression talent (5 RP)' },
};

export const COMPANIONS = {
  yuna: {
    name: 'Yuna', role: 'Healer', personality: 'Gentle. Brutally honest. Apologizes right after.',
    base: { hp: 55, mp: 30, atk: 6, mag: 12, def: 4, spd: 10 }, skills: ['mend', 'bless'],
    pastMove: { name: 'Moonlit Requiem', type: 'healAll', mult: 2.2, stat: 'mag' },
    deja: [
      'Yuna squints at you. "Have we... met? Sorry. That was weird."',
      'Yuna goes pale. "I dreamt of you. You were dying. I was too slow."',
      'Yuna grips your sleeve. "Not this time. I remember enough."',
    ],
  },
  daeho: {
    name: 'Dae-ho', role: 'Tank', personality: 'Loud. Loyal. Thinks every problem is a wall to punch.',
    base: { hp: 95, mp: 15, atk: 10, mag: 0, def: 9, spd: 7 }, skills: ['provoke', 'shieldBash'], tank: true,
    pastMove: { name: 'Mountain That Remembers', type: 'dmg', mult: 3.2, stat: 'atk' },
    deja: [
      'Dae-ho scratches his head. "You owe me money? No? Weird feeling."',
      'Dae-ho stares. "I took a spear for you once. ...Didn\'t I?"',
      'Dae-ho laughs, eyes wet. "Brother. You came back again."',
    ],
  },
  seorin: {
    name: 'Seo-rin', role: 'Assassin', personality: 'Cold. Sarcastic. Counts the exits in every room.',
    base: { hp: 50, mp: 20, atk: 15, mag: 0, def: 4, spd: 15 }, skills: ['shadowStab'],
    pastMove: { name: 'Blade That Hesitated', type: 'dmg', mult: 3.5, stat: 'atk' },
    deja: [
      'Seo-rin\'s hand drifts to her dagger. Then stops. "...Strange."',
      'Seo-rin won\'t meet your eyes. "Why does stabbing you feel like a bad idea?"',
      'Seo-rin, quietly: "I sold you out once. I won\'t again."',
    ],
  },
};

// Floor definitions. type: combat | puzzle | choice
export const FLOORS = [
  {
    n: 1, type: 'combat', scale: 1.8, title: 'The Gate', guardian: 'Gatekeeper Gob', intro: '[Test: Defeat the gatekeeper.] A goblin in a tiny suit cracks its knuckles.',
    enemies: [{ name: 'Gatekeeper Gob', hp: 42, atk: 6, def: 1, spd: 8 }, { name: 'Gate Rat', hp: 16, atk: 3, def: 0, spd: 11 }],
    reward: { xp: 15, gold: 20, drop: 0.9 }, quip: '[Floor 1 cleared. Your mother would be proud. Probably.]',
  },
  {
    n: 2, type: 'puzzle', title: 'The Riddle Door', guardian: 'Administrator Sphinxa',
    intro: 'A stone face yawns. "Answer, or leave."',
    q: 'I follow you all day, vanish at night, and grow when you feed me light. What am I?',
    options: ['A ghost', 'Your shadow', 'A flame', 'A memory'], answer: 1,
    reward: { xp: 25, gold: 35 }, quip: '[Correct. The door looks disappointed.]',
  },
  {
    n: 3, type: 'choice', title: 'The Wounded Healer', guardian: 'Administrator Vell',
    intro: 'A girl in a torn robe is bleeding on the stairs. The Administrator smiles: "Helping her costs you. Leaving her costs nothing. Choose."',
    choices: ['f3_help', 'f3_leave', 'f3_mem'],
    reward: { xp: 30, gold: 20 },
  },
  {
    n: 4, type: 'combat', scale: 7, title: 'Wolf Den', guardian: 'Alpha Greyfang', intro: '[Test: Survive the pack.] Three pairs of eyes. Then nine.',
    enemies: [{ name: 'Greyfang', hp: 95, atk: 11, def: 3, spd: 12, skills: ['e_howl'] }, { name: 'Wolf', hp: 48, atk: 8, def: 1, spd: 13 }, { name: 'Wolf', hp: 48, atk: 8, def: 1, spd: 13 }],
    reward: { xp: 45, gold: 55, drop: 0.8 }, quip: '[Floor 4 cleared. Good boys were harmed.]',
  },
  {
    n: 5, type: 'puzzle', title: 'Two Guards', guardian: 'Administrator Duo',
    intro: 'Two doors. Two guards. One always lies. One always tells the truth.',
    q: 'You ask one guard: "If I asked the other guard which door leads up, what would he say?" He answers: "Left." Which door leads up?',
    options: ['Left', 'Right', 'Neither', 'Both'], answer: 1,
    reward: { xp: 60, gold: 70 }, quip: '[Correct. Both guards are now arguing.]',
  },
  {
    n: 6, type: 'choice', title: 'Gold or Prisoner', guardian: 'Administrator Mammon',
    intro: 'A vault of gold. Beside it, a huge man in chains, yelling about his lunch. "Take the gold, or free him. Not both."',
    choices: ['f6_free', 'f6_gold', 'f6_mem'],
    reward: { xp: 70, gold: 0 },
  },
  {
    n: 7, type: 'combat', scale: 11, title: 'Mimic Vault', guardian: 'Grand Mimic', intro: '[Test: Open a chest.] The chest opens you first.',
    enemies: [{ name: 'Grand Mimic', hp: 260, atk: 19, def: 7, spd: 10, skills: ['e_bite'] }, { name: 'Mimic Pup', hp: 90, atk: 12, def: 3, spd: 14 }],
    reward: { xp: 110, gold: 140, drop: 1 }, quip: '[Floor 7 cleared. Trust issues acquired.]',
  },
  {
    n: 8, type: 'puzzle', title: 'The Cipher Wall', guardian: 'Administrator Glyph',
    intro: 'A woman in black is already here, glaring at the wall. "Don\'t talk to me. Solve it."',
    q: 'The wall reads: GSV GLDVI. Scratched below: "A is Z, B is Y..." What does it say?',
    options: ['THE POWER', 'THE TOWER', 'HIS TOWER', 'THE LOWER'], answer: 1,
    reward: { xp: 130, gold: 150 }, quip: '[Correct. The woman looks annoyed you beat her to it.]',
    postIntro: 'The woman sheathes a dagger you didn\'t see her draw. "Seo-rin. I climb faster with a meat shield. Interested?"',
    postChoices: ['f8_accept', 'f8_refuse', 'f8_mem'],
  },
  {
    n: 9, type: 'choice', title: 'The Altar of Offering', guardian: 'Administrator Ash',
    intro: 'A black altar. "Something must be given. A friend, your blood, or your gold."',
    choices: ['f9_companion', 'f9_blood', 'f9_gold', 'f9_mem'],
    reward: { xp: 150, gold: 0 },
  },
  {
    n: 10, type: 'combat', scale: 8, title: 'Ranker Hunters', guardian: 'Guild Captain Rho', intro: '[Test: Survive the ambush.] Guild hunters block the stairs. Someone told them you\'d be here.',
    enemies: [{ name: 'Captain Rho', hp: 520, atk: 28, def: 12, spd: 15, skills: ['e_heavy'] }, { name: 'Hunter', hp: 170, atk: 18, def: 6, spd: 17 }, { name: 'Hunter', hp: 170, atk: 18, def: 6, spd: 17 }],
    reward: { xp: 240, gold: 300, drop: 1 }, quip: '[Floor 10 cleared. The guild will remember this.]', betrayal: true,
  },
  {
    n: 11, type: 'puzzle', title: 'The Mirror Judge', guardian: 'Administrator Reflex',
    intro: 'Your reflection steps out of the mirror. It looks smug. "Answer me, or replace you."',
    q: 'I am odd. Take away one letter and I become even. What number am I?',
    options: ['Five', 'Nine', 'Seven', 'Eleven'], answer: 2,
    reward: { xp: 280, gold: 320 }, quip: '[Correct. Your reflection goes back inside, sulking.]',
  },
  {
    n: 12, type: 'combat', scale: 4.8, title: 'The Administrator', guardian: 'Administrator Hwan', intro: '[Test: Defeat the Administrator.] "So you\'re the one who keeps coming back. The Archive beyond me remembers everyone. Almost."',
    enemies: [{ name: 'Administrator Hwan', hp: 1500, atk: 40, def: 18, spd: 18, skills: ['e_judgement', 'e_erase'] }],
    reward: { xp: 500, gold: 800, drop: 1 }, quip: '[Floor 12 cleared. Hwan steps aside: "Go on, then. The Glass Archive is waiting. Don\'t read anything they tore out."]',
  },
];

// Moral choices. Each has text and an id; effects live in game.js.
export const CHOICES = {
  f3_help: { text: 'Help her. (Costs 15 gold for bandages)' },
  f3_leave: { text: 'Step over her. The tower is no place for kindness.' },
  f3_mem: { text: '[Memory] "Yuna. It\'s me. Hold still."', memory: 3 },
  f6_free: { text: 'Break his chains.' },
  f6_gold: { text: 'Take the gold. (+250 gold)' },
  f6_mem: { text: '[Memory] "Dae-ho, the key is in your boot." (Secret route: both)', memory: 6 },
  f8_accept: { text: 'Accept. A friend is a friend.' },
  f8_refuse: { text: 'Refuse. Something about her feels off.' },
  f8_mem: { text: '[Memory] "I know the guild hired you. I\'ll pay double." (-100 gold)', needsBetrayalMemory: true },
  f9_companion: { text: 'Offer a companion. (Lose one this run, +40% ATK/MAG)' },
  f9_blood: { text: 'Offer your blood. (-25% max HP this run, +30% ATK/MAG)' },
  f9_gold: { text: 'Offer 400 gold.' },
  f9_mem: { text: '[Memory] Strike the cracked rune you saw last time. (Secret route)', memory: 9 },
};

export const TALENTS = [
  { id: 'body', name: 'Body of the Returner', desc: '+10% all stats per rank (ranks 6-30: +5% each).', max: 30, cost: (r) => 1 + r + Math.floor((r * r) / 5), tier: 1 },
  { id: 'study', name: 'Quick Study', desc: '+25% training speed per rank.', max: 4, cost: (r) => 1 + r, tier: 1 },
  { id: 'greed', name: 'Greedy Hands', desc: '+25% gold & farm yield per rank.', max: 4, cost: (r) => 1 + r, tier: 1 },
  { id: 'headstart', name: 'Head Start', desc: 'Start each run +2 levels per rank.', max: 3, cost: (r) => 2 + r * 2, tier: 2, req: 'body' },
  { id: 'bond', name: 'Bonded Souls', desc: 'Companions +15% stats per rank.', max: 3, cost: (r) => 2 + r * 2, tier: 2, req: 'study' },
  { id: 'cartographer', name: "Cartographer's Memory", desc: 'Rank 1: memories reveal hidden nodes on Floors 7+ too. Rank 2: see the full layout of floors you have never seen.', max: 2, cost: (r) => 2 + r * 2, tier: 2, req: 'greed' },
  { id: 'tempered', name: 'Tempered by Failure', desc: '+8% max HP and ATK/MAG per rank for every Doomsday you have survived (min. 1).', max: 5, cost: (r) => 6 + r * 4, tier: 2, req: 'body' },
  { id: 'ascent', name: 'Memory Ascent', desc: 'Adds an "Ascend" button: speed-clears every remembered floor in a row (puzzles, fights and choices you made before, and your remembered Blessing decisions).', max: 1, cost: () => 8, tier: 3, req: 'cartographer' },
  { id: 'returner', name: 'Class: Returner', desc: 'Unlock the Returner class.', max: 1, cost: () => 5, tier: 3, req: 'headstart' },
];

export const RARITIES = [
  { id: 'common', name: 'Common', mult: 1, w: 60 },
  { id: 'rare', name: 'Rare', mult: 1.6, w: 28 },
  { id: 'epic', name: 'Epic', mult: 2.4, w: 10 },
  { id: 'legendary', name: 'Legendary', mult: 3.6, w: 2 },
];

export const ITEM_NAMES = {
  weapon: ['Rusty Blade', 'Ranker\'s Sword', 'Oak Staff', 'Twin Daggers', 'Tower Spear', 'Bone Wand'],
  armor: ['Padded Vest', 'Scale Mail', 'Silk Robe', 'Guard Plate', 'Shadow Cloak'],
  trinket: ['Lucky Coin', 'Glass Eye', 'Wind Charm', 'Old Ring', 'System Badge'],
};

// ---------- v3: 100 floors ----------
Object.assign(SKILLS, NEW_SKILLS);
Object.assign(CLASSES, NEW_CLASSES);
Object.assign(COMPANIONS, NEW_COMPANIONS);
Object.assign(CHOICES, NEW_CHOICES);
CHOICES.f8_mem.text = '[Memory] "I know the guild hired you. I\'ll pay double." (-100 gold, +1 Greed)';
CHOICES.f3_leave.text = 'Step over her. The tower is no place for kindness. (+1 Greed)';
CHOICES.f6_gold.text = 'Take the gold. (+250 gold, +2 Greed)';
CHOICES.f9_companion.text = 'Offer a companion. (Lose one this run, +40% ATK/MAG, +3 Greed)';
CHOICES.f9_blood.text = 'Offer your blood. (-25% max HP this run, +30% ATK/MAG, +1 Greed)';
CHOICES.f9_gold.text = 'Offer 400 gold. (+1 Greed)';
for (let n = 13; n <= 100; n++) {
  const h = HANDMADE[n]; const rw = floorReward(n);
  if (!h) {
    const g = genFloor(n);
    if (g.type === 'choice') g.gchoice.options.forEach((o, i) => { CHOICES[`g${n}_${i}`] = { text: o.t, eff: o.eff }; });
    FLOORS.push(g); continue;
  }
  const f = { n, zone: zoneOf(n), handmade: true, ...h, reward: { xp: Math.round(rw.xp * (h.boss ? 2 : 1.2)), gold: Math.round(rw.gold * (h.boss ? 2 : 1.2)), drop: h.boss ? 1 : 0 } };
  if (h.enemies) {
    const ref = refStats(n);
    f.scale = 1;
    f.enemies = h.enemies.map((e) => ({ name: e.name, hp: Math.round(ref.hp * e.hpM * TUNE.bossHp), atk: ref.atk * e.atkM * TUNE.bossAtk, def: ref.def * e.defM, spd: e.spd + (n - 12) * 0.25, skills: e.skills }));
  }
  FLOORS.push(f);
}
