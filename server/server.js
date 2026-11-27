// Богове срещу Титани (работно име) — автоматична онлайн игра
// Сървър без външни библиотеки: Node http + Server-Sent Events.
// Сървърът праща кодове и данни, а не готов текст — клиентът ги показва на BG или EN.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.resolve(process.env.WWW_DIR || path.join(__dirname, '..', 'app', 'www'));

// ---------------------------------------------------------------- роли
// value = работна стойност за баланс (+ помага на Боговете, − на Титаните); ще се уточни с тестови партии.
const ROLES = {
  titan: { team: 'titans', value: -6 },
  god: { team: 'gods', value: 1 },
  apollo: { team: 'gods', value: 7 }, //    всяка нощ проверява дали играч е Титан
  athena: { team: 'gods', value: 3 }, //    всяка нощ пази един играч (не същия две нощи подред)
  hades: { team: 'gods', value: 3 }, //     при отпадане посочва още един
  hera: { team: 'gods', value: 5 }, //      лечебна и отровна отвара, по веднъж
  aphrodite: { team: 'gods', value: -2 }, // свързва двама през първата нощ
  demeter: { team: 'gods', value: 3 }, //   защитена от Титаните, докато Хадес е жив
  zeus: { team: 'gods', value: 2 }, //      решава равенство при вот
};
// Ред на важност — при ръчен избор, ако картите са повече от играчите, отпадат отзад напред.
const SPECIALS = ['apollo', 'athena', 'hades', 'hera', 'aphrodite', 'demeter', 'zeus'];

// Автоматичен състав по брой играчи (останалите са обикновени Богове).
const PRESETS = {
  4: { titans: 1, roles: ['apollo'] },
  5: { titans: 1, roles: ['apollo'] },
  6: { titans: 1, roles: ['apollo', 'aphrodite'] },
  7: { titans: 2, roles: ['apollo', 'athena'] },
  8: { titans: 2, roles: ['apollo', 'athena', 'hades', 'aphrodite'] },
  9: { titans: 2, roles: ['apollo', 'athena', 'hades', 'aphrodite', 'zeus'] },
  10: { titans: 3, roles: ['apollo', 'hera', 'athena', 'hades', 'aphrodite'] },
  11: { titans: 3, roles: ['apollo', 'hera', 'hades', 'aphrodite', 'zeus'] },
  12: { titans: 3, roles: ['apollo', 'hera', 'hades', 'demeter', 'aphrodite', 'zeus'] },
  13: { titans: 4, roles: SPECIALS },
  14: { titans: 4, roles: SPECIALS },
  15: { titans: 4, roles: SPECIALS },
  16: { titans: 4, roles: SPECIALS },
};

const MIN_PLAYERS = 4;
const MAX_PLAYERS = 16; // мащабирането до 80 е следващ етап
const QUIET_FIRST_NIGHT_MAX = 5; // при до 5 играчи Титаните не нападат първата нощ (решение 7А)
const T = { roles: 25, morning: 9, voteResult: 10, potion: 30, hades: 30, shot: 8 }; // секунди
const CHAT_LIMIT = 200;

const maxTitans = (n) => Math.max(1, Math.floor((Math.max(n, MIN_PLAYERS) - 1) / 2));
const preset = (n) => PRESETS[Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, n))];

// ---------------------------------------------------------------- стаи
const rooms = new Map(); // code -> room
const streams = new Map(); // code -> Set<{res, playerId}>

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = Array.from({ length: 4 }, () => A[crypto.randomInt(A.length)]).join(''); }
  while (rooms.has(c));
  return c;
}
const newId = () => crypto.randomBytes(6).toString('hex');
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickRandom = (a) => a[crypto.randomInt(a.length)];

function createRoom(host) {
  const room = {
    code: newCode(), hostId: host.id, players: [host], touchedAt: Date.now(),
    settings: {
      mode: 'auto', titans: 2,
      roles: { apollo: true, athena: true, hades: true, hera: false, aphrodite: false, demeter: false, zeus: false },
      dayTime: 120, nightTime: 45, voteTime: 40,
      hadesRule: 'titans', // 'titans' = само ако го нападнат Титаните (решение 1Б); 'any' = при всяко отпадане
    },
  };
  resetGame(room);
  rooms.set(room.code, room);
  return room;
}

function resetGame(room) {
  room.phase = 'lobby';
  room.phaseEndsAt = null;
  room.round = 0;
  room.chat = { day: [], titans: [], dead: [] };
  room.log = [];
  room.night = null;
  room.lastProtect = null;
  room.votes = {};
  room.voteReveal = null;
  room.morning = null;
  room.shot = null;
  room.winner = null;
  room.ready = new Set();
  room.apolloResults = {};
  room.composition = null;
  room.lovers = null;
  room.potions = { heal: true, poison: true };
  room.hadesQueue = [];
  room.hadesId = null;
  room.after = null;
  clearTimeout(room.timer);
  for (const p of room.players) { p.alive = true; p.role = null; }
}

const player = (room, id) => room.players.find((p) => p.id === id);
const alive = (room) => room.players.filter((p) => p.alive);
const aliveTitans = (room) => alive(room).filter((p) => p.role === 'titan');
const aliveRole = (room, role) => alive(room).find((p) => p.role === role);
const loverOf = (room, id) => (room.lovers && room.lovers.includes(id) ? room.lovers.find((x) => x !== id) : null);

// Дневникът пази събития като данни; клиентът ги превежда.
function addLog(room, e) { room.log.push({ ...e, t: Date.now() }); }

function pushChat(room, channel, from, text) {
  const list = room.chat[channel];
  list.push({ id: newId(), from: from.id, name: from.name, text, t: Date.now() });
  if (list.length > CHAT_LIMIT) list.splice(0, list.length - CHAT_LIMIT);
}

// ---------------------------------------------------------------- състав
function composition(room) {
  const n = room.players.length;
  const s = room.settings;
  let titans; let specials;
  if (s.mode === 'auto') {
    const p = preset(n);
    titans = p.titans; specials = [...p.roles];
  } else {
    titans = Math.max(1, Math.min(s.titans | 0, maxTitans(n)));
    specials = SPECIALS.filter((r) => s.roles[r]);
  }
  if (!specials.includes('hades')) specials = specials.filter((r) => r !== 'demeter'); // Деметра иска Хадес
  while (titans + specials.length > n && specials.length) {
    specials.pop();
    if (!specials.includes('hades')) specials = specials.filter((r) => r !== 'demeter');
  }
  const roles = [...Array(Math.min(titans, n)).fill('titan'), ...specials];
  while (roles.length < n) roles.push('god');
  return roles;
}
function countRoles(roles) {
  const c = {};
  for (const r of roles) c[r] = (c[r] || 0) + 1;
  return c;
}
const balance = (roles) => roles.reduce((s, r) => s + ROLES[r].value, 0);

// ---------------------------------------------------------------- отпадане и вериги
// Всеки отпада веднъж. Свързаният от Афродита отпада веднага; Хадес чака своя ход.
// Навън причината „Титани“ и „отрова“ се показва еднакво — „през нощта“.
function kill(room, p, cause, deaths) {
  if (!p || !p.alive) return;
  p.alive = false;
  const pub = cause === 'titans' || cause === 'poison' ? 'night' : cause;
  deaths.push({ id: p.id, name: p.name, role: p.role, cause: pub });
  addLog(room, { e: 'death', name: p.name, role: p.role, cause: pub });
  if (p.role === 'hades' && (room.settings.hadesRule === 'any' || cause === 'titans')) room.hadesQueue.push(p.id);
  const l = loverOf(room, p.id);
  if (l) kill(room, player(room, l), 'love', deaths);
}

// ---------------------------------------------------------------- фази
function setPhase(room, phase, seconds) {
  clearTimeout(room.timer);
  room.phase = phase;
  room.phaseEndsAt = seconds ? Date.now() + seconds * 1000 : null;
  if (seconds) room.timer = setTimeout(() => { onTimeout(room); }, seconds * 1000 + 300);
  broadcast(room);
}

function onTimeout(room) {
  if (!rooms.has(room.code)) return;
  switch (room.phase) {
    case 'roles': return startNight(room);
    case 'night': return endNightMain(room);
    case 'potion': return resolveNight(room);
    case 'morning': case 'voteResult': case 'shot': return afterAnnouncement(room);
    case 'hades': return resolveShot(room, null);
    case 'day': return startVote(room);
    case 'vote': return resolveVote(room);
  }
}

function startGame(room) {
  const roles = shuffle(composition(room));
  room.players.forEach((p, i) => { p.role = roles[i]; p.alive = true; });
  room.composition = countRoles(roles);
  room.balance = balance(roles);
  room.ready = new Set();
  room.round = 0;
  addLog(room, { e: 'start', n: room.players.length, comp: room.composition });
  setPhase(room, 'roles', T.roles);
}

function startNight(room) {
  room.round += 1;
  room.night = {
    titanVotes: {}, apollo: null, protect: null, aphrodite: false, potionDone: false, save: false, poison: null,
    quiet: room.round === 1 && room.players.length <= QUIET_FIRST_NIGHT_MAX,
  };
  room.ready = new Set();
  addLog(room, { e: 'night', r: room.round });
  setPhase(room, 'night', room.settings.nightTime);
}

const aphroditeActs = (room) => room.round === 1 && !room.lovers && !!aliveRole(room, 'aphrodite');

function nightDone(room) {
  const n = room.night;
  if (!n.quiet && aliveTitans(room).some((w) => !n.titanVotes[w.id])) return false;
  if (aliveRole(room, 'apollo') && !n.apollo) return false;
  if (aliveRole(room, 'athena') && !n.protect) return false;
  if (aphroditeActs(room) && !n.aphrodite) return false;
  return true;
}

// Мнозинство сред Титаните; при равенство между водещите — жребий.
function titanTarget(room) {
  if (room.night.quiet) return null;
  const tally = {};
  for (const w of aliveTitans(room)) {
    const t = room.night.titanVotes[w.id];
    if (t) tally[t] = (tally[t] || 0) + 1;
  }
  const entries = Object.entries(tally);
  if (!entries.length) return null;
  const top = Math.max(...entries.map((e) => e[1]));
  return pickRandom(entries.filter((e) => e[1] === top).map((e) => e[0]));
}

// Жертвата, ако никой не я спаси: Атина → Деметра (Хадес жив и не отровен тази нощ).
function pendingVictim(room, poisonId) {
  const n = room.night;
  const v = n.target && player(room, n.target);
  if (!v || !v.alive) return null;
  if (n.protect === v.id) return null;
  if (v.role === 'demeter') {
    const h = aliveRole(room, 'hades');
    if (h && h.id !== poisonId) return null;
  }
  return v;
}

function endNightMain(room) {
  if (room.phase !== 'night') return;
  room.night.target = titanTarget(room);
  const h = aliveRole(room, 'hera');
  if (h && (room.potions.heal || room.potions.poison)) return setPhase(room, 'potion', T.potion);
  resolveNight(room);
}

function resolveNight(room) {
  if (room.phase !== 'night' && room.phase !== 'potion') return;
  const n = room.night;
  if (n.target === undefined) n.target = titanTarget(room);
  room.lastProtect = aliveRole(room, 'athena') ? n.protect : null;
  const deaths = [];
  const victim = pendingVictim(room, n.poison);
  if (victim && !(n.save && room.potions.heal)) kill(room, victim, 'titans', deaths);
  if (n.save) room.potions.heal = false;
  if (n.poison) { room.potions.poison = false; kill(room, player(room, n.poison), 'poison', deaths); }
  if (!deaths.length) addLog(room, { e: 'quiet', r: room.round });
  room.morning = { round: room.round, deaths, quietNight: n.quiet };
  room.after = 'day';
  setPhase(room, 'morning', T.morning);
}

function startDay(room) {
  room.ready = new Set();
  addLog(room, { e: 'day', r: room.round });
  setPhase(room, 'day', room.settings.dayTime);
}

function startVote(room) {
  room.votes = {};
  setPhase(room, 'vote', room.settings.voteTime);
}

// Мнозинство. При равенство решава гласът на живия Зевс, ако е за някой от равните; иначе никой не отпада.
function resolveVote(room) {
  if (room.phase !== 'vote') return;
  const tally = {};
  for (const [voter, target] of Object.entries(room.votes)) {
    if (player(room, voter)?.alive) tally[target] = (tally[target] || 0) + 1;
  }
  const entries = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  let out = null; let tie = false; let zeusBreak = false;
  if (entries.length) {
    const top = entries[0][1];
    const leaders = entries.filter((e) => e[1] === top).map((e) => e[0]);
    if (leaders.length === 1) out = player(room, leaders[0]);
    else {
      const z = aliveRole(room, 'zeus');
      const zv = z && room.votes[z.id];
      if (zv && leaders.includes(zv)) { out = player(room, zv); zeusBreak = true; } else tie = true;
    }
  }
  const votes = Object.entries(room.votes).map(([v, t]) => ({ voter: player(room, v).name, target: player(room, t).name }));
  const deaths = [];
  if (out) kill(room, out, 'vote', deaths);
  else addLog(room, { e: 'voteNone', tie });
  room.voteReveal = {
    round: room.round, votes, tie, zeusBreak, deaths,
    tally: entries.map(([id, c]) => ({ name: player(room, id).name, count: c })),
    out: out ? { id: out.id, name: out.name, role: out.role } : null,
  };
  room.after = 'night';
  setPhase(room, 'voteResult', T.voteResult);
}

function startHades(room) {
  room.hadesId = room.hadesQueue.shift();
  setPhase(room, 'hades', T.hades);
}

function resolveShot(room, targetId) {
  if (room.phase !== 'hades') return;
  const h = player(room, room.hadesId);
  const deaths = [];
  const t = targetId && player(room, targetId);
  if (t && t.alive) kill(room, t, 'shot', deaths);
  else addLog(room, { e: 'shotNone', name: h.name });
  room.shot = { hades: h.name, target: t ? { id: t.id, name: t.name, role: t.role } : null, deaths };
  room.hadesId = null;
  setPhase(room, 'shot', T.shot);
}

function checkWinner(room) {
  const al = alive(room);
  const titans = al.filter((p) => p.role === 'titan').length;
  if (room.lovers && al.length === 2 && room.lovers.every((id) => player(room, id).alive)) {
    const [a, b] = room.lovers.map((id) => player(room, id));
    if ((a.role === 'titan') !== (b.role === 'titan')) return 'lovers';
  }
  if (titans === 0) return 'gods';
  if (titans >= al.length - titans) return 'titans'; // решение 2А
  return null;
}

// След всяко обявяване: първо ходът на Хадес, после проверка за победа, после следващата фаза.
function afterAnnouncement(room) {
  const w = checkWinner(room);
  if (room.hadesQueue.length && w !== 'gods' && alive(room).length > 0) return startHades(room);
  room.hadesQueue = [];
  if (w) {
    room.winner = w;
    addLog(room, { e: 'end', winner: w });
    return setPhase(room, 'end', 0);
  }
  return room.after === 'night' ? startNight(room) : startDay(room);
}

// ---------------------------------------------------------------- изглед за всеки играч
function viewFor(room, me) {
  const ended = room.phase === 'end';
  const inGame = room.phase !== 'lobby';
  const isTitan = me.role === 'titan';
  const comp = room.composition ? null : composition(room);
  const v = {
    serverNow: Date.now(),
    code: room.code,
    phase: room.phase,
    phaseEndsAt: room.phaseEndsAt,
    round: room.round,
    settings: room.settings,
    hostId: room.hostId,
    composition: room.composition || countRoles(comp),
    balance: room.composition ? room.balance : balance(comp),
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    maxTitans: maxTitans(room.players.length),
    values: Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, r.value])),
    me: {
      id: me.id, name: me.name, alive: me.alive, isHost: room.hostId === me.id,
      role: inGame ? me.role : null,
      ready: room.ready.has(me.id),
    },
    players: room.players.map((p) => ({
      id: p.id, name: p.name, alive: p.alive, connected: p.connected > 0,
      isHost: room.hostId === p.id,
      role: (ended || (!p.alive && inGame) || p.id === me.id || (isTitan && p.role === 'titan' && inGame)) ? p.role : null,
      ready: room.ready.has(p.id),
      voted: room.phase === 'vote' ? !!room.votes[p.id] : undefined,
    })),
    chat: {},
    log: room.log,
    morning: room.morning,
    voteReveal: room.voteReveal,
    shot: room.shot,
    winner: room.winner,
  };
  if (inGame) {
    v.chat.day = room.chat.day;
    if (isTitan) v.chat.titans = room.chat.titans;
    if (!me.alive || ended) v.chat.dead = room.chat.dead;
    const l = loverOf(room, me.id);
    if (l) v.lover = player(room, l).name;
    if ((me.role === 'aphrodite' || ended) && room.lovers) v.lovers = room.lovers.map((id) => player(room, id).name);
  }
  const n = room.night;
  if ((room.phase === 'night' || room.phase === 'potion') && n) {
    v.quietNight = n.quiet;
    if (isTitan) {
      v.titanVotes = Object.fromEntries(Object.entries(n.titanVotes).map(([w, t]) => [player(room, w).name, player(room, t).name]));
      v.myPick = n.titanVotes[me.id] || null;
    }
    if (me.role === 'apollo') v.myPick = n.apollo;
    if (me.role === 'athena') v.myPick = n.protect;
    if (me.role === 'aphrodite') { v.aphroditeTurn = room.round === 1 && (aphroditeActs(room) || n.aphrodite); v.myPick = n.aphrodite ? 'done' : null; }
    if (me.role === 'hera' && room.phase === 'potion') {
      const pv = pendingVictim(room, null);
      v.hera = { heal: room.potions.heal, poison: room.potions.poison, victim: pv ? { id: pv.id, name: pv.name } : null, done: n.potionDone };
    }
  }
  if (me.role === 'hera' && inGame) v.potions = room.potions;
  if (room.phase === 'hades') {
    const h = player(room, room.hadesId);
    v.hades = { id: h.id, name: h.name };
  }
  if (me.role === 'athena') v.lastProtect = room.lastProtect;
  if (me.role === 'apollo') v.apolloResults = room.apolloResults[me.id] || [];
  if (room.phase === 'vote') v.myVote = room.votes[me.id] || null;
  return v;
}

function send(res, data) { res.write(`data: ${JSON.stringify(data)}\n\n`); }

function broadcast(room) {
  room.touchedAt = Date.now();
  const set = streams.get(room.code);
  if (!set) return;
  for (const s of set) {
    const p = player(room, s.playerId);
    if (p) send(s.res, viewFor(room, p));
    else { send(s.res, { kicked: true }); }
  }
}

// ---------------------------------------------------------------- действия
// Грешките са кодове; клиентът ги превежда (err.<код>).
function fail(code) { const e = new Error(code); e.user = true; throw e; }

function act(room, me, a) {
  const isHost = room.hostId === me.id;
  switch (a.type) {
    case 'settings': {
      if (!isHost || room.phase !== 'lobby') fail('hostOnly');
      const s = room.settings; const x = a.settings || {};
      if (x.mode === 'auto' || x.mode === 'custom') {
        if (x.mode === 'custom' && s.mode === 'auto') {
          const p = preset(room.players.length);
          s.titans = p.titans;
          for (const r of SPECIALS) s.roles[r] = p.roles.includes(r);
        }
        s.mode = x.mode;
      }
      if ('titans' in x) s.titans = Math.max(1, Math.min(maxTitans(room.players.length), x.titans | 0));
      if (x.role && SPECIALS.includes(x.role)) {
        s.roles[x.role] = !s.roles[x.role];
        if (x.role === 'demeter' && s.roles.demeter) s.roles.hades = true;
        if (x.role === 'hades' && !s.roles.hades) s.roles.demeter = false;
      }
      if ([60, 90, 120, 180, 300].includes(x.dayTime)) s.dayTime = x.dayTime;
      if ([30, 45, 60, 90].includes(x.nightTime)) s.nightTime = x.nightTime;
      if ([30, 40, 60].includes(x.voteTime)) s.voteTime = x.voteTime;
      if (x.hadesRule === 'titans' || x.hadesRule === 'any') s.hadesRule = x.hadesRule;
      break;
    }
    case 'start':
      if (!isHost) fail('hostOnly');
      if (room.phase !== 'lobby') fail('running');
      if (room.players.length < MIN_PLAYERS) fail('tooFew');
      startGame(room);
      return;
    case 'ready':
      if (room.phase === 'roles') {
        room.ready.add(me.id);
        if (room.players.every((p) => room.ready.has(p.id))) return startNight(room);
      } else if (room.phase === 'day' && me.alive) {
        if (room.ready.has(me.id)) room.ready.delete(me.id); else room.ready.add(me.id);
        if (alive(room).every((p) => room.ready.has(p.id))) return startVote(room);
      }
      break;
    case 'night': {
      if (room.phase !== 'night' || !me.alive) fail('notNow');
      const n = room.night;
      if (me.role === 'aphrodite') {
        if (!aphroditeActs(room)) fail('aphroditeFirst');
        const ids = Array.isArray(a.targets) ? [...new Set(a.targets)] : [];
        const ps = ids.map((id) => player(room, id));
        if (ps.length !== 2 || ps.some((p) => !p || !p.alive)) fail('pickTwo');
        room.lovers = ps.map((p) => p.id);
        n.aphrodite = true;
      } else {
        const t = player(room, a.target);
        if (!t || !t.alive) fail('badTarget');
        if (me.role === 'titan') {
          if (n.quiet) fail('quietNight');
          if (n.titanVotes[me.id]) fail('already');
          if (t.role === 'titan') fail('notTitan');
          n.titanVotes[me.id] = t.id;
        } else if (me.role === 'apollo') {
          if (n.apollo) fail('already');
          if (t.id === me.id) fail('notSelf');
          n.apollo = t.id;
          (room.apolloResults[me.id] ||= []).push({ round: room.round, name: t.name, titan: t.role === 'titan' });
        } else if (me.role === 'athena') {
          if (n.protect) fail('already');
          if (t.id === room.lastProtect) fail('twice');
          n.protect = t.id;
        } else fail('noAction');
      }
      if (nightDone(room)) { broadcast(room); setTimeout(() => endNightMain(room), 1500); return; }
      break;
    }
    case 'potion': {
      if (room.phase !== 'potion' || !me.alive || me.role !== 'hera') fail('notNow');
      const n = room.night;
      if (n.potionDone) fail('already');
      if (a.save) {
        if (!room.potions.heal) fail('healUsed');
        if (!pendingVictim(room, null)) fail('noVictim');
        n.save = true;
      }
      if (a.poison) {
        if (!room.potions.poison) fail('poisonUsed');
        const t = player(room, a.poison);
        if (!t || !t.alive || t.id === me.id) fail('badTarget');
        n.poison = t.id;
      }
      n.potionDone = true;
      broadcast(room);
      setTimeout(() => resolveNight(room), 1200);
      return;
    }
    case 'shoot': {
      if (room.phase !== 'hades' || room.hadesId !== me.id) fail('notNow');
      const t = player(room, a.target);
      if (!t || !t.alive || t.id === me.id) fail('badTarget');
      return resolveShot(room, t.id);
    }
    case 'vote': {
      if (room.phase !== 'vote' || !me.alive) fail('notNow');
      if (room.votes[me.id]) fail('already');
      const t = player(room, a.target);
      if (!t || !t.alive || t.id === me.id) fail('badTarget');
      room.votes[me.id] = t.id;
      if (alive(room).every((p) => room.votes[p.id])) { broadcast(room); setTimeout(() => resolveVote(room), 1200); return; }
      break;
    }
    case 'chat': {
      const text = String(a.text || '').trim().slice(0, 300);
      if (!text) return;
      const ch = a.channel;
      if (ch === 'day') {
        if (!me.alive || !['day', 'vote', 'morning', 'voteResult', 'shot', 'hades'].includes(room.phase)) fail('dayChatClosed');
      } else if (ch === 'titans') {
        if (!me.alive || me.role !== 'titan' || !['night', 'potion'].includes(room.phase)) fail('titanChatClosed');
      } else if (ch === 'dead') {
        if (me.alive || room.phase === 'lobby') fail('deadOnly');
      } else fail('badChat');
      const now = Date.now();
      if (me.lastChat && now - me.lastChat < 400) fail('tooFast');
      me.lastChat = now;
      pushChat(room, ch, me, text);
      break;
    }
    case 'rematch':
      if (!isHost) fail('hostOnly');
      if (room.phase !== 'end') fail('notEnded');
      resetGame(room);
      break;
    case 'abort':
      if (!isHost) fail('hostOnly');
      resetGame(room);
      break;
    case 'leave':
      if (room.phase !== 'lobby') fail('noLeave');
      room.players = room.players.filter((p) => p.id !== me.id);
      if (room.hostId === me.id && room.players.length) room.hostId = room.players[0].id;
      if (!room.players.length) { rooms.delete(room.code); return; }
      break;
    default: fail('unknown');
  }
  broadcast(room);
}

// ---------------------------------------------------------------- HTTP
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}
// Мобилното приложение (Capacitor) се зарежда от друг адрес, затова позволяваме CORS.
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function cleanName(n) {
  return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 18);
}
function uniqueName(room, name) {
  let n = name; let i = 2;
  while (room.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) n = `${name} ${i++}`;
  return n;
}
function findByToken(room, token) { return room.players.find((p) => p.token === token); }
function validToken(t) { return typeof t === 'string' && /^[a-zA-Z0-9-]{16,64}$/.test(t); }

async function api(req, res, url) {
  if (url.pathname === '/api/stream' && req.method === 'GET') {
    const room = rooms.get((url.searchParams.get('code') || '').toUpperCase());
    const me = room && findByToken(room, url.searchParams.get('token'));
    if (!me) return json(res, 404, { error: 'noRoom' });
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n\n');
    const entry = { res, playerId: me.id };
    if (!streams.has(room.code)) streams.set(room.code, new Set());
    streams.get(room.code).add(entry);
    me.connected = (me.connected || 0) + 1;
    broadcast(room);
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => {
      clearInterval(ping);
      streams.get(room.code)?.delete(entry);
      me.connected = Math.max(0, (me.connected || 1) - 1);
      if (rooms.has(room.code)) broadcast(room);
    });
    return;
  }

  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  let body;
  try { body = await readBody(req); } catch { return json(res, 400, { error: 'badRequest' }); }
  if (!validToken(body.token)) return json(res, 400, { error: 'noToken' });

  try {
    if (url.pathname === '/api/create') {
      const name = cleanName(body.name);
      if (!name) fail('noName');
      const host = { id: newId(), token: body.token, name, alive: true, role: null, connected: 0 };
      const room = createRoom(host);
      return json(res, 200, { code: room.code });
    }
    if (url.pathname === '/api/join') {
      const room = rooms.get(String(body.code || '').toUpperCase().trim());
      if (!room) fail('noRoom');
      const existing = findByToken(room, body.token);
      if (existing) return json(res, 200, { code: room.code });
      if (room.phase !== 'lobby') fail('started');
      if (room.players.length >= MAX_PLAYERS) fail('full');
      const name = cleanName(body.name);
      if (!name) fail('noName');
      room.players.push({ id: newId(), token: body.token, name: uniqueName(room, name), alive: true, role: null, connected: 0 });
      broadcast(room);
      return json(res, 200, { code: room.code });
    }
    if (url.pathname === '/api/action') {
      const room = rooms.get(String(body.code || '').toUpperCase());
      const me = room && findByToken(room, body.token);
      if (!me) fail('notInRoom');
      act(room, me, body);
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'notFound' });
  } catch (e) {
    if (e.user) return json(res, 400, { error: e.message });
    console.error(e);
    return json(res, 500, { error: 'server' });
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon',
};

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  else if (!path.extname(p)) p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(file);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ['.jpg', '.png', '.webp'].includes(ext) ? 'public, max-age=604800' : 'no-cache',
    });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/healthz' || url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, game: 'gods-vs-titans', rooms: rooms.size }));
  }
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); return res.end(); }
  if (url.pathname.startsWith('/api/')) { cors(res); return api(req, res, url); }
  serveStatic(req, res, url);
});

// Изчистване на стари стаи (без връзки повече от 3 часа).
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const open = streams.get(code)?.size || 0;
    if (!open && now - room.touchedAt > 3 * 3600 * 1000) {
      clearTimeout(room.timer); rooms.delete(code); streams.delete(code);
    }
  }
}, 10 * 60 * 1000).unref();

if (require.main === module) {
  server.listen(PORT, () => console.log(`Сървърът слуша на порт ${PORT}`));
}
module.exports = { server, rooms, ROLES, PRESETS, T, composition, balance };
