// v3: zones 1-10 (100 floors), handmade zone bosses, lore, clues, endings. Pure data + seeded generators.

// ---------- enemy strength curve past floor 12 (tuned by tests/balance-100.mjs) ----------
// Geometric growth per floor from the Floor 12 Administrator. The player's own per-floor growth
// (Tower Attunement, see game.js) is a little slower, so each regression's permanent bonuses decide how high you get.
export const TUNE = { hpG: 1.055, atkG: 1.055, defG: 1.012, rewG: 1.05, bossHp: 0.4, bossAtk: 0.85, attune: 1.02, bless: 1.12, armor: 1, stepHp: 6, stepAtk: 4, rampLen: 8 };
if (typeof globalThis !== 'undefined' && globalThis.__TUNE) Object.assign(TUNE, globalThis.__TUNE); // balance sims only
// The Glass Archive (13-20) is a step up from the first 12 floors: the "real" tower starts there.
export function refStats(n) {
  const k = n - 12; const ramp = Math.min(1, Math.max(0, k) / TUNE.rampLen);
  return { hp: 7200 * Math.pow(TUNE.hpG, k) * Math.pow(TUNE.stepHp, ramp), atk: 140 * Math.pow(TUNE.atkG, k) * Math.pow(TUNE.stepAtk, ramp), def: 39 * Math.pow(TUNE.defG, k), spd: 18 + k * 0.25 };
}
export const floorReward = (n) => ({ xp: Math.round(500 * Math.pow(TUNE.rewG, n - 12)), gold: Math.round(800 * Math.pow(TUNE.rewG, n - 12)) });

function mulberry32(a) {
  return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- zones ----------
// stage: how the System is seen. worship (zones 1-3) -> cracks (4-6) -> truth (7-10)
const D = (title, q, a, b) => ({ kind: 'dilemma', title, q, options: [a, b] });
const Q = (title, q, options, answer) => ({ kind: 'riddle', title, q, options, answer });
export const ZONES = [
  { z: 1, name: 'The Proving Grounds', from: 1, to: 10, stage: 'worship', mech: null, mechName: 'None', mechDesc: 'The basics: branching maps, materials, rest and merchants.',
    theme: 'Stone halls, goblins, wolves and riddles. The tower is polite. For now.',
    arc: 'The Benevolent System selects you. Every window glows with praise for its wisdom. Climb, and be rewarded.' },
  { z: 2, name: 'The Glass Archive', from: 11, to: 20, stage: 'worship', mech: 'mirror', mechName: 'Mirrored', mechDesc: 'Every fight adds a Reflection that copies 30% of your stats. Stronger you = stronger it.',
    theme: 'Endless mirrored libraries. Reflections take notes on you.',
    arc: 'Librarians record every climber who ever lived. Strangely, the records about the System\'s past have all been torn out.',
    mats: [['glassSand', 'Glass Sand', 'Sand ground from broken mirrors. Reflects slightly too late.'], ['inkedPage', 'Inked Page', 'A page that writes itself while you aren\'t looking.'], ['archiveSeal', "Archivist's Seal", 'Wax stamped with an eye. It blinks.']],
    minions: ['Reflection Scribe', 'Page Wraith', 'Glass Hound'], elite: 'Mirror Warden', guardians: ['Head Librarian', 'Shelf Golem', 'Index Spirit', 'Reading Warden'],
    titles: ['The Reading Room', 'Stacks Without End', 'The Silvered Hall', 'Index of Names', 'The Quiet Shelves', 'Glass Corridor', 'The Copy Room', 'Hall of Reflections'],
    tests: [Q('Librarian\'s Riddle', 'The more of me there is, the less you see. What am I?', ['Fog', 'Darkness', 'Dust', 'Glass'], 1), Q('Mirror Riddle', 'I have cities but no houses, forests but no trees, water but no fish.', ['A map', 'A dream', 'A book', 'A mirror'], 0), Q('Index Puzzle', 'What word is spelled wrong in every dictionary?', ['Wrong', 'Dictionary', 'Spelled', 'Every'], 0), Q('Silent Book', 'What has many words but never speaks?', ['A ghost', 'A book', 'A mime', 'A tower'], 1),
      D('Torn Record', 'A record titled "THE SYSTEM, BEFORE" — every page ripped out except a margin note.', { t: 'Pocket the note. (+EXP, curiosity)', eff: { xp: 1.5 } }, { t: 'Sell the binding. (+gold, +1 Greed)', eff: { gold: 1.8, greed: 1 } }),
      D('Your Reflection Bargains', 'Your reflection offers to trade places for a minute. "I\'ll fight better than you."', { t: 'Let it. (+heal, it smirks)', eff: { heal: 0.35 } }, { t: 'Smash it. (+glass sand)', eff: { mat: ['g', 4] } }),
      D('Overdue Fine', 'A librarian demands a fine for a book you never borrowed.', { t: 'Pay. (-gold, +inked pages)', eff: { gold: -0.6, mat: ['f', 3] } }, { t: 'Refuse loudly. (-HP, +EXP)', eff: { hurt: 0.1, xp: 1 } })] },
  { z: 3, name: 'The Drowned Catacombs', from: 21, to: 30, stage: 'worship', mech: 'poison', mechName: 'Poison', mechDesc: 'Every stop drains 4% of your max HP (it never drops you below 1). Rest spots and Bog Antidotes help.',
    theme: 'Flooded tombs of the first volunteers. The water remembers them.',
    arc: 'Plaques thank "the Volunteers who gave their ambition to the Tower". The System calls them saints. The water calls them something else.',
    mats: [['bogLotus', 'Bog Lotus', 'Blooms in rot. Smells like a cure.'], ['drownedBone', 'Drowned Bone', 'Soft as wax. Strong as iron once dried.'], ['rotPearl', 'Rot Pearl', 'A pearl grown around a dead man\'s last wish.']],
    minions: ['Drowned Volunteer', 'Bloat Leech', 'Tomb Crab'], elite: 'Rot Priest', guardians: ['Catacomb Keeper', 'The Bloated', 'Ossuary Knight', 'Silt Wyrm'],
    titles: ['The Sunken Nave', 'Ossuary Steps', 'The Weeping Vault', 'Black Water Hall', 'Tomb of Names', 'The Silt Gallery', 'Drowned Chapel', 'The Bone Weir'],
    tests: [Q('Tomb Riddle', 'The person who makes it, sells it. The person who buys it never uses it. The person who uses it never knows. What is it?', ['A coffin', 'A crown', 'A will', 'A key'], 0), Q('Water Riddle', 'What can fill a room but takes up no space?', ['Water', 'Light', 'Air', 'Fear'], 1), Q('Volunteer\'s Plaque', 'What can you keep after giving it to someone?', ['Gold', 'Your word', 'A sword', 'Ambition'], 1), Q('Silt Puzzle', 'What has a neck but no head?', ['A bottle', 'A ghost', 'A wyrm', 'A tower'], 0),
      D('A Drowning Climber', 'A climber clings to a pillar. The water is rising.', { t: 'Pull them out. (+EXP, -HP)', eff: { xp: 1.5, hurt: 0.08 } }, { t: 'Take their pack. (+gold, +1 Greed)', eff: { gold: 1.6, greed: 1 } }),
      D('Saint\'s Reliquary', 'A reliquary holds a volunteer\'s heart. It still beats, weakly.', { t: 'Leave it be. (+heal)', eff: { heal: 0.3 } }, { t: 'Take the pearls. (+rot pearl, +1 Greed)', eff: { mat: ['b', 1], greed: 1 } }),
      D('Lotus Bed', 'A field of bog lotus. Harvesting takes time. The poison doesn\'t wait.', { t: 'Harvest it all. (+lotus, -HP)', eff: { mat: ['g', 5], hurt: 0.1 } }, { t: 'Take a little. (+lotus)', eff: { mat: ['g', 2] } })] },
  { z: 4, name: 'The Lightless Mines', from: 31, to: 40, stage: 'cracks', mech: 'dark', mechName: 'Darkness', mechDesc: 'You only see one row ahead. Memories still show hidden paths and your old route. Glowcap Lanterns light a whole floor.',
    theme: 'Mines where the builders dug for something to feed the seal.',
    arc: 'Miners\' graffiti: "MORE GREED FOR THE SEAL". The System\'s windows flicker here. Sometimes they show a name, then delete it.',
    mats: [['glowcap', 'Glowcap', 'A mushroom that glows when it hears footsteps.'], ['oreShard', 'Hunger Ore', 'Ore that gets heavier when you want it more.'], ['lanternHeart', 'Lantern Heart', 'The burning core of a Lantern-Eater\'s meal.']],
    minions: ['Blind Miner', 'Cave Crawler', 'Ore Golem'], elite: 'Foreman of the Deep', guardians: ['Shaft Warden', 'The Burrower', 'Pit Boss Gral', 'Gloom Stalker'],
    titles: ['Shaft Nine', 'The Black Seam', 'Collapsed Gallery', 'The Echoing Pit', 'Ore Chapel', 'The Deep Lift', 'Lamp Graveyard', 'The Hungry Vein'],
    tests: [Q('Miner\'s Riddle', 'The more you take, the bigger I get. What am I?', ['A hole', 'Greed', 'A mine', 'Debt'], 0), Q('Dark Riddle', 'What can you hear but not see, and it only speaks when spoken to?', ['A ghost', 'An echo', 'The System', 'Wind'], 1), Q('Foreman\'s Ledger', 'Forward I am heavy, backward I am not. What am I?', ['Ton', 'Rock', 'Ore', 'Debt'], 0), Q('Lamp Riddle', 'What is always in front of you but can\'t be seen?', ['The past', 'The future', 'Darkness', 'Your nose'], 1),
      D('Trapped Miner', 'A ghost miner points at a seam of glowing ore. "Dig it for me. I can\'t stop wanting it."', { t: 'Dig for him. (+ore, -HP)', eff: { mat: ['f', 4], hurt: 0.1 } }, { t: 'Tell him to rest. (+EXP)', eff: { xp: 1.5 } }),
      D('Graffiti Wall', '"THE SYSTEM WAS ONE OF US" is scratched over and over, then painted over in gold.', { t: 'Scrape the gold off. (+EXP)', eff: { xp: 2 } }, { t: 'Scrape the gold into your pouch. (+gold, +1 Greed)', eff: { gold: 1.5, greed: 1 } }),
      D('Dying Lantern', 'Your light is failing. A glowcap patch glimmers off the path.', { t: 'Detour for glowcaps. (+glowcap, -HP)', eff: { mat: ['g', 4], hurt: 0.08 } }, { t: 'Push on in the dark. (+heal from adrenaline)', eff: { heal: 0.15 } })] },
  { z: 5, name: 'The Clockwork Bastion', from: 41, to: 50, stage: 'cracks', mech: 'time', mechName: 'Time Pressure', mechDesc: 'Enemies enrage: every 8 actions in a fight, they gain +10% ATK. End fights fast. Brass Hourglasses stop it for a floor.',
    theme: 'A fortress of gears built to make the tower run forever.',
    arc: 'Inscriptions describe "the Binding": a guardian chained to the throne so the tower never stops. The System\'s windows tick like a clock here.',
    mats: [['brassGear', 'Brass Gear', 'Turns by itself. Clockwise only.'], ['springCoil', 'Spring Coil', 'Wound so tight it hums.'], ['chronoCore', 'Chrono Core', 'A heart that beats in seconds.']],
    minions: ['Gear Soldier', 'Tick Hound', 'Pendulum Knight'], elite: 'Clockwork Colossus', guardians: ['Escapement Warden', 'Minute Hand', 'Gearwright', 'The Overwinder'],
    titles: ['The Gear Hall', 'Escapement Bridge', 'Hall of Pendulums', 'The Winding Stair', 'Tick Barracks', 'The Mainspring', 'Hour Gate', 'The Regulator'],
    tests: [Q('Clock Riddle', 'What has hands but cannot clap?', ['A clock', 'A statue', 'A glove', 'A golem'], 0), Q('Time Riddle', 'What runs but never walks, and is always on time?', ['A river', 'Time', 'A clock', 'A soldier'], 1), Q('Gear Puzzle', 'Three gears in a row. The first turns clockwise. Which way does the third turn?', ['Clockwise', 'Counter-clockwise', 'It doesn\'t', 'Both'], 0), Q('Hourglass Riddle', 'What gets shorter the longer it lives?', ['A candle', 'A climber', 'A gear', 'A rope'], 0),
      D('The Binding Engine', 'A machine labelled "GUARDIAN RESTRAINT". It hums with someone\'s pain.', { t: 'Jam it for a moment. (+EXP, -HP)', eff: { xp: 2, hurt: 0.1 } }, { t: 'Strip its gears. (+gears, +1 Greed)', eff: { mat: ['g', 4], greed: 1 } }),
      D('Overwound Soldier', 'A clockwork soldier is about to burst its spring.', { t: 'Unwind it gently. (+spring coils)', eff: { mat: ['f', 3] } }, { t: 'Let it explode on its friends. (+gold, -HP)', eff: { gold: 1.5, hurt: 0.12 } }),
      D('Spare Minutes', 'A merchant sells "minutes" in jars.', { t: 'Buy one. (-gold, +heal)', eff: { gold: -0.5, heal: 0.4 } }, { t: 'Steal three. (+heal, +1 Greed)', eff: { heal: 0.6, greed: 1 } })] },
  { z: 6, name: 'The Gilded Market', from: 51, to: 60, stage: 'cracks', mech: 'greed', mechName: 'Greed Tax', mechDesc: 'After fights and treasure you may "Take it all": double the loot, +1 Greed. Greed is permanent this run. The System is watching.',
    theme: 'A market where power is sold by the pound and climbers sell everything.',
    arc: 'Contracts promise power in exchange for "hunger". The richer the market grows, the stronger the seal glows. Someone wrote in a margin: "Is this right?"',
    mats: [['goldDust', 'Gold Dust', 'Gets into everything. Especially your thoughts.'], ['debtToken', 'Debt Token', 'Proof someone owes the tower. Maybe you.'], ['titheCrown', 'Tithe Crown', 'A crown made of every coin the Collector ever took.']],
    minions: ['Market Thug', 'Debt Ghoul', 'Coin Swarm'], elite: 'Loan Shark Knight', guardians: ['Bazaar Boss', 'The Appraiser', 'Golden Idol', 'Toll Keeper'],
    titles: ['The Bazaar', 'Debtors\' Row', 'Auction of Souls', 'The Weighing House', 'Gold Street', 'The Counting Hall', 'The Pawn Vault', 'Hall of Contracts'],
    tests: [Q('Appraiser\'s Riddle', 'The more you have of it, the less you have. What is it?', ['Debt', 'Gold', 'Footsteps', 'Time'], 0), Q('Coin Riddle', 'I have a head and a tail that will never meet.', ['A snake', 'A coin', 'A rope', 'A dragon'], 1), Q('Contract Puzzle', 'What can be signed but not read?', ['A contract', 'A treaty', 'A cast', 'Your name'], 2), Q('Market Riddle', 'What do the rich need, the poor have, and if you eat it you die?', ['Gold', 'Nothing', 'Power', 'Hope'], 1),
      D('Open Strongbox', 'An unattended strongbox, lid open. Nobody is watching. Probably.', { t: 'Take it. (+lots of gold, +2 Greed)', eff: { gold: 3, greed: 2 } }, { t: 'Close the lid. (+EXP)', eff: { xp: 2 } }),
      D('Climber Selling Their Sword', 'A crying climber sells their last sword cheap.', { t: 'Pay a fair price. (-gold, +debt tokens)', eff: { gold: -0.8, mat: ['f', 3] } }, { t: 'Haggle them down. (+gold dust, +1 Greed)', eff: { mat: ['g', 4], greed: 1 } }),
      D('The Collector\'s Offer', '"Sign here and the next floor gives double." The ink is red.', { t: 'Sign. (+heal, +2 Greed)', eff: { heal: 0.5, greed: 2 } }, { t: 'Tear it up. (+EXP)', eff: { xp: 1.5 } })] },
  { z: 7, name: 'The Iron Crusade', from: 61, to: 70, stage: 'truth', mech: 'corrupt', mechName: 'Corruption', mechDesc: 'Elite fights and greedy choices add Corruption: -5% max HP and +5% damage per stack. Rest spots can cleanse it.',
    theme: 'Barracks of the builders\' holy war against everyone who questioned the tower.',
    arc: 'Orders to purge "the Blight-touched", meaning anyone who doubted. The System stops pretending here. Its windows sometimes just say: [sorry].',
    mats: [['ironRelic', 'Iron Relic', 'A saint\'s finger in an iron case. Not a real saint.'], ['crusaderAsh', 'Crusader Ash', 'What\'s left of a burned heretic. Or a burned crusader.'], ['zealotBrand', "Zealot's Brand", 'A branding iron shaped like the System\'s window.']],
    minions: ['Iron Zealot', 'Flagellant', 'Purifier'], elite: 'Crusade Paladin', guardians: ['Banner Knight', 'The Confessor', 'Pyre Warden', 'Iron Abbot'],
    titles: ['The Muster Field', 'Pyre Road', 'Hall of Confessions', 'The Iron Chapel', 'Barracks of Faith', 'The Purging Yard', 'Relic Armory', 'The March'],
    tests: [Q('Inquisitor\'s Test', 'What belongs to you, but others use it more than you do?', ['Your sword', 'Your name', 'Your faith', 'Your gold'], 1), Q('Pyre Riddle', 'What dies when it\'s fed water?', ['Faith', 'Fire', 'A plant', 'Greed'], 1), Q('Heretic\'s Riddle', 'What question can you never answer "yes" to?', ['Are you awake?', 'Are you asleep?', 'Are you lying?', 'Are you the System?'], 1), Q('Banner Riddle', 'What flies without wings and cries without eyes?', ['A ghost', 'A cloud', 'A banner', 'A crow'], 1),
      D('Heretic on the Pyre', 'A woman tied to a pyre shouts: "The tower is a cage!"', { t: 'Cut her free. (+EXP, -HP)', eff: { xp: 2, hurt: 0.12 } }, { t: 'Collect the bounty. (+gold, +1 Greed, +1 Corruption)', eff: { gold: 2, greed: 1, corrupt: 1 } }),
      D('Relic Chest', 'A chest of iron relics. They whisper promises of strength.', { t: 'Take one. (+relic)', eff: { mat: ['g', 3] } }, { t: 'Take them all. (+relics, +1 Corruption)', eff: { mat: ['g', 6], corrupt: 1 } }),
      D('Self-Flagellant', 'A crusader offers to "scourge your doubts away".', { t: 'Accept. (+heal later, cleanse Corruption, -HP)', eff: { cleanse: true, hurt: 0.15 } }, { t: 'Decline. (+ash)', eff: { mat: ['f', 3] } })] },
  { z: 8, name: 'The Hollow Cathedral', from: 71, to: 80, stage: 'truth', mech: 'lies', mechName: 'False Windows', mechDesc: 'The System\'s map lies: some stops show the wrong icon until you step on them. Memories and Liar\'s Lenses show the truth.',
    theme: 'A cathedral built to worship the System, so nobody would ask what it used to be.',
    arc: 'Hymns forbid asking about the System\'s past. Under the altar, a confession signed with a name you have half-heard before.',
    mats: [['candleWax', 'Candle Wax', 'Never stops dripping. Never runs out.'], ['hymnShard', 'Hymn Shard', 'Crystallized singing. Off-key.'], ['prophetHalo', "Prophet's Halo", 'A ring of light that tightens if you doubt.']],
    minions: ['Choir Wraith', 'Pew Golem', 'Censer Bearer'], elite: 'Cathedral Exarch', guardians: ['The Organist', 'Deacon of Lies', 'Bell Ringer', 'The Gilded Saint'],
    titles: ['The Nave of Praise', 'Choir Loft', 'The Bell Tower', 'Hall of Saints', 'The Reliquary', 'Confession Stair', 'The Rose Window', 'Hymn Gallery'],
    tests: [Q('Choir Riddle', 'I can be cracked, made, told and played. What am I?', ['A joke', 'A bell', 'A lie', 'A hymn'], 0), Q('Deacon\'s Question', 'If you have me, you want to share me. If you share me, you no longer have me.', ['A secret', 'Faith', 'A halo', 'Bread'], 0), Q('Bell Riddle', 'What gets louder the more you take away?', ['A bell', 'A hole', 'Silence', 'A choir'], 1), Q('Saint\'s Riddle', 'What is so fragile that saying its name breaks it?', ['Glass', 'Silence', 'Faith', 'A halo'], 1),
      D('A Doubting Priest', 'A young priest whispers: "The hymns are lies. I can prove it."', { t: 'Listen. (+EXP)', eff: { xp: 2 } }, { t: 'Report him. (+gold, +1 Greed)', eff: { gold: 1.8, greed: 1 } }),
      D('Collection Plate', 'The plate is full of offerings to the System.', { t: 'Add to it. (-gold, +heal)', eff: { gold: -0.5, heal: 0.4 } }, { t: 'Empty it. (+gold, +2 Greed)', eff: { gold: 2.5, greed: 2 } }),
      D('Candle Rows', 'Thousands of candles, one per dead climber.', { t: 'Light one for someone you lost. (+heal)', eff: { heal: 0.25 } }, { t: 'Gather the wax. (+wax)', eff: { mat: ['g', 4] } })] },
  { z: 9, name: 'The Builders\' Capital', from: 81, to: 90, stage: 'truth', mech: 'echo', mechName: 'Echoes', mechDesc: 'One fight per floor is an Echo of a past life: it copies 80% of your current stats. Beating Echoes leaves memories.',
    theme: 'The ruined capital of the civilization that built the tower.',
    arc: 'White towers, cracked. Statues of builders holding back a darkness, then statues of builders feeding people to it. Their last records explain everything.',
    mats: [['ancientMortar', 'Ancient Mortar', 'Holds stones together. Held a world together, once.'], ['echoDust', 'Echo Dust', 'What a past life leaves behind.'], ['builderSigil', "Builder's Sigil", 'The mark of the ones who built the cage.']],
    minions: ['Builder Automaton', 'Hollow Citizen', 'Statue Guard'], elite: 'Grand Architect\'s Golem', guardians: ['The Mason', 'Hollow Senator', 'Curator of Ruins', 'Statue of Hope'],
    titles: ['The White Avenue', 'Senate Ruins', 'Plaza of Statues', 'The Old Aqueduct', 'Archive of Plans', 'The Dry Fountain', 'Gate of Builders', 'The Empty Houses'],
    tests: [Q('Builder\'s Riddle', 'What can you build that can never be touched?', ['A tower', 'A reputation', 'A wall', 'A cage'], 1), Q('Senate Riddle', 'What breaks when you say it?', ['A promise', 'Silence', 'A law', 'Glass'], 1), Q('Statue Riddle', 'I was made to stop a thing that cannot be stopped. What am I?', ['A wall', 'A dam', 'The tower', 'A law'], 2), Q('Aqueduct Riddle', 'What has to be fed but is never full?', ['Fire', 'Hunger', 'A river', 'The tower'], 1),
      D('Family Portrait', 'A builder family\'s portrait. The child\'s face is scratched out.', { t: 'Restore it with mortar. (+EXP)', eff: { xp: 2 } }, { t: 'Take the gold frame. (+gold, +1 Greed)', eff: { gold: 2, greed: 1 } }),
      D('Last Citizen', 'A hollow citizen asks: "Did we win?"', { t: '"No. But it wasn\'t your fault." (+heal)', eff: { heal: 0.35 } }, { t: '"Yes." (+echo dust)', eff: { mat: ['f', 3] } }),
      D('Plans Archive', 'Blueprints for the tower. And for a second tower, never built.', { t: 'Study them. (+EXP)', eff: { xp: 2.5 } }, { t: 'Burn them for warmth. (+heal)', eff: { heal: 0.3 } })] },
  { z: 10, name: 'The Crown', from: 91, to: 100, stage: 'truth', mech: 'collapse', mechName: 'Collapse', mechDesc: 'The tower is falling. Some stops are rubble (blocked) and only show when you\'re next to them, unless remembered. Each stop drains 2% HP.',
    theme: 'The top of the tower, falling apart under the weight of everything it ever took.',
    arc: 'The throne waits. The System speaks without glitches now. "Whatever you choose up there, choose it with your eyes open."',
    mats: [['throneDust', 'Throne Dust', 'Powdered marble from the steps of the throne.'], ['hungerShard', 'Hunger Shard', 'A splinter of pure wanting. It wants you.'], ['crownFragment', 'Crown Fragment', 'A piece of the crown. It fits your head perfectly.']],
    minions: ['Crown Sentinel', 'Hunger Wisp', 'Fallen Ranker'], elite: 'Throne Guardian', guardians: ['The Steward', 'Herald of the Crown', 'Last Ranker', 'The Usher'],
    titles: ['The Last Stair', 'Hall of Crowns', 'The Falling Gallery', 'Throne Approach', 'The Broken Balcony', 'Court of Hunger', 'The Usher\'s Hall', 'Edge of the Sky'],
    tests: [Q('Crown Riddle', 'The more you feed it, the hungrier it gets. What is it?', ['Fire', 'Greed', 'The tower', 'A crown'], 1), Q('Steward\'s Question', 'What can you hold without touching?', ['A crown', 'A grudge', 'Breath', 'A promise'], 3), Q('Final Riddle', 'To close a door you opened, which way do you turn the key?', ['The same way', 'The other way', 'Upward', 'You break it'], 1), Q('Throne Riddle', 'What is heavy for the one who carries it, and light for everyone else?', ['A crown', 'Guilt', 'A sword', 'Gold'], 0),
      D('Fallen Ranker', 'A dying ranker begs you to take their power. "Don\'t let it go to waste."', { t: 'Take it. (+EXP, +2 Greed)', eff: { xp: 3, greed: 2 } }, { t: 'Let it go with them. (+heal)', eff: { heal: 0.3 } }),
      D('Crown Fragment', 'A shard of the crown lies in the rubble, whispering your name.', { t: 'Pick it up. (+fragment, +1 Greed)', eff: { mat: ['b', 1], greed: 1 } }, { t: 'Kick it off the edge. (+EXP)', eff: { xp: 1.5 } }),
      D('The Edge', 'You can see the whole world from here. It looks small.', { t: 'Look for a long time. (+heal)', eff: { heal: 0.4 } }, { t: 'Gather dust and keep moving. (+throne dust)', eff: { mat: ['g', 4] } })] },
];
export const zoneOf = (n) => Math.min(10, Math.max(1, Math.ceil(n / 10)));
export const zoneDef = (n) => ZONES[zoneOf(n) - 1];
export const mechOf = (n) => zoneDef(n).mech;

// ---------- clues (journal) ----------
export const SIGILS = { s1: { name: 'Dawn', ico: '☉' }, s2: { name: 'Tide', ico: '≈' }, s3: { name: 'Ember', ico: '✶' }, s4: { name: 'Root', ico: '⚘' }, s5: { name: 'Silence', ico: '○' } };
export const SEAL_ORDER = ['s5', 's4', 's3', 's2', 's1']; // reverse of the order they shatter
export const TRUE_NAME = 'Kang Do-hyun';
export const RUIN_FLOORS = { 5: 'r1', 15: 'r2', 25: 'r3', 35: 'r4', 45: 'r5', 55: 'r6', 65: 'r7', 75: 'r8', 85: 'r9', 95: 'r10' };
export const CLUES = {
  r1: { cat: 'ruin', name: 'Mural of White Towers', hint: 'A hidden path on Floor 5.', text: 'A city of white towers. Painted words: "We will end the Blight. No child of ours will ever hunger again." The builders were hopeful once.' },
  r2: { cat: 'ruin', name: 'Archive Record 1', hint: 'A hidden path in the Glass Archive.', text: '"The Blight is not a disease. It spreads through wanting. We will build a cure, a tower to draw it out of us."' },
  r3: { cat: 'ruin', name: 'Volunteers\' Plaque', hint: 'A hidden path in the Drowned Catacombs.', text: '"The first Volunteers gave their ambition to the Tower. The Blight receded. For a year, we were free." Underneath, scratched: "it came back."' },
  r4: { cat: 'ruin', name: 'Mining Ledger', hint: 'A hidden path in the Lightless Mines.', text: '"The seal needs more greed than we can give. Recruit climbers. Promise them power. Their hunger will feed the cure."' },
  r5: { cat: 'ruin', name: 'The Binding Inscription', hint: 'A hidden path in the Clockwork Bastion.', text: '"The Tower must never stop. Bind a guardian to the throne, one who has climbed. Give it a reason to keep going."' },
  r6: { cat: 'ruin', name: 'Market Contract', hint: 'A hidden path in the Gilded Market.', text: '"Power, sold by the pound. The hungrier the people, the brighter the seal." In the margin: "Is this right? Are we curing the Blight, or farming it?"' },
  r7: { cat: 'ruin', name: 'Crusade Order', hint: 'A hidden path in the Iron Crusade.', text: '"Anyone who questions the Tower is Blight-touched. Purge them." The builders had become what they feared: hungry for control.' },
  r8: { cat: 'ruin', name: 'Cathedral Hymn', hint: 'A hidden path in the Hollow Cathedral.', text: '"Worship the System. Do not ask what it was." The builders made their guardian a god so nobody would see it was a prisoner.' },
  r9: { cat: 'ruin', name: 'The Last Entry', hint: 'A hidden path in the Builders\' Capital.', text: '"The Blight was us. It was always us. You cannot end wanting, any more than you can end weather. We built a cage, and then we climbed inside it."' },
  r10: { cat: 'ruin', name: 'The Original Charter', hint: 'A hidden path near the top of the tower.', text: '"The Tower shall SERVE, not rule." The builders\' first charter, before the fall. A keystone slot is carved beside it, shaped to fit at the throne. (Unlocks the Charter Keystone recipe in the Forge.)' },
  g1: { cat: 'glitch', name: 'Glitch: "K—ang"', hint: 'The System slips when you return to the Glass Archive after a regression.', text: '[SYS—ERR] ...my name was K—ang... no. Disregard. The System has no name.' },
  g2: { cat: 'glitch', name: 'Glitch: "Do-"', hint: 'The System slips after the Mother of Rot falls.', text: '[ERR] Do-... I climbed for the crown. Like you. I won. Why did winning feel like drowning?' },
  g3: { cat: 'glitch', name: 'Glitch: "-hyun"', hint: 'The System slips after Chronarch Vex falls.', text: '[ERR] ...-hyun. Kang Do-hyun. That was me. Remember it for me. I keep forgetting.' },
  g4: { cat: 'glitch', name: 'Glitch: Ten Thousand Loops', hint: 'The System slips after the Grand Inquisitor falls.', text: '[ERR] When I sat on the throne, the tower showed me the Blight. Then it gave me regression, "to fix my mistake". Ten thousand loops. Have I fixed anything?' },
  g5: { cat: 'glitch', name: 'Glitch: The Moving Ending', hint: 'The System slips after the Last Builder falls.', text: '[ERR] Every rule I write, the tower rewrites. The seal resets. The ending moves. ...Was I ever meant to win? Was the gift ever a gift?' },
  s1: { cat: 'sigil', name: 'Sigil of Dawn ☉', hint: 'Dropped by the Archivist (Floor 20).', text: 'A seal fragment shaped like a rising sun. Warm.' },
  s2: { cat: 'sigil', name: 'Sigil of Tide ≈', hint: 'Dropped by the Lantern-Eater (Floor 40).', text: 'A seal fragment that sloshes like water.' },
  s3: { cat: 'sigil', name: 'Sigil of Ember ✶', hint: 'Dropped by the Tithe-Collector (Floor 60).', text: 'A seal fragment that burns without heat.' },
  s4: { cat: 'sigil', name: 'Sigil of Root ⚘', hint: 'Dropped by the High Prophet (Floor 80).', text: 'A seal fragment with roots that dig into your palm.' },
  s5: { cat: 'sigil', name: 'Sigil of Silence ○', hint: 'Dropped by the Last Builder (Floor 90).', text: 'A seal fragment that makes no sound when dropped.' },
  dm1: { cat: 'doom', name: 'Doomsday Memory: The Seals Breaking', hint: 'Only learned by watching the world end.', text: 'As the world ended you saw the five seals shatter in the order you earned them: Dawn, Tide, Ember, Root, Silence. The System whispered: "To close a door, you turn the key the other way."' },
  dm2: { cat: 'doom', name: 'Doomsday Memory: The System\'s Tears', hint: 'Watch the world end more than once.', text: 'The second time the world ended, the System didn\'t reset right away. It sat on the throne and cried. "Again. It always ends again. The tower promised me I could fix this." It was never a gift. It was a punishment.' },
  dm3: { cat: 'doom', name: 'Doomsday Memory: The Builders\' End', hint: 'Watch the world end with your hands full of power, or watch it end three times.', text: 'In the last light you saw another world end the same way: the builders\' world. The Blight wasn\'t a monster. It was their own hunger, and it can\'t be destroyed, only lived with. Destroying it was never the answer. Changing what the tower is for might be.' },
  c1: { cat: 'companion', name: 'Seo-rin\'s Confession', hint: 'A loyal friend from Floor 8 might tell you the truth in the Gilded Market.', text: 'Seo-rin: "The guild that hunts climbers? The tower pays them. It wants us scared and hungry. I took their money once. Never again."' },
  c2: { cat: 'companion', name: 'Iyeon\'s Lineage', hint: 'Someone in the Builders\' Capital is not what they seem.', text: 'Iyeon is the last descendant of the builders. "My ancestors built the cage. Let me help you rebuild it into something better."' },
};
export const CLUE_CATS = { ruin: 'Ruins of the Builders', glitch: 'System Glitches', sigil: 'Seal Sigils', doom: 'Doomsday Memories', companion: 'Companions\' Secrets' };

// ---------- endings ----------
export const ENDINGS = {
  doom_hunger: { path: 'doom', name: 'Doomsday: The Hunger Wakes', lines: ['You sit on the throne. Power floods you. Every stat window turns gold.', 'Then the sky cracks.', 'Something enormous turns its attention to your world. It smells the hunger you carried up a hundred floors.', 'Cities go quiet one by one. Not destroyed. Emptied. Everyone suddenly wants, and wants, and wants, until there is nothing left of them.', '[SYS—ERR] No. No, no, no. Not again.', '[Regression initiated by force.]'] },
  doom_again: { path: 'doom', name: 'Doomsday: Again', lines: ['The throne is warm. It always is.', 'The sky cracks in the same place. You knew it would.', 'This time the System doesn\'t reset right away. Its windows flicker over the burning world, and it says nothing for a long time.', '[...I\'m sorry. I\'m so tired.]', '[Regression initiated by force.]'] },
  doom_ripe: { path: 'doom', name: 'Doomsday: A Ripe World', lines: ['You claim the throne with your hands full of everything you took.', 'The Blight doesn\'t come from outside. It rises from inside every person at once, the way it did for the builders, long ago.', 'For a moment you see their white towers falling, and understand: it was never a monster. It was never something you could kill.', '[Regression initiated by force.]'] },
  doom_greed: { path: 'doom', name: 'Doomsday: Too Heavy', lines: ['You reach for another way. Your hands are too full.', 'The power you grabbed on the climb pulls the throne back to its old purpose. The seals crack.', '[Greed too high for this path. The System marks it in your memory.]', '[Regression initiated by force.]'] },
  doom_wrongseal: { path: 'doom', name: 'Doomsday: The Wrong Turn', lines: ['You turn the seals. They grind, then crack further.', 'Wrong order. The door you meant to close swings wide open.', '[Regression initiated by force.]'] },
  dawn: { path: 'shutdown', name: 'Shut Down — Dawn Without a Tower', lines: ['You speak his name: "Kang Do-hyun." The throne shudders.', 'You turn the seals the other way: Silence, Root, Ember, Tide, Dawn. The tower\'s hum stops for the first time in ten thousand years.', 'A tired man in a ranker\'s coat steps out of the windows. He looks at your friends standing behind you, alive.', '"You knew why I failed," he says, "and you forgave me anyway."', 'The tower crumbles into sunlight. The Blight is still out there, in everyone. But now people will have to face it themselves, together.', 'Kang Do-hyun walks down the stairs beside you. He doesn\'t know what to do with his hands. He\'ll learn.'] },
  quietfall: { path: 'shutdown', name: 'Shut Down — The Quiet Fall', lines: ['His name. The seals. The tower goes silent.', 'Kang Do-hyun is free, but he walks away without a word. Too few people climbed beside you for him to believe anyone could.', 'The world goes on without a tower. It\'s not saved, exactly. It\'s just its own again.'] },
  unforgiven: { path: 'shutdown', name: 'Shut Down — Unforgiven Sky', lines: ['You free him. He looks at you like you\'re a stranger.', '"You don\'t know what it did to me," he says. "You don\'t know why." You don\'t. You never watched the world end enough times to understand him.', 'He fades into the sky with the tower, still blaming himself. The world is free. He isn\'t.'] },
  lighthouse: { path: 'reform', name: 'Reform — The Lighthouse', lines: ['You set the Charter Keystone. "The Tower shall serve, not rule."', 'Iyeon places her hand beside yours. Builder blood answers builder stone.', 'The tower stops harvesting greed. It becomes a lighthouse: a place where people climb to learn about the hunger inside them, not to feed it.', 'Kang Do-hyun is released from the throne and becomes its first teacher. He\'s terrible at it. He\'s getting better.'] },
  garden: { path: 'reform', name: 'Reform — The Garden of Climbers', lines: ['The keystone clicks into place. The tower\'s purpose changes, slowly, like a ship turning.', 'Without a builder to guide it, the new tower is clumsy: half school, half garden, half something nobody planned.', 'People still climb. Some still grab for power. But now the tower asks them why.'] },
  kindercage: { path: 'reform', name: 'Reform — A Kinder Cage', lines: ['You set the keystone, but the greed you carried bends the charter.', 'The tower still harvests, just less. It\'s gentler. It\'s still a cage.', 'The System thanks you. He sounds like he means it. He also sounds like he\'s heard "it\'ll be better this time" before.'] },
  lastadmin: { path: 'replace', name: 'Take His Place — The Last Administrator', lines: ['You refuse the tower\'s gift of regression. No loops. No do-overs. One life.', 'You sit on the throne and the tower tries to whisper hunger into you. Your friends\' voices are louder.', 'You write one new rule, and the tower cannot rewrite it, because you asked for nothing: "No one else will be bound here after me."', 'Kang Do-hyun goes home. You stay, with friends who visit every day, as the last administrator the tower will ever have.'] },
  lonelywatch: { path: 'replace', name: 'Take His Place — The Lonely Watch', lines: ['You refuse regression and take the throne. The cycle breaks with you.', 'Kang Do-hyun is free. You are not, but you chose this, and the tower can\'t twist a choice made without hunger.', 'It\'s quiet up here. You watch the world below go on without loops. It\'s enough. Mostly.'] },
  hollowcrown: { path: 'replace', name: 'Take His Place — Hollow Crown', lines: ['You take the throne and refuse regression. But you climbed hungry, and the tower knows.', 'Within a year you\'re writing filters. Testing climbers. Telling yourself it\'s for their own good.', 'Somewhere, a new climber pokes a blue window ten times. You sigh, and give them a class.', '[The cycle continues. A new System has been installed.]'] },
};
export const TRUE_ENDINGS = Object.keys(ENDINGS).filter((k) => ENDINGS[k].path !== 'doom');

// ---------- classes & companions added in v3 ----------
export const NEW_SKILLS = {
  mirrorEdge: { name: 'Mirror Edge', type: 'dmg', stat: 'atk', mult: 2.0, cost: 4, cd: 2, lv: 1, desc: 'Cuts twice: once here, once in the reflection.' },
  silverGuard: { name: 'Silver Guard', type: 'shield', stat: 'atk', mult: 1.4, cost: 5, cd: 5, lv: 3, desc: 'A mirror shield absorbs damage.' },
  shatter: { name: 'Shatter', type: 'aoe', stat: 'atk', mult: 1.5, cost: 9, cd: 4, lv: 6, desc: 'Every mirror breaks. On them.' },
  miasma: { name: 'Miasma', type: 'aoe', stat: 'mag', mult: 1.1, cost: 5, cd: 2, lv: 1, desc: 'Poison cloud. Hits everyone (else).' },
  remedy: { name: 'Remedy', type: 'healAll', stat: 'mag', mult: 1.3, cost: 6, cd: 3, lv: 3, desc: 'Heals the whole party.' },
  pandemic: { name: 'Pandemic', type: 'drain', stat: 'mag', mult: 2.6, cost: 10, cd: 4, lv: 6, desc: 'Drains life from the sick.' },
  shadowCut: { name: 'Shadow Cut', type: 'execute', stat: 'atk', mult: 1.9, cost: 3, cd: 1, lv: 1, desc: 'From the dark. x2 below 40% HP.' },
  vanish: { name: 'Vanish', type: 'buff', buff: 'eva', amt: 0.55, turns: 3, cost: 4, cd: 5, lv: 3, desc: '+55% evasion.' },
  nightfall: { name: 'Nightfall', type: 'dmg', stat: 'atk', mult: 0.7, hits: 5, cost: 9, cd: 4, lv: 6, desc: 'Five cuts nobody saw.' },
  haste: { name: 'Haste', type: 'buffAll', buff: 'atk', amt: 0.3, turns: 3, cost: 5, cd: 5, lv: 1, desc: '+30% ATK to the party.' },
  timeLance: { name: 'Time Lance', type: 'dmg', stat: 'mag', mult: 2.4, pierce: true, cost: 5, cd: 2, lv: 3, desc: 'Ignores DEF. Arrives before it\'s cast.' },
  stopwatch: { name: 'Stopwatch', type: 'aoe', stat: 'mag', mult: 1.8, cost: 12, cd: 4, lv: 6, desc: 'Everything stops. Except the damage.' },
  palmStrike: { name: 'Empty Palm', type: 'dmg', stat: 'atk', mult: 2.2, cost: 0, cd: 2, lv: 1, desc: 'Costs nothing. Wants nothing.' },
  stillMind: { name: 'Still Mind', type: 'heal', stat: 'atk', mult: 2.5, cost: 0, cd: 4, lv: 3, desc: 'Breathe. Heal.' },
  nirvanaFist: { name: 'Nirvana Fist', type: 'dmg', stat: 'atk', mult: 1.0, hits: 4, cost: 0, cd: 4, lv: 6, desc: 'Four strikes. No desire behind any of them.' },
  pastSelf: { name: 'Past Self', type: 'dmg', stat: 'atk', mult: 1.7, regScale: 0.2, cost: 3, cd: 1, lv: 1, desc: 'A past life strikes with you. Scales with regressions.' },
  overlap: { name: 'Overlap', type: 'buff', buff: 'atk', amt: 0.6, turns: 3, cost: 5, cd: 5, lv: 3, desc: '+60% ATK as lives overlap.' },
  allLives: { name: 'All My Lives', type: 'aoe', stat: 'atk', mult: 1.2, hits: 2, regScale: 0.1, cost: 10, cd: 4, lv: 6, desc: 'Every version of you, at once.' },
  blueprint: { name: 'Blueprint', type: 'dmg', stat: 'mag', mult: 2.2, cost: 4, cd: 2, lv: 1, desc: 'Draws a weapon. It becomes real.' },
  bulwark: { name: 'Bulwark', type: 'shield', stat: 'mag', mult: 1.8, cost: 6, cd: 5, lv: 3, desc: 'Builds a wall. Stands behind it.' },
  firstStone: { name: 'The First Stone', type: 'aoe', stat: 'mag', mult: 2.0, cost: 12, cd: 4, lv: 6, desc: 'The stone the tower was built on.' },
  // companion skills
  reflectLight: { name: 'Reflect Light', type: 'aoe', stat: 'mag', mult: 1.0, cost: 4, cd: 2, lv: 1, desc: 'Bounces light into eyes.' },
  pickaxe: { name: 'Pickaxe Swing', type: 'dmg', stat: 'atk', mult: 1.6, cost: 2, cd: 2, lv: 1, desc: 'Mining, but violent.' },
  cheapShot: { name: 'Cheap Shot', type: 'execute', stat: 'atk', mult: 2.1, cost: 3, cd: 2, lv: 1, desc: 'Business is business.' },
  sanctuary: { name: 'Sanctuary', type: 'healAll', stat: 'mag', mult: 1.4, cost: 5, cd: 2, lv: 1, desc: 'A prayer that actually works.' },
  architect: { name: 'Architect\'s Wall', type: 'buffAll', buff: 'def', amt: 0.4, turns: 3, cost: 5, cd: 4, lv: 1, desc: '+40% DEF to the party.' },
  // enemy skills
  e_rot: { name: 'Rot Tide', type: 'aoe', stat: 'atk', mult: 1.1, cost: 0, cd: 3, lv: 1 },
  e_devour: { name: 'Devour Light', type: 'drain', stat: 'atk', mult: 1.8, cost: 0, cd: 3, lv: 1 },
  e_rewind: { name: 'Rewind', type: 'heal', stat: 'atk', mult: 3.0, cost: 0, cd: 5, lv: 1 },
  e_tithe: { name: 'Collect Tithe', type: 'drain', stat: 'atk', mult: 2.0, cost: 0, cd: 2, lv: 1 },
  e_sermon: { name: 'Sermon of Lies', type: 'buff', buff: 'atk', amt: 0.4, turns: 3, cost: 0, cd: 5, lv: 1 },
  e_purge: { name: 'Purge', type: 'aoe', stat: 'atk', mult: 1.4, cost: 0, cd: 3, lv: 1 },
  e_hunger: { name: 'Hunger', type: 'drain', stat: 'atk', mult: 2.2, cost: 0, cd: 2, lv: 1 },
};
export const NEW_CLASSES = {
  mirrorKnight: { name: 'Mirror Knight', desc: 'Fights two battles at once: one here, one in the glass.', base: { str: 9, agi: 6, int: 3, vit: 9 }, growth: { str: 2.3, agi: 1, int: 0.3, vit: 1.8 }, main: 'atk', skills: ['mirrorEdge', 'silverGuard', 'shatter'], unlock: 'milestone', hint: 'Milestone: clear Floor 20' },
  plagueDoctor: { name: 'Plague Doctor', desc: 'Heals the party. Poisons everyone else.', base: { str: 2, agi: 5, int: 11, vit: 7 }, growth: { str: 0.2, agi: 0.9, int: 2.4, vit: 1.5 }, main: 'mag', skills: ['miasma', 'remedy', 'pandemic'], unlock: 'milestone', hint: 'Milestone: clear Floor 30' },
  shadowblade: { name: 'Shadowblade', desc: 'Born in the mines where nobody can see. Likes it that way.', base: { str: 8, agi: 12, int: 2, vit: 5 }, growth: { str: 1.8, agi: 2.6, int: 0.2, vit: 1.1 }, main: 'atk', skills: ['shadowCut', 'vanish', 'nightfall'], unlock: 'hidden', hint: '??? (Hidden condition)' },
  chronomancer: { name: 'Chronomancer', desc: 'Hits you yesterday. You feel it tomorrow.', base: { str: 2, agi: 9, int: 12, vit: 5 }, growth: { str: 0.2, agi: 1.5, int: 2.6, vit: 1.2 }, main: 'mag', skills: ['haste', 'timeLance', 'stopwatch'], unlock: 'milestone', hint: 'Milestone: clear Floor 50' },
  ascetic: { name: 'Ascetic', desc: 'Wants nothing. The tower has no idea what to do with that.', base: { str: 11, agi: 9, int: 5, vit: 11 }, growth: { str: 2.4, agi: 1.6, int: 0.6, vit: 2.2 }, main: 'atk', skills: ['palmStrike', 'stillMind', 'nirvanaFist'], unlock: 'hidden', hint: '??? (Hidden condition)' },
  echoWalker: { name: 'Echo Walker', desc: 'Every past life fights beside them. Crowded.', base: { str: 10, agi: 9, int: 6, vit: 10 }, growth: { str: 2.3, agi: 1.7, int: 1, vit: 2 }, main: 'atk', skills: ['pastSelf', 'overlap', 'allLives'], unlock: 'hidden', hint: '??? (Hidden condition)' },
  heir: { name: 'Builder\'s Heir', desc: 'Inherits the blueprints of a dead civilization.', base: { str: 4, agi: 8, int: 14, vit: 10 }, growth: { str: 0.5, agi: 1.4, int: 2.9, vit: 2 }, main: 'mag', skills: ['blueprint', 'bulwark', 'firstStone'], unlock: 'hidden', hint: '??? (Hidden condition)' },
};
export const NEW_COMPANIONS = {
  mirae: { name: 'Mirae', role: 'Mirror Mage', personality: 'Talks to her reflection more than to people. Her reflection is ruder.', base: { hp: 62, mp: 32, atk: 6, mag: 16, def: 5, spd: 12 }, skills: ['reflectLight', 'bless'], joinFloor: 15,
    pastMove: { name: 'Thousand Reflections', type: 'aoe', mult: 2.4, stat: 'mag' },
    deja: ['Mirae\'s reflection waves at you before she does. "...It knows you?"', 'Mirae: "My reflection keeps crying when you\'re around. Did I lose you once?"', 'Mirae and her reflection say together: "Welcome back."'] },
  gunwoo: { name: 'Gunwoo', role: 'Miner / Tank', personality: 'Dae-ho\'s older brother. Quieter. Hits harder.', base: { hp: 130, mp: 18, atk: 13, mag: 0, def: 12, spd: 8 }, skills: ['provoke', 'pickaxe'], tank: true, joinFloor: 35,
    pastMove: { name: 'Cave-In', type: 'aoe', mult: 2.6, stat: 'atk' },
    deja: ['Gunwoo squints. "You smell like my brother\'s friends. Trouble."', 'Gunwoo: "I dreamt I carried you out of a collapse. Heavy dream."', 'Gunwoo hands you a lamp without a word. He remembers.'] },
  baek: { name: 'Baek', role: 'Merchant Rogue', personality: 'Sells anything. Including, possibly, you.', base: { hp: 66, mp: 24, atk: 20, mag: 0, def: 6, spd: 17 }, skills: ['cheapShot'], joinFloor: 55,
    pastMove: { name: 'Final Sale', type: 'dmg', mult: 3.4, stat: 'atk' },
    deja: ['Baek: "First time customer? ...Weird. Feels like a repeat."', 'Baek: "I have a bad feeling I sold you out once. I\'m giving you a discount. Don\'t ask."', 'Baek, quietly: "Not for sale. Not this time."'] },
  ahn: { name: 'Sister Ahn', role: 'Priestess', personality: 'Devout. Doubting. Doubting devoutly.', base: { hp: 80, mp: 40, atk: 6, mag: 19, def: 8, spd: 12 }, skills: ['sanctuary', 'bless'], joinFloor: 75,
    pastMove: { name: 'Hymn of the Truth', type: 'healAll', mult: 2.6, stat: 'mag' },
    deja: ['Sister Ahn: "I prayed for a stranger last night. It was you."', 'Sister Ahn: "The hymns say you died. The hymns lie, I think."', 'Sister Ahn: "I remember you. The System can\'t take that from me."'] },
  iyeon: { name: 'Iyeon', role: 'Builder\'s Descendant', personality: 'Carries her ancestors\' guilt like luggage. Sharp, careful, kind.', base: { hp: 105, mp: 40, atk: 8, mag: 24, def: 11, spd: 13 }, skills: ['architect', 'reflectLight'], joinFloor: 85,
    pastMove: { name: 'Blueprint of Hope', type: 'aoe', mult: 2.8, stat: 'mag' },
    deja: ['Iyeon studies you. "You know these ruins. How?"', 'Iyeon: "My ancestors left a note about a climber who kept coming back. Was that you?"', 'Iyeon: "Let\'s finish what they started. The right way, this time."'] },
};
export const NEW_GIFT_PREFS = {
  mirae: { kind: 'g', floors: [11, 20], line: 'Mirae shows the gift to her reflection. They both smile.' },
  gunwoo: { kind: 'f', floors: [4, 40], line: 'Gunwoo weighs it in his palm. "Good weight." High praise.' },
  baek: { kind: 'b', floors: [6, 60], line: 'Baek appraises it. "You overpaid. ...Thanks."' },
  ahn: { kind: 'g', floors: [3, 80], line: 'Sister Ahn blesses the gift, then you. "Thank you."' },
  iyeon: { kind: 'b', floors: [90, 100], line: 'Iyeon handles it like a relic. "My ancestors would have liked you."' },
};

// ---------- handmade floors ----------
// enemies: hpM/atkM/defM are multiples of refStats(n) (the curve), so bosses stay hard no matter how the curve is tuned.
const B = (name, hpM, atkM, defM, spd, skills) => ({ name, hpM, atkM, defM, spd, skills });
export const HANDMADE = {
  15: { type: 'choice', title: 'The Girl in the Mirror', guardian: 'Head Archivist Lumen', intro: 'A girl argues with her own reflection. The reflection is winning. The Archivist sighs: "Take her off my hands, or leave her to the glass."', choices: ['f15_take', 'f15_leave', 'f15_mem'] },
  20: { type: 'combat', title: 'The Archivist', guardian: 'The Archivist', boss: true, sigil: 's1', intro: '[Zone Boss] A figure made of stacked books. "I recorded every climber. I never recorded what happens at the top. I am afraid to."',
    enemies: [B('The Archivist', 2.6, 1.15, 1.2, 17, ['e_sweep', 'e_heavy']), B('Bound Reflection', 0.6, 0.8, 0.8, 19, [])], quip: '[Floor 20 cleared. The Archivist drops a seal fragment and one last page: "the System\'s name begins with K."]' },
  30: { type: 'combat', title: 'Mother of Rot', guardian: 'Mother of Rot', boss: true, intro: '[Zone Boss] Something vast rises from the black water, wearing the faces of the Volunteers. "We gave everything. It wasn\'t enough. It\'s never enough."',
    enemies: [B('Mother of Rot', 3.0, 1.1, 1.0, 14, ['e_rot', 'e_bite']), B('Drowned Saint', 0.5, 0.7, 0.8, 16, [])], quip: '[Floor 30 cleared. The water drains. The plaques go quiet.]' },
  35: { type: 'choice', title: 'The Collapsed Shaft', guardian: 'Pit Boss Gral', intro: 'A huge miner is pinned under fallen rock, still swinging a pickaxe at nothing. "Brother? Dae-ho? Is that you?"', choices: ['f35_dig', 'f35_leave', 'f35_mem'] },
  40: { type: 'combat', title: 'The Lantern-Eater', guardian: 'The Lantern-Eater', boss: true, sigil: 's2', intro: '[Zone Boss] Every light in the mine goes out at once. Something swallows the last lantern whole. "MORE."',
    enemies: [B('The Lantern-Eater', 3.2, 1.2, 1.1, 15, ['e_devour', 'e_howl'])], quip: '[Floor 40 cleared. It coughs up a seal fragment, glowing blue.]' },
  50: { type: 'combat', title: 'Chronarch Vex', guardian: 'Chronarch Vex', boss: true, intro: '[Zone Boss] A woman of brass and springs, chained to a clock. "I keep the tower running. I have kept it running for ten thousand years. I am so tired of the ticking."',
    enemies: [B('Chronarch Vex', 2.8, 1.15, 1.2, 20, ['e_rewind', 'e_judgement']), B('Second Hand', 0.5, 0.8, 0.8, 24, [])], quip: '[Floor 50 cleared. The ticking stops. For a second, so does the System.]' },
  55: { type: 'choice', title: 'The Auction Block', guardian: 'Auctioneer Gild', intro: 'A grinning rogue is being auctioned "as is, one careful owner". He winks at you. "Buy me. I\'m a bargain."', choices: ['f55_buy', 'f55_free', 'f55_leave', 'f55_mem'] },
  60: { type: 'combat', title: 'The Tithe-Collector', guardian: 'The Tithe-Collector', boss: true, sigil: 's3', intro: '[Zone Boss] A giant of stacked coins and contracts. "Everyone pays. You have been paying since Floor 1. Let me see your ledger."',
    enemies: [B('The Tithe-Collector', 3.0, 1.2, 1.2, 16, ['e_tithe', 'e_sweep']), B('Debt Golem', 0.6, 0.8, 1.0, 14, [])], quip: '[Floor 60 cleared. The coins scatter. A seal fragment burns in the pile.]' },
  70: { type: 'combat', title: 'Grand Inquisitor Seol', guardian: 'Grand Inquisitor Seol', boss: true, intro: '[Zone Boss] An old knight in iron, branded with the System\'s window. "Doubt is the Blight. I burned a thousand doubters. Why do I still doubt?"',
    enemies: [B('Grand Inquisitor Seol', 2.6, 1.25, 1.3, 18, ['e_purge', 'e_heavy']), B('Pyre Acolyte', 0.45, 0.8, 0.8, 18, []), B('Pyre Acolyte', 0.45, 0.8, 0.8, 18, [])], quip: '[Floor 70 cleared. Seol kneels. "Tell the System... no. Tell the man inside it. I\'m sorry."]' },
  75: { type: 'choice', title: 'The Confessional', guardian: 'Deacon of Lies', intro: 'A priestess is locked in a confessional for asking what the System used to be. The Deacon smiles: "Leave her. Heresy is contagious."', choices: ['f75_free', 'f75_leave', 'f75_mem'] },
  80: { type: 'combat', title: 'The High Prophet', guardian: 'The High Prophet', boss: true, sigil: 's4', intro: '[Zone Boss] The prophet floats above the altar, mouth sewn shut, voice everywhere. "The System is god. The System was never a man. THE SYSTEM WAS NEVER A MAN."',
    enemies: [B('The High Prophet', 3.0, 1.2, 1.2, 19, ['e_sermon', 'e_judgement']), B('Choir of Lies', 0.6, 0.8, 0.8, 17, ['e_sweep'])], quip: '[Floor 80 cleared. The prophet\'s stitches snap. It whispers: "...he was a man." A seal fragment falls.]' },
  85: { type: 'choice', title: 'The Last House', guardian: 'Curator of Ruins', intro: 'In the only house still standing, a woman guards a box of builder blueprints. "Nobody touches these. Not until someone proves they won\'t repeat our mistake."', choices: ['f85_help', 'f85_take', 'f85_mem'] },
  90: { type: 'combat', title: 'The Last Builder', guardian: 'The Last Builder', boss: true, sigil: 's5', intro: '[Zone Boss] An ancient builder, kept alive by the tower. "We built it to save us. It ate us instead. If you climb further, it will eat you too. I can\'t let that happen."',
    enemies: [B('The Last Builder', 3.0, 1.25, 1.3, 20, ['e_judgement', 'e_rewind']), B('Builder Automaton', 0.5, 0.8, 1.0, 18, [])], quip: '[Floor 90 cleared. "Then go," the Builder says. "Do better than we did." A silent seal fragment.]' },
  100: { type: 'combat', title: 'The Throne', guardian: 'The Crowned Hunger', boss: true, throne: true, intro: '[Final Floor] The throne room. Something wears the crown: every climber\'s greed, pressed into one shape. Behind it, a blue window trembles. "Please," the System says. "Whatever you do next, think first."',
    enemies: [B('The Crowned Hunger', 2.0, 1.0, 1.4, 22, ['e_hunger', 'e_judgement', 'e_erase'])], quip: '[The Crowned Hunger falls. The throne is empty. It is waiting for you.]' },
};
export const ZONE_BOSS_FLOORS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

export const NEW_CHOICES = {
  f15_take: { text: 'Take her with you.', join: ['mirae', 1] },
  f15_leave: { text: 'Leave her to the glass. (+gold, +1 Greed)', eff: { gold: 1.5, greed: 1 } },
  f15_mem: { text: '[Memory] "Mirae. Your reflection is right about you, and so am I."', memory: 15, join: ['mirae', 3] },
  f35_dig: { text: 'Dig him out. (-HP)', join: ['gunwoo', 1], eff: { hurt: 0.2 } },
  f35_leave: { text: 'Take his ore and go. (+ore, +1 Greed)', eff: { mat: ['f', 6], greed: 1 } },
  f35_mem: { text: '[Memory] "Gunwoo. Dae-ho sends his love. Hold still."', memory: 35, join: ['gunwoo', 3] },
  f55_buy: { text: 'Buy him. (-gold, he\'s yours now, +1 Greed)', join: ['baek', 0], eff: { gold: -2, greed: 1 } },
  f55_free: { text: 'Start a riot and free everyone. (-HP)', join: ['baek', 2], eff: { hurt: 0.25 } },
  f55_leave: { text: 'Walk on. People aren\'t merchandise.' },
  f55_mem: { text: '[Memory] "Baek. You owe me from last time." He laughs and walks off the block.', memory: 55, join: ['baek', 3] },
  f75_free: { text: 'Break the lock.', join: ['ahn', 1], needsNotLeftYuna: true },
  f75_leave: { text: 'Leave her. (+gold, +1 Greed)', eff: { gold: 1.5, greed: 1 } },
  f75_mem: { text: '[Memory] "Sister Ahn. The answer to your question is: he was a man."', memory: 75, join: ['ahn', 3] },
  f85_help: { text: '"I won\'t repeat it. Let me show you." (Spend a long time listening.)', join: ['iyeon', 1] },
  f85_take: { text: 'Take the blueprints by force. (+lots of materials, +2 Greed)', eff: { mat: ['b', 2], greed: 2 } },
  f85_mem: { text: '[Memory] "Iyeon. Your ancestors left a note about me."', memory: 85, join: ['iyeon', 3] },
};

// ---------- generated floors ----------
export function genFloor(n) {
  const z = zoneDef(n); const rnd = mulberry32(Math.imul(n, 2654435761) ^ 0x5bd1e995); rnd(); rnd();
  const ref = refStats(n); const rw = floorReward(n);
  const roll = rnd();
  const type = roll < 0.6 ? 'combat' : roll < 0.8 ? 'puzzle' : 'choice';
  const title = z.titles[(n - z.from) % z.titles.length];
  const guardian = z.guardians[Math.floor(rnd() * z.guardians.length)];
  const base = { n, zone: z.z, gen: true, title, guardian, reward: { xp: rw.xp, gold: rw.gold, drop: type === 'combat' ? 0.8 : 0 } };
  if (type === 'combat') {
    const minion = z.minions[Math.floor(rnd() * z.minions.length)];
    return { ...base, type, scale: 1, intro: `[Test: Defeat the guardian.] ${guardian} blocks the stairs.`,
      enemies: [{ name: guardian, hp: Math.round(ref.hp * 0.8), atk: ref.atk, def: ref.def, spd: ref.spd, skills: ['e_heavy'] }, { name: minion, hp: Math.round(ref.hp * 0.2), atk: ref.atk * 0.6, def: ref.def * 0.6, spd: ref.spd + 2 }] };
  }
  const riddles = z.tests.filter((t) => t.kind === 'riddle'); const dils = z.tests.filter((t) => t.kind === 'dilemma');
  if (type === 'puzzle') {
    const t = riddles[n % riddles.length];
    return { ...base, type, intro: `${guardian} bars the way. "Answer, climber."`, q: t.q, options: t.options, answer: t.answer, quip: `[Correct. ${guardian} steps aside.]` };
  }
  const d = dils[n % dils.length];
  return { ...base, type, intro: `${guardian}: "${d.q}"`, choices: [`g${n}_0`, `g${n}_1`], gchoice: d };
}

// Zone test ids (map "test" nodes on floors 13+): z<zone>_<i>
export const ZONE_TESTS = {};
for (const z of ZONES) (z.tests || []).forEach((t, i) => { ZONE_TESTS[`z${z.z}_${i}`] = t; });
export function zoneFloorTests(n) { const z = zoneOf(n); const k = ZONES[z - 1].tests.length; return [`z${z}_${n % k}`, `z${z}_${(n + 3) % k}`]; }

// Forge recipes for zones 2-10, at floors 10z-6, 10z-3 and 10z
export const ZONE_GEAR = {
  2: ['Inkblade', 'Silvered Mail', 'Archive Monocle'], 3: ['Bog-Iron Cleaver', 'Drowned Plate', 'Pearl of the Volunteer'],
  4: ['Glowcap Pick-Sword', 'Ore-Hide Coat', 'Lantern Heart Locket'], 5: ['Mainspring Saber', 'Gearwork Cuirass', 'Pocket Chronometer'],
  6: ['Gilded Edge', 'Debtor\'s Chainmail', 'Tithe Signet'], 7: ['Relic Greatsword', 'Crusader\'s Hauberk', 'Zealot\'s Brand-Ring'],
  8: ['Hymnsteel Blade', 'Candlewax Vestments', 'Halo Fragment'], 9: ['Builder\'s Rule', 'Mortar Plate', 'Sigil of the Founders'],
  10: ['Crownbreaker', 'Throne-Dust Mantle', 'Hunger Shard Pendant'],
};

// Lore by stage (Journal). The System is seen as a god, then cracks show, then the truth.
export const LORE = {
  worship: { title: 'The Benevolent System', text: [
    'The System chose you. It chooses only the worthy, the windows say, and rewards those who climb with power beyond imagining.',
    'Every floor is a gift. Every level, every stat, every shining item: proof of its generosity. Climbers who reach the top become legends. Some say they become gods.',
    'Hunger for power is natural, the System says. Climb. Take. Become more.'] },
  cracks: { title: 'Something Is Wrong', text: [
    'The System\'s windows glitch. Sometimes they show a name, then delete it. Sometimes they apologise.',
    'The ruins tell a different story from the hymns: an ancient people built this tower to stop a "Blight". The Volunteers gave their ambition to feed a seal. Then they recruited climbers to give more.',
    'The tower rewards greed. Every blessing makes you stronger. Every blessing makes the seal glow. Who is it really feeding?'] },
  truth: { title: 'The Truth of the Tower', text: [
    'The builders\' world was destroyed by the Blight, and the Blight was never a monster. It was wanting itself, a natural thing like weather, and it cannot be killed. Trying to cage it turned the builders into what they feared: hungry for control.',
    'The tower is their corrupted ideology made of stone. It harvests greed, and it controls.',
    'The System was a climber like you: Kang Do-hyun. He was greedy. He won. He fused with the throne, and only then the tower showed him the Blight. Then it gave him regression "to fix his mistake". It was never a gift. The rules move every time he gets close. He is bound, and he cannot win.',
    'So he climbs through you. Greed is his bait and his filter: the greedy reach the top and end the world. He is looking for someone who reaches the top without being owned by it, someone who can finish what he can\'t.'] },
};
