// Turn-based auto-battle simulator. Pure: builds a full log up front, UI plays it back.
import { SKILLS } from './data.js';

const vb = (u, verb) => (u.id === 'player' ? verb : verb + 's');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function statOf(u, key) {
  let v = u[key];
  for (const b of u.buffs) if (b.stat === key) v *= 1 + b.amt;
  return v;
}

function dmgCalc(att, def, base, rng, pierce, K = 60) {
  const d = pierce ? 0 : statOf(def, 'def');
  // Armour softens hits. K grows with the floor past 12 (opts.armorK), so DEF has to keep pace with the tower.
  let dmg = base * (0.9 + rng() * 0.2) * (K / (K + d * 2.2));
  let crit = false;
  if (rng() < att.crit) { dmg *= 1.6; crit = true; }
  return { dmg: Math.max(1, Math.round(dmg)), crit };
}

export function simulate(party, enemies, opts = {}) {
  const rng = opts.rng || Math.random;
  const armorK = opts.armorK || 60;
  const units = [...party, ...enemies].map((u) => ({
    ...u, buffs: [], shield: 0, taunt: 0, gauge: rng() * 40,
    skills: (u.skills || []).map((s) => ({ ...s, cdLeft: 0 })),
  }));
  const log = [];
  const snap = () => Object.fromEntries(units.map((u) => [u.id, [Math.max(0, Math.round(u.hp)), u.maxHp, Math.round(u.mp), u.maxMp, u.side]]));
  const push = (text, kind = '') => log.push({ text, kind, snap: snap() });
  const alive = (side) => units.filter((u) => u.side === side && u.hp > 0);
  const foes = (u) => alive(u.side === 'party' ? 'enemy' : 'party');
  const allies = (u) => alive(u.side);

  const pickTarget = (u) => {
    const list = foes(u);
    if (!list.length) return null;
    if (u.side === 'enemy') {
      const w = list.map((t) => (t.taunt > 0 ? 5 : t.tank ? 2 : 1));
      let r = rng() * w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
      return list[0];
    }
    // party focuses lowest HP enemy
    return list.reduce((a, b) => (a.hp < b.hp ? a : b));
  };

  const hit = (att, t, base, label, pierce) => {
    if (t.eva && rng() < statOf(t, 'eva')) { push(`${t.name} ${vb(t, 'dodge')} ${att.id === 'player' ? 'your' : att.name + '\'s'} ${/^uses? /.test(label) ? label.replace(/^uses? /, '') : 'attack'}.`, 'miss'); return 0; }
    const { dmg, crit } = dmgCalc(att, t, base, rng, pierce, armorK);
    let d = dmg;
    if (t.shield > 0) { const ab = Math.min(t.shield, d); t.shield -= ab; d -= ab; }
    t.hp -= d;
    push(`${att.name} ${label} → ${t.name} -${dmg}${crit ? ' CRIT!' : ''}${dmg !== d ? ' (shielded)' : ''}`, crit ? 'crit' : att.side === 'party' ? 'hit' : 'hurt');
    if (t.hp <= 0 && t.revive) { t.revive = false; t.revived = true; t.hp = Math.round(t.maxHp * (t.reviveAt || 0.3)); push(`[${t.reviveAt > 0.3 ? 'Phoenix' : 'Mirror'} Draught] ${t.name} ${vb(t, 'refuse')} to fall. +${t.hp} HP`, 'memory'); return dmg; }
    if (t.hp <= 0) push(`${t.name} ${vb(t, 'fall')}.`, t.side === 'party' ? 'down' : 'kill');
    return dmg;
  };

  const useSkill = (u, sk, def, lvl) => {
    const lm = 1 + 0.15 * (lvl - 1) + (def.regScale ? def.regScale * (u.regs || 0) : 0);
    const power = def.stat ? statOf(u, def.stat) * def.mult * lm : 0;
    const label = `${vb(u, 'use')} ${def.name}`;
    if (def.hpCost) u.hp = Math.max(1, u.hp - u.maxHp * def.hpCost);
    switch (def.type) {
      case 'dmg': case 'execute': case 'drain': {
        const hits = def.hits || 1;
        let total = 0;
        for (let i = 0; i < hits; i++) {
          const t = pickTarget(u); if (!t) break;
          let p = power;
          if (def.type === 'execute' && t.hp < t.maxHp * 0.4) p *= 2;
          total += hit(u, t, p, label, def.pierce);
        }
        if (def.type === 'drain' && total > 0) { const h = Math.round(total * 0.4); u.hp = Math.min(u.maxHp, u.hp + h); push(`${u.name} drinks ${h} HP.`, 'heal'); }
        break;
      }
      case 'aoe': {
        const hits = def.hits || 1;
        for (let i = 0; i < hits; i++) for (const t of foes(u)) hit(u, t, power, label, def.pierce);
        break;
      }
      case 'heal': {
        const h = Math.round(power); u.hp = Math.min(u.maxHp, u.hp + h); push(`${u.name} ${label}. +${h} HP`, 'heal'); break;
      }
      case 'healAll': {
        const h = Math.round(power);
        for (const a of allies(u)) a.hp = Math.min(a.maxHp, a.hp + h);
        push(`${u.name} ${label}. Party +${h} HP`, 'heal'); break;
      }
      case 'shield': { u.shield = Math.max(u.shield, Math.round(power)); push(`${u.name} ${label}. Shield ${Math.round(power)}`, 'buff'); break; }
      case 'buff': { u.buffs.push({ stat: def.buff, amt: def.amt * lm, turns: def.turns }); if (def.buff === 'eva') u.eva = u.eva || 0.0001; push(`${u.name} ${label}.`, 'buff'); break; }
      case 'buffAll': { for (const a of allies(u)) a.buffs.push({ stat: def.buff, amt: def.amt * lm, turns: def.turns }); push(`${u.name} ${label}. Party empowered.`, 'buff'); break; }
      case 'taunt': { u.taunt = def.turns; push(`${u.name} ${label}! "${u.tauntLine || 'Over here!'}"`, 'buff'); break; }
    }
  };

  const act = (u) => {
    // tick buffs
    u.buffs = u.buffs.filter((b) => --b.turns >= 0);
    if (u.taunt > 0) u.taunt--;
    for (const s of u.skills) if (s.cdLeft > 0) s.cdLeft--;
    // remnant memory: past-life move
    if (u.pastMove && rng() < u.pastChance) {
      const pm = u.pastMove;
      push(`[Remnant Memory] ${u.name} uses a move she shouldn't know...`.replace('she', u.he || 'she'), 'memory');
      useSkill(u, { ...pm, name: pm.name }, { ...pm }, 1);
      return;
    }
    // AI: heal if needed, else best ready skill, else attack
    const ready = u.skills.map((s) => ({ s, d: SKILLS[s.key] })).filter(({ s, d }) => s.cdLeft === 0 && u.mp >= d.cost && (!d.hpCost || u.hp > u.maxHp * (d.hpCost + 0.15)));
    const lowAlly = allies(u).some((a) => a.hp < a.maxHp * 0.55);
    let choice = null;
    const heals = ready.filter(({ d }) => d.type === 'heal' || d.type === 'healAll');
    if (heals.length && (u.hp < u.maxHp * 0.5 || (lowAlly && heals.some(({ d }) => d.type === 'healAll')))) choice = heals.find(({ d }) => d.type === 'healAll') || heals[0];
    if (!choice) {
      const others = ready.filter(({ d }) => d.type !== 'heal' && d.type !== 'healAll');
      const aoe = others.find(({ d }) => d.type === 'aoe');
      if (aoe && foes(u).length > 1) choice = aoe;
      else choice = others.sort((a, b) => b.d.cd - a.d.cd)[0];
    }
    if (choice) {
      u.mp -= choice.d.cost; choice.s.cdLeft = choice.d.cd;
      useSkill(u, choice.s, choice.d, choice.s.lvl || 1);
    } else {
      const t = pickTarget(u);
      if (t) hit(u, t, Math.max(statOf(u, 'atk'), statOf(u, 'mag') * 0.8), vb(u, 'attack'), false);
      u.mp = Math.min(u.maxMp, u.mp + Math.ceil(u.maxMp * 0.08));
    }
  };

  // Speed has a ceiling: nobody acts more than 3 times per average opponent turn.
  const avgSpd = (side) => { const l = units.filter((u) => u.side === side); return l.reduce((a, u) => a + u.spd, 0) / Math.max(1, l.length); };
  for (const u of units) u.spdCap = 3 * avgSpd(u.side === 'party' ? 'enemy' : 'party');
  push(`[Battle start] ${party.map((p) => p.name).join(', ')} vs ${enemies.map((e) => e.name).join(', ')}`, 'sys');
  let actions = 0;
  const max = opts.maxActions || 400;
  const P = units.find((u) => u.id === 'player');
  while (P.hp > 0 && alive('party').length && alive('enemy').length && actions < max) {
    // advance gauges to next actor
    const living = units.filter((u) => u.hp > 0);
    let next = living.filter((u) => u.gauge >= 100).sort((a, b) => b.gauge - a.gauge)[0] || null;
    while (!next) {
      for (const u of living) u.gauge += Math.min(statOf(u, 'spd'), u.spdCap || 1e9);
      next = living.filter((u) => u.gauge >= 100).sort((a, b) => b.gauge - a.gauge)[0];
    }
    next.gauge -= 100;
    actions++;
    if (opts.betray && actions === opts.betray.at) {
      const b = units.find((x) => x.id === opts.betray.id && x.hp > 0);
      const p = units.find((x) => x.id === 'player');
      if (b && p && p.hp > 0) {
        push(`[Warning] ${b.name} steps behind you.`, 'danger');
        const dmg = Math.round(p.maxHp * 0.35);
        p.hp -= dmg;
        push(`${b.name} stabs you in the back. -${dmg}. "Nothing personal. The guild pays better."`, 'danger');
        b.hp = 0; b.left = true;
        push(`${b.name} vanishes into the shadows.`, 'danger');
        if (p.hp <= 0) push('You fall.', 'down');
        continue;
      }
    }
    if (opts.enrage && actions % opts.enrage.every === 0) {
      for (const e of alive('enemy')) e.buffs.push({ stat: 'atk', amt: opts.enrage.amt, turns: 9999 });
      if (actions <= opts.enrage.every * 6) push(`[Time Pressure] The enemies speed up. +${Math.round(opts.enrage.amt * 100)}% ATK`, 'danger');
    }
    act(next);
  }
  const p = units.find((u) => u.id === 'player');
  const win = alive('enemy').length === 0 && p.hp > 0;
  if (!win && actions >= max) push('[The Administrator got bored. Test failed.]', 'danger');
  push(win ? '[Victory]' : '[Defeat]', win ? 'win' : 'danger');
  return { log, win, units };
}

// Monte-Carlo survival estimate for the System's "odds" readout.
export function estimate(party, enemies, opts = {}, n = 40) {
  let w = 0;
  for (let i = 0; i < n; i++) if (simulate(party, enemies, opts).win) w++;
  return w / n;
}

export { clamp };
