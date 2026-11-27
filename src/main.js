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
    <span class="res">${G.isUnlocked('tower') ? `<span>Floor <b data-bind="floor"></b></span>` : ''}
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
}

function renderPanel() {
  const el = $('#panel'); const r = R();
  if (r.phase === 'intro') el.innerHTML = introView();
  else if (r.phase === 'class') el.innerHTML = classView();
  else el.innerHTML = ({ status: statusView, train: trainView, tower: towerView, party: partyView, bag: bagView, regress: regressView }[ui.tab] || statusView)();
  bind();
}

// ---------------- views ----------------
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
    ${r.flags.blood ? '<div class="muted red">Blood Offering: -25% HP, +30% damage</div>' : ''}${r.flags.altarComp ? '<div class="muted red">Altar Offering: +40% damage</div>' : ''}
  </div>`;
  if (G.isUnlocked('skills')) {
    h += `<div class="win fade-in"><h2>[Skills]</h2><div class="muted">Skill points: <b class="gold" data-bind="sp"></b> · Earn 1 per level.</div>
      ${G.skillList().map((s) => `<div class="item"><div><div>${esc(s.def.name)} <span class="muted">Lv.${s.lvl}/5</span></div>
        <div class="muted">${s.unlocked ? `${esc(s.def.desc)} · ${s.def.cost ? `${s.def.cost} MP` : s.def.hpCost ? `${s.def.hpCost * 100}% HP` : 'free'} · CD ${s.def.cd}` : `[Locked until Lv.${s.def.lv}]`}</div></div>
        <button class="btn small" data-act="skill" data-arg="${s.key}" ${!s.unlocked || r.sp < 1 || s.lvl >= 5 ? 'disabled' : ''}>+</button></div>`).join('')}</div>`;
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

function towerView() {
  const r = R(); const fl = G.FLOORS;
  let h = `<div class="win fade-in"><h2>[The Tower]</h2>`;
  const cur = G.floorDef(r.floor);
  if (cur) {
    const notes = G.memoryNotes(cur.n);
    h += `<div class="spread"><div><div class="muted">Next test</div><div style="font-size:18px">Floor ${cur.n} — ${esc(cur.title)}</div><div class="muted">Guardian: ${esc(cur.guardian)}</div></div><span class="ftype ${cur.type}">${TYPE_LABEL[cur.type]}</span></div>
      ${notes.map((n) => `<div class="mem-line">${esc(n)}</div>`).join('')}
      <div class="row" style="margin-top:8px"><button class="btn primary" data-act="enter" data-arg="${cur.n}" id="enter-floor">[Enter Floor ${cur.n}]</button>
      ${G.canSpeedClear(cur.n) ? `<button class="btn memory" data-act="speed" data-arg="${cur.n}" id="speed-clear">[Speed Clear]</button>` : ''}</div>`;
  } else h += `<div>[Floor 13 is under construction. The System thanks you for your patience.]</div>`;
  h += `<h3>Floors</h3>`;
  for (const f of fl) {
    const known = f.n <= r.floor || G.mem(f.n);
    const st = r.cleared[f.n] ? '<span class="green">✓ cleared</span>' : r.cleared[f.n] === false ? '<span class="violet">bypassed</span>' : f.n === r.floor ? '<span class="blue">◀ current</span>' : G.mem(f.n) ? '<span class="violet">remembered</span>' : '<span class="muted">locked</span>';
    h += `<div class="floor-item"><div><span class="num muted">${String(f.n).padStart(2, '0')}</span> <span class="t">${known ? esc(f.title) : '???'}</span> ${known ? `<span class="ftype ${f.type}">${TYPE_LABEL[f.type]}</span>` : ''}</div><div class="muted">${st}</div></div>`;
    if (f.n > r.floor + 1 && !G.mem(f.n)) { h += `<div class="muted" style="padding-top:6px">…the stairs vanish into fog.</div>`; break; }
  }
  h += `</div>`;
  if (G.isUnlocked('farm')) {
    const cl = Object.keys(r.cleared).filter((k) => r.cleared[k]).map(Number);
    h += `<div class="win fade-in"><h2>[Farming]</h2><div class="muted">Pick one cleared floor to farm. Earns gold, EXP, and the odd item, even offline.</div>
      ${cl.length ? cl.map((n) => { const fr = G.farmRate(n); return `<div class="item"><div>Floor ${n} <span class="muted">· ${fr.gold.toFixed(1)} gold/s · ${fr.xp.toFixed(1)} exp/s</span></div><button class="btn small ${r.farm === n ? 'primary' : ''}" data-act="farm" data-arg="${n}" id="farm-${n}">${r.farm === n ? 'Farming' : 'Farm'}</button></div>`; }).join('') : '<div class="muted">Nothing cleared yet.</div>'}</div>`;
  }
  return h;
}

function partyView() {
  const r = R(); const m = M();
  const ids = Object.keys(r.comps);
  let h = `<div class="win fade-in"><h2>[Party]</h2><div class="muted">Companions fight beside you. Clearing floors together builds trust.</div>`;
  if (!ids.length) h += `<div class="muted">You climb alone. For now.</div>`;
  for (const id of ids) {
    const c = G.COMPANIONS[id]; const st = r.comps[id]; const lives = m.compLives[id] || 0;
    const u = G.compUnit(id);
    h += `<div class="comp ${st.gone ? 'gone' : ''}"><div class="spread"><b>${esc(c.name)}</b><span class="muted">${esc(c.role)}</span></div>
      <div class="muted">${esc(c.personality)}</div>
      ${st.gone ? `<div class="red">[${st.gone === 'betrayed' ? 'Betrayed you' : 'Sacrificed'}]</div>` : `<div class="muted num">HP ${u.hp} · ATK ${Math.round(u.atk)} · MAG ${Math.round(u.mag)} · Trust ${st.trust}</div>`}
      ${lives ? `<div class="deja">[Remnant Memory ${'●'.repeat(Math.min(lives, 3))}${'○'.repeat(Math.max(0, 3 - lives))}] ${esc(c.deja[Math.min(lives, 3) - 1])}</div><div class="muted">Past-life move: ${esc(c.pastMove.name)} (${Math.round(Math.min(0.3, lives * 0.1) * 100)}% chance per turn)</div>` : ''}
    </div>`;
  }
  return h + `</div>`;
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

function regressView() {
  const m = M(); const r = R();
  let h = `<div class="win memory fade-in"><h2>[Regression]</h2>
    <div>Die, or choose to reset, and you return to Floor 1. You keep your memories and get stronger.</div>
    <div class="stats" style="margin-top:8px"><div class="stat"><span>REGRESSIONS</span><span class="num">${m.regressions}</span></div><div class="stat"><span>RP</span><span class="num violet" data-bind="rp"></span></div>
    <div class="stat"><span>STAT BONUS</span><span class="num">x${G.metaMult().toFixed(2)}</span></div><div class="stat"><span>BEST FLOOR</span><span class="num">${m.bestFloor}</span></div></div>
    <button class="btn danger block" data-act="askRegress" id="regress-btn" style="justify-content:center;margin-top:12px">[Regress now] +${G.rpPreview()} RP</button>
    <div class="muted">RP = highest floor cleared + level/4. Each regression also gives +5% all stats and +3% training speed.</div></div>`;
  h += `<div class="win memory fade-in"><h2>[Regression Talents]</h2>${G.TALENTS.map((t) => {
    const rank = m.talents[t.id] || 0; const locked = t.req && !(m.talents[t.req] > 0); const maxed = rank >= t.max; const c = t.cost(rank);
    return `<div class="talent ${locked ? 'locked' : ''}"><div class="spread"><div><b>${esc(t.name)}</b> <span class="muted">${rank}/${t.max}</span><div class="muted">${esc(t.desc)}${locked ? ` · requires ${esc(G.TALENTS.find((x) => x.id === t.req).name)}` : ''}</div></div>
      <button class="btn small memory" data-act="talent" data-arg="${t.id}" id="talent-${t.id}" ${locked || maxed || m.rp < c ? 'disabled' : ''}>${maxed ? 'MAX' : `${c} RP`}</button></div></div>`;
  }).join('')}</div>`;
  const mems = Object.entries(m.memory);
  h += `<div class="win memory fade-in"><h2>[Memories]</h2>${mems.length ? mems.map(([n]) => `<div class="floor-item"><div>Floor ${n} — ${esc(G.floorDef(+n).title)}</div></div>${G.memoryNotes(+n).map((x) => `<div class="mem-line">${esc(x)}</div>`).join('')}`).join('') : '<div class="muted">No memories yet. That will change.</div>'}</div>`;
  return h;
}

// ---------------- modal ----------------
function openModal(m) { ui.modal = m; renderModal(); }
function closeModal() { ui.modal = null; if (ui.play) { clearInterval(ui.play.timer); ui.play = null; } renderModal(); render(); }

function renderModal() {
  const el = $('#modal');
  if (!ui.modal && R().pendingDeath) ui.modal = { kind: 'death' };
  if (ui.modal && ui.modal.kind === 'death' && !R().pendingDeath) ui.modal = null;
  if (!ui.modal) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const m = ui.modal; let h = '';
  if (m.kind === 'floor') h = floorModal(m);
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
      <div style="margin-top:8px">${st ? `• ${st}<br>` : ''}${d.gold ? `• +${G.fmt(d.gold)} gold<br>` : ''}${d.levels ? `• +${d.levels} level(s)<br>` : ''}${d.items ? `• ${d.items} item(s) found<br>` : ''}${!st && !d.gold && !d.levels ? '• Nothing. You were not training anything. The System judges you.' : ''}</div>
      <button class="btn block" data-act="close" style="justify-content:center;margin-top:12px">[Continue]</button></div>`;
  }
  el.innerHTML = `<div class="inner">${h}</div>`;
  if (ui.play) { const lg = $('.blog', el); if (lg) lg.scrollTop = lg.scrollHeight; }
  bind();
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
      <div class="muted">Dying here means regression.</div>
      <div class="row" style="margin-top:10px"><button class="btn primary" data-act="fight" id="fight-btn">[Fight]</button>
      ${G.canSpeedClear(f.n) ? `<button class="btn memory" data-act="speed" data-arg="${f.n}">[Speed Clear]</button>` : ''}
      <button class="btn" data-act="close">[Leave]</button></div></div>`;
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
      <button class="btn primary block" style="justify-content:center;margin-top:10px" data-act="${f.postChoices && !r.choicesMade[f.n] ? 'post' : 'close'}" id="result-continue">[Continue]</button></div>`;
  }
  return h;
}

// ---------------- binds (cheap per-tick updates) ----------------
const BINDS = {
  level: () => R().level, floor: () => R().floor, gold: () => G.fmt(R().gold), rp: () => M().rp, sp: () => R().sp, power: () => G.power(),
  xptext: () => `${Math.floor(R().xp)} / ${G.xpNeed(R().level)}`,
  traineta: () => { const t = R().train; if (!t.stat) return ''; const left = (G.trainNeed(t.stat) - t.prog) / G.trainSpeed() / G.SPEED; return `+1 ${G.STAT_NAMES[t.stat]} in ${Math.max(0, left).toFixed(1)}s`; },
  tspeed: () => `x${G.trainSpeed().toFixed(2)}`,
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
  });
}

// ---------------- actions ----------------
function enterFloor(n) {
  if (!G.enterFloor(n)) return;
  const f = G.floorDef(n);
  if (f.type === 'combat') openModal({ kind: 'floor', n, stage: 'pre', odds: G.odds(n) });
  else if (f.type === 'puzzle') openModal({ kind: 'floor', n, stage: 'q' });
  else openModal({ kind: 'floor', n, stage: 'choice' });
}

function startBattle() {
  const m = ui.modal; const res = G.fight(m.n);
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
  if (m.res.win) ui.modal = { kind: 'floor', n: m.n, stage: 'result', rewards: m.rewards };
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
  speed: (n) => { const res = G.speedClear(+n); if (res) openModal({ kind: 'floor', n: +n, stage: 'result', rewards: res.rewards, out: ['[Memory] Your body moves before you think. Done.'] }); },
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
  else if (!ui.modal && R().pendingDeath) renderModal();
});

// ---------------- loop ----------------
let lastStruct = '';
function loop() {
  const s = S(); const now = Date.now();
  const dt = Math.min(5, (now - s.lastTick) / 1000) * G.SPEED;
  s.lastTick = now;
  G.tick(dt);
  // re-render the panel if structural values changed (e.g. level → skill buttons)
  const struct = `${R().level}|${R().sp}|${R().inv.length}|${Object.keys(M().unlocked).length}`;
  if (struct !== lastStruct && !ui.modal) { lastStruct = struct; renderPanel(); renderTabs(); renderTop(); }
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
  window.__game = { G, ui, render, state: G.state, save: G.save };
  console.info('[debug] speed x' + G.SPEED);
}
