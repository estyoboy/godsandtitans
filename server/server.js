// Богове срещу Титани (работно име) — автоматична онлайн игра за 4–40 души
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
// value = стойност за баланс (+ помага на Боговете, − на Титаните). Обикновен Бог = +1, Титан = −6.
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

// Кои специални карти влизат в Авто според броя играчи. Броят Титани се изчислява (autoTitans).
function autoSpecials(n) {
  if (n <= 5) return ['apollo'];
  if (n === 6) return ['apollo', 'aphrodite'];
  if (n === 7) return ['apollo', 'athena'];
  if (n === 8) return ['apollo', 'athena', 'hades', 'aphrodite'];
  if (n === 9) return ['apollo', 'athena', 'hades', 'aphrodite', 'zeus'];
  if (n <= 11) return ['apollo', 'hera', 'athena', 'hades', 'aphrodite'];
  if (n === 12) return ['apollo', 'hera', 'athena', 'hades', 'aphrodite', 'zeus'];
  return SPECIALS;
}

const MIN_PLAYERS = 4;
const MAX_PLAYERS = 40;
const BALANCE_TARGET = 1; //     целеви сбор: леко в полза на Боговете (препоръката за нови играчи е +1…+3)
const BIG_AT = 25; //            от толкова живи нататък важат правилата за голяма игра (решение 8А)
const SLOW_AT = 30; //           бавен чат при повече живи
const SLOW = { cooldown: 15, max: 150 };
const BALLOT = 6; //             кандидати в бюлетината след номинации
const ABSENT_CYCLES = 2; //      отсъстващ отпада след толкова пропуснати цикъла (решение 6А)
const QUIET_FIRST_NIGHT_MAX = 5; // при до 5 играчи първата нощ е без нападение (решение 7А)
const T = { roles: 25, morning: 9, voteResult: 10, potion: 30, hades: 30, shot: 8, nominate: 40 }; // секунди
const CHAT_LIMIT = 200;

const maxTitans = (n) => Math.max(1, Math.floor((Math.max(n, MIN_PLAYERS) - 1) / 2));

// Баланс: B = Σ стойности = n − 7·Титани + Σ(стойност − 1) на специалните.
// Избира броя Титани, който докарва B най-близо до целта; при равни — по-малко Титани.
function autoTitans(n, specials) {
  const extra = specials.reduce((s, r) => s + ROLES[r].value - 1, 0);
  let best = 1; let bestD = Infinity;
  for (let t = 1; t <= maxTitans(n); t++) {
    const d = Math.abs(n - 7 * t + extra - BALANCE_TARGET);
    if (d < bestD) { best = t; bestD = d; }
  }
  return best;
}

// ---------------------------------------------------------------- стаи
const rooms = new Map(); // code -> room
const streams = new Map(); // code -> Set<{res, playerId, chatKey}>

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = Array.from({ length: 4 }, () => A[crypto.randomInt(A.length)]).join(''); }
  while (rooms.has(c));
  return c;
}
const newId = () => crypto.randomBytes(6).toString('hex');
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function createRoom(host) {
  const room = {
    code: newCode(), hostId: host.id, players: [host], touchedAt: Date.now(), chatEpoch: 0,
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
  room.chatEpoch += 1;
  room.log = [];
  room.night = null;
  room.lastProtect = null;
  room.votes = {};
  room.noms = {};
  room.ballot = null;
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
  room.big = false;
  clearTimeout(room.timer);
  for (const p of room.players) { p.alive = true; p.role = null; p.missed = 0; }
}

const player = (room, id) => room.players.find((p) => p.id === id);
const alive = (room) => room.players.filter((p) => p.alive);
const online = (p) => p.connected > 0;
const aliveTitans = (room) => alive(room).filter((p) => p.role === 'titan');
const aliveRole = (room, role) => alive(room).find((p) => p.role === role);
const loverOf = (room, id) => (room.lovers && room.lovers.includes(id) ? room.lovers.find((x) => x !== id) : null);
// „Всички са действали“ — офлайн играчите не бавят фазата; за тях работи таймерът.
const allDone = (list, fn) => list.filter(online).every(fn);

function addLog(room, e) { room.log.push({ ...e, t: Date.now() }); }

// ---------------------------------------------------------------- състав
function composition(room) {
  const n = Math.max(room.players.length, MIN_PLAYERS);
  const s = room.settings;
  let titans; let specials;
  if (s.mode === 'auto') {
    specials = autoSpecials(n);
    titans = autoTitans(n, specials);
  } else {
    titans = Math.max(1, Math.min(s.titans | 0, maxTitans(n)));
    specials = SPECIALS.filter((r) => s.roles[r]);
  }
  if (!specials.includes('hades')) specials = specials.filter((r) => r !== 'demeter'); // Деметра иска Хадес
  while (titans + specials.length > n && specials.length) {
    specials.pop();
    if (!specials.includes('hades')) specials = specials.filter((r) => r !== 'demeter');
  }
  const roles = [...Array(titans).fill('titan'), ...specials];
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
// Навън „Титани“ и „отрова“ се показват еднакво — „през нощта“.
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
    case 'day': return endDay(room);
    case 'nominate': return resolveNominate(room);
    case 'vote': return resolveVote(room);
  }
}

function startGame(room) {
  const roles = shuffle(composition(room).slice(0, room.players.length));
  room.players.forEach((p, i) => { p.role = roles[i]; p.alive = true; p.missed = 0; });
  room.composition = countRoles(roles);
  room.balance = balance(roles);
  room.ready = new Set();
  room.round = 0;
  addLog(room, { e: 'start', n: room.players.length, comp: room.composition });
  setPhase(room, 'roles', T.roles);
}

function startNight(room) {
  room.round += 1;
  room.big = alive(room).length >= BIG_AT;
  const titans = aliveTitans(room).length;
  room.night = {
    titanVotes: {}, apollo: null, protect: null, aphrodite: false, potionDone: false, save: null, poison: null,
    quiet: room.round === 1 && room.players.length <= QUIET_FIRST_NIGHT_MAX,
    k: room.big ? Math.max(1, Math.ceil(titans / 4)) : 1, // колко цели нападат Титаните тази нощ
  };
  room.ready = new Set();
  addLog(room, { e: 'night', r: room.round });
  setPhase(room, 'night', room.settings.nightTime);
}

const aphroditeActs = (room) => room.round === 1 && !room.lovers && !!aliveRole(room, 'aphrodite');

function nightDone(room) {
  const n = room.night;
  if (!n.quiet && !allDone(aliveTitans(room), (w) => n.titanVotes[w.id])) return false;
  const need = (role, ok) => { const p = aliveRole(room, role); return !p || !online(p) || ok; };
  return need('apollo', n.apollo) && need('athena', n.protect) && need('aphrodite', !aphroditeActs(room) || n.aphrodite);
}

// Целите на Титаните: най-гласуваните k играчи; при равенство — жребий.
function titanTargets(room) {
  const n = room.night;
  if (n.quiet) return [];
  const tally = {};
  for (const w of aliveTitans(room)) {
    const t = n.titanVotes[w.id];
    if (t) tally[t] = (tally[t] || 0) + 1;
  }
  return Object.entries(tally)
    .map(([id, c]) => ({ id, c, r: crypto.randomInt(1e9) }))
    .sort((a, b) => b.c - a.c || a.r - b.r)
    .slice(0, n.k)
    .map((x) => x.id);
}

// Реалните жертви, ако Хера не помогне: Атина → Деметра (Хадес жив и не отровен тази нощ).
function pendingVictims(room, poisonId) {
  const n = room.night;
  const h = aliveRole(room, 'hades');
  const hadesSafe = h && h.id !== poisonId;
  return (n.targets || []).map((id) => player(room, id)).filter((v) => v && v.alive
    && n.protect !== v.id && !(v.role === 'demeter' && hadesSafe));
}

function endNightMain(room) {
  if (room.phase !== 'night') return;
  room.night.targets = titanTargets(room);
  const h = aliveRole(room, 'hera');
  if (h && (room.potions.heal || room.potions.poison)) return setPhase(room, 'potion', T.potion);
  resolveNight(room);
}

function resolveNight(room) {
  if (room.phase !== 'night' && room.phase !== 'potion') return;
  const n = room.night;
  if (!n.targets) n.targets = titanTargets(room);
  room.lastProtect = aliveRole(room, 'athena') ? n.protect : null;
  const deaths = [];
  const victims = pendingVictims(room, n.poison);
  for (const v of victims) {
    if (n.save === v.id && room.potions.heal) continue;
    kill(room, v, 'titans', deaths);
  }
  if (n.save) room.potions.heal = false;
  if (n.poison) { room.potions.poison = false; kill(room, player(room, n.poison), 'poison', deaths); }
  if (!deaths.length) addLog(room, { e: 'quiet', r: room.round });
  room.morning = { round: room.round, deaths, quietNight: n.quiet };
  room.after = 'day';
  setPhase(room, 'morning', T.morning);
}

function startDay(room) {
  room.ready = new Set();
  room.big = alive(room).length >= BIG_AT;
  room.ballot = null;
  addLog(room, { e: 'day', r: room.round });
  setPhase(room, 'day', room.settings.dayTime);
}

// В голяма игра преди вота има номинации — в бюлетината влизат най-посочените.
function endDay(room) {
  if (room.phase !== 'day') return;
  if (room.big) { room.noms = {}; return setPhase(room, 'nominate', T.nominate); }
  startVote(room);
}

function resolveNominate(room) {
  if (room.phase !== 'nominate') return;
  const tally = {};
  for (const [v, t] of Object.entries(room.noms)) if (player(room, v)?.alive && player(room, t)?.alive) tally[t] = (tally[t] || 0) + 1;
  const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  let ballot = sorted.slice(0, BALLOT);
  if (sorted.length > BALLOT) { // равните с последното място също влизат (до 8)
    const cut = ballot[ballot.length - 1][1];
    ballot = sorted.filter((e) => e[1] >= cut).slice(0, BALLOT + 2);
  }
  room.ballot = ballot.length >= 2 ? ballot.map((e) => e[0]) : null; // под 2 номинирани → вот за всички
  room.nomTally = sorted.slice(0, 12).map(([id, c]) => ({ name: player(room, id).name, count: c }));
  startVote(room);
}

function startVote(room) {
  room.votes = {};
  setPhase(room, 'vote', room.settings.voteTime);
}

// Отпадат най-гласуваните: 1, а в голяма игра по 1 на всеки 25 живи.
// Ако на границата има равенство: живият Зевс решава, ако е гласувал за някой от равните; иначе равните остават.
function resolveVote(room) {
  if (room.phase !== 'vote') return;
  const al = alive(room);
  const m = room.big ? Math.max(1, Math.ceil(al.length / BIG_AT)) : 1;
  const tally = {};
  for (const [voter, target] of Object.entries(room.votes)) {
    if (player(room, voter)?.alive && player(room, target)?.alive) tally[target] = (tally[target] || 0) + 1;
  }
  const entries = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  const outs = []; let tie = false; let zeusBreak = false;
  let i = 0;
  while (outs.length < m && i < entries.length) {
    const c = entries[i][1];
    const group = entries.filter((e) => e[1] === c).map((e) => e[0]);
    i += group.length;
    if (outs.length + group.length <= m) { outs.push(...group); continue; }
    const z = aliveRole(room, 'zeus');
    const zv = z && room.votes[z.id];
    if (zv && group.includes(zv)) { outs.push(zv); zeusBreak = true; } else tie = true;
    break;
  }
  const votes = Object.entries(room.votes).map(([v, t]) => ({ voter: player(room, v).name, target: player(room, t).name }));
  const deaths = [];
  for (const id of outs) kill(room, player(room, id), 'vote', deaths);
  if (!outs.length) addLog(room, { e: 'voteNone', tie });
  // Отсъстващи: офлайн и без глас два поредни цикъла → напускат Олимп (само в голяма игра).
  for (const p of alive(room)) {
    if (!online(p) && !room.votes[p.id]) p.missed = (p.missed || 0) + 1; else p.missed = 0;
    if (room.big && p.missed >= ABSENT_CYCLES) kill(room, p, 'left', deaths);
  }
  room.voteReveal = {
    round: room.round, votes, tie, zeusBreak, deaths,
    tally: entries.slice(0, 20).map(([id, c]) => ({ name: player(room, id).name, count: c })),
    outs: outs.map((id) => { const p = player(room, id); return { id: p.id, name: p.name, role: p.role }; }),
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

// ---------------------------------------------------------------- видимост на чатовете
function canSee(room, p, ch) {
  if (room.phase === 'lobby') return false;
  if (ch === 'day') return true;
  if (ch === 'titans') return p.role === 'titan';
  if (ch === 'dead') return !p.alive || room.phase === 'end';
  return false;
}
const chatKey = (room, p) => `${room.chatEpoch}:${['day', 'titans', 'dead'].filter((c) => canSee(room, p, c)).join(',')}`;
const slowChat = (room) => room.phase !== 'lobby' && alive(room).length > SLOW_AT;

// ---------------------------------------------------------------- изглед за всеки играч
// Чатът се праща цял само при свързване или когато играчът получи достъп до нов канал;
// иначе новите съобщения пътуват поотделно (pushChat), за да е лек трафикът при 80 души.
function viewFor(room, me, withChat) {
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
    previewFor: room.composition ? null : Math.max(room.players.length, MIN_PLAYERS),
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    maxTitans: maxTitans(room.players.length),
    values: Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, r.value])),
    big: room.big, bigAt: BIG_AT,
    chatEpoch: room.chatEpoch,
    slow: slowChat(room) ? SLOW : null,
    me: {
      id: me.id, name: me.name, alive: me.alive, isHost: room.hostId === me.id,
      role: inGame ? me.role : null,
      ready: room.ready.has(me.id),
    },
    players: room.players.map((p) => ({
      id: p.id, name: p.name, alive: p.alive, connected: online(p),
      isHost: room.hostId === p.id,
      role: (ended || (!p.alive && inGame) || p.id === me.id || (isTitan && p.role === 'titan' && inGame)) ? p.role : null,
      ready: room.ready.has(p.id),
      voted: room.phase === 'vote' ? !!room.votes[p.id] : room.phase === 'nominate' ? !!room.noms[p.id] : undefined,
    })),
    log: room.log,
    morning: room.morning,
    voteReveal: room.voteReveal,
    shot: room.shot,
    winner: room.winner,
  };
  if (withChat) {
    v.chat = {};
    for (const ch of ['day', 'titans', 'dead']) if (canSee(room, me, ch)) v.chat[ch] = room.chat[ch];
  }
  if (inGame) {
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
      v.attacks = n.k;
    }
    if (me.role === 'apollo') v.myPick = n.apollo;
    if (me.role === 'athena') v.myPick = n.protect;
    if (me.role === 'aphrodite') { v.aphroditeTurn = room.round === 1 && (aphroditeActs(room) || n.aphrodite); v.myPick = n.aphrodite ? 'done' : null; }
    if (me.role === 'hera' && room.phase === 'potion') {
      v.hera = { heal: room.potions.heal, poison: room.potions.poison, victims: pendingVictims(room, null).map((p) => ({ id: p.id, name: p.name })), done: n.potionDone };
    }
  }
  if (me.role === 'hera' && inGame) v.potions = room.potions;
  if (room.phase === 'hades') {
    const h = player(room, room.hadesId);
    v.hades = { id: h.id, name: h.name };
  }
  if (room.phase === 'nominate') v.myNom = room.noms[me.id] || null;
  if (room.phase === 'vote') { v.myVote = room.votes[me.id] || null; v.ballot = room.ballot; v.nomTally = room.ballot ? room.nomTally : null; }
  if (me.role === 'athena') v.lastProtect = room.lastProtect;
  if (me.role === 'apollo') v.apolloResults = room.apolloResults[me.id] || [];
  return v;
}

function send(res, data) { res.write(`data: ${JSON.stringify(data)}\n\n`); }

// Честите действия (гласове, готовност) се събират и пращат наведнъж до 200 ms.
function broadcastSoon(room) {
  if (room.bTimer) return;
  room.bTimer = setTimeout(() => { room.bTimer = null; broadcast(room); }, 200);
}

function broadcast(room) {
  if (room.bTimer) { clearTimeout(room.bTimer); room.bTimer = null; }
  room.touchedAt = Date.now();
  const set = streams.get(room.code);
  if (!set) return;
  for (const s of set) {
    const p = player(room, s.playerId);
    if (!p) { send(s.res, { kicked: true }); continue; }
    const key = chatKey(room, p);
    send(s.res, viewFor(room, p, key !== s.chatKey));
    s.chatKey = key;
  }
}

function pushChat(room, ch, from, text) {
  const list = room.chat[ch];
  const m = { id: newId(), from: from.id, name: from.name, text, t: Date.now() };
  list.push(m);
  if (list.length > CHAT_LIMIT) list.splice(0, list.length - CHAT_LIMIT);
  room.touchedAt = Date.now();
  for (const s of streams.get(room.code) || []) {
    const p = player(room, s.playerId);
    if (p && canSee(room, p, ch)) send(s.res, { chatMsg: { ch, m, epoch: room.chatEpoch } });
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
        if (x.mode === 'custom' && s.mode === 'auto') { // ръчният режим започва от текущия автоматичен състав
          const c = countRoles(composition(room));
          s.titans = c.titan || 1;
          for (const r of SPECIALS) s.roles[r] = !!c[r];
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
        if (allDone(room.players, (p) => room.ready.has(p.id))) return startNight(room);
      } else if (room.phase === 'day' && me.alive) {
        if (room.ready.has(me.id)) room.ready.delete(me.id); else room.ready.add(me.id);
        if (allDone(alive(room), (p) => room.ready.has(p.id))) return endDay(room);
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
        const vs = pendingVictims(room, null);
        const pick = typeof a.save === 'string' ? a.save : vs[0]?.id;
        if (!vs.some((v) => v.id === pick)) fail('noVictim');
        n.save = pick;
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
    case 'nominate': {
      if (room.phase !== 'nominate' || !me.alive) fail('notNow');
      if (room.noms[me.id]) fail('already');
      const t = player(room, a.target);
      if (!t || !t.alive || t.id === me.id) fail('badTarget');
      room.noms[me.id] = t.id;
      if (allDone(alive(room), (p) => room.noms[p.id])) { broadcast(room); setTimeout(() => resolveNominate(room), 1000); return; }
      break;
    }
    case 'vote': {
      if (room.phase !== 'vote' || !me.alive) fail('notNow');
      if (room.votes[me.id]) fail('already');
      const t = player(room, a.target);
      if (!t || !t.alive || t.id === me.id) fail('badTarget');
      if (room.ballot && !room.ballot.includes(t.id)) fail('notOnBallot');
      room.votes[me.id] = t.id;
      if (allDone(alive(room), (p) => room.votes[p.id])) { broadcast(room); setTimeout(() => resolveVote(room), 1200); return; }
      break;
    }
    case 'chat': {
      let text = String(a.text || '').trim().slice(0, 300);
      if (!text) return;
      const ch = a.channel;
      if (ch === 'day') {
        if (!me.alive || !['day', 'vote', 'nominate', 'morning', 'voteResult', 'shot', 'hades'].includes(room.phase)) fail('dayChatClosed');
      } else if (ch === 'titans') {
        if (!me.alive || me.role !== 'titan' || !['night', 'potion'].includes(room.phase)) fail('titanChatClosed');
      } else if (ch === 'dead') {
        if (me.alive || room.phase === 'lobby') fail('deadOnly');
      } else fail('badChat');
      const now = Date.now();
      if (ch === 'day' && slowChat(room)) {
        text = text.slice(0, SLOW.max);
        if (me.lastDayChat && now - me.lastDayChat < SLOW.cooldown * 1000) fail('slow');
        me.lastDayChat = now;
      }
      if (me.lastChat && now - me.lastChat < 400) fail('tooFast');
      me.lastChat = now;
      pushChat(room, ch, me, text);
      return;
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
  broadcastSoon(room);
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
    const entry = { res, playerId: me.id, chatKey: null };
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
module.exports = { server, rooms, ROLES, T, composition, balance, autoTitans, autoSpecials, BIG_AT };
