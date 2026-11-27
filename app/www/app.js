'use strict';
/* Богове срещу Титани (работно име) — клиент. Цялата истина е на сървъра; телефонът показва
   своя изглед и праща действия. Всички текстове са в i18n.js (BG/EN), картите са в cards.js. */

// ------------------------------------------------------------ език
const LANGS = ['bg', 'en'];
let lang = (() => { try { const l = localStorage.getItem('vk_lang'); if (LANGS.includes(l)) return l; } catch { /* ignore */ } return (navigator.language || '').toLowerCase().startsWith('bg') ? 'bg' : 'en'; })();
function t(key, p) {
  let s = (I18N[lang] && I18N[lang][key]) ?? I18N.bg[key] ?? key;
  if (p) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m));
  return s;
}
function setLang(l) { lang = l; try { localStorage.setItem('vk_lang', l); } catch { /* ignore */ } document.documentElement.lang = l; document.title = t('game'); render(); }

// ------------------------------------------------------------ роли
const ORDER = ['titan', 'apollo', 'athena', 'hades', 'hera', 'aphrodite', 'demeter', 'zeus', 'god'];
const SPECIALS = ['apollo', 'athena', 'hades', 'hera', 'aphrodite', 'demeter', 'zeus'];
const roleName = (r) => (r ? t('role.' + r) : '');
const roleCls = (r) => (r === 'titan' ? 'titans' : r === 'god' ? 'gods' : 'special');
const roleSkill = (r) => (r === 'hades' && S && S.settings.hadesRule === 'any' ? t('skill.hades.any') : t('skill.' + r));

const I = {
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3.4"/><path d="M2.5 19c.6-3.6 3.2-5.6 6.5-5.6s5.9 2 6.5 5.6z"/><circle cx="17" cy="9" r="2.6" opacity=".8"/><path d="M15.8 13.6c2.9-.3 5.1 1.4 5.7 4.6h-4.6c-.2-1.8-.6-3.3-1.1-4.6z" opacity=".8"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.6 4-7 8-7s7.2 2.4 8 7z"/></svg>',
  crown: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 11.5L21 3l-6.5 18-3.2-7.3z"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 17h16M7 17a5 5 0 0 1 10 0"/><path d="M12 6v2M5.6 9.6l1.4 1.4M18.4 9.6 17 11M3 14h2M19 14h2"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 3v6c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6z"/></svg>',
  scales: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M7 21h10M4 7h16M4 7l-2.5 6a3 3 0 0 0 5 0zM20 7l-2.5 6a3 3 0 0 0 5 0z"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 2 5 14h6l-2 8 9-12h-6z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2h4"/></svg>',
  rock: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 20l2-8 4-5 3 2 3-4 4 5 2 10z"/></svg>',
  skull: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c-4.7 0-8 3.2-8 7.6 0 2.6 1.2 4.4 3 5.5V19h2.2v-2h1.6v2h2.4v-2h1.6v2H17v-3.4c1.8-1.1 3-2.9 3-5.5 0-4.4-3.3-7.6-8-7.6z"/><circle cx="9" cy="10.5" r="1.8" fill="#0E0F12"/><circle cx="15" cy="10.5" r="1.8" fill="#0E0F12"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M13 7l-3 5h3l-2 5" stroke-linejoin="round"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.4 6.2L21 10l-5 4.3L17.5 21 12 17.3 6.5 21 8 14.3 3 10l6.6-.8z"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  flask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7 15h10"/></svg>',
  bident: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 22V9M7 3v4a5 5 0 0 0 10 0V3"/></svg>',
};

// ------------------------------------------------------------ сцена (храм под луната / зората)
function scene(kind) {
  const P = {
    night: { s1: '#1E2431', s2: '#0E0F12', m1: '#232833', m2: '#181B22', orb: '#F1E6C8', glow: 'rgba(241,230,200,.16)', orbY: 70 },
    dawn: { s1: '#C98A57', s2: '#2B2320', m1: '#5B4436', m2: '#2E2622', orb: '#FFD58A', glow: 'rgba(255,200,120,.32)', orbY: 96 },
    day: { s1: '#6F86A3', s2: '#232A35', m1: '#4E5C70', m2: '#2C3440', orb: '#FFEBB5', glow: 'rgba(255,235,181,.3)', orbY: 66 },
    dusk: { s1: '#9C4B3A', s2: '#241C22', m1: '#553543', m2: '#2E2330', orb: '#FFB37A', glow: 'rgba(255,170,120,.3)', orbY: 92 },
  }[kind] || {};
  const id = 'sk' + kind;
  const col = (x) => `<rect x="${x}" y="104" width="7" height="34" fill="#0E0F12" opacity=".92"/>`;
  return `<svg viewBox="0 0 480 160" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.s1}"/><stop offset="1" stop-color="${P.s2}"/></linearGradient>
  <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#0E0F12" stop-opacity="0"/><stop offset="1" stop-color="#0E0F12"/></linearGradient></defs>
  <rect width="480" height="160" fill="url(#${id})"/><circle cx="442" cy="${P.orbY + 14}" r="24" fill="${P.glow}"/><circle cx="442" cy="${P.orbY + 14}" r="13" fill="${P.orb}"/>
  <path d="M0 100 L70 62 L120 84 L180 40 L240 80 L300 58 L350 92 L400 104 L480 76 V160 H0Z" fill="${P.m1}"/>
  <path d="M0 126 L60 104 L130 120 L200 98 L270 116 L330 104 L400 122 L480 110 V160 H0Z" fill="${P.m2}"/>
  <g><path d="M300 104 L346 88 L392 104 Z" fill="#0E0F12" opacity=".92"/>${[304, 318, 332, 346, 360, 374].map(col).join('')}<rect x="298" y="136" width="94" height="5" fill="#0E0F12"/></g>
  <rect width="480" height="160" fill="url(#${id}f)"/></svg>`;
}

// ------------------------------------------------------------ състояние
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k) { try { return localStorage.getItem('vk_' + k); } catch { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem('vk_' + k); else localStorage.setItem('vk_' + k, v); } catch { /* ignore */ } },
};
function token() {
  let tk = LS.get('token');
  if (!tk) {
    tk = (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
    LS.set('token', tk);
  }
  return tk;
}

const BASE = (window.SERVER_URL || '').replace(/\/$/, '');
let S = null; // изгледът от сървъра
let es = null;
let offset = 0;
const ui = { sel: null, tab: 'log', phaseKey: '', total: 0, joinOpen: false, busy: false, potion: null };

async function api(path, body) {
  let r;
  try { r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token(), ...body }) }); } catch { const e = new Error(t('err.net')); e.status = 0; throw e; }
  let j = {};
  try { j = await r.json(); } catch { /* ignore */ }
  if (!r.ok) { const e = new Error(j.error ? t('err.' + j.error) : t('err.other')); e.status = r.status; e.code = j.error; throw e; }
  return j;
}
async function act(type, extra = {}) {
  if (!S) return;
  try { await api('/api/action', { code: S.code, type, ...extra }); } catch (e) { toast(e.message); }
}
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { el.hidden = true; }, 2600);
}

// ------------------------------------------------------------ връзка
function connect(code) {
  if (es) es.close();
  LS.set('code', code);
  es = new EventSource(`${BASE}/api/stream?code=${encodeURIComponent(code)}&token=${encodeURIComponent(token())}`);
  es.onopen = () => { $('#banner').hidden = true; };
  es.onmessage = (ev) => {
    const v = JSON.parse(ev.data);
    if (v.kicked) return leaveLocal();
    $('#banner').hidden = true;
    if (v.chatMsg) return onChatMsg(v.chatMsg);
    // Пълният чат идва само при свързване или нов достъп; иначе пазим наличния.
    if (!v.chat) v.chat = (S && S.chatEpoch === v.chatEpoch && S.chat) ? S.chat : {};
    setState(v);
  };
  es.onerror = () => {
    if (S) { $('#banner').textContent = t('reconnect'); $('#banner').hidden = false; }
    if (es.readyState === 2) setTimeout(() => recheck(code), 2000);
  };
}
async function recheck(code) {
  try { await api('/api/join', { code, name: LS.get('name') || '' }); connect(code); }
  catch (e) {
    if (e.status === 400 || e.status === 404) { leaveLocal(); toast(t('roomGone')); }
    else setTimeout(() => recheck(code), 3000);
  }
}
function leaveLocal() {
  if (es) es.close(); es = null; S = null;
  LS.set('code', null); $('#banner').hidden = true; closeSheet();
  history.replaceState(null, '', location.pathname);
  render();
}
function onChatMsg({ ch, m, epoch }) {
  if (!S || epoch !== S.chatEpoch) return;
  const list = ((S.chat ||= {})[ch] ||= []);
  list.push(m);
  if (list.length > 200) list.splice(0, list.length - 200);
  const main = $('#main');
  const far = main.scrollHeight - main.scrollTop - main.clientHeight > 120;
  render();
  if (far && ui.autoMain && m.from !== S.me.id) { const b = $('#newmsg'); b.textContent = t('chat.new'); b.hidden = false; }
}
function setState(v) {
  offset = v.serverNow - Date.now();
  const key = v.phase + ':' + v.round;
  if (key !== ui.phaseKey) {
    ui.phaseKey = key; ui.sel = null; ui.potion = null; ui.q = '';
    ui.total = v.phaseEndsAt ? v.phaseEndsAt - v.serverNow : 0;
    if (v.phase === 'lobby' || v.phase === 'end') ui.tab = 'log';
  }
  S = v;
  render();
}

// ------------------------------------------------------------ рендер на блокове
const mounted = { main: { layout: '', cache: new Map() }, foot: { layout: '', cache: new Map() }, top: { layout: '', cache: new Map() } };
function mount(where, blocks) {
  const el = $('#' + where); const m = mounted[where];
  const layout = lang + '|' + blocks.map((b) => b[0]).join('|');
  const nearBottom = where === 'main' && el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  const keep = {};
  el.querySelectorAll('.autoscroll').forEach((a) => { keep[a.dataset.k] = a.scrollHeight - a.scrollTop - a.clientHeight < 60; });
  if (layout !== m.layout) {
    el.innerHTML = blocks.map(([k, h]) => `<div data-b="${k}">${h}</div>`).join('');
    m.layout = layout; m.cache = new Map(blocks);
    if (where === 'main') el.scrollTop = ui.autoMain ? el.scrollHeight : 0;
    el.querySelectorAll('.autoscroll').forEach((a) => { a.scrollTop = a.scrollHeight; });
  } else {
    for (const [k, h] of blocks) {
      if (m.cache.get(k) === h) continue;
      m.cache.set(k, h);
      const b = el.querySelector(`[data-b="${k}"]`);
      if (b) b.innerHTML = h;
    }
    el.querySelectorAll('.autoscroll').forEach((a) => { if (keep[a.dataset.k] !== false) a.scrollTop = a.scrollHeight; });
    if (where === 'main' && ui.autoMain && nearBottom) el.scrollTop = el.scrollHeight;
  }
}

function header({ title, icon, timer = false, sky = 'night', home = false }) {
  document.body.className = 'sky-' + sky;
  if (home) return '<div class="scene" style="height:0"></div>';
  return `<div class="scene">${scene(sky)}</div>
    <div class="topbar">
      <button class="iconbtn" data-act="menu" aria-label="${esc(t('menu'))}">${I.menu}</button>
      <div class="logo">${esc(t('game'))}</div>
      <button class="iconbtn" data-act="players" aria-label="${esc(t('players'))}">${I.users}</button>
    </div>
    <div class="phasebar">
      <div class="plaque-wrap"><div class="plaque">${icon ? `<span class="pi">${I[icon]}</span>` : ''}${esc(title)}</div></div>
      ${timer ? `<div class="timer" id="tmr">${I.clock}<span>--:--</span></div><div class="progress"><i id="prog" style="width:100%"></i></div>` : ''}
    </div>`;
}

function render() {
  ui.autoMain = false;
  let view;
  if (!S) view = homeView();
  else if (S.phase === 'lobby') view = lobbyView();
  else if (S.phase === 'roles') view = rolesView();
  else if (S.phase === 'end') view = endView();
  else if (S.phase === 'morning') view = morningView();
  else if (S.phase === 'voteResult') view = voteResultView();
  else if (S.phase === 'shot') view = shotView();
  else if (S.phase === 'hades') view = hadesView();
  else if (!S.me.alive) view = spectatorView();
  else if (S.phase === 'night' || S.phase === 'potion') view = nightView();
  else if (S.phase === 'day') view = dayView();
  else if (S.phase === 'nominate') view = nominateView();
  else if (S.phase === 'vote') view = voteView();
  mount('top', [['h', view.top]]);
  mount('main', view.main);
  mount('foot', view.foot || []);
  tick();
}

// ------------------------------------------------------------ общи парчета
const alivePlayers = () => S.players.filter((p) => p.alive);
const hhmm = (ts) => new Date(ts).toLocaleTimeString(lang === 'bg' ? 'bg-BG' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
const nameplate = (role) => `<div class="cname ${role === 'titan' ? 'ember' : ''}">${esc(roleName(role))}</div>`;

function cardHtml(role, extra = '') {
  return `<div class="cardwrap">
    <div class="card" data-hold tabindex="0" role="button" aria-label="${esc(t('card.hold'))}"><div class="back">${cardBack()}</div><div class="face">${cardArt(role)}${nameplate(role)}</div></div>
    <div class="hold-hint">${esc(t('card.hold'))}</div>
    <div class="reveal-info"><b>${esc(roleName(role))}</b><div class="small">${esc(roleSkill(role))}</div>${extra}</div>
  </div>`;
}
const faceCard = (role, small = true) => `<div class="cardwrap"><div class="card ${small ? 'small' : ''} show"><div class="face">${cardArt(role)}${nameplate(role)}</div></div></div>`;
function privateNotes() {
  let h = '';
  if (S.me.role === 'titan') {
    const m = S.players.filter((p) => p.role === 'titan' && p.id !== S.me.id).map((p) => p.name);
    h += `<div class="small note-gold">${m.length ? esc(t('card.allies', { names: m.join(', ') })) : esc(t('card.alone'))}</div>`;
  }
  if (S.lover) h += `<div class="small note-love">${esc(t('card.bound', { name: S.lover }))}</div>`;
  if (S.me.role === 'aphrodite' && S.lovers) h += `<div class="small note-love">${esc(t('card.pair', { a: S.lovers[0], b: S.lovers[1] }))}</div>`;
  return h;
}
function chatList(msgs, k, cls = '') {
  const body = msgs && msgs.length
    ? msgs.map((m) => `<div class="msg ${m.from === S.me.id ? 'mine' : ''} ${m.from !== S.me.id && m.text.toLowerCase().includes(S.me.name.toLowerCase()) ? 'mention' : ''}"><span class="who">${esc(m.name)}</span><span class="tx">${esc(m.text)}</span><span class="tm">${hhmm(m.t)}</span></div>`).join('')
    : `<div class="chat-empty">${esc(t('noMsgs'))}</div>`;
  return `<div class="chat ${cls} ${cls ? 'autoscroll' : ''}" data-k="${k}">${body}</div>`;
}
const chatBar = (ch, ph) => {
  const slow = ch === 'day' && S && S.slow;
  return `${slow ? `<div class="slow-note">${esc(t('chat.slow', { s: S.slow.cooldown, n: S.slow.max }))} <span id="cnt-day"></span></div>` : ''}<form class="chatbar" data-chat="${ch}"><input class="input" name="t" maxlength="${slow ? S.slow.max : 300}" autocomplete="off" enterkeyhint="send" placeholder="${esc(ph || t('chatPh'))}" id="in-${ch}"><button type="submit" aria-label="send" id="send-${ch}">${I.send}</button></form>`;
};
const done = (txt) => `<div class="done">${I.check}${esc(txt)}</div>`;
const cardBtn = `<button class="iconbtn" data-act="mycard" aria-label="${esc(t('card.mine'))}">${I.card}</button>`;
const bigQ = (icon, txt) => `<div class="big-q"><span class="qi">${I[icon]}</span> ${esc(txt)}</div>`;

const searchBox = (n) => (n > 12 ? `<input class="input search" id="q" type="search" placeholder="${esc(t('searchPh'))}" autocomplete="off" value="${esc(ui.q || '')}">` : '');
const matchQ = (p) => !ui.q || p.name.toLowerCase().includes(ui.q.toLowerCase());
function pickList(list, { mine = null, disabledIds = [], marks = {}, subs = {} } = {}) {
  const locked = !!mine;
  return `<div class="pick">${list.filter((p) => matchQ(p) || (mine || ui.sel) === p.id).map((p) => {
    const sel = Array.isArray(ui.sel) ? ui.sel.includes(p.id) : (mine || ui.sel) === p.id;
    const dis = locked || disabledIds.includes(p.id);
    return `<button data-pick="${p.id}" class="${sel ? 'sel' : ''}" aria-pressed="${sel}" ${dis ? 'disabled' : ''}>
      <span class="av">${I.user}</span><span class="nm">${esc(p.name)}${p.id === S.me.id ? ' ' + esc(t('lobby.you')) : ''}
      ${subs[p.id] ? `<div class="sub">${esc(subs[p.id])}</div>` : ''}${marks[p.name] ? `<div class="marks">◆ ${esc(marks[p.name].join(', '))}</div>` : ''}</span>
      <span class="radio"></span></button>`;
  }).join('')}</div>`;
}
const langChips = () => `<div class="chips">${LANGS.map((l) => `<button class="chip ${lang === l ? 'on' : ''}" data-lang="${l}">${l.toUpperCase()}</button>`).join('')}</div>`;

// ------------------------------------------------------------ екрани
function homeView() {
  const pre = new URLSearchParams(location.search).get('c') || '';
  if (pre) ui.joinOpen = true;
  const name = LS.get('name') || '';
  return {
    top: header({ home: true, sky: 'night' }),
    main: [['home', `
      <div class="home-hero">${scene('night')}<div class="logo big">${esc(t('game'))}</div><div class="home-lang">${langChips()}</div></div>
      <div class="orn"><span>◆</span></div>
      <div class="panel">
        <label class="field"><span>${esc(t('home.name'))}</span><input class="input" id="nm" maxlength="18" value="${esc(name)}" placeholder="${esc(t('home.namePh'))}" autocomplete="nickname"></label>
        <div id="joinbox" ${ui.joinOpen ? '' : 'hidden'}>
          <label class="field"><span>${esc(t('home.code'))}</span><input class="input code" id="cd" maxlength="4" value="${esc(pre.toUpperCase())}" placeholder="K5DQ" autocapitalize="characters" autocomplete="off"></label>
        </div>
      </div>
      <div class="panel howto"><h3>${esc(t('home.how'))}</h3><ol>
        ${[1, 2, 3, 4, 5].map((i) => `<li>${esc(t('home.how' + i))}</li>`).join('')}
      </ol></div>`]],
    foot: [['f', ui.joinOpen
      ? `<button class="btn" data-act="join">${esc(t('home.join'))}</button><button class="linkbtn" data-act="toggleJoin">${esc(t('home.back'))}</button>`
      : `<button class="btn" data-act="create">${esc(t('home.create'))}</button><button class="btn sec" data-act="toggleJoin">${esc(t('home.joinCode'))}</button>`]],
  };
}

function lobbyView() {
  const host = S.me.isHost; const s = S.settings; const n = S.players.length;
  const dis = host ? '' : 'aria-disabled="true"';
  const chips = (key, vals, label) => vals.map((v) => `<button class="chip ${s[key] === v ? 'on' : ''}" data-set="${key}" data-val="${v}">${label(v)}</button>`).join('');
  const comp = ORDER.filter((r) => S.composition[r]).map((r) => `<span class="badge ${roleCls(r)}">${esc(roleName(r))}${S.composition[r] > 1 ? ' ×' + S.composition[r] : ''}</span>`).join(' ');
  const b = S.balance;
  const bal = b <= -3 ? ['bal.titans', 'titans'] : b >= 5 ? ['bal.gods', 'gods'] : ['bal.even', 'special'];
  const custom = s.mode === 'custom';
  const val = (r) => { const v = S.values[r]; return `${v > 0 ? '+' : ''}${v}`; };
  const tNow = Math.min(s.titans, S.maxTitans);
  const roleRows = custom ? `
    <div class="set" ${dis}><span>${esc(t('lobby.titans'))}</span><div class="stepper"><button data-set="titans" data-val="${Math.max(1, tNow - 1)}" aria-label="−">−</button><b class="stepv">${tNow}</b><button data-set="titans" data-val="${Math.min(S.maxTitans, tNow + 1)}" aria-label="+">+</button></div></div>
    ${SPECIALS.map((r) => `<div class="set" ${dis}><span>${esc(roleName(r))} <span class="small muted">(${val(r)})</span>${r === 'demeter' ? `<div class="small muted">${esc(t('lobby.needHades'))}</div>` : ''}</span><button class="toggle ${s.roles[r] ? 'on' : ''}" data-role="${r}" aria-label="${esc(roleName(r))}"></button></div>`).join('')}
    <div class="foot-note">${esc(t('lobby.rest'))}</div>` : '';
  return {
    top: header({ title: t('ph.lobby'), sky: 'night' }),
    main: [
      ['code', `<div class="panel"><div class="center muted">${esc(t('lobby.code'))}</div><div class="codebox" style="margin-top:6px"><div class="code">${esc(S.code)}</div><button class="iconbtn" data-act="copy" aria-label="copy">${I.copy}</button></div>
        <button class="linkbtn" data-act="share">${esc(t('lobby.share'))}</button></div>`],
      ['players-h', `<div class="panel"><h3>${esc(t('lobby.players', { n, max: S.maxPlayers }))}</h3>${n > 20 ? searchBox(n) : ''}</div>`],
      ['players', `<div class="panel tight">${n > 12
        ? `<div class="namegrid">${S.players.filter(matchQ).map((p) => `<span class="nchip ${p.connected ? '' : 'off'} ${p.id === S.me.id ? 'me' : ''}">${p.isHost ? `<span class="crown sm">${I.crown}</span>` : ''}${esc(p.name)}</span>`).join('')}</div>`
        : `<div class="rows">${S.players.map((p) => `
        <div class="row ${p.connected ? '' : 'off'}"><span class="av">${I.user}</span><span class="nm">${esc(p.name)}${p.id === S.me.id ? ` <span class="tag">${esc(t('lobby.you'))}</span>` : ''}</span>${p.isHost ? `<span class="crown">${I.crown}</span>` : ''}</div>`).join('')}</div>`}</div>`],
      ['comp', `<div class="panel"><h3>${esc(t('lobby.cards'))}${host ? '' : ` <span class="small muted">${esc(t('lobby.hostPicks'))}</span>`}</h3>
        <div class="set" ${dis}><span>${esc(t('lobby.mode'))}</span><div class="chips"><button class="chip ${custom ? '' : 'on'}" data-set="mode" data-val="auto">${esc(t('lobby.auto'))}</button><button class="chip ${custom ? 'on' : ''}" data-set="mode" data-val="custom">${esc(t('lobby.custom'))}</button></div></div>
        ${roleRows}
        <div class="tally" style="margin-top:10px">${comp}</div>
        <div class="center small" style="margin-top:8px">${esc(t('lobby.balance'))}: <span class="badge ${bal[1]}">${b > 0 ? '+' : ''}${b} · ${esc(t(bal[0]))}</span></div>
        ${custom ? '' : `<div class="foot-note">${esc(t('lobby.autoNote'))}</div>`}
        ${S.previewFor && S.previewFor > n ? `<div class="foot-note">${esc(t('lobby.preview', { n: S.previewFor }))}</div>` : ''}
        ${Math.max(n, S.previewFor || 0) >= S.bigAt ? `<div class="foot-note note-gold">${esc(t('lobby.big', { n: S.bigAt }))}</div>` : ''}
        ${n <= 5 ? `<div class="foot-note">${esc(t('lobby.quiet'))}</div>` : ''}</div>`],
      ['hades', S.composition.hades ? `<div class="panel"><h3>${esc(t('lobby.hades'))}</h3>
        <div class="set" ${dis}><span></span><div class="chips"><button class="chip ${s.hadesRule === 'titans' ? 'on' : ''}" data-set="hadesRule" data-val="titans">${esc(t('lobby.hadesTitans'))}</button><button class="chip ${s.hadesRule === 'any' ? 'on' : ''}" data-set="hadesRule" data-val="any">${esc(t('lobby.hadesAny'))}</button></div></div>
        <div class="foot-note">${esc(t(s.hadesRule === 'any' ? 'lobby.hadesAnyNote' : 'lobby.hadesTitansNote'))}</div></div>` : ''],
      ['settings', `<div class="panel"><h3>${esc(t('lobby.time'))}</h3>
        <div class="set" ${dis}><span>${esc(t('lobby.day'))}</span><div class="chips">${chips('dayTime', [60, 120, 180, 300], (v) => esc(t('min', { n: v / 60 })))}</div></div>
        <div class="set" ${dis}><span>${esc(t('lobby.night'))}</span><div class="chips">${chips('nightTime', [30, 45, 60, 90], (v) => esc(t('sec', { n: v })))}</div></div>
        <div class="set" ${dis}><span>${esc(t('lobby.vote'))}</span><div class="chips">${chips('voteTime', [30, 40, 60], (v) => esc(t('sec', { n: v })))}</div></div>
      </div>`],
    ],
    foot: [['f', `${host
      ? `<button class="btn" data-act="start" ${n < S.minPlayers ? 'disabled' : ''}>${esc(t('lobby.start'))}</button>${n < S.minPlayers ? `<div class="foot-note">${esc(t('lobby.needPlayers', { n: S.minPlayers }))}</div>` : ''}`
      : `<div class="done">${esc(t('lobby.wait'))}</div>`}<button class="linkbtn" data-act="exit">${esc(t('menu.leave'))}</button>`]],
  };
}

function rolesView() {
  const readyN = S.players.filter((p) => p.ready).length; const all = S.players.length;
  return {
    top: header({ title: t('ph.card'), timer: true, sky: 'night' }),
    main: [['card', cardHtml(S.me.role, privateNotes())]],
    foot: [['f', S.me.ready
      ? `${done(t('card.youReady', { a: readyN, b: all }))}<div class="foot-note">${esc(t('card.nightSoon'))}</div>`
      : `<button class="btn" data-act="ready">${esc(t('card.ready'))}</button><div class="foot-note">${esc(t('card.readyN', { a: readyN, b: all }))}</div>`]],
  };
}

function nightView() {
  const role = S.me.role;
  const heraStep = S.phase === 'potion';
  const top = header({ title: t('ph.night'), icon: 'moon', timer: true, sky: 'night' });
  const lockedPick = S.myPick || (heraStep ? 'none' : null);
  const confirmFoot = () => [['f', `<div class="foot-row">${cardBtn}${S.myPick ? done(t('picked')) : heraStep ? done(t('nightGoesOn')) : `<button class="btn" data-act="night" ${ui.sel ? '' : 'disabled'}>${esc(t('confirm'))}</button>`}</div>`]];
  const sleep = (extra = '') => ({
    top,
    main: [['sleep', `<div class="bigicon moon"></div><div class="ribbon">${esc(t('n.sleep'))}</div><p class="lead">${esc(t('n.sleepLead'))}</p>${extra}<p class="center muted small">${esc(t('n.dontReveal'))}</p>`]],
    foot: [['f', `<button class="btn sec slim" data-act="mycard">${esc(t('card.mine'))}</button>`]],
  });
  const love = S.lover ? `<p class="center small note-love">${esc(t('card.bound', { name: S.lover }))}</p>` : '';

  if (role === 'titan') {
    const allies = S.players.filter((p) => p.role === 'titan' && p.id !== S.me.id).map((p) => p.name);
    const head = `<div class="center small muted">${allies.length ? esc(t('n.allies', { names: allies.join(', ') })) : esc(t('n.alone'))}${S.lover ? ` · <span class="note-love">${esc(S.lover)}</span>` : ''}</div>`;
    const chatPanel = `<div class="panel"><h3 class="left"><span class="qi sm">${I.rock}</span> ${esc(t('n.titanChat'))}</h3>${chatList(S.chat.titans, 'w', 'titanchat')}</div>`;
    if (S.quietNight) {
      return {
        top,
        main: [['mates', head], ['wchat', chatPanel], ['wbar', allies.length ? chatBar('titans', t('n.titanChatPh')) : ''], ['q', `<div class="panel center"><p class="lead">${esc(t('n.quietTitan'))}</p></div>`]],
        foot: [['f', `<div class="foot-row">${cardBtn}${done(t('nightGoesOn'))}</div>`]],
      };
    }
    const targets = alivePlayers().filter((p) => p.role !== 'titan');
    const marks = {};
    for (const [w, tg] of Object.entries(S.titanVotes || {})) (marks[tg] ||= []).push(w);
    return {
      top,
      main: [
        ['mates', head], ['wchat', chatPanel], ['wbar', allies.length ? chatBar('titans', t('n.titanChatPh')) : ''],
        ['search', searchBox(targets.length)],
        ['pick', `<div class="panel"><h3>${esc(t('n.attack'))}</h3>${pickList(targets, { mine: lockedPick, marks })}
          <div class="foot-note">${S.attacks > 1 && !heraStep ? esc(t('n.attacks', { k: S.attacks })) + ' ' : ''}${esc(t(heraStep ? 'n.chosen' : 'n.majority'))}</div></div>`],
      ],
      foot: confirmFoot(),
    };
  }
  if (role === 'apollo') {
    const res = (S.apolloResults || []).slice().reverse();
    const last = S.myPick && res[0] && res[0].round === S.round ? res[0] : null;
    const verdict = (r) => `<span class="badge ${r.titan ? 'titans' : 'gods'}">${esc(t(r.titan ? 'n.isTitan' : 'n.notTitan'))}</span>`;
    return {
      top,
      main: [
        ['q', bigQ('eye', t('n.apollo'))],
        ['res-now', last ? `<div class="panel center"><div class="lead"><b>${esc(last.name)}</b> ${verdict(last)}</div></div>` : ''],
        ['pick', pickList(alivePlayers().filter((p) => p.id !== S.me.id), { mine: lockedPick })],
        ['res', res.length ? `<div class="panel"><h3>${esc(t('n.checks'))}</h3><div class="votes">${res.map((r) => `<div class="v"><span>${esc(t('n.nightN', { r: r.round }))}: ${esc(r.name)}</span>${verdict(r)}</div>`).join('')}</div></div>` : ''],
        ['love', love],
      ],
      foot: confirmFoot(),
    };
  }
  if (role === 'athena') {
    const subs = {}; if (S.lastProtect) subs[S.lastProtect] = t('n.lastNight');
    return {
      top,
      main: [['q', bigQ('shield', t('n.athena'))], ['pick', pickList(alivePlayers(), { mine: lockedPick, disabledIds: S.lastProtect ? [S.lastProtect] : [], subs })], ['love', love]],
      foot: confirmFoot(),
    };
  }
  if (role === 'aphrodite' && S.aphroditeTurn) {
    if (S.myPick) {
      const [a, b] = S.lovers || ['', ''];
      return { ...sleep(), main: [['c', `<div class="bigicon"></div><div class="ribbon">${esc(t('n.bound'))}</div><p class="lead">${esc(t('n.boundLead', { a, b }))}</p><p class="center muted small">${esc(t('n.boundNote'))}</p>`]] };
    }
    const sel = Array.isArray(ui.sel) ? ui.sel : [];
    return {
      top,
      main: [['q', bigQ('link', t('n.aphrodite'))], ['hint', `<p class="center muted small">${esc(t('n.pickTwo', { n: sel.length }))}</p>`], ['pick', pickList(alivePlayers())]],
      foot: [['f', `<div class="foot-row">${cardBtn}<button class="btn" data-act="aphrodite" ${sel.length === 2 ? '' : 'disabled'}>${esc(t('confirm'))}</button></div>`]],
    };
  }
  if (role === 'hera') {
    if (!heraStep) return sleep(`<p class="center small note-gold">${esc(t('n.heraLater'))}</p>${love}`);
    const h = S.hera || {};
    if (h.done) return { ...sleep(), main: [['w', `<div class="bigicon moon"></div><div class="ribbon">${esc(t('n.done'))}</div><p class="lead">${esc(t('picked'))}</p>`]] };
    const st = ui.potion || (ui.potion = { save: null, poison: null });
    const vs = h.victims || [];
    let victimHtml;
    if (!vs.length) victimHtml = `<div class="lead">${esc(t('n.noVictim'))}</div>`;
    else if (vs.length === 1) {
      victimHtml = `<div class="lead">${esc(t('n.attacked', { name: vs[0].name }))}</div>${h.heal ? `<button class="btn ${st.save ? '' : 'sec'} slim" data-save="${vs[0].id}" style="margin-top:8px">${esc(t(st.save ? 'n.saving' : 'n.save'))}</button>` : `<div class="muted small">${esc(t('n.healUsed'))}</div>`}`;
    } else {
      victimHtml = `<div class="lead">${esc(t('n.attackedMany'))}</div>${h.heal ? `<div class="small muted" style="margin:6px 0">${esc(t('n.saveWho'))}</div><div class="pick">${vs.map((v) => `<button data-save="${v.id}" class="${st.save === v.id ? 'sel' : ''}" aria-pressed="${st.save === v.id}"><span class="av">${I.shield}</span><span class="nm">${esc(v.name)}</span><span class="radio"></span></button>`).join('')}</div>` : `<div class="rows">${vs.map((v) => `<div class="row"><span class="nm">${esc(v.name)}</span></div>`).join('')}</div><div class="muted small">${esc(t('n.healUsed'))}</div>`}`;
    }
    return {
      top,
      main: [
        ['q', bigQ('flask', t('n.hera'))],
        ['victim', `<div class="panel center">${victimHtml}</div>`],
        ['poison', h.poison
          ? `<div class="panel"><h3>${esc(t('n.poison'))}</h3><div class="pick">${alivePlayers().filter((p) => p.id !== S.me.id).map((p) => `<button data-poison="${p.id}" class="${st.poison === p.id ? 'sel' : ''}"><span class="av">${I.skull}</span><span class="nm">${esc(p.name)}</span><span class="radio"></span></button>`).join('')}</div></div>`
          : `<div class="center muted small">${esc(t('n.poisonUsed'))}</div>`],
      ],
      foot: [['f', `<div class="foot-row">${cardBtn}<button class="btn" data-act="potion">${esc(t(st.save || st.poison ? 'confirm' : 'n.nothing'))}</button></div>`]],
    };
  }
  if (role === 'aphrodite' && S.lovers) return sleep(`<p class="center small note-love">${esc(t('card.pair', { a: S.lovers[0], b: S.lovers[1] }))}</p>`);
  return sleep(love);
}

function deathsHtml(deaths, skipId) {
  const rest = deaths.filter((d) => d.id !== skipId);
  if (!rest.length) return '';
  return `<div class="panel"><div class="rows">${rest.map((d) => `<div class="row dead"><span class="av">${d.cause === 'love' ? I.link : I.skull}</span><span class="nm">${esc(d.name)}${d.cause === 'love' ? ` <span class="tag">${esc(t('m.love'))}</span>` : d.cause === 'left' ? ` <span class="tag">${esc(t('m.left'))}</span>` : ''}</span><span class="badge ${roleCls(d.role)}">${esc(roleName(d.role))}</span></div>`).join('')}</div></div>`;
}

function morningView() {
  const m = S.morning || { deaths: [] };
  const ds = m.deaths || [];
  const meDead = ds.some((d) => d.id === S.me.id);
  let body;
  if (!ds.length) body = `<div class="ribbon">${esc(t('m.none'))}</div><div class="bigicon"></div><p class="lead">${esc(t(m.quietNight ? 'm.quiet' : 'm.noneLead'))}</p>`;
  else if (ds.length === 1) {
    const d = ds[0];
    body = `<div class="ribbon">${esc(d.id === S.me.id ? t('m.youFell') : t('m.fell', { name: d.name }))}</div>${faceCard(d.role)}<p class="lead">${esc(t('m.roleWas', { name: d.name, role: roleName(d.role) }))}</p>`;
  } else {
    body = `<div class="ribbon">${esc(t('m.many', { n: ds.length }))}</div><div class="cardrow">${ds.slice(0, 2).map((d) => faceCard(d.role)).join('')}</div>${deathsHtml(ds)}`;
  }
  const bond = m.round === 1 && S.lover && !meDead ? `<div class="panel center love-panel">${esc(t('m.boundYou', { name: S.lover }))}</div>` : '';
  return {
    top: header({ title: t('ph.morning'), icon: 'sun', timer: true, sky: 'dawn' }),
    main: [['m', body + (meDead ? `<p class="center muted">${esc(t('m.nowWatch'))}</p>` : '') + bond]],
    foot: [['f', `<div class="foot-note">${esc(t('m.soon'))}</div>`]],
  };
}

function dayView() {
  ui.autoMain = true;
  const al = alivePlayers(); const readyN = al.filter((p) => p.ready).length;
  return {
    top: header({ title: t('ph.day', { r: S.round }), icon: 'sun', timer: true, sky: 'day' }),
    main: [['chat', chatList(S.chat.day, 'd')]],
    foot: [
      ['bar', chatBar('day')],
      ['rd', `<div style="height:10px"></div>${S.me.ready
        ? `<button class="btn sec slim" data-act="ready">${esc(t('d.isReady', { a: readyN, b: al.length }))}</button>`
        : `<button class="btn red slim" data-act="ready">${esc(t('d.ready', { a: readyN, b: al.length }))}</button>`}`],
    ],
  };
}

function nominateView() {
  const al = alivePlayers(); const n = al.filter((p) => p.voted).length;
  const list = al.filter((p) => p.id !== S.me.id);
  return {
    top: header({ title: t('ph.nominate'), icon: 'scales', timer: true, sky: 'dusk' }),
    main: [['q', `<p class="lead">${esc(t('nm.pick'))}</p>`], ['search', searchBox(list.length)], ['pick', pickList(list, { mine: S.myNom })]],
    foot: [['f', `${S.myNom ? done(t('nm.done')) : `<button class="btn red" data-act="nominate" ${ui.sel ? '' : 'disabled'}>${esc(t('nm.go'))}</button>`}
      <div class="foot-note">${esc(t('nm.count', { a: n, b: al.length, n: 6 }))}</div>`]],
  };
}

function voteView() {
  const al = alivePlayers(); const votedN = al.filter((p) => p.voted).length;
  const pool = (S.ballot ? al.filter((p) => S.ballot.includes(p.id)) : al).filter((p) => p.id !== S.me.id);
  const m = S.big ? Math.max(1, Math.ceil(al.length / S.bigAt)) : 1;
  const counts = {}; (S.nomTally || []).forEach((x) => { counts[x.name] = x.count; });
  const subs = {}; if (S.ballot) pool.forEach((p) => { if (counts[p.name]) subs[p.id] = `◆ ${counts[p.name]}`; });
  return {
    top: header({ title: t('ph.vote'), icon: 'scales', timer: true, sky: 'dusk' }),
    main: [['q', `<p class="lead">${esc(t('v.pick'))}</p>${S.ballot ? `<div class="center small note-gold">${esc(t('v.ballot'))}</div>` : ''}`], ['search', searchBox(pool.length)], ['pick', pickList(pool, { mine: S.myVote, subs })]],
    foot: [['f', `${S.myVote ? done(t('v.done')) : `<button class="btn red" data-act="vote" ${ui.sel ? '' : 'disabled'}>${esc(t('v.vote'))}</button>`}
      <div class="foot-note">${esc(m > 1 ? t('v.countBig', { a: votedN, b: al.length, m }) : t('v.count', { a: votedN, b: al.length }))}</div>`]],
  };
}

function voteResultView() {
  const r = S.voteReveal || { votes: [], tally: [], outs: [] };
  const outs = r.outs || [];
  const o = outs.length === 1 ? outs[0] : null;
  return {
    top: header({ title: t('ph.result'), icon: 'scales', timer: true, sky: 'dusk' }),
    main: [
      ['res', o
        ? `<div class="ribbon">${esc(o.id === S.me.id ? t('r.youOut') : t('r.out', { name: o.name }))}</div>${faceCard(o.role)}<p class="lead">${esc(t('r.was', { name: o.name, role: roleName(o.role) }))}</p>${r.zeusBreak ? `<p class="center small note-gold">${esc(t('r.zeus'))}</p>` : ''}${deathsHtml(r.deaths || [], o.id)}`
        : outs.length > 1
          ? `<div class="ribbon">${esc(t('r.outMany', { n: outs.length }))}</div><div class="cardrow">${outs.slice(0, 2).map((x) => faceCard(x.role)).join('')}</div>${r.zeusBreak ? `<p class="center small note-gold">${esc(t('r.zeus'))}</p>` : ''}${deathsHtml(r.deaths || [])}`
          : `<div class="ribbon">${esc(t(r.tie ? 'r.tie' : 'r.noVotes'))}</div><p class="lead">${esc(t('r.nobody'))}</p>${deathsHtml(r.deaths || [])}`],
      ['votes', `<div class="panel"><h3>${esc(t('r.votes'))}</h3>${r.tally.length ? `<div class="tally">${r.tally.map((x) => `<span class="badge gods">${esc(x.name)}: ${x.count}</span>`).join('')}</div><hr class="orn-line">` : ''}
        <div class="votes">${r.votes.length ? r.votes.map((v) => `<div class="v"><span>${esc(v.voter)}</span><span>→ ${esc(v.target)}</span></div>`).join('') : `<div class="chat-empty">${esc(t('r.nobodyVoted'))}</div>`}</div></div>`],
    ],
    foot: [['f', `<div class="foot-note">${esc(t('m.soon'))}</div>`]],
  };
}

function hadesView() {
  const h = S.hades || {};
  const top = header({ title: t('ph.hades'), icon: 'bident', timer: true, sky: 'dusk' });
  if (h.id === S.me.id) {
    return {
      top,
      main: [['q', `<div class="big-q">${esc(t('h.lead'))}</div><p class="center muted">${esc(t('h.who'))}</p>`], ['pick', pickList(alivePlayers().filter((p) => p.id !== S.me.id))]],
      foot: [['f', `<button class="btn red" data-act="shoot" ${ui.sel ? '' : 'disabled'}>${esc(t('h.go'))}</button><div class="foot-note">${esc(t('h.timeout'))}</div>`]],
    };
  }
  return { top, main: [['h', `${faceCard('hades')}<div class="ribbon">${esc(t('h.aiming', { name: h.name }))}</div><p class="lead">${esc(t('h.aimingLead', { name: h.name }))}</p>`]] };
}

function shotView() {
  const r = S.shot || { deaths: [] };
  const tg = r.target;
  return {
    top: header({ title: t('ph.shot'), icon: 'bident', timer: true, sky: 'dusk' }),
    main: [['s', tg
      ? `<div class="ribbon">${esc(tg.id === S.me.id ? t('s.tookYou') : t('s.took', { name: tg.name }))}</div>${faceCard(tg.role)}<p class="lead">${esc(t('r.was', { name: tg.name, role: roleName(tg.role) }))}</p>${deathsHtml(r.deaths, tg.id)}`
      : `<div class="ribbon">${esc(t('s.none'))}</div><p class="lead">${esc(t('s.noneLead', { name: r.hades }))}</p>`]],
    foot: [['f', `<div class="foot-note">${esc(t('m.soon'))}</div>`]],
  };
}

function logLine(e) {
  const comp = (c) => ORDER.filter((r) => c[r]).map((r) => `${roleName(r)}${c[r] > 1 ? ' ×' + c[r] : ''}`).join(', ');
  switch (e.e) {
    case 'start': return ['card', t('log.start'), t('log.startT', { n: e.n, comp: comp(e.comp || {}) })];
    case 'night': return ['moon', t('log.night', { r: e.r }), t('log.nightT')];
    case 'quiet': return ['sun', t('log.quiet'), t('log.quietT')];
    case 'day': return ['sun', t('log.day', { r: e.r }), t('log.dayT')];
    case 'death': return [e.cause === 'vote' || e.cause === 'left' ? 'scales' : e.cause === 'love' ? 'link' : e.cause === 'shot' ? 'bident' : 'skull', t('log.death', { name: e.name }), `${t('log.c.' + e.cause)} ${t('log.was', { role: roleName(e.role) })}`];
    case 'voteNone': return ['scales', t('log.vote'), t(e.tie ? 'log.tie' : 'log.noVote')];
    case 'shotNone': return ['bident', t('ph.hades'), t('log.shotNone', { name: e.name })];
    case 'end': return ['star', t('e.' + e.winner), ''];
    default: return ['star', '', ''];
  }
}
function logHtml(log) {
  return `<div class="log">${log.slice().reverse().map((e) => { const [ic, title, text] = logLine(e); return `<div class="e"><span class="ic">${I[ic] || I.star}</span><div><b>${esc(title)}</b><span>${esc(text)}</span></div></div>`; }).join('')}</div>`;
}

function spectatorView() {
  const sub = { night: t('n.nightN', { r: S.round }), potion: t('n.nightN', { r: S.round }), day: t('ph.day', { r: S.round }), nominate: t('ph.nominate'), vote: t('ph.vote') }[S.phase] || '';
  const sky = { night: 'night', potion: 'night', day: 'day', nominate: 'dusk', vote: 'dusk' }[S.phase] || 'night';
  const tb = ui.tab;
  if (tb !== 'log') ui.autoMain = true;
  const content = tb === 'log' ? logHtml(S.log) : tb === 'dead' ? chatList(S.chat.dead, 'x') : chatList(S.chat.day, 'd');
  return {
    top: header({ title: t('ph.watch'), icon: 'eye', timer: true, sky }),
    main: [
      ['sub', `<div class="center muted small">${esc(t('w.sub', { phase: sub }))}</div>
        <div class="tabs"><button class="${tb === 'log' ? 'on' : ''}" data-tab="log">${esc(t('w.log'))}</button><button class="${tb === 'dead' ? 'on' : ''}" data-tab="dead">${esc(t('w.dead'))}</button><button class="${tb === 'day' ? 'on' : ''}" data-tab="day">${esc(t('w.day'))}</button></div>`],
      ['c-' + tb, content],
    ],
    foot: tb === 'dead' ? [['bar', chatBar('dead', t('w.deadPh'))]] : tb === 'day' ? [['n', `<div class="chat-closed">${esc(t('w.onlyAlive'))}</div>`]] : [],
  };
}

function endView() {
  const w = S.winner;
  const list = S.players.slice().sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role));
  const lovers = S.lovers || [];
  const lead = w === 'lovers' ? t('e.loversLead', { a: lovers[0], b: lovers[1] }) : t(w === 'gods' ? 'e.godsLead' : 'e.titansLead');
  return {
    top: header({ title: t('ph.end'), icon: 'star', sky: w === 'gods' ? 'dawn' : 'dusk' }),
    main: [
      ['w', `<div class="ribbon big">${esc(t('e.' + w))}</div><p class="lead">${esc(lead)}</p><hr class="orn-line">`],
      ['roles', `<div class="panel"><h3>${esc(t('e.roles'))}</h3><div class="rows">${list.map((p) => `
        <div class="row ${p.alive ? '' : 'dead'}"><span class="av">${p.role === 'titan' ? I.rock : I.user}</span><span class="nm">${esc(p.name)}${lovers.includes(p.name) ? ` <span class="note-love">${I.link.replace('<svg', '<svg class="inl"')}</span>` : ''}</span><span class="badge ${roleCls(p.role)}">${esc(roleName(p.role))}</span></div>`).join('')}</div></div>`],
      ['log', `<div class="panel"><h3>${esc(t('e.log'))}</h3>${logHtml(S.log)}</div>`],
    ],
    foot: [['f', `${S.me.isHost ? `<button class="btn" data-act="rematch">${esc(t('e.rematch'))}</button>` : done(t('e.waitHost'))}
      <button class="linkbtn" data-act="exit">${esc(t('e.exit'))}</button>`]],
  };
}

// ------------------------------------------------------------ листове
function openSheet(html) { const o = $('#overlay'); o.innerHTML = `<div class="sheet">${html}</div>`; o.hidden = false; }
function closeSheet() { const o = $('#overlay'); o.hidden = true; o.innerHTML = ''; }
function confirmSheet(text, yes, label) {
  openSheet(`<h2>${esc(t('sure'))}</h2><p class="lead">${esc(text)}</p><button class="btn red" data-act="confirm-yes">${esc(label)}</button><button class="btn sec" data-act="close">${esc(t('cancel'))}</button>`);
  confirmSheet.yes = yes;
}
function menuSheet() {
  const inGame = S && S.phase !== 'lobby';
  openSheet(`<h2>${esc(t('menu'))}</h2><div class="set"><span>${esc(t('lang'))}</span>${langChips()}</div><div class="menu">
    ${inGame && S.me.role ? `<button data-act="mycard">${esc(t('card.mine'))}</button>` : ''}
    <button data-act="rules">${esc(t('menu.rules'))}</button>
    ${inGame && S.me.isHost && S.phase !== 'end' ? `<button class="danger" data-act="abort">${esc(t('menu.abort'))}</button>` : ''}
    ${S ? `<button class="danger" data-act="exit">${esc(t(inGame ? 'menu.exitGame' : 'menu.leave'))}</button>` : ''}
    <button data-act="close">${esc(t('close'))}</button></div>`);
}
function playersSheet() {
  openSheet(`<h2>${esc(t('players'))}</h2><div class="rows">${S.players.map((p) => `
    <div class="row ${p.alive ? '' : 'dead'} ${p.connected ? '' : 'off'}"><span class="av">${p.alive ? I.user : I.skull}</span>
    <span class="nm">${esc(p.name)}${p.id === S.me.id ? ` <span class="tag">${esc(t('lobby.you'))}</span>` : ''}</span>
    ${p.isHost ? `<span class="crown">${I.crown}</span>` : ''}${p.role && S.phase !== 'lobby' && (p.id !== S.me.id || !p.alive) ? `<span class="badge ${roleCls(p.role)}">${esc(roleName(p.role))}</span>` : ''}</div>`).join('')}</div>
    <div class="foot-note">${esc(t('aliveOf', { a: alivePlayers().length, b: S.players.length }))}</div>
    <button class="btn sec slim" data-act="close" style="margin-top:14px">${esc(t('close'))}</button>`);
}
function rulesSheet() {
  const hades = t(S && S.settings.hadesRule === 'any' ? 'rules.hadesAny' : 'rules.hadesTitans');
  openSheet(`<h2>${esc(t('menu.rules'))}</h2><div class="howto rules">${t('rules', { hades: esc(hades) })}</div>
    <button class="btn sec slim" data-act="close">${esc(t('close'))}</button>`);
}

// ------------------------------------------------------------ събития
document.addEventListener('click', async (e) => {
  const o = $('#overlay');
  if (e.target === o) return closeSheet();
  const lg = e.target.closest('[data-lang]');
  if (lg) { setLang(lg.dataset.lang); if (!o.hidden) menuSheet(); return; }
  const pick = e.target.closest('[data-pick]');
  if (pick && !pick.disabled) {
    const id = pick.dataset.pick;
    if (S && S.me.role === 'aphrodite' && S.aphroditeTurn && !S.myPick && S.phase === 'night') {
      const cur = Array.isArray(ui.sel) ? ui.sel.slice() : [];
      ui.sel = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-2);
    } else ui.sel = id;
    render(); return;
  }
  const sv = e.target.closest('[data-save]');
  if (sv) { const st = ui.potion || (ui.potion = { save: null, poison: null }); st.save = st.save === sv.dataset.save ? null : sv.dataset.save; render(); return; }
  const po = e.target.closest('[data-poison]');
  if (po) { const st = ui.potion || (ui.potion = { save: null, poison: null }); st.poison = st.poison === po.dataset.poison ? null : po.dataset.poison; render(); return; }
  const ro = e.target.closest('[data-role]');
  if (ro && S && S.me.isHost) { act('settings', { settings: { role: ro.dataset.role } }); return; }
  const tab = e.target.closest('[data-tab]');
  if (tab) { ui.tab = tab.dataset.tab; render(); return; }
  const set = e.target.closest('[data-set]');
  if (set && S && S.me.isHost) {
    let v = set.dataset.val;
    v = v === 'true' ? true : v === 'false' ? false : isNaN(Number(v)) ? v : Number(v);
    act('settings', { settings: { [set.dataset.set]: v } });
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const a = b.dataset.act;
  switch (a) {
    case 'toggleJoin': ui.joinOpen = !ui.joinOpen; if (!ui.joinOpen) history.replaceState(null, '', location.pathname); render(); break;
    case 'create': case 'join': {
      const name = ($('#nm')?.value || '').trim();
      if (!name) { toast(t('enterName')); $('#nm')?.focus(); return; }
      LS.set('name', name);
      const code = ($('#cd')?.value || '').trim().toUpperCase();
      if (a === 'join' && code.length !== 4) { toast(t('enterCode')); return; }
      if (ui.busy) return; ui.busy = true;
      try {
        const r = a === 'create' ? await api('/api/create', { name }) : await api('/api/join', { name, code });
        history.replaceState(null, '', location.pathname);
        ui.joinOpen = false;
        connect(r.code);
      } catch (err) { toast(err.message); } finally { ui.busy = false; }
      break;
    }
    case 'copy':
      try { await navigator.clipboard.writeText(S.code); toast(t('copied')); } catch { toast(S.code); }
      break;
    case 'share': {
      const url = `${BASE || location.origin}/?c=${S.code}`;
      if (navigator.share) { try { await navigator.share({ title: t('game'), text: t('shareText', { code: S.code }), url }); } catch { /* cancelled */ } }
      else { try { await navigator.clipboard.writeText(url); toast(t('linkCopied')); } catch { toast(url); } }
      break;
    }
    case 'start': act('start'); break;
    case 'ready': act('ready'); break;
    case 'night': if (ui.sel) act('night', { target: ui.sel }); break;
    case 'aphrodite': if (Array.isArray(ui.sel) && ui.sel.length === 2) act('night', { targets: ui.sel }); break;
    case 'vote': if (ui.sel) act('vote', { target: ui.sel }); break;
    case 'shoot': if (ui.sel) act('shoot', { target: ui.sel }); break;
    case 'potion': { const st = ui.potion || {}; act('potion', { save: st.save || null, poison: st.poison || null }); break; }
    case 'nominate': if (ui.sel) act('nominate', { target: ui.sel }); break;
    case 'newmsg': { const mm = $('#main'); mm.scrollTop = mm.scrollHeight; $('#newmsg').hidden = true; break; }
    case 'rematch': act('rematch'); break;
    case 'menu': menuSheet(); break;
    case 'players': playersSheet(); break;
    case 'rules': rulesSheet(); break;
    case 'mycard': openSheet(`<h2>${esc(t('card.mine'))}</h2>${cardHtml(S.me.role, privateNotes())}<button class="btn sec slim" data-act="close" style="margin-top:12px">${esc(t('close'))}</button>`); break;
    case 'close': closeSheet(); break;
    case 'abort': confirmSheet(t('abortQ'), () => act('abort'), t('abortYes')); break;
    case 'exit':
      if (S && S.phase === 'lobby') confirmSheet(t('leaveQ'), async () => { await act('leave'); leaveLocal(); }, t('leaveYes'));
      else if (S && S.phase !== 'end') confirmSheet(t('exitQ'), leaveLocal, t('exitYes'));
      else leaveLocal();
      break;
    case 'confirm-yes': { const f = confirmSheet.yes; closeSheet(); if (f) f(); break; }
  }
});

document.addEventListener('submit', async (e) => {
  const f = e.target.closest('form[data-chat]');
  if (!f) return;
  e.preventDefault();
  const inp = f.querySelector('input');
  const text = inp.value.trim();
  if (!text) return;
  if (f.dataset.chat === 'day' && S.slow && ui.nextDay && Date.now() < ui.nextDay) { toast(t('err.slow')); return; }
  inp.value = '';
  if (f.dataset.chat === 'day' && S.slow) ui.nextDay = Date.now() + S.slow.cooldown * 1000;
  await act('chat', { channel: f.dataset.chat, text });
  inp.focus();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.target.id === 'nm' || e.target.id === 'cd')) {
    document.querySelector(ui.joinOpen ? '[data-act="join"]' : '[data-act="create"]')?.click();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'cd') e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (e.target.id === 'q') { ui.q = e.target.value; render(); }
  if (e.target.id === 'in-day') tick();
});

// --------------------------- скрита карта: показва се само докато се държи
function hideCards() {
  document.querySelectorAll('.card[data-hold].show').forEach((c) => c.classList.remove('show'));
  document.querySelectorAll('.reveal-info.show').forEach((c) => c.classList.remove('show'));
}
document.addEventListener('pointerdown', (e) => {
  const c = e.target.closest('.card[data-hold]');
  if (!c) return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  c.classList.add('show');
  c.parentElement.querySelector('.reveal-info')?.classList.add('show');
});
['pointerup', 'pointercancel', 'lostpointercapture', 'blur', 'pagehide'].forEach((ev) => window.addEventListener(ev, hideCards, true));
document.addEventListener('visibilitychange', hideCards);
// Клавиатура: задържане на Space показва картата, пускането я скрива.
document.addEventListener('keydown', (e) => { const c = e.target.closest && e.target.closest('.card[data-hold]'); if (c && e.code === 'Space') { e.preventDefault(); c.classList.add('show'); c.parentElement.querySelector('.reveal-info')?.classList.add('show'); } });
document.addEventListener('keyup', (e) => { if (e.code === 'Space') hideCards(); });
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.card')) e.preventDefault(); });

// ------------------------------------------------------------ таймер
function tick() {
  const cnt = $('#cnt-day');
  if (cnt && S && S.slow) {
    const wait = Math.ceil(((ui.nextDay || 0) - Date.now()) / 1000);
    const len = ($('#in-day')?.value || '').length;
    cnt.textContent = wait > 0 ? `· ${t('chat.wait', { s: wait })}` : `· ${len}/${S.slow.max}`;
    const btn = $('#send-day'); if (btn) btn.disabled = wait > 0;
  }
  const el = $('#tmr');
  if (!el || !S || !S.phaseEndsAt) return;
  const left = Math.max(0, S.phaseEndsAt - (Date.now() + offset));
  const s = Math.ceil(left / 1000);
  el.querySelector('span').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  el.classList.toggle('low', s <= 10);
  const p = $('#prog');
  if (p && ui.total > 0) p.style.width = Math.max(0, Math.min(100, (left / ui.total) * 100)) + '%';
}
setInterval(tick, 250);

// ------------------------------------------------------------ старт
(function boot() {
  document.documentElement.lang = lang; document.title = t('game');
  const pre = new URLSearchParams(location.search).get('c');
  const saved = LS.get('code');
  render();
  if (saved && (!pre || pre.toUpperCase() === saved)) recheck(saved);
})();
