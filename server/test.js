// Проверка на автоматичната игра (всички роли): node test.js
const http = require('http');
const assert = require('assert');
const { server, T, rooms } = require('./server.js');
Object.assign(T, { roles: 1, morning: 1, voteResult: 1, potion: 3, hades: 3, shot: 1 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let base;
function post(path, body) {
  return new Promise((res, rej) => {
    const d = JSON.stringify(body);
    const r = http.request(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, (resp) => {
      let s = ''; resp.on('data', (c) => (s += c)); resp.on('end', () => res({ status: resp.statusCode, body: JSON.parse(s || '{}') }));
    });
    r.on('error', rej); r.end(d);
  });
}
function client(name) {
  const c = { name, token: 'tok' + Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 10), state: null };
  c.listen = (code) => new Promise((resolve) => {
    c.req = http.get(`${base}/api/stream?code=${code}&token=${c.token}`, (resp) => {
      let buf = '';
      resp.on('data', (ch) => { buf += ch; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); const l = ev.split('\n').find((x) => x.startsWith('data: ')); if (l) { c.state = JSON.parse(l.slice(6)); resolve(); } } });
    });
  });
  c.act = async (type, extra = {}) => { const r = await post('/api/action', { token: c.token, code: c.code, type, ...extra }); return r; };
  c.must = async (type, extra = {}) => { const r = await c.act(type, extra); assert.equal(r.status, 200, `${c.name} ${type}: ${JSON.stringify(r.body)}`); };
  c.id = () => c.state.me.id;
  return c;
}
async function waitFor(fn, ms = 8000, what = '') { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return; await sleep(20); } throw new Error('timeout ' + what); }

// Създава игра с точно зададени роли.
async function setup(roleList, settings = {}) {
  const cs = roleList.map((r, i) => client(r + i));
  const r = await post('/api/create', { token: cs[0].token, name: cs[0].name });
  const code = r.body.code;
  for (const c of cs.slice(1)) await post('/api/join', { token: c.token, name: c.name, code });
  for (const c of cs) { c.code = code; await c.listen(code); }
  await cs[0].must('start');
  const room = rooms.get(code);
  Object.assign(room.settings, settings);
  room.players.forEach((p, i) => { p.role = roleList[i]; });
  for (const c of cs) await c.must('ready');
  await waitFor(() => cs[0].state.phase === 'night', 3000, 'night');
  const by = (role, k = 0) => cs.filter((c) => c.state.me.role === role)[k];
  return { cs, room, by, code };
}
const phase = (g) => g.cs[0].state.phase;

(async () => {
  await new Promise((r) => server.listen(0, r));
  base = 'http://127.0.0.1:' + server.address().port;

  // ---- Тест 1: Купидон влюбва селянин + Ловец; върколаците ядат селянина -> Ловецът умира от мъка и стреля.
  {
    const g = await setup(['titan', 'titan', 'apollo', 'athena', 'hades', 'hera', 'aphrodite', 'god', 'zeus'], { hadesRule: 'any' });
    const W1 = g.by('titan'), W2 = g.by('titan', 1), V = g.by('god'), H = g.by('hades');
    await g.by('aphrodite').must('night', { targets: [V.id(), H.id()] });
    await sleep(50);
    assert.equal(V.state.lover, H.name); assert.equal(H.state.lover, V.name);
    assert.ok(!W1.state.lover);
    await W1.must('night', { target: V.id() }); await W2.must('night', { target: V.id() });
    await g.by('apollo').must('night', { target: W1.id() });
    await g.by('athena').must('night', { target: g.by('apollo').id() });
    await waitFor(() => phase(g) === 'potion', 4000, 'hera');
    assert.equal(g.by('hera').state.hera.victim.name, V.name);
    assert.ok(!W1.state.hera, 'others do not get witch info');
    await g.by('hera').must('potion', { save: false, poison: null });
    await waitFor(() => phase(g) === 'morning');
    const ds = g.cs[0].state.morning.deaths.map((d) => d.name + ':' + d.cause);
    console.log('T1 morning', ds);
    assert.deepEqual(ds, [V.name + ':night', H.name + ':love']);
    await waitFor(() => phase(g) === 'hades', 3000, 'hades');
    assert.equal(g.cs[0].state.hades.name, H.name);
    assert.equal((await W1.act('shoot', { target: W2.id() })).status, 400);
    await H.must('shoot', { target: W1.id() });
    await waitFor(() => phase(g) === 'shot');
    assert.equal(g.cs[0].state.shot.target.name, W1.name);
    await waitFor(() => phase(g) === 'day');
    console.log('T1 ok: lovers chain + hunter shot');

    // ---- Кмет решава равенство
    for (const c of g.cs) if (c.state.me.alive) await c.must('ready');
    await waitFor(() => phase(g) === 'vote');
    const alive = g.cs.filter((c) => c.state.me.alive); // W2, seer, healer, witch, cupid, mayor = 6
    const M = g.by('zeus'), S = g.by('apollo');
    // 3 гласа за W2 (вкл. кмета), 3 за seer
    const plan = new Map([[M, W2], [S, W2], [g.by('athena'), W2], [W2, S], [g.by('hera'), S], [g.by('aphrodite'), S]]);
    assert.equal(alive.length, 6);
    for (const [c, t] of plan) await c.must('vote', { target: t.id() });
    await waitFor(() => phase(g) === 'voteResult');
    const vr = g.cs[0].state.voteReveal;
    assert.equal(vr.zeusBreak, true); assert.equal(vr.out.name, W2.name);
    await waitFor(() => phase(g) === 'end');
    assert.equal(g.cs[0].state.winner, 'gods');
    console.log('T2 ok: mayor tie-break, village wins');
  }

  // ---- Тест 3: Шапчицата е защитена при жив Ловец; вещицата трови Ловеца -> защитата пада.
  {
    const g = await setup(['titan', 'demeter', 'hades', 'hera', 'god', 'god']);
    const W = g.by('titan'), R = g.by('demeter'), H = g.by('hades'), Wi = g.by('hera');
    await W.must('night', { target: R.id() });
    await waitFor(() => phase(g) === 'potion');
    assert.equal(Wi.state.hera.victim, null, 'rrh protected -> witch sees no victim');
    await Wi.must('potion', { poison: H.id() });
    await waitFor(() => phase(g) === 'morning');
    const ds = g.cs[0].state.morning.deaths.map((d) => d.name);
    console.log('T3 morning', ds);
    assert.ok(ds.includes(R.name) && ds.includes(H.name), 'poisoned hunter -> rrh dies too');
    await waitFor(() => phase(g) !== 'morning');
    assert.equal(phase(g), 'day', 'poisoned hunter does not shoot by default');
    assert.equal(g.room.potions.poison, false);
    console.log('T3 ok: rrh + witch poison, hunter timeout');
  }
  // ---- Тест 4: Шапчица оцелява; вещица спасява жертва
  {
    const g = await setup(['titan', 'demeter', 'hades', 'hera', 'god', 'god']);
    const W = g.by('titan'), R = g.by('demeter');
    await W.must('night', { target: R.id() });
    await waitFor(() => phase(g) === 'potion');
    await g.by('hera').must('potion', {});
    await waitFor(() => phase(g) === 'morning');
    assert.equal(g.cs[0].state.morning.deaths.length, 0);
    await waitFor(() => phase(g) === 'day');
    for (const c of g.cs) await c.must('ready');
    await waitFor(() => phase(g) === 'vote');
    for (const c of g.cs) await c.must('vote', { target: (c === g.by('god') ? g.by('god', 1) : g.by('god')).id() });
    await waitFor(() => phase(g) === 'night', 5000, 'night2');
    const V2 = g.by('god', 1);
    await W.must('night', { target: V2.id() });
    await waitFor(() => phase(g) === 'potion');
    assert.equal(g.by('hera').state.hera.victim.name, V2.name);
    await g.by('hera').must('potion', { save: true });
    await waitFor(() => phase(g) === 'morning');
    assert.equal(g.cs[0].state.morning.deaths.length, 0);
    assert.equal(g.room.potions.heal, false);
    console.log('T4 ok: rrh survives, witch save');
  }
  // ---- Тест 5: тиха първа нощ при 4 души; свързани от различни отбори остават последни
  {
    const g = await setup(['titan', 'aphrodite', 'god', 'god']);
    const W = g.by('titan'), C = g.by('aphrodite'), V1 = g.by('god'), V2 = g.by('god', 1);
    assert.equal((await W.act('night', { target: V2.id() })).status, 400, 'quiet first night');
    await C.must('night', { targets: [W.id(), V1.id()] });
    await waitFor(() => phase(g) === 'morning', 5000);
    assert.equal(g.cs[0].state.morning.deaths.length, 0);
    assert.equal(g.cs[0].state.morning.quietNight, true);
    await waitFor(() => phase(g) === 'day', 5000);
    for (const c of g.cs) await c.must('ready');
    await waitFor(() => phase(g) === 'vote');
    await W.must('vote', { target: V2.id() }); await V1.must('vote', { target: V2.id() }); await C.must('vote', { target: V2.id() }); await V2.must('vote', { target: W.id() });
    await waitFor(() => phase(g) === 'night', 5000);
    await W.must('night', { target: C.id() });
    await waitFor(() => phase(g) === 'end', 6000);
    assert.equal(g.cs[0].state.winner, 'lovers');
    console.log('T5 ok: quiet first night + lovers win');
  }
  // ---- Тест 7: Аполон вижда само Титан / не е Титан
  {
    const g = await setup(['titan', 'apollo', 'god', 'god', 'god', 'god', 'god']);
    await g.by('apollo').must('night', { target: g.by('titan').id() });
    await sleep(50);
    const r = g.by('apollo').state.apolloResults[0];
    assert.equal(r.titan, true); assert.ok(!('role' in r), 'no full role');
    console.log('T7 ok: apollo yes/no');
  }
  // ---- Тест 6: правило по подразбиране — изгонен Ловец не стреля, изяден Ловец стреля
  {
    const g = await setup(['titan', 'hades', 'god', 'god', 'god', 'apollo']);
    const W = g.by('titan'), H = g.by('hades'), V = g.by('god');
    await W.must('night', { target: V.id() });
    await g.by('apollo').must('night', { target: V.id() });
    await waitFor(() => phase(g) === 'day', 5000);
    for (const c of g.cs) if (c.state.me.alive) await c.must('ready');
    await waitFor(() => phase(g) === 'vote');
    for (const c of g.cs) if (c.state.me.alive) await c.must('vote', { target: (c === H ? W : H).id() });
    await waitFor(() => phase(g) === 'voteResult');
    assert.equal(g.cs[0].state.voteReveal.out.name, H.name);
    await waitFor(() => phase(g) !== 'voteResult');
    assert.equal(phase(g), 'night', 'voted-out hunter does not shoot');
    console.log('T6a ok: voted hunter no shot');
  }
  {
    const g = await setup(['titan', 'hades', 'god', 'god', 'god', 'apollo']);
    await g.by('titan').must('night', { target: g.by('hades').id() });
    await g.by('apollo').must('night', { target: g.by('god').id() });
    await waitFor(() => phase(g) === 'hades', 5000);
    await g.by('hades').must('shoot', { target: g.by('titan').id() });
    await waitFor(() => phase(g) === 'end', 5000);
    assert.equal(g.cs[0].state.winner, 'gods');
    console.log('T6b ok: eaten hunter shoots, village wins');
  }
  console.log('ALL OK');
  process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
