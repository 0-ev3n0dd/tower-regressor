import * as G from './game.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (a, b) => `${Math.max(0, Math.min(100, (a / Math.max(1, b)) * 100)).toFixed(1)}%`;
const ui = { tab: 'status', modal: null, feedAll: false, play: null, oddsCache: {} };
const PLAY_MS = G.DEBUG ? 25 : 420;

const TABS = [
  { id: 'status', ico: '◈', label: 'Status', key: 'status' },
  { id: 'train', ico: '⚔', label: 'Train', key: 'training' },
  { id: 'tower', ico: '▲', label: 'Tower', key: 'tower' },
  { id: 'party', ico: '☍', label: 'Party', key: 'party' },
  { id: 'bag', ico: '▣', label: 'Bag', key: 'bag' },
  { id: 'craft', ico: '⚒', label: 'Craft', key: 'craft' },
  { id: 'journal', ico: '◎', label: 'Journal', key: 'journal' },
  { id: 'regress', ico: '↺', label: 'Regress', key: 'regress' },
];

const S = () => G.state();
const R = () => G.state().run;
const M = () => G.state().meta;

// ---------------- top-level render ----------------
function render() {
  renderTop(); renderFeed(); renderPanel(); renderTabs(); renderModal();
}

function renderTop() {
  const el = $('#topbar'); const r = R();
  if (r.phase !== 'play') { el.innerHTML = `<span>[SYSTEM]</span><span class="muted">${M().regressions ? `Regression #${M().regressions}` : ''}</span>`; return; }
  el.innerHTML = `<span>[SYSTEM] <b>Lv.<span data-bind="level"></span></b></span>
    <span class="res">${G.isUnlocked('tower') ? `<span>Floor <b data-bind="floor"></b></span>` : ''}${(r.greed || 0) > 0 ? `<span class="greed-c">✦<b data-bind="greed"></b></span>` : ''}
    <span class="gold">◆ <b class="gold" data-bind="gold"></b></span>
    ${M().regressions || M().rp ? `<span class="violet">RP <b class="violet" data-bind="rp"></b></span>` : ''}</span>`;
  bind();
}

function renderFeed() {
  const el = $('#feed'); const log = S().log;
  if (R().phase === 'intro') { el.innerHTML = ''; return; }
  const n = ui.feedAll ? 40 : 4;
  const items = log.slice(-n);
  el.innerHTML = items.map((m) => `<div class="note ${esc(m.kind)}">${esc(m.text)}</div>`).join('') +
    (log.length > 4 ? `<button class="more" data-act="feed">${ui.feedAll ? '▲ less' : '▼ system log'}</button>` : '');
}

function renderTabs() {
  const el = $('#tabs');
  if (R().phase !== 'play') { el.innerHTML = ''; return; }
  const vis = M().visited || (M().visited = {});
  const tabs = TABS.filter((t) => G.isUnlocked(t.key));
  if (!tabs.find((t) => t.id === ui.tab)) ui.tab = tabs[0]?.id || 'status';
  el.innerHTML = tabs.map((t) => `<button class="tab ${t.id === ui.tab ? 'on' : ''} ${!vis[t.id] && t.id !== ui.tab ? 'new' : ''} fade-in" data-act="tab" data-arg="${t.id}"><span class="ico">${t.ico}</span>${t.label}</button>`).join('');
  vis[ui.tab] = true;
  if (ui.quiet) el.querySelectorAll('.fade-in').forEach((e) => e.classList.remove('fade-in'));
}

function renderPanel() {
  const el = $('#panel'); const r = R();
  if (r.phase === 'intro') el.innerHTML = introView();
  else if (r.phase === 'class') el.innerHTML = classView();
  else el.innerHTML = ({ status: statusView, train: trainView, tower: towerView, party: partyView, bag: bagView, craft: craftView, journal: journalView, regress: regressView }[ui.tab] || statusView)();
  if (ui.quiet) el.querySelectorAll('.fade-in').forEach((e) => e.classList.remove('fade-in'));
  bind();
}

// ---------------- views ----------------
function v3StatusLines() {
  const r = R(); const out = [];
  if (r.greed || M().clues && Object.keys(M().clues).length) out.push(`<div class="muted">Greed: <b class="greed-c">${r.greed || 0}</b> <span class="small">${G.loreStage() === 'worship' ? '(the System likes this number)' : G.loreStage() === 'cracks' ? '(the System watches this number very closely)' : '(this is the number that ends the world)'}</span></div>`);
  if (r.corruption) out.push(`<div class="muted red">Corruption ×${r.corruption}: -${r.corruption * 5}% HP, +${r.corruption * 5}% damage. Rest stops can cleanse it.</div>`);
  if (r.blessings) out.push(`<div class="muted gold">System Blessings ×${r.blessings}: x${Math.pow(1.12, r.blessings).toFixed(2)} HP and ATK/MAG this life</div>`);
  if (G.attunement() > 1.001) out.push(`<div class="muted">Tower attunement (highest floor this life): x${G.attunement().toFixed(2)}</div>`);
  if (G.ironWill() > 1) out.push(`<div class="muted violet">Iron Will (Blessings refused): x${G.ironWill().toFixed(2)} permanent</div>`);
  if ((M().dooms || 0) && (M().talents.tempered || 0)) out.push(`<div class="muted red">Tempered by ${M().dooms} doomsday${M().dooms > 1 ? 's' : ''}</div>`);
  return out.join('');
}

function introView() {
  const p = M().pokes;
  return `<div class="intro"><div class="win fade-in" data-act="poke" id="first-window">
    <h2>[System]</h2><div class="big typing">[You have been selected.]</div>
    ${p >= 1 && p < 10 ? `<div class="muted" style="margin-top:10px">${['', 'The window flickers.', 'The window flickers. Annoyed.'][Math.min(p, 2)] || '...'}</div>` : ''}
  </div>
  <button class="btn primary fade-in" style="margin-top:14px;min-width:180px" data-act="accept">[Accept]</button>
  <div class="muted" style="margin-top:12px">(Declining is not an option. It never was.)</div></div>`;
}

function classView() {
  const C = G.CLASSES; const m = M();
  return `<div class="win fade-in"><h2>[Class Selection]</h2><div class="muted">${m.regressions ? 'A new life. Same tower. Pick your weapon.' : 'Choose carefully. Or don\'t. The System has seen worse.'}</div></div>` +
    Object.entries(C).map(([id, c]) => {
      const ok = !!m.classes[id];
      if (!ok && c.unlock === 'hidden') return `<div class="win cls locked"><h2>[??? — Hidden Class]</h2><div class="muted">${esc(c.hint)}</div></div>`;
      if (!ok) return `<div class="win cls locked"><h2>[${esc(c.name)}] <span class="tag">LOCKED</span></h2><div class="muted">${esc(c.hint)}</div></div>`;
      const b = c.base;
      return `<div class="win cls fade-in" data-act="pick" data-arg="${id}" id="cls-${id}"><h2>[${esc(c.name)}]${c.unlock !== 'start' ? ' <span class="tag">UNLOCKED</span>' : ''}</h2>
        <div>${esc(c.desc)}</div><div class="muted mono">STR ${b.str} · AGI ${b.agi} · INT ${b.int} · VIT ${b.vit}</div>
        <div class="muted">Skills: ${c.skills.map((k) => G.SKILLS[k].name).join(', ')}</div></div>`;
    }).join('');
}

function statusView() {
  const r = R(); const p = G.playerStats(); const c = G.CLASSES[r.cls];
  const title = M().regressions ? (M().regressions >= 3 ? 'The One Who Keeps Returning' : 'Regressor') : 'Newbie';
  let h = `<div class="win fade-in"><h2>[Status Window]</h2>
    <div class="stats"><div class="stat"><span>NAME</span><span>[Unregistered]</span></div><div class="stat"><span>CLASS</span><span>${esc(c.name)}</span></div>
    <div class="stat"><span>LEVEL</span><span class="num" data-bind="level"></span></div><div class="stat"><span>TITLE</span><span>${esc(title)}</span></div></div>
    <div class="spread muted" style="margin-top:8px"><span>EXP</span><span class="num" data-bind="xptext"></span></div><div class="bar xp"><i data-w="xp"></i></div>
    <h3>Stats</h3><div class="stats">${G.STATS.map((k) => `<div class="stat"><span>${G.STAT_NAMES[k]}</span><span class="num" data-bind="stat:${k}"></span></div>`).join('')}</div>
    <h3>Combat</h3><div class="stats">
      ${['hp', 'mp', 'atk', 'mag', 'def', 'spd'].map((k) => `<div class="stat"><span>${k.toUpperCase()}</span><span class="num" data-bind="d:${k}"></span></div>`).join('')}
      <div class="stat"><span>CRIT</span><span class="num" data-bind="d:crit"></span></div><div class="stat"><span>POWER</span><span class="num blue" data-bind="power"></span></div>
    </div>
    ${M().regressions ? `<div class="muted" style="margin-top:8px">Regression bonus: <span class="violet">x${G.metaMult().toFixed(2)} all stats</span></div>` : ''}
    ${v3StatusLines()}
    ${r.flags.blood ? '<div class="muted red">Blood Offering: -25% HP, +30% damage</div>' : ''}${r.flags.altarComp ? '<div class="muted red">Altar Offering: +40% damage</div>' : ''}
  </div>`;
  if (G.isUnlocked('skills')) {
    h += `<div class="win fade-in"><h2>[Skills]</h2><div class="muted">Skill points: <b class="gold" data-bind="sp"></b> · Earn 1 per level.</div>
      <div class="muted small">Lv.1-5 cost skill points. Lv.6-15 (Awakening) also cost floor materials (zone materials past Lv.10). Locked skills can be unlocked early with materials.</div>
      ${G.skillList().map((s) => { const c = G.skillUpCost(s.key); const early = !s.unlocked ? G.earlyUnlockCost(s.def.lv) : null; return `<div class="item"><div><div>${esc(s.def.name)} <span class="muted">Lv.${s.lvl}/${G.SKILL_MAX}</span>${s.lvl > 5 ? ' <span class="tag">AWAKENED</span>' : ''}${s.early ? ' <span class="tag">EARLY</span>' : ''}</div>
        <div class="muted">${s.unlocked ? `${esc(s.def.desc)} · ${s.def.cost ? `${s.def.cost} MP` : s.def.hpCost ? `${s.def.hpCost * 100}% HP` : 'free'} · CD ${s.def.cd}` : `[Locked until Lv.${s.def.lv}]`}</div>
        ${s.unlocked && c && c.mats ? `<div class="muted small">Awaken: 1 SP · ${costHtml(c.mats)}</div>` : ''}${early && G.isUnlocked('craft') ? `<div class="muted small">Unlock early: ${costHtml(early)}</div>` : ''}</div>
        ${s.unlocked ? `<button class="btn small" data-act="skill" data-arg="${s.key}" id="skill-${s.key}" ${r.sp < 1 || !c || (c.mats && !G.hasMats(c.mats)) ? 'disabled' : ''}>+</button>` : early && G.isUnlocked('craft') ? `<button class="btn small" data-act="skillEarly" data-arg="${s.key}" id="early-${s.key}" ${G.hasMats(early) ? '' : 'disabled'}>Unlock</button>` : '<button class="btn small" disabled>+</button>'}</div>`; }).join('')}</div>`;
  }
  return h;
}

function trainView() {
  const r = R();
  return `<div class="win fade-in"><h2>[Training Ground]</h2>
    <div class="muted">Tap a stat to train it. Training continues while you're away (up to 8h).</div>
    ${G.STATS.map((k) => `<div class="train-row ${r.train.stat === k ? 'on' : ''}"><div class="spread"><div class="lbl"><b>${G.STAT_NAMES[k]}</b> <span class="num" data-bind="stat:${k}"></span> <span class="muted">${{ str: 'ATK', agi: 'SPD/CRIT', int: 'MAG/MP', vit: 'HP/DEF' }[k]}</span></div>
      <button class="btn small ${r.train.stat === k ? 'primary' : ''}" data-act="train" data-arg="${k}" id="train-${k}">${r.train.stat === k ? 'Training…' : 'Train'}</button></div>
      ${r.train.stat === k ? `<div class="bar"><i data-w="train"></i></div><div class="muted num" data-bind="traineta"></div>` : ''}</div>`).join('')}
    <div class="muted" style="margin-top:8px">Training speed: <span class="num" data-bind="tspeed"></span></div></div>`;
}

const TYPE_LABEL = { combat: 'COMBAT', puzzle: 'PUZZLE', choice: 'CHOICE' };
const bossTag = (f) => (f.n % 10 === 0) ? ' <span class="tag zb">ZONE BOSS</span>' : '';
const NT = () => G.NODE_TYPES;
const matName = (id) => G.MATERIALS[id].name;
// cost list with have/need colouring
const costHtml = (c, gold) => Object.entries(c || {}).map(([k, v]) => `<span class="${G.matCount(k) >= v ? 'have' : 'need'}">${esc(matName(k))} ${G.matCount(k)}/${v}</span>`).join(' · ') + (gold ? ` · <span class="${R().gold >= gold ? 'have' : 'need'}">◆ ${G.fmt(gold)}</span>` : '');
const matsLine = (mats) => Object.entries(mats || {}).filter(([, v]) => v > 0).map(([k, v]) => `<span class="mat-k-${G.MATERIALS[k].kind}">${esc(matName(k))} ×${Math.round(v * 10) / 10}</span>`).join(' · ');
const rewardLine = (rw) => rw ? [rw.xp ? `+${rw.xp} EXP` : '', rw.gold ? `+${G.fmt(rw.gold)} gold` : '', matsLine(rw.mats), ...(rw.items || []).map((it) => `<span class="r-${it.rarity}">${esc(it.name)}</span>`), ...(rw.notes || []), rw.doubled ? '<span class="violet">(Mimic Lure: doubled)</span>' : ''].filter(Boolean).join(' · ') : '';
const routeIcons = (n, route) => (route || []).map((id) => { const t = G.buildMap(n).nodes[id].type; return `<span class="ri ri-${t}" title="${t}">${NT()[t].ico}</span>`; }).join('');

function towerView() {
  const r = R(); const fl = G.FLOORS;
  if (r.map) return mapPanel(r.map.n);
  let h = `<div class="win fade-in"><h2>[The Tower]</h2>`;
  const cur = r.floor <= 100 ? G.floorDef(r.floor) : null;
  if (cur) {
    const notes = G.memoryNotes(cur.n); const Z = G.zoneDef(cur.n);
    h += `<div class="zone-banner z${Z.z}"><span>Zone ${Z.z} · ${esc(Z.name)}</span><span class="muted">F${Z.from}-${Z.to}</span></div>
      ${Z.mech ? `<div class="muted small mech-line">◇ ${esc(Z.mechName)}: ${esc(Z.mechDesc)}</div>` : ''}
      <div class="spread"><div><div class="muted">Next floor</div><div style="font-size:18px">Floor ${cur.n} — ${esc(cur.title)}</div><div class="muted">Boss: ${esc(cur.guardian)}${bossTag(cur)}</div></div><span class="ftype ${cur.type}">${TYPE_LABEL[cur.type]}</span></div>
      ${notes.map((n) => `<div class="mem-line">${esc(n)}</div>`).join('')}
      ${G.hiddenRevealed(cur.n) ? '<div class="mem-line">[Memory] A hidden path on this floor is marked on your map.</div>' : ''}
      <div class="row" style="margin-top:8px"><button class="btn primary" data-act="enter" data-arg="${cur.n}" id="enter-floor">[Enter Floor ${cur.n}]</button>
      ${G.canSpeedClear(cur.n) ? `<button class="btn memory" data-act="speed" data-arg="${cur.n}" id="speed-clear">[Speed Clear]</button>` : ''}
      ${G.canAscend() ? `<button class="btn memory" data-act="ascend" id="ascend-btn">[Memory Ascent ⇈]</button>` : ''}</div>`;
  } else if (r.throne && r.throne.stage === 'choose') {
    h += `<div class="zone-banner z10"><span>The Summit</span><span class="muted">Floor 100 cleared</span></div><div>The throne is empty. It has been waiting a very long time.</div>
      <button class="btn primary block" style="justify-content:center;margin-top:8px" data-act="throneOpen" id="throne-open">[Approach the throne]</button>`;
  } else h += `<div>[There is nothing above Floor 100. Only the sky, and whatever you did up there.]</div>`;
  h += `<h3>Floors</h3>`;
  const top = Math.max(r.floor, ...Object.keys(M().memory).map(Number), 1);
  const curZ = G.zoneOf(Math.min(100, r.floor));
  for (const Z of G.ZONES) {
    if (Z.from > top + 1 && Z.z > curZ) { h += `<div class="muted" style="padding-top:6px">…the stairs vanish into fog.</div>`; break; }
    const open = (ui.zoneOpen != null ? ui.zoneOpen === Z.z : Z.z === curZ);
    const cl = fl.filter((f) => f.n >= Z.from && f.n <= Z.to && r.cleared[f.n]).length;
    h += `<button class="zone-head z${Z.z} ${open ? 'open' : ''}" data-act="zoneToggle" data-arg="${Z.z}" id="zone-${Z.z}"><span>${open ? '▾' : '▸'} Zone ${Z.z} · ${(M().zonesSeen[Z.z] || Z.z === 1 || Z.from <= r.floor || G.mem(Z.from)) ? esc(Z.name) : '???'}</span><span class="muted">${cl}/${Z.to - Z.from + 1}</span></button>`;
    if (!open) continue;
    for (const f of fl.filter((x) => x.n >= Z.from && x.n <= Z.to)) {
      const known = f.n <= r.floor || G.mem(f.n);
      const st = r.cleared[f.n] ? '<span class="green">✓ cleared</span>' : r.cleared[f.n] === false ? '<span class="violet">bypassed</span>' : f.n === r.floor ? '<span class="blue">◀ current</span>' : G.mem(f.n) ? '<span class="violet">remembered</span>' : '<span class="muted">locked</span>';
      h += `<div class="floor-item ${(f.n % 10 === 0) ? 'zb-row' : ''}"><div><span class="num muted">${String(f.n).padStart(2, '0')}</span> <span class="t">${known ? esc(f.title) : '???'}</span> ${known ? `<span class="ftype ${f.type}">${TYPE_LABEL[f.type]}</span>` : ''}${(f.n % 10 === 0) ? ' <span class="zb-ico">♛</span>' : ''}</div>
        <div class="row">${st}${r.cleared[f.n] ? `<button class="btn small" data-act="enter" data-arg="${f.n}" id="replay-${f.n}">Replay</button>` : ''}</div></div>`;
      if (f.n > r.floor + 1 && !G.mem(f.n)) { h += `<div class="muted" style="padding-top:6px">…the stairs vanish into fog.</div>`; break; }
    }
  }
  h += `<div class="muted" style="margin-top:6px">Replay a cleared floor to gather its materials by hand or save a new farming route. Losing a replay just throws you out.</div></div>`;
  if (G.isUnlocked('farm')) h += farmPanel();
  return h;
}

function farmPanel() {
  const r = R();
  const all = Object.keys(r.cleared).filter((k) => r.cleared[k] && r.routes[k]).map(Number).sort((a, b) => b - a);
  const cl = ui.farmAll ? all : all.filter((k, i) => i < 6 || k === r.farm);
  let h = `<div class="win fade-in" id="farm-win"><h2>[Route Farming]</h2><div class="muted">One cleared floor at a time auto-runs along the route you last cleared it with, even while you're away (8h max). Routes through gathering spots yield more materials; routes through fights and elites yield more gold, EXP and trophies.</div>`;
  if (!cl.length) return h + '<div class="muted">Nothing cleared yet.</div></div>';
  if (all.length > cl.length || ui.farmAll) h += `<button class="btn small" data-act="farmAll" id="farm-all">${ui.farmAll ? 'Show fewer' : `Show all ${all.length} floors`}</button>`;
  for (const n of cl) {
    const y = G.routeYield(n); const on = r.farm === n; const f = G.floorDef(n);
    const P = r.farmProg; const route = r.routes[n];
    h += `<div class="farm-row ${on ? 'on' : ''}"><div class="spread"><div><b>F${n}</b> <span class="muted">${esc(f.title)}</span></div>
      <button class="btn small ${on ? 'primary' : ''}" data-act="farm" data-arg="${n}" id="farm-${n}">${on ? 'Farming' : 'Farm'}</button></div>
      <div class="route">${routeIcons(n, route)}</div>
      <div class="muted">Lap ${G.fmtTime(y.time / G.SPEED)} · +${G.fmt(y.gold)} gold · +${G.fmt(y.xp)} EXP per lap</div>
      <div class="muted">Materials/lap: ${matsLine(y.mats) || '—'}</div>
      ${on ? `<div class="bar farm"><i data-w="farm"></i></div><div class="muted num" data-bind="farmtext"></div>` : ''}</div>`;
  }
  return h + '</div>';
}

function mapPanel(n) {
  const v = G.mapView(n); const f = G.floorDef(n); const c = v.climb; const r = R();
  const ROWH = 66; const H = (v.rows + 1) * ROWH + 20;
  const X = (lane) => Math.max(6, Math.min(94, 10 + (lane / Math.max(1, v.lanes - 1)) * 80));
  const Y = (row) => (v.rows - row) * ROWH + 34;
  const byId = Object.fromEntries(v.nodes.map((x) => [x.id, x]));
  let lines = '';
  for (const a of v.nodes) {
    const outs = [...a.next]; if (byId.h && byId.h.from === a.id) outs.push('h');
    for (const bId of outs) {
      const b = byId[bId]; if (!b) continue;
      const pi = c.path.indexOf(a.id); const walked = pi >= 0 && c.path[pi + 1] === bId;
      const avail = (c.pos === a.id || (c.pos == null && false)) && b.state === 'available';
      const cls = walked ? 'walked' : avail ? 'avail' : (a.hidden || b.hidden) ? 'hid' : (b.state === 'blocked' && b.known) ? 'blk' : (a.saved && b.saved) ? 'saved' : (v.mech === 'dark' && !(a.known && b.known)) ? 'drk' : '';
      lines += `<line x1="${X(a.lane)}" y1="${Y(a.row)}" x2="${X(b.lane)}" y2="${Y(b.row)}" class="${cls}"/>`;
    }
  }
  const nodes = v.nodes.map((x) => {
    const t = NT()[x.type]; const ico = x.known ? t.ico : (v.mech === 'dark' ? '·' : '?');
    const lbl = x.type === 'boss' ? esc(f.guardian) : x.known && (x.state === 'available' || x.state === 'current') ? t.label : '';
    return `<button class="mnode t-${x.known ? x.type : 'unknown'} s-${x.state} ${x.memRoute ? 'memroute' : ''}" style="left:${X(x.lane)}%;top:${Y(x.row)}px" data-act="node" data-arg="${x.id}" id="node-${x.id}" ${x.state === 'available' || x.state === 'current' ? '' : 'disabled'} aria-label="${x.known ? t.label : 'Unknown'}">${ico}${lbl ? `<span class="nl">${lbl}</span>` : ''}</button>`;
  }).join('');
  const node = G.curNode(); const pending = node && !c.resolved;
  const cons = Object.entries(r.cons).filter(([, q]) => q > 0);
  const buffs = G.buffList();
  const Z = G.zoneDef(n);
  return `<div class="win fade-in map-win ${v.mech ? 'mech-' + v.mech : ''}"><div class="spread"><h2>[Floor ${n} — ${esc(f.title)}]${c.replay ? ' <span class="tag">REPLAY</span>' : ''}</h2><span class="ftype ${f.type}">${TYPE_LABEL[f.type]}</span></div>
    ${n > 10 ? `<div class="zone-banner z${Z.z} slim"><span>Zone ${Z.z} · ${esc(Z.name)}</span>${Z.mech ? `<span class="muted">◇ ${esc(Z.mechName)}</span>` : ''}</div>${Z.mech ? `<div class="muted small mech-line">${esc(Z.mechDesc)}</div>` : ''}` : ''}
    <div class="spread muted"><span>HP</span><span class="num" data-bind="hptext"></span></div><div class="bar hp"><i data-w="hp"></i></div>
    ${buffs.length ? `<div class="muted violet" style="margin-top:4px">Active: ${buffs.join(' · ')}</div>` : ''}
    ${cons.length ? `<div class="row cons-row">${cons.map(([id, q]) => `<button class="btn small" data-act="useCons" data-arg="${id}" id="use-${id}">${esc(G.CONSUMABLES[id].name)} ×${q}</button>`).join('')}</div>` : ''}
    <div class="muted" style="margin-top:6px">${pending ? `You're at a <b>${NT()[node.type].label}</b>.` : c.pos == null ? 'Choose where to start. Glowing stops are reachable.' : 'Pick the next stop.'} ${G.mapRevealed(n) ? '' : 'Unknown stops show as ?.'}</div>
    ${pending ? `<button class="btn primary block" style="justify-content:center" data-act="resume" id="resume-node">[Continue: ${NT()[node.type].label}]</button>` : ''}
    <div class="map" id="map" style="height:${H}px"><svg viewBox="0 0 100 ${H}" preserveAspectRatio="none">${lines}</svg>${nodes}</div>
    <div class="legend muted">${Object.entries(NT()).filter(([k]) => (k !== 'hidden' || G.hiddenRevealed(n)) && (k !== 'echo' || v.mech === 'echo') && (k !== 'rubble' || v.mech === 'collapse')).map(([k, t]) => `<span class="t-${k}">${t.ico} ${t.label}</span>`).join('')}${(G.mem(n) && G.mem(n).route) ? '<span class="violet">◌ last life\'s route</span>' : ''}</div>
    <div class="row" style="margin-top:8px"><button class="btn danger small" data-act="retreat" id="retreat-btn">[Retreat]</button><span class="muted">Leaves the floor. Progress resets; HP refills.</span></div></div>`;
}

function partyView() {
  const r = R(); const m = M();
  const ids = Object.keys(r.comps);
  let h = `<div class="win fade-in"><h2>[Party]</h2><div class="muted">Companions fight beside you. Clearing floors together builds trust. Gifts of floor materials deepen bonds: +8% stats per bond level, +1 trust per level, and a Bond Art at Lv.3.</div>`;
  if (!ids.length) h += `<div class="muted">You climb alone. For now.</div>`;
  const act = G.activeComps(); const joined = ids.filter((id) => r.comps[id].joined && !r.comps[id].gone);
  if (joined.length > G.PARTY_MAX) h += `<div class="muted">Only ${G.PARTY_MAX} companions can fight beside you. Fighting: <b>${act.map((id) => esc(G.COMPANIONS[id].name)).join(', ')}</b>.</div>`;
  for (const id of ids) {
    const c = G.COMPANIONS[id]; const st = r.comps[id]; const lives = m.compLives[id] || 0;
    const u = G.compUnit(id); const bl = G.bondLevel(id); const bx = r.bond[id] || 0;
    const nextT = G.BOND_LEVELS[bl + 1]; const pref = G.GIFT_PREFS[id];
    h += `<div class="comp ${st.gone ? 'gone' : ''}"><div class="spread"><b>${esc(c.name)}</b><span class="muted">${esc(c.role)}</span></div>
      <div class="muted">${esc(c.personality)}</div>
      ${st.gone ? `<div class="red">[${st.gone === 'betrayed' ? 'Betrayed you' : st.gone === 'defected' ? 'Defected to the tower' : 'Sacrificed'}]</div>` : `<div class="muted num">HP ${u.hp} · ATK ${Math.round(u.atk)} · MAG ${Math.round(u.mag)} · Trust ${st.trust}</div>
        <div class="spread muted" style="margin-top:4px"><span>Bond Lv.${bl}${bl >= 3 ? ` · Bond Art: ${esc(c.pastMove.name)}` : ''}</span><span class="num">${nextT ? `${bx}/${nextT}` : 'MAX'}</span></div><div class="bar bond"><i style="width:${nextT ? pct(bx, nextT) : '100%'}"></i></div>
        <div class="muted">Likes: ${{ g: 'gathered materials', f: 'combat drops', b: 'trophies' }[pref.kind]}, especially from Floor ${pref.floors.join(' & ')}.</div>
        <div class="row" style="margin-top:6px"><button class="btn small" data-act="giftOpen" data-arg="${id}" id="gift-${id}">Give a gift</button>${joined.length > G.PARTY_MAX && st.joined ? `<button class="btn small ${act.includes(id) ? 'primary' : ''}" data-act="active" data-arg="${id}" id="active-${id}">${act.includes(id) ? 'In party ✓' : 'Benched'}</button>` : ''}</div>`}
      ${lives ? `<div class="deja">[Remnant Memory ${'●'.repeat(Math.min(lives, 3))}${'○'.repeat(Math.max(0, 3 - lives))}] ${esc(c.deja[Math.min(lives, 3) - 1])}</div><div class="muted">Past-life move: ${esc(c.pastMove.name)} (${Math.round(u.pastChance * 100)}% chance per turn)</div>` : ''}
    </div>`;
  }
  return h + `</div>`;
}

function craftView() {
  const r = R(); const t = ui.craftTab || 'mats';
  const reached = Math.min(100, Math.max(1, r.floor, M().bestFloor));
  const sub = [['mats', 'Materials'], ['forge', 'Forge'], ['alchemy', 'Alchemy'], ['keys', 'Keys']];
  let h = `<div class="subtabs">${sub.map(([k, l]) => `<button class="btn small ${t === k ? 'primary' : ''}" data-act="craftTab" data-arg="${k}" id="ct-${k}">${l}</button>`).join('')}</div>`;
  if (t === 'mats') {
    h += `<div class="win fade-in"><h2>[Floor Materials]</h2><div class="muted">Each floor's materials drop only on that floor. Higher recipes also eat lower-floor materials, so old floors stay worth farming.</div>`;
    const groups = [];
    for (let n = 1; n <= 12; n++) groups.push({ n, label: `Floor ${n}`, sub: G.floorDef(n).title, fm: G.FLOOR_MATS[n], open: n <= reached });
    for (const Z of G.ZONES.slice(1)) groups.push({ n: Math.max(13, Z.from), label: `Zone ${Z.z} (F${Math.max(13, Z.from)}-${Z.to})`, sub: Z.name, fm: G.FLOOR_MATS[Math.max(13, Z.from)], open: reached >= Math.max(13, Z.from) });
    for (const g of groups) {
      const fm = g.fm; const n = g.n;
      if (!g.open) { h += `<div class="mat-floor"><div class="muted">${g.label} — ???</div></div>`; break; }
      h += `<div class="mat-floor"><div><b>${g.label}</b> <span class="muted">${esc(g.sub)}</span></div>${['g', 'f', 'b'].map((k) => { const mm = G.MATERIALS[fm[k]]; return `<div class="mat"><div class="spread"><span class="mat-k-${k}">${esc(mm.name)}</span><span class="num">${G.matCount(mm.id)}</span></div><div class="muted small">${G.KIND_LABEL[k]} · ${esc(mm.desc)}</div></div>`; }).join('')}</div>`;
    }
    h += '</div>';
  } else if (t === 'forge') {
    h += `<div class="win fade-in"><h2>[Forge]</h2><div class="muted">Floor-themed gear. Upgrades go to +${G.MAX_UP} (legendary at max).</div>`;
    const ks = G.keystoneStatus();
    if (ks.known) h += `<div class="item keystone"><div><div class="gold">Charter Keystone ${ks.have ? '<span class="tag">FORGED</span>' : ''}</div><div class="muted small">"The Tower shall serve, not rule." Needs every ruin (r1-r9 ${ks.ruins ? '✓' : '✗'}), the builders' end (${ks.dm3 ? '✓' : '✗'}) and one trophy from each zone past the first.</div><div class="muted small">${costHtml(G.KEYSTONE_COST)}</div></div><button class="btn small" data-act="keystone" id="forge-keystone" ${ks.have ? 'disabled' : ''}>Forge</button></div>`;
    for (let n = reached; n >= 1; n--) {
      const rec = G.GEAR_RECIPES[n]; if (!rec) continue; const ok = G.hasMats(rec.cost) && r.gold >= rec.gold;
      h += `<div class="item"><div><div>${esc(rec.name)} <span class="muted">${rec.slot} · F${n}</span></div><div class="muted small">${costHtml(rec.cost, rec.gold)}</div></div><button class="btn small" data-act="forge" data-arg="${n}" id="forge-${n}" ${ok ? '' : 'disabled'}>Forge</button></div>`;
    }
    const crafted = r.inv.filter((i) => i.craft);
    h += `<h3>Your forged gear</h3>${crafted.length ? crafted.map((it) => { const c = it.up < G.MAX_UP ? G.upgradeCost(it.craft, it.up) : null; const eq = Object.values(r.eq).includes(it.id); return `<div class="item"><div><span class="r-${it.rarity}">${esc(it.name)}</span> ${eq ? '<span class="tag">EQUIPPED</span>' : ''}<div class="muted">${itemStats(it)}</div>${c ? `<div class="muted small">Next: ${costHtml(c)}</div>` : ''}</div><div class="row">${!eq ? `<button class="btn small" data-act="equip" data-arg="${it.id}">Equip</button>` : ''}${c ? `<button class="btn small" data-act="upgrade" data-arg="${it.id}" id="upg-${it.id}" ${G.hasMats(c) ? '' : 'disabled'}>Upgrade</button>` : '<span class="gold small">MAX</span>'}</div></div>`; }).join('') : '<div class="muted">Nothing forged yet.</div>'}</div>`;
  } else if (t === 'alchemy') {
    h += `<div class="win fade-in"><h2>[Alchemy]</h2><div class="muted">Consumables for the harder floors. Use them from the map during a climb.</div>`;
    for (const [id, c] of Object.entries(G.CONSUMABLES)) {
      if (Object.keys(c.cost).some((k) => G.MATERIALS[k].floor > reached)) continue;
      h += `<div class="item"><div><div>${esc(c.name)} <span class="muted">×${r.cons[id] || 0}</span></div><div class="muted">${esc(c.desc)}</div><div class="muted small">${costHtml(c.cost)}</div></div>
        <div class="row"><button class="btn small" data-act="brew" data-arg="${id}" id="brew-${id}" ${G.hasMats(c.cost) ? '' : 'disabled'}>Brew</button>${(r.cons[id] || 0) > 0 && !G.needsClimb(id) ? `<button class="btn small" data-act="useCons" data-arg="${id}" id="use-${id}">Use</button>` : ''}</div></div>`;
    }
    h += '</div>';
  } else {
    h += `<div class="win fade-in"><h2>[Boss Rematch Keys]</h2><div class="muted">Cut a key from a floor's materials to fight its boss again, stronger (x1.5), for bonus loot: trophies, materials, gold and a guaranteed epic-or-better item. Losing a rematch doesn't kill you.</div>`;
    const cl = Object.keys(r.cleared).filter((k) => r.cleared[k]).map(Number);
    if (!cl.length) h += '<div class="muted">Clear a floor first.</div>';
    for (const n of cl) {
      const c = G.keyCost(n);
      h += `<div class="item"><div><div>Floor ${n} Key <span class="muted">×${r.keys[n] || 0} · ${esc(G.floorDef(n).guardian)}</span></div><div class="muted small">${costHtml(c)}</div></div>
        <div class="row"><button class="btn small" data-act="cutKey" data-arg="${n}" id="key-${n}" ${G.hasMats(c) ? '' : 'disabled'}>Cut</button><button class="btn small primary" data-act="rematchOpen" data-arg="${n}" id="rematch-${n}" ${(r.keys[n] || 0) > 0 && !r.map ? '' : 'disabled'}>Rematch</button></div></div>`;
    }
    h += '</div>';
  }
  return h;
}

function itemStats(it) {
  return Object.entries(it.st).map(([k, v]) => k === 'crit' ? `+${Math.round(v * 100)}% CRIT` : `+${v} ${k.toUpperCase()}`).join(' · ');
}

function bagView() {
  const r = R(); const eqIds = Object.values(r.eq);
  let h = `<div class="win fade-in"><h2>[Equipment]</h2>${['weapon', 'armor', 'trinket'].map((s) => {
    const it = r.inv.find((i) => i.id === r.eq[s]);
    return `<div class="item"><div><span class="muted">${s.toUpperCase()}</span> ${it ? `<span class="r-${it.rarity}">${esc(it.name)}</span><div class="muted">${itemStats(it)}</div>` : '<span class="muted">— empty —</span>'}</div></div>`;
  }).join('')}<h3>Inventory (${r.inv.length}/24)</h3>
  ${r.inv.filter((i) => !eqIds.includes(i.id)).map((it) => `<div class="item"><div><span class="r-${it.rarity}">${esc(it.name)}</span> <span class="muted">${it.slot}</span><div class="muted">${itemStats(it)}</div></div>
    <div class="row"><button class="btn small" data-act="equip" data-arg="${it.id}">Equip</button><button class="btn small" data-act="sell" data-arg="${it.id}">Sell ${it.value}</button></div></div>`).join('') || '<div class="muted">Empty.</div>'}</div>`;
  if (G.isUnlocked('shop')) {
    h += `<div class="win fade-in"><h2>[System Shop]</h2><div class="muted">All sales final. All refunds denied.</div>${Object.entries(G.SHOP).map(([k, s]) => {
      const c = s.cost(r.shop[k]);
      return `<div class="item"><div><div>${esc(s.name)} ${r.shop[k] ? `<span class="muted">×${r.shop[k]}</span>` : ''}</div><div class="muted">${esc(s.desc)}</div></div><button class="btn small" data-act="buy" data-arg="${k}" id="buy-${k}">◆ ${G.fmt(c)}</button></div>`;
    }).join('')}</div>`;
  }
  return h;
}

function journalView() {
  const j = G.journal(); const t = ui.jTab || 'lore';
  const sub = [['lore', 'Lore'], ['clues', `Clues ${j.found}/${j.total}`], ['endings', `Endings ${j.trueFound}/${j.trueTotal}`]];
  let h = `<div class="subtabs">${sub.map(([k, l]) => `<button class="btn small ${t === k ? 'primary' : ''}" data-act="jTab" data-arg="${k}" id="jt-${k}">${l}</button>`).join('')}</div>`;
  h += `<div class="win fade-in journal ${j.stage}"><h2>[Journal]</h2><div class="muted">Greed this life: <b class="greed-c">${j.greed}</b> · Doomsdays survived: ${M().dooms || 0} · Echoes beaten: ${M().echoes || 0}</div>`;
  if (t === 'lore') {
    const head = { worship: 'What the System says', cracks: 'What doesn\'t add up', truth: 'What really happened' };
    h += j.lore.map((L, i) => `<h3>${['I', 'II', 'III'][i]}. ${esc(L.title || head[['worship', 'cracks', 'truth'][i]])}</h3>${(L.text || []).map((x) => `<p class="lore-p">${esc(x)}</p>`).join('')}`).join('');
    if (j.stage !== 'truth') h += `<div class="muted small">More pages fill in as you find clues${j.stage === 'worship' ? ' and climb higher' : ', and as you see things only the end of the world can show you'}.</div>`;
    if (j.hints.length) h += `<h3>The Throne — what you know</h3>${j.hints.map((x) => `<div class="mem-line">${esc(x)}</div>`).join('')}`;
  } else if (t === 'clues') {
    for (const c of Object.values(j.cats)) {
      const got = c.items.filter((x) => x.found).length;
      h += `<h3>${esc(c.name)} <span class="muted">${got}/${c.items.length}</span></h3>${c.items.map((x) => `<div class="clue ${x.found ? 'found' : ''}" id="clue-${x.id}"><div><b>${esc(x.name)}</b></div><div class="${x.found ? '' : 'muted small'}">${esc(x.text)}</div></div>`).join('')}`;
    }
  } else {
    const P = { doom: 'Doomsdays', shutdown: 'Shut it down', reform: 'Reform the tower', replace: 'Take his place' };
    for (const [k, l] of Object.entries(P)) {
      const list = j.endings.filter((e) => e.path === k);
      h += `<h3>${l} <span class="muted">${list.filter((e) => e.found).length}/${list.length}</span></h3>${list.map((e) => `<div class="clue ${e.found ? 'found' : ''} ${k === 'doom' ? 'doom' : ''}"><b>${esc(e.name)}</b>${e.times > 1 ? ` <span class="muted">×${e.times}</span>` : ''}</div>`).join('')}`;
    }
    h += `<div class="muted small" style="margin-top:8px">Three true paths, each with variants shaped by your Greed, your companions and what you've learned.</div>`;
  }
  return h + '</div>';
}

function regressView() {
  const m = M(); const r = R();
  let h = `<div class="win memory fade-in"><h2>[Regression]</h2>
    <div>Die, or choose to reset, and you return to Floor 1. You keep your memories and get stronger.</div>
    <div class="stats" style="margin-top:8px"><div class="stat"><span>REGRESSIONS</span><span class="num">${m.regressions}</span></div><div class="stat"><span>RP</span><span class="num violet" data-bind="rp"></span></div>
    <div class="stat"><span>STAT BONUS</span><span class="num">x${G.metaMult().toFixed(2)}</span></div><div class="stat"><span>BEST FLOOR</span><span class="num">${m.bestFloor}</span></div>${m.dooms ? `<div class="stat"><span>DOOMSDAYS</span><span class="num red">${m.dooms}</span></div>` : ''}${m.cycles ? `<div class="stat"><span>CYCLES</span><span class="num gold">${m.cycles}</span></div>` : ''}</div>
    <button class="btn danger block" data-act="askRegress" id="regress-btn" style="justify-content:center;margin-top:12px">[Regress now] +${G.rpPreview()} RP</button>
    <div class="muted">RP grows fast with height: highest floor + floor²/40 + level/4 (×1.5 after a doomsday, ×2 after a true ending). Each regression also gives +10% all stats and +3% training speed.</div></div>`;
  h += `<div class="win memory fade-in"><h2>[Regression Talents]</h2>${G.TALENTS.map((t) => {
    const rank = m.talents[t.id] || 0; const locked = t.req && !(m.talents[t.req] > 0); const maxed = rank >= t.max; const c = t.cost(rank);
    return `<div class="talent ${locked ? 'locked' : ''}"><div class="spread"><div><b>${esc(t.name)}</b> <span class="muted">${rank}/${t.max}</span><div class="muted">${esc(t.desc)}${locked ? ` · requires ${esc(G.TALENTS.find((x) => x.id === t.req).name)}` : ''}</div></div>
      <button class="btn small memory" data-act="talent" data-arg="${t.id}" id="talent-${t.id}" ${locked || maxed || m.rp < c ? 'disabled' : ''}>${maxed ? 'MAX' : `${c} RP`}</button></div></div>`;
  }).join('')}</div>`;
  const mems = Object.entries(m.memory).filter(([n]) => G.memoryNotes(+n).length || +n <= 12).slice(-30);
  h += `<div class="win memory fade-in"><h2>[Memories]</h2>${mems.length ? mems.map(([n]) => `<div class="floor-item"><div>Floor ${n} — ${esc(G.floorDef(+n).title)}</div></div>${G.memoryNotes(+n).map((x) => `<div class="mem-line">${esc(x)}</div>`).join('')}`).join('') : '<div class="muted">No memories yet. That will change.</div>'}</div>`;
  return h;
}

// ---------------- modal ----------------
function openModal(m) { ui.modal = m; renderModal(); }
function closeModal() { ui.modal = null; if (ui.play) { clearInterval(ui.play.timer); ui.play = null; } renderModal(); render(); }

function renderModal() {
  const el = $('#modal');
  if (!ui.modal && R().pendingDeath) ui.modal = { kind: 'death' };
  const km = ui.modal && ui.modal.kind;
  if ((km === 'zone' && !R().zoneIntro) || (km === 'bless' && !R().blessOffer) || (km === 'ending' && !R().ending) || (km === 'throne' && !(R().throne && R().throne.stage === 'choose'))) ui.modal = null;
  if (!ui.modal) { const auto = autoModal(); if (auto) ui.modal = auto; }
  if (ui.modal && ui.modal.kind === 'death' && !R().pendingDeath) ui.modal = null;
  if (!ui.modal) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const m = ui.modal; let h = '';
  if (m.kind === 'floor') h = floorModal(m);
  else if (m.kind === 'node') h = nodeModal(m);
  else if (m.kind === 'rematch') h = rematchModal(m);
  else if (m.kind === 'gift') h = giftModal(m);
  else if (m.kind === 'zone') h = zoneModal();
  else if (m.kind === 'bless') h = blessModal();
  else if (m.kind === 'throne') h = throneModal(m);
  else if (m.kind === 'ending') h = endingModal();
  else if (m.kind === 'ascended') h = `<div class="win memory fade-in"><h2>[Memory Ascent]</h2><div>Floor ${m.data.from} → Floor ${m.data.to}. ${m.data.count} floor(s) climbed on memory alone.</div><button class="btn memory block" data-act="close" style="justify-content:center;margin-top:12px" id="ascend-done">[Continue]</button></div>`;
  else if (m.kind === 'death') {
    const d = R().pendingDeath;
    h = `<div class="win danger fade-in"><h2>[You have died.]</h2><div>Floor ${d.floor}. The tower does not apologize.</div>
      <div style="margin-top:10px" class="violet">[...but something refuses to let you go.]</div>
      <div class="violet">[Regression initiated. Regression Points +${G.rpPreview()}]</div>
      <button class="btn memory block" data-act="regressDeath" id="regress-death" style="justify-content:center;margin-top:12px">[Open your eyes]</button></div>`;
  } else if (m.kind === 'regressed') {
    const d = m.data;
    h = `<div class="win memory fade-in"><h2>[Regression Complete]</h2><div>You wake on Floor 1. The air smells the same. You don't.</div>
      <div class="violet" style="margin-top:8px">• Memories preserved: ${d.floorsRemembered} floor(s)<br>• Regression Points +${d.gain}<br>• All stats x${G.metaMult().toFixed(2)}
      ${d.remembered.length ? `<br>• ${esc(d.remembered.join(', '))} forgot you. Mostly.` : ''}</div>
      <button class="btn memory block" data-act="close" style="justify-content:center;margin-top:12px">[Begin again]</button></div>`;
  } else if (m.kind === 'confirmRegress') {
    h = `<div class="win memory fade-in"><h2>[Voluntary Regression]</h2><div>Reset to Floor 1. You lose level, gear, gold and companions. You keep memories, talents and +${G.rpPreview()} RP.</div>
      <div class="row" style="margin-top:12px"><button class="btn danger" data-act="regressNow" id="regress-confirm">[Do it]</button><button class="btn" data-act="close">[Not yet]</button></div></div>`;
  } else if (m.kind === 'offline') {
    const d = m.data;
    const st = Object.entries(d.stats).map(([k, v]) => `+${Math.round(v * 10) / 10} ${G.STAT_NAMES[k]}`).join(', ');
    h = `<div class="win fade-in" id="offline-win"><h2>[While You Were Away]</h2><div class="muted">${G.fmtTime(d.seconds)} passed.</div>
      <div style="margin-top:8px">${st ? `• ${st}<br>` : ''}${d.gold ? `• +${G.fmt(d.gold)} gold<br>` : ''}${d.levels ? `• +${d.levels} level(s)<br>` : ''}${d.items ? `• ${d.items} item(s) found<br>` : ''}${d.laps ? `• ${d.laps} farming lap(s) completed<br>` : ''}${Object.keys(d.mats || {}).length ? `• ${matsLine(d.mats)}<br>` : ''}${!st && !d.gold && !d.levels ? '• Nothing. You were not training anything. The System judges you.' : ''}</div>
      <button class="btn block" data-act="close" style="justify-content:center;margin-top:12px">[Continue]</button></div>`;
  }
  el.className = m.kind === 'ending' ? (R().ending && R().ending.doom ? 'doom-screen' : 'ending-screen') : '';
  el.innerHTML = `<div class="inner">${h}</div>`;
  if (ui.play) { const lg = $('.blog', el); if (lg) lg.scrollTop = lg.scrollHeight; }
  bind();
}

function autoModal() {
  const r = R(); if (r.phase !== 'play') return null;
  if (r.ending) return { kind: 'ending' };
  if (r.throne && r.throne.stage === 'choose' && !ui.throneLater) return { kind: 'throne' };
  if (r.blessOffer && !r.map) return { kind: 'bless' };
  if (r.zoneIntro) return { kind: 'zone' };
  return null;
}
function zoneModal() {
  const z = R().zoneIntro; const Z = G.ZONES[z - 1];
  return `<div class="win fade-in zone-win z${z}" id="zone-intro"><div class="muted">Zone ${z} · Floors ${Z.from}-${Z.to}</div><h2 class="zone-title">${esc(Z.name)}</h2>
    <div class="lore-p">${esc(Z.theme)}</div>
    ${Z.mech ? `<div class="win mech-box"><b>◇ New mechanic: ${esc(Z.mechName)}</b><div>${esc(Z.mechDesc)}</div></div>` : ''}
    <div class="blue lore-p">${esc(Z.arc)}</div>
    <button class="btn primary block" style="justify-content:center;margin-top:10px" data-act="zoneOk" id="zone-ok">[Enter]</button></div>`;
}
function blessModal() {
  const b = G.blessingText(); const st = G.loreStage();
  return `<div class="win fade-in bless-win ${st}" id="bless-win"><h2>[${esc(b.title)}]</h2><div class="${st === 'cracks' ? 'glitchy' : ''}">${esc(b.body)}</div>
    <div class="muted small" style="margin-top:6px">Refusing grows your Iron Will instead: +2% to everything, permanently (now x${G.ironWill().toFixed(2)}).</div>
    <div class="row" style="margin-top:10px"><button class="btn gold-btn" data-act="bless" data-arg="1" id="bless-yes">[${esc(b.yes)}]</button><button class="btn" data-act="bless" data-arg="0" id="bless-no">[${esc(b.no)}]</button></div></div>`;
}
function throneModal(m) {
  const opts = G.throneOptions(); const hints = G.throneHints(); const r = R();
  if (m.stage === 'seal') {
    const picked = ui.seal || [];
    return `<div class="win memory fade-in" id="seal-win"><h2>[Turn the Seals]</h2><div>You hold five seal fragments. Turn them in an order. You only get one try.</div>
      <div class="seal-row">${Object.entries(G.SIGILS).map(([k, sg]) => `<button class="btn seal ${picked.includes(k) ? 'used' : ''}" data-act="sealPick" data-arg="${k}" id="seal-${k}" ${picked.includes(k) ? 'disabled' : ''}><span class="sg">${sg.ico}</span>${esc(sg.name)}</button>`).join('')}</div>
      <div class="seal-order mono">${picked.map((k, i) => `${i + 1}. ${esc(G.SIGILS[k].name)}`).join('  ') || 'Order: —'}</div>
      <div class="row" style="margin-top:10px"><button class="btn primary" data-act="sealGo" id="seal-go" ${picked.length === 5 ? '' : 'disabled'}>[Speak the name]</button><button class="btn" data-act="sealReset" id="seal-reset">[Reset]</button><button class="btn" data-act="throneBack">[Back]</button></div></div>`;
  }
  return `<div class="win fade-in throne-win" id="throne-win"><h2>[The Throne]</h2><div class="lore-p">Floor 100. The top of everything. An empty throne of white stone, and a hundred floors of hunger humming under your feet.</div>
    <div class="muted">Greed this life: <b class="greed-c">${r.greed || 0}</b></div>
    ${opts.map((o) => `<button class="btn block throne-opt ${o.ok ? (o.id === 'claim' ? 'gold-btn' : 'memory') : ''}" data-act="throne" data-arg="${o.id}" id="throne-${o.id}" ${o.ok ? '' : 'disabled'}><div><b>${esc(o.label)}</b><div class="small muted">${esc(o.hint)}</div></div></button>`).join('')}
    ${hints.length ? `<h3>What you remember</h3>${hints.map((x) => `<div class="mem-line">${esc(x)}</div>`).join('')}` : ''}
    <button class="btn small" data-act="throneLater" id="throne-later" style="margin-top:8px">[Not yet]</button></div>`;
}
function endingModal() {
  const e = R().ending; if (!e) return '';
  return `<div class="ending-wrap" id="ending-screen"><div class="end-kicker">${e.doom ? 'DOOMSDAY' : 'ENDING'}</div><h2 class="end-title">${esc(e.name)}</h2>
    ${e.lines.map((x, i) => `<p class="end-line" style="animation-delay:${(G.DEBUG ? 0.05 : 1.1) * i}s">${esc(x)}</p>`).join('')}
    <div class="end-foot" style="animation-delay:${(G.DEBUG ? 0.05 : 1.1) * e.lines.length}s">${e.doom ? `<div class="muted">The world ends. You don't get to stay dead. You keep what you saw.</div>` : `<div class="muted">You ended a cycle. The tower remembers. So do you.</div>`}
    <div class="muted">Regression Points +${G.rpPreview()}</div>
    <button class="btn ${e.doom ? 'danger' : 'memory'} block" data-act="endingGo" id="ending-continue" style="justify-content:center;margin-top:12px">${e.doom ? '[Regress]' : '[Begin a new cycle]'}</button></div></div>`;
}

function floorModal(m) {
  const f = G.floorDef(m.n); const r = R();
  const notes = G.memoryNotes(m.n);
  let h = `<div class="win fade-in"><div class="spread"><h2>[Floor ${f.n} — ${esc(f.title)}]</h2><span class="ftype ${f.type}">${TYPE_LABEL[f.type]}</span></div>
    <div class="muted">Guardian: ${esc(f.guardian)}</div><div style="margin-top:6px">${esc(f.intro)}</div>
    ${m.stage === 'pre' || m.stage === 'q' || m.stage === 'choice' ? notes.map((n) => `<div class="mem-line">${esc(n)}</div>`).join('') : ''}</div>`;
  if (m.stage === 'pre') {
    const o = m.odds;
    const col = o >= 0.75 ? 'green' : o >= 0.4 ? 'gold' : 'red';
    const party = G.buildParty();
    h += `<div class="win"><h2>[System Estimate]</h2><div>Survival odds: <b class="${col} num" id="odds">${Math.round(o * 100)}%</b> <span class="muted">${o >= 0.9 ? '(Easy. Boring, even.)' : o >= 0.6 ? '(Doable.)' : o >= 0.3 ? '(Risky. The System is taking bets.)' : '(You will die. Probably.)'}</span></div>
      <div class="muted">Party: ${party.map((p) => esc(p.name)).join(', ')} · Enemies: ${f.enemies.map((e) => esc(e.name)).join(', ')}</div>
      <div class="muted">Your HP: ${G.curHp()}/${G.playerStats().hp}. ${r.cleared[f.n] ? 'Replay: losing just ejects you.' : 'Dying here means regression.'}</div>
      <div class="row" style="margin-top:10px"><button class="btn primary" data-act="fight" id="fight-btn">[Fight]</button>
      ${G.canSpeedClear(f.n) ? `<button class="btn memory" data-act="speed" data-arg="${f.n}">[Speed Clear]</button>` : ''}
      <button class="btn" data-act="close">[Back to map]</button></div></div>`;
  } else if (m.stage === 'battle') {
    const res = m.res; const i = ui.play ? ui.play.i : res.log.length - 1;
    h += (res.pre || []).map((t) => `<div class="note memory">${esc(t)}</div>`).join('');
    h += `<div class="win"><h2>[Battle]</h2><div class="units" id="units">${unitsHtml(res, i)}</div>
      <div class="blog mono" id="blog">${res.log.slice(0, i + 1).map(logLine).join('')}</div>
      <div class="row" id="bctl" style="margin-top:8px">${battleCtl()}</div></div>`;
  } else if (m.stage === 'q') {
    const mm = G.mem(f.n); const lock = G.lockLeft(f.n); const wrongNow = (r.seen[f.n] && r.seen[f.n].wrong) || [];
    h += `<div class="win"><h2>[Question]</h2><div style="font-size:16px">${esc(f.q)}</div>
      ${f.options.map((o, i) => `<button class="btn block ${mm && mm.answer === i ? 'opt-mem' : ''} ${wrongNow.includes(i) || (mm && mm.wrong && mm.wrong.includes(i) && mm.answer == null) ? 'opt-wrong' : ''}" data-act="answer" data-arg="${i}" id="opt-${i}" ${lock > 0 ? 'disabled' : ''}>${String.fromCharCode(65 + i)}. ${esc(o)}</button>`).join('')}
      <div class="muted">${lock > 0 ? `<span class="red">Ejected. Retry in <span data-bind="lock:${f.n}"></span>s.</span>` : `Attempts left: ${3 - (r.tries[f.n] || 0)}`}</div>
      ${m.feedback ? `<div class="red">${esc(m.feedback)}</div>` : ''}
      <div class="row" style="margin-top:8px">${G.canSpeedClear(f.n) ? `<button class="btn memory" data-act="speed" data-arg="${f.n}">[Speed Clear]</button>` : ''}<button class="btn" data-act="close">[Leave]</button></div></div>`;
  } else if (m.stage === 'choice') {
    const list = G.availableChoices(f.n, f.choices);
    h += `<div class="win"><h2>[Choose]</h2>${list.map((id) => `<button class="btn block ${G.CHOICES[id].memory ? 'memory' : ''}" data-act="choose" data-arg="${id}" id="ch-${id}">${esc(G.CHOICES[id].text)}</button>`).join('')}
      ${m.feedback ? `<div class="red">${esc(m.feedback)}</div>` : ''}<button class="btn" data-act="close">[Leave]</button></div>`;
  } else if (m.stage === 'post') {
    const list = G.availableChoices(f.n, f.postChoices);
    h += `<div class="win"><h2>[Encounter]</h2><div>${esc(f.postIntro)}</div>${list.map((id) => `<button class="btn block ${G.CHOICES[id].needsBetrayalMemory ? 'memory' : ''}" data-act="choose" data-arg="${id}" id="ch-${id}">${esc(G.CHOICES[id].text)}</button>`).join('')}</div>`;
  } else if (m.stage === 'result') {
    const rw = m.rewards;
    h += `<div class="win fade-in"><h2>[Floor ${f.n} Cleared]</h2>${(m.out || []).map((t) => `<div>${esc(t)}</div>`).join('')}
      ${f.quip ? `<div class="blue" style="margin-top:6px">${esc(f.quip)}</div>` : ''}
      ${rw ? `<div class="muted" style="margin-top:6px">+${rw.xp} EXP · +${rw.gold} gold${rw.items.map((it) => ` · <span class="r-${it.rarity}">${esc(it.name)}</span>`).join('')}</div>` : ''}
      ${rw && rw.mats && Object.keys(rw.mats).length ? `<div class="muted">Boss materials: ${matsLine(rw.mats)}</div>` : ''}
      ${r.routes[f.n] && !m.speed ? `<div class="muted">Route saved for farming: <span class="route">${routeIcons(f.n, r.routes[f.n])}</span></div>` : ''}
      <button class="btn primary block" style="justify-content:center;margin-top:10px" data-act="${f.postChoices && !r.choicesMade[f.n] ? 'post' : 'close'}" id="result-continue">[Continue]</button></div>`;
  }
  return h;
}

const oddsHtml = (o) => { const col = o >= 0.75 ? 'green' : o >= 0.4 ? 'gold' : 'red'; return `Survival odds: <b class="${col} num" id="odds">${Math.round(o * 100)}%</b> <span class="muted">${o >= 0.9 ? '(Easy.)' : o >= 0.6 ? '(Doable.)' : o >= 0.3 ? '(Risky.)' : '(You will die. Probably.)'}</span>`; };
function battleBlock(m) {
  const res = m.res; const i = ui.play ? ui.play.i : res.log.length - 1;
  return (res.pre || []).map((t) => `<div class="note memory">${esc(t)}</div>`).join('') + `<div class="win"><h2>[Battle]</h2><div class="units" id="units">${unitsHtml(res, i)}</div>
    <div class="blog mono" id="blog">${res.log.slice(0, i + 1).map(logLine).join('')}</div>
    <div class="row" id="bctl" style="margin-top:8px">${battleCtl()}</div></div>`;
}
const backBtn = (label = '[Back to map]') => `<button class="btn primary block" style="justify-content:center;margin-top:10px" data-act="backToMap" id="node-continue">${label}</button>`;

function nodeModal(m) {
  const node = m.node; const t = G.NODE_TYPES[node.type]; const n = m.n; const r = R();
  const th = { fight: 'Monsters block the path.', elite: 'Something big. It has been waiting.', test: 'The floor wants to test you.', rest: 'A quiet corner. Safe, for once.', merchant: 'A hooded merchant. "Prices are final. So is death."', treasure: 'A chest. A real one, this time.', gather: 'This floor\'s resources, free for the taking.', hidden: 'A path you only know because you died here before.', boss: 'The floor boss. You know the way out of here.', echo: 'A climber made of light blocks the way. It fights the way you do. It is you, a few lives ago.' }[node.type];
  const pre = `${m.lie ? `<div class="win danger fade-in"><div class="red">[A lie.] The map said ${esc(NT()[m.lie].label)}. It was a fight.</div></div>` : ''}${m.drain ? `<div class="note danger">${esc(m.drain.why)}: -${m.drain.amt} HP.</div>` : ''}${m.ruin && G.CLUES[m.ruin] ? `<div class="win memory fade-in ruin-win" id="ruin-win"><h2>[Ruin: ${esc(G.CLUES[m.ruin].name)}]</h2><div class="ruin-text">${esc(G.CLUES[m.ruin].text)}</div><div class="muted small">Recorded in your Journal.</div></div>` : ''}`;
  let h = pre + `<div class="win fade-in ${node.type === 'hidden' ? 'memory' : node.type === 'elite' ? 'danger' : node.type === 'echo' ? 'memory' : ''}"><div class="spread"><h2>[${t.ico} ${t.label}]</h2><span class="muted">Floor ${n}</span></div><div>${esc(th)}</div></div>`;
  if (m.stage === 'pre') {
    const foes = G.nodeFoes();
    h += `<div class="win"><h2>[System Estimate]</h2><div>${oddsHtml(m.odds)}</div>
      <div class="muted">Enemies: ${foes.map((e) => `${esc(e.name)} (${e.maxHp} HP)`).join(', ')}</div>
      <div class="muted">Your HP: ${G.curHp()}/${G.playerStats().hp}${G.buffList().length ? ' · ' + G.buffList().join(', ') : ''}</div>
      <div class="muted">${r.map && r.map.replay ? 'Replay: losing just ejects you from the floor.' : 'Dying here means regression. You can retreat from the map instead.'}</div>
      <div class="muted">Drops: ${node.type === 'echo' ? 'lots of EXP; each echo you beat is remembered' : node.type === 'elite' ? 'lots of gold & EXP, combat drops, maybe a trophy and gear' : 'gold, EXP, combat drops'}.</div>
      <div class="row" style="margin-top:10px"><button class="btn primary" data-act="fight" id="fight-btn">[Fight]</button><button class="btn" data-act="backToMap">[Map]</button></div></div>`;
  } else if (m.stage === 'battle') h += battleBlock(m);
  else if (m.stage === 'won') {
    h += `<div class="win fade-in"><h2>[${m.node.type === 'boss' ? 'Replay Cleared' : 'Victory'}]</h2><div class="muted">${rewardLine(m.rewards)}</div>
      <div class="muted">HP ${G.curHp()}/${G.playerStats().hp}</div>${G.canTakeAll() ? `<button class="btn gold-btn block" data-act="takeAll" id="take-all">[Take it all] Double this loot · +1 Greed</button>` : ''}${m.took ? `<div class="greed-c">Took it all: ${rewardLine(m.took)}</div>` : ''}${m.node.type === 'boss' && r.routes[n] ? `<div class="muted">New farming route: <span class="route">${routeIcons(n, r.routes[n])}</span></div>` : ''}${backBtn(m.node.type === 'boss' ? '[Leave the floor]' : '[Back to map]')}</div>`;
  } else if (m.stage === 'ejected') {
    h += `<div class="win danger fade-in"><h2>[Ejected]</h2><div>You wake at the bottom of the stairs, bruised. This floor is already yours, so the tower lets it slide.</div>${backBtn('[Okay]')}</div>`;
  } else if (m.stage === 'test') {
    const ts = G.TESTS[node.test]; const tm = M().testMem[node.test] || {};
    if (ts.kind === 'riddle') {
      h += `<div class="win"><h2>[${esc(ts.title)}]</h2><div style="font-size:16px">${esc(ts.q)}</div>${tm.answer != null ? `<div class="mem-line">[Memory] It's "${esc(ts.options[tm.answer])}".</div>` : ''}
        ${ts.options.map((o, i) => `<button class="btn block ${tm.answer === i ? 'opt-mem' : ''} ${tm.answer == null && (tm.wrong || []).includes(i) ? 'opt-wrong' : ''}" data-act="testAnswer" data-arg="${i}" id="topt-${i}">${String.fromCharCode(65 + i)}. ${esc(o)}</button>`).join('')}
        <div class="muted">One try. Wrong answers hurt (-15% HP).</div></div>`;
    } else {
      h += `<div class="win"><h2>[${esc(ts.title)}]</h2><div style="font-size:16px">${esc(ts.q)}</div>${tm.choice != null ? `<div class="mem-line">[Memory] Last time you chose: "${esc(ts.options[tm.choice].t)}"</div>` : ''}
        ${ts.options.map((o, i) => `<button class="btn block" data-act="dilemma" data-arg="${i}" id="topt-${i}">${esc(o.t)}</button>`).join('')}</div>`;
    }
  } else if (m.stage === 'testResult') {
    const res = m.res;
    h += `<div class="win fade-in ${res.ok === false ? 'danger' : ''}"><h2>[${res.ok === false ? 'Wrong' : 'Test passed'}]</h2>${res.ok === false ? `<div class="red">The floor punishes you. -${res.dmg} HP.</div>` : `<div class="muted">${rewardLine(res.rewards) || 'Done.'}</div>`}${backBtn()}</div>`;
  } else if (m.stage === 'rest') {
    const g = 2 + Math.floor(Math.min(n, 12) / 3);
    h += `<div class="win"><h2>[Rest or Train?]</h2><div class="muted">HP ${G.curHp()}/${G.playerStats().hp}</div>
      <button class="btn block primary" data-act="rest" data-arg="heal" id="rest-heal">Rest: heal 40% max HP</button>
      <div class="row">${G.STATS.map((k) => `<button class="btn small" data-act="rest" data-arg="${k}" id="rest-${k}">Train +${g} ${G.STAT_NAMES[k]}</button>`).join('')}</div>
      ${r.corruption > 0 ? `<button class="btn block memory" data-act="rest" data-arg="cleanse" id="rest-cleanse">Pray: cleanse Corruption ×${r.corruption}</button>` : ''}</div>`;
  } else if (m.stage === 'restResult') {
    h += `<div class="win fade-in"><h2>[Rested]</h2><div>${esc(m.res.text)}</div>${backBtn()}</div>`;
  } else if (m.stage === 'merchant') {
    h += `<div class="win"><h2>[Merchant]</h2><div class="muted">Gold: ${G.fmt(r.gold)} · HP ${G.curHp()}/${G.playerStats().hp}</div>${G.merchantOffers(n).map((o) => `<div class="item"><div><div>${esc(o.name)}</div><div class="muted">${esc(o.desc)}</div>${o.mats ? `<div class="muted small">${costHtml(o.mats)}</div>` : ''}</div><button class="btn small" data-act="mbuy" data-arg="${o.id}" id="mbuy-${o.id}" ${(o.gold && r.gold < o.gold) || (o.mats && !G.hasMats(o.mats)) ? 'disabled' : ''}>${o.gold ? `◆ ${G.fmt(o.gold)}` : 'Trade'}</button></div>`).join('')}${backBtn('[Leave]')}</div>`;
  } else if (m.stage === 'loot') {
    h += `<div class="win fade-in ${node.type === 'hidden' ? 'memory' : ''}"><h2>[${m.replayDone ? 'Replay Cleared' : 'Found'}]</h2>${G.canTakeAll() ? `<button class="btn gold-btn block" data-act="takeAll" id="take-all">[Take it all] Double this loot · +1 Greed</button>` : ''}${m.took ? `<div class="greed-c">Took it all: ${rewardLine(m.took)}</div>` : ''}${m.replayDone ? '<div>The Administrator waves you through. "You already passed. Take your souvenir."</div>' : ''}<div class="muted">${rewardLine(m.rewards) || 'Nothing. Someone got here first.'}</div>
      ${m.replayDone && r.routes[n] ? `<div class="muted">New farming route: <span class="route">${routeIcons(n, r.routes[n])}</span></div>` : ''}${backBtn(m.replayDone ? '[Leave the floor]' : '[Back to map]')}</div>`;
  }
  return h;
}

function rematchModal(m) {
  const n = m.n; const f = G.floorDef(n);
  let h = `<div class="win danger fade-in"><h2>[Rematch — Floor ${n}]</h2><div>${esc(G.THEMES[n].guardian)} remembers you. It brought friends. Or more of itself.</div></div>`;
  if (m.stage === 'pre') {
    h += `<div class="win"><div>${oddsHtml(m.odds)}</div><div class="muted">Enemies: ${G.rematchFoes(n).map((e) => `${esc(e.name)} (${e.maxHp} HP)`).join(', ')}</div><div class="muted">Uses 1 key. Full HP. Losing is safe.</div>
      <div class="row" style="margin-top:10px"><button class="btn primary" data-act="fight" id="fight-btn">[Fight]</button><button class="btn" data-act="close">[Not now]</button></div></div>`;
  } else if (m.stage === 'battle') h += battleBlock(m);
  else h += `<div class="win fade-in"><h2>[${m.res.win ? 'Rematch Won' : 'Rematch Lost'}]</h2><div class="muted">${m.res.win ? rewardLine(m.res.rewards) : 'The key crumbles. You live.'}</div><button class="btn primary block" style="justify-content:center;margin-top:10px" data-act="close" id="rematch-done">[Continue]</button></div>`;
  return h + (f ? '' : '');
}

function giftModal(m) {
  const cid = m.cid; const c = G.COMPANIONS[cid]; const owned = Object.keys(G.MATERIALS).filter((k) => G.matCount(k) > 0);
  let h = `<div class="win fade-in"><h2>[Gift for ${esc(c.name)}]</h2><div class="muted">Bond Lv.${G.bondLevel(cid)} · ${R().bond[cid] || 0} bond pts</div>${m.last ? `<div class="deja" style="margin-top:6px">${esc(m.last.line)} (+${m.last.v} bond${m.last.up ? `, Lv.${m.last.level}!` : ''})</div>` : ''}</div>
    <div class="win">${owned.length ? owned.map((k) => `<div class="item"><div><span class="mat-k-${G.MATERIALS[k].kind}">${esc(matName(k))}</span> <span class="muted">×${G.matCount(k)}</span></div><button class="btn small" data-act="gift" data-arg="${cid}|${k}" id="give-${k}">+${G.giftValue(cid, k)} bond</button></div>`).join('') : '<div class="muted">No materials to give.</div>'}
    <button class="btn block" style="justify-content:center" data-act="close" id="gift-close">[Done]</button></div>`;
  return h;
}

// ---------------- binds (cheap per-tick updates) ----------------
const BINDS = {
  level: () => R().level, floor: () => Math.min(100, R().floor), greed: () => R().greed || 0, gold: () => G.fmt(R().gold), rp: () => M().rp, sp: () => R().sp, power: () => G.power(),
  xptext: () => `${Math.floor(R().xp)} / ${G.xpNeed(R().level)}`,
  traineta: () => { const t = R().train; if (!t.stat) return ''; const left = (G.trainNeed(t.stat) - t.prog) / G.trainSpeed() / G.SPEED; return `+1 ${G.STAT_NAMES[t.stat]} in ${Math.max(0, left).toFixed(1)}s`; },
  tspeed: () => `x${G.trainSpeed().toFixed(2)}`,
  hptext: () => `${G.curHp()} / ${G.playerStats().hp}`,
  farmtext: () => { const r = R(); if (!r.farm || !r.routes[r.farm]) return ''; const route = r.routes[r.farm]; const P = r.farmProg; const node = G.buildMap(r.farm).nodes[route[P.i % route.length]]; return `Stop ${P.i + 1}/${route.length}: ${G.NODE_TYPES[node.type].label} · laps ${P.laps}`; },
};
function bindVal(k) {
  if (BINDS[k]) return BINDS[k]();
  if (k.startsWith('stat:')) return Math.floor(R().stats[k.slice(5)] * 10) / 10;
  if (k.startsWith('d:')) { const p = G.playerStats(); const s = k.slice(2); return s === 'crit' ? `${Math.round(p.crit * 100)}%` : p[s]; }
  if (k.startsWith('lock:')) return Math.ceil(G.lockLeft(+k.slice(5)));
  return '';
}
function bind() {
  if (R().phase !== 'play') return;
  document.querySelectorAll('[data-bind]').forEach((el) => { const v = String(bindVal(el.dataset.bind)); if (el.textContent !== v) el.textContent = v; });
  document.querySelectorAll('[data-w]').forEach((el) => {
    const k = el.dataset.w; const r = R();
    if (k === 'xp') el.style.width = pct(r.xp, G.xpNeed(r.level));
    if (k === 'train' && r.train.stat) el.style.width = pct(r.train.prog, G.trainNeed(r.train.stat));
    if (k === 'hp') el.style.width = pct(G.curHp(), G.playerStats().hp);
    if (k === 'farm' && r.farm && r.routes[r.farm]) { const node = G.buildMap(r.farm).nodes[r.routes[r.farm][r.farmProg.i % r.routes[r.farm].length]]; el.style.width = pct(r.farmProg.t, G.NODE_TYPES[node.type].t); }
  });
}

// ---------------- actions ----------------
function enterFloor(n) {
  if (!G.startClimb(n)) return;
  ui.tab = 'tower'; render(); scrollMap();
}
function scrollMap() {
  setTimeout(() => { const el = document.querySelector('.mnode.s-available') || document.querySelector('.mnode.s-current'); if (el) el.scrollIntoView({ block: 'center' }); }, 30);
}
// open the right modal for the node you're standing on
function openNode(out) {
  const c = R().map; const node = G.curNode();
  if (out && out.replayDone) { openModal({ kind: 'node', stage: 'loot', node: out.node, n: out.node && R().map ? R().map.n : ui.lastN, rewards: out.rewards, replayDone: true }); return; }
  if (!c || !node) { render(); return; }
  const base = { kind: 'node', n: c.n, node, drain: out && out.drain, ruin: out && out.ruin, lie: out && out.lie };
  switch (node.type) {
    case 'fight': case 'elite': case 'echo': if (c.resolved) return render(); openModal({ ...base, stage: 'pre', odds: G.nodeOdds() }); break;
    case 'test': if (c.resolved) return render(); openModal({ ...base, stage: 'test' }); break;
    case 'rest': if (c.resolved) return render(); openModal({ ...base, stage: 'rest' }); break;
    case 'merchant': openModal({ ...base, stage: 'merchant' }); break;
    case 'treasure': case 'gather': case 'hidden': openModal({ ...base, stage: 'loot', rewards: out && out.rewards }); break;
    case 'boss': {
      const f = G.floorDef(c.n);
      if (R().cleared[c.n]) { openModal({ ...base, stage: 'pre', odds: G.nodeOdds(), boss: true }); break; }
      if (f.type === 'combat') openModal({ kind: 'floor', n: c.n, stage: 'pre', odds: G.odds(c.n) });
      else if (f.type === 'puzzle') openModal({ kind: 'floor', n: c.n, stage: 'q' });
      else openModal({ kind: 'floor', n: c.n, stage: 'choice' });
      break;
    }
  }
}

function startBattle() {
  const m = ui.modal;
  const res = m.kind === 'node' ? G.fightNode() : m.kind === 'rematch' ? G.rematch(m.n) : G.fight(m.n);
  if (!res) return;
  ui.modal = { ...m, stage: 'battle', res, rewards: res.rewards };
  ui.play = { i: 0, timer: setInterval(stepBattle, PLAY_MS) };
  renderModal();
}
const logLine = (l) => `<div class="k-${esc(l.kind)}">${esc(l.text)}</div>`;
const battleCtl = () => (ui.play ? '<button class="btn small" data-act="skip" id="skip-btn">Skip ▶▶</button>' : '<button class="btn primary block" style="justify-content:center" data-act="afterBattle" id="continue-btn">[Continue]</button>');
function unitsHtml(res, i) {
  const e = res.log[i]; const names = Object.fromEntries(res.units.map((u) => [u.id, u.name]));
  const unit = (id) => { const [hp, mx, mp, mmp, side] = e.snap[id]; return `<div class="unit ${hp <= 0 ? 'dead' : ''}"><div class="spread"><span>${esc(names[id])}</span><span class="num muted">${hp}/${mx}</span></div><div class="bar ${side === 'party' ? 'hp' : 'ehp'}"><i style="width:${pct(hp, mx)}"></i></div>${mmp ? `<div class="bar mp"><i style="width:${pct(mp, mmp)}"></i></div>` : ''}</div>`; };
  const ids = Object.keys(e.snap);
  return `<div>${ids.filter((id) => e.snap[id][4] === 'party').map(unit).join('')}</div><div>${ids.filter((id) => e.snap[id][4] === 'enemy').map(unit).join('')}</div>`;
}
// In-place playback update so the Skip button stays tappable.
function paintBattle(from) {
  const res = ui.modal.res; const i = ui.play ? ui.play.i : res.log.length - 1;
  const blog = $('#blog'); const units = $('#units'); const ctl = $('#bctl');
  if (!blog) return renderModal();
  blog.insertAdjacentHTML('beforeend', res.log.slice(from + 1, i + 1).map(logLine).join(''));
  blog.scrollTop = blog.scrollHeight;
  units.innerHTML = unitsHtml(res, i);
  if (!ui.play) ctl.innerHTML = battleCtl();
}
function stepBattle() {
  if (!ui.play || !ui.modal) return;
  const from = ui.play.i;
  ui.play.i++;
  if (ui.play.i >= ui.modal.res.log.length - 1) { ui.play.i = ui.modal.res.log.length - 1; clearInterval(ui.play.timer); ui.play = null; }
  paintBattle(from);
}
function afterBattle() {
  const m = ui.modal;
  if (m.kind === 'rematch') ui.modal = { ...m, stage: 'result' };
  else if (m.kind === 'node') {
    if (m.res.win) ui.modal = { ...m, stage: 'won' };
    else if (m.res.ejected) ui.modal = { ...m, stage: 'ejected' };
    else ui.modal = { kind: 'death' };
  } else if (m.res.win) ui.modal = { kind: 'floor', n: m.n, stage: 'result', rewards: m.rewards };
  else ui.modal = { kind: 'death' };
  render();
}

const ACTIONS = {
  poke: () => G.poke(),
  accept: () => G.accept(),
  pick: (id) => { G.pickClass(id); ui.tab = 'status'; },
  tab: (id) => { ui.tab = id; window.scrollTo(0, 0); render(); },
  feed: () => { ui.feedAll = !ui.feedAll; renderFeed(); },
  train: (k) => G.setTraining(k),
  skill: (k) => G.upgradeSkill(k),
  enter: (n) => enterFloor(+n),
  node: (id) => { const c = R().map; if (c && c.pos === id) return openNode(); ui.lastN = c && c.n; const out = G.visitNode(id); if (!out) return; openNode(out); },
  resume: () => openNode(),
  backToMap: () => { closeModal(); scrollMap(); },
  retreat: () => { if (confirm('Retreat? Your progress on this floor resets.')) { G.retreat(); render(); } },
  testAnswer: (i) => { const res = G.answerTest(+i); if (res) { ui.modal = { ...ui.modal, stage: 'testResult', res }; render(); } },
  dilemma: (i) => { const res = G.chooseDilemma(+i); if (res) { ui.modal = { ...ui.modal, stage: 'testResult', res, choice: +i }; render(); } },
  rest: (k) => { const res = G.restNode(k); if (res) { ui.modal = { ...ui.modal, stage: 'restResult', res }; render(); } },
  mbuy: (id) => { G.merchantBuy(id); renderModal(); },
  useCons: (id) => { G.useCons(id); render(); },
  craftTab: (k) => { ui.craftTab = k; render(); },
  forge: (n) => G.craftGear(+n), upgrade: (id) => G.upgradeGear(+id), brew: (id) => G.brew(id), cutKey: (n) => G.craftKey(+n),
  rematchOpen: (n) => openModal({ kind: 'rematch', n: +n, stage: 'pre', odds: G.rematchOdds(+n) }),
  skillEarly: (k) => G.unlockSkillEarly(k),
  giftOpen: (id) => openModal({ kind: 'gift', cid: id }),
  gift: (arg) => { const [cid, mat] = arg.split('|'); const res = G.giftMat(cid, mat); if (res) { ui.modal = { kind: 'gift', cid, last: { ...res, mat } }; render(); } },
  speed: (n) => { const res = G.speedClear(+n); if (res) openModal({ kind: 'floor', n: +n, stage: 'result', speed: true, rewards: res.rewards, out: ['[Memory] Your body moves before you think. Done.'] }); },
  fight: () => startBattle(),
  skip: () => { if (ui.play) { const from = ui.play.i; clearInterval(ui.play.timer); ui.play = null; paintBattle(from); } },
  afterBattle: () => afterBattle(),
  answer: (i) => {
    const m = ui.modal; const res = G.answer(m.n, +i);
    if (!res) return;
    if (res.ok) ui.modal = { kind: 'floor', n: m.n, stage: 'result', rewards: res.rewards };
    else ui.modal = { ...m, feedback: res.locked ? '[Ejected from the floor.]' : '[Wrong.]' };
    render();
  },
  choose: (id) => {
    const m = ui.modal; const res = G.choose(m.n, id);
    if (!res) return;
    if (res.fail) { ui.modal = { ...m, feedback: '[Not enough gold.]' }; renderModal(); return; }
    if (m.stage === 'post') { ui.modal = null; openModal({ kind: 'floor', n: m.n, stage: 'result', out: res.out, rewards: null }); return; }
    ui.modal = { kind: 'floor', n: m.n, stage: 'result', rewards: res.rewards, out: res.out };
    render();
  },
  post: () => { ui.modal = { kind: 'floor', n: ui.modal.n, stage: 'post' }; renderModal(); },
  farm: (n) => G.setFarm(+n),
  equip: (id) => G.equip(+id), sell: (id) => G.sell(+id), buy: (k) => G.buy(k),
  talent: (id) => G.buyTalent(id),
  askRegress: () => openModal({ kind: 'confirmRegress' }),
  regressNow: () => { ui.modal = null; const d = G.regress('choice'); ui.modal = { kind: 'regressed', data: d }; render(); },
  regressDeath: () => { ui.modal = null; const d = G.regress('death'); ui.modal = { kind: 'regressed', data: d }; render(); },
  close: () => closeModal(),
  jTab: (k) => { ui.jTab = k; render(); },
  zoneToggle: (z) => { const cur = ui.zoneOpen != null ? ui.zoneOpen : G.zoneOf(Math.min(100, R().floor)); ui.zoneOpen = cur === +z ? -1 : +z; render(); },
  farmAll: () => { ui.farmAll = !ui.farmAll; render(); },
  active: (id) => G.toggleActive(id),
  keystone: () => G.craftKeystone(),
  takeAll: () => { const rw = G.takeAll(); if (rw) { ui.modal = { ...ui.modal, took: rw }; renderModal(); } },
  ascend: () => { const d = G.ascend(); if (d && d.count) openModal({ kind: 'ascended', data: d }); else render(); },
  zoneOk: () => { ui.modal = null; G.dismissZoneIntro(); render(); },
  bless: (y) => { ui.modal = null; G.acceptBlessing(y === '1'); render(); },
  throneOpen: () => { ui.throneLater = false; openModal({ kind: 'throne' }); },
  throneLater: () => { ui.throneLater = true; closeModal(); },
  throneBack: () => { ui.seal = []; openModal({ kind: 'throne' }); },
  throne: (id) => {
    if (id === 'name') { ui.seal = []; openModal({ kind: 'throne', stage: 'seal' }); return; }
    const e = id === 'claim' ? G.claimThrone() : id === 'keystone' ? G.setKeystone() : G.refuseRegression();
    if (e) { ui.modal = { kind: 'ending' }; render(); window.scrollTo(0, 0); }
  },
  sealPick: (k) => { ui.seal = [...(ui.seal || []), k].slice(0, 5); renderModal(); },
  sealReset: () => { ui.seal = []; renderModal(); },
  sealGo: () => { const e = G.speakName(ui.seal || []); ui.seal = []; if (e) { ui.modal = { kind: 'ending' }; render(); } },
  endingGo: () => { const d = G.endingContinue(); ui.throneLater = false; ui.modal = d ? { kind: 'regressed', data: d } : null; render(); },
};

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.act];
  if (fn) { fn(el.dataset.arg); G.save(); }
});

G.onChange((what) => {
  if (what === 'log') { renderFeed(); renderTop(); return; }
  renderTop(); renderFeed(); renderPanel(); renderTabs();
  if (ui.modal && !ui.play && ui.modal.kind !== 'floor') renderModal();
  else if (!ui.modal && (R().pendingDeath || autoModal())) renderModal();
});

// ---------------- loop ----------------
let lastStruct = '';
function loop() {
  const s = S(); const now = Date.now();
  const dt = Math.min(5, (now - s.lastTick) / 1000) * G.SPEED;
  s.lastTick = now;
  G.tick(dt);
  // re-render the panel if structural values changed (e.g. level → skill buttons)
  const struct = `${R().level}|${R().sp}|${R().inv.length}|${Object.keys(M().unlocked).length}|${R().farmProg ? R().farmProg.laps : 0}`;
  if (struct !== lastStruct && !ui.modal) { lastStruct = struct; ui.quiet = true; renderPanel(); renderTabs(); renderTop(); ui.quiet = false; }
  bind();
  if (ui.modal && ui.modal.stage === 'q' && !ui.play) {
    const lk = G.lockLeft(ui.modal.n);
    if (ui.modal.locked && lk <= 0) { ui.modal.locked = false; renderModal(); } else if (lk > 0) ui.modal.locked = true;
  }
}

const offline = G.load();
if (offline) ui.modal = { kind: 'offline', data: offline };
render();
setInterval(loop, 250);
setInterval(G.save, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });
window.addEventListener('pagehide', G.save);

if (G.DEBUG) {
  window.__game = { G, ui, render, state: G.state, save: G.save, debug: G.debug };
  console.info('[debug] speed x' + G.SPEED);
}
