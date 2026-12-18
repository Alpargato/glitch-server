import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../game.js';
import { QUESTIONS } from '../questions.js';
import { PHASES, ROLES, resolveImpostorCount, sanitizeName, sanitizeChat, genRoomCode, PROTOCOL_VERSION } from '../../shared/protocol.js';
import { ROOM_ORDER, ROOMS, spawnPoints, canStand, terminalOfRoom, FIX_POINTS, EMERGENCY, VENTS } from '../../shared/map.js';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setup(n = 5, opts = {}) {
  let t = 1_000_000;
  const outbox = new Map();
  const io = {
    send(seat, msg) {
      if (!outbox.has(seat)) outbox.set(seat, []);
      outbox.get(seat).push(msg);
    },
  };
  const rnd = mulberry32(opts.seed || 42);
  const room = new Room('TEST1', io, { now: () => t, rnd });
  const players = [];
  for (let i = 0; i < n; i++) {
    const r = room.addPlayer({ name: 'Jugador' + (i + 1), color: i, topper: 0 });
    assert.ok(r.player, 'player creado');
    players.push(r.player);
  }
  if (!opts.noStart) room.handle(players[0].id, { t: 'start_game' });
  t += 7000;
  room.tick(); // fin del intro
  const imps = room.impostorsAlive();
  return {
    room, players, imps,
    imp: imps[0],
    crew: room.crewAlive(),
    advance(ms) { t += ms; room.tick(); },
    setNow(v) { t = v; },
    now: () => t,
    outbox,
    lastMsg(seatId, t) {
      const arr = (outbox.get(seatId) || []).filter((m) => m.t === t);
      return arr[arr.length - 1];
    },
  };
}

function place(p, x, y) { p.pos = { x, y, vx: 0, vy: 0, facing: 1, anim: 'idle' }; }
function qFor(qid) { for (const r of ROOM_ORDER) { const q = QUESTIONS[r].find((x) => x.id === qid); if (q) return q; } return null; }
function taskOf(p, roomId) { return p.tasks.find((x) => x.roomId === roomId); }

// ---------------------------------------------------------------- protocolo
test('protocolo: constantes y saneado', () => {
  assert.equal(PROTOCOL_VERSION, 'glitch-c2-v2');
  assert.equal(sanitizeName('  <b>Ana</b>  '), 'bAna/b');
  assert.equal(sanitizeName('A'), '');
  assert.equal(sanitizeName('x'.repeat(30)).length, 14);
  assert.equal(sanitizeChat('hola <script>'), 'hola script');
  assert.equal(sanitizeChat('hola puta'), '******');
  const codes = new Set();
  for (let i = 0; i < 200; i++) { const c = genRoomCode(); assert.equal(c.length, 5); codes.add(c); }
  assert.ok(codes.size > 150);
});

test('impostores: automático 1 hasta 6, 2 desde 7; forzado', () => {
  assert.equal(resolveImpostorCount(4, 0), 1);
  assert.equal(resolveImpostorCount(6, 0), 1);
  assert.equal(resolveImpostorCount(7, 0), 2);
  assert.equal(resolveImpostorCount(10, 0), 2);
  assert.equal(resolveImpostorCount(4, 2), 1);
  assert.equal(resolveImpostorCount(8, 1), 1);
  assert.equal(resolveImpostorCount(8, 2), 2);
});

// ---------------------------------------------------------------- banco de preguntas
test('banco de preguntas: 6 salas, formato correcto y explicaciones', () => {
  const ids = new Set();
  for (const room of ROOM_ORDER) {
    const qs = QUESTIONS[room];
    assert.ok(Array.isArray(qs) && qs.length >= 10, `sala ${room} tiene >=10 preguntas`);
    for (const q of qs) {
      assert.ok(!ids.has(q.id), `id único ${q.id}`);
      ids.add(q.id);
      assert.equal(q.options.length, 4, `${q.id} tiene 4 opciones`);
      assert.ok(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 4, `${q.id} correct válido`);
      assert.ok(q.why.length > 20, `${q.id} explicación`);
      assert.ok(q.q.length > 10);
    }
  }
  assert.ok(ROOMS.length === 6);
  assert.equal(ids.size, 100, 'el banco CP2 contiene 100 preguntas');
});

test('tareas: no se repite la pregunta de una sala entre jugadores de la misma partida', () => {
  const s = setup(10, { seed: 20261218 });
  for (const room of ROOM_ORDER) {
    const ids = s.players.map((p) => p.tasks.find((t) => t.roomId === room)?.qid);
    assert.equal(new Set(ids).size, ids.length, `preguntas únicas en ${room}`);
  }
});

// ---------------------------------------------------------------- mapa
test('mapa: spawns y terminales son alcanzables', () => {
  const sp = spawnPoints(10);
  assert.equal(sp.length, 10);
  for (const p of sp) assert.ok(canStand(p.x, p.y, 13), `spawn alcanzable ${p.x},${p.y}`);
  for (const r of ROOMS) {
    const term = terminalOfRoom(r.id);
    assert.ok(term, `terminal de ${r.id}`);
    // alguna posición junto a la terminal debe ser accesible
    let ok = false;
    for (const rad of [0, 30, 60, 90, 120]) {
      for (let a = 0; a < Math.PI * 2 && !ok; a += Math.PI / 12) {
        const x = term.x + Math.cos(a) * rad;
        const y = term.y + Math.sin(a) * rad;
        if (canStand(x, y, 13)) ok = true;
      }
    }
    assert.ok(ok, `alrededor de la terminal ${term.id} es accesible`);
  }
  assert.ok(canStand(EMERGENCY.x, EMERGENCY.y + 175, 13), 'junto al botón de emergencia');
});

// ---------------------------------------------------------------- lobby
test('lobby: colores únicos, capacidad y nombres duplicados', () => {
  const s = setup(4, { noStart: true });
  const r2 = s.room.addPlayer({ name: 'Jugador1', color: 0, topper: 0 });
  assert.ok(r2.player);
  assert.notEqual(r2.player.name, 'Jugador1', 'nombre único');
  assert.notEqual(r2.player.color, 0, 'color reasignado');
  for (let i = 0; i < 6; i++) s.room.addPlayer({ name: 'Extra' + i, color: -1, topper: 0 });
  assert.equal(s.room.players.size, 10);
  const r3 = s.room.addPlayer({ name: 'Nadie', color: -1, topper: 0 });
  assert.ok(r3.error, 'sala llena');
});

test('lobby: solo el anfitrión inicia y mínimo 4 jugadores', () => {
  const s = setup(3, { noStart: true });
  s.room.handle(s.players[0].id, { t: 'start_game' });
  assert.equal(s.room.phase, PHASES.LOBBY);
  assert.ok(s.lastMsg(s.players[0].id, 'error'), 'error por pocos jugadores');
  const s2 = setup(5, { noStart: true });
  s2.room.handle(s2.players[1].id, { t: 'start_game' });
  assert.equal(s2.room.phase, PHASES.LOBBY, 'no anfitrión no inicia');
  s2.room.handle(s2.players[0].id, { t: 'start_game' });
  assert.equal(s2.room.phase, PHASES.INTRO);
  assert.equal(s2.room.impostorsAlive().length, 1);
});

// ---------------------------------------------------------------- partida
test('partida: intro pasa a playing y hay 6 tareas por tripulante', () => {
  const s = setup(5);
  assert.equal(s.room.phase, PHASES.PLAYING);
  for (const c of s.crew) {
    assert.equal(c.tasks.length, 6);
    assert.ok(c.tasks.every((t) => !t.fake));
  }
  assert.equal(s.room.game.totalTasks, 4 * 6);
  for (const i of s.imps) assert.ok(i.tasks.every((t) => t.fake), 'tareas falsas del impostor');
  assert.ok(s.room.game.impostorIds.length === 1);
});

test('tareas: pregunta sin respuesta correcta al cliente; fallar no progresa, acertar sí', () => {
  const s = setup(5);
  const c = s.crew[0];
  const t = taskOf(c, 'hub');
  const term = terminalOfRoom('hub');
  place(c, term.x, term.y + 40);
  s.room.handle(c.id, { t: 'interact', kind: 'terminal', roomId: 'hub' });
  const qmsg = s.lastMsg(c.id, 'task_question');
  assert.ok(qmsg, 'recibe pregunta');
  assert.equal(qmsg.question.options.length, 4);
  assert.equal(qmsg.question.correct, undefined, 'no revela la correcta');
  const q = qFor(t.qid);
  const wrong = (q.correct + 1) % 4;
  s.room.handle(c.id, { t: 'answer', qid: t.qid, option: wrong });
  const res = s.lastMsg(c.id, 'answer_result');
  assert.equal(res.correct, false);
  assert.ok(res.why.length > 10);
  assert.equal(s.room.game.doneTasks, 0);
  assert.equal(t.done, false);
  // no puede repetir inmediatamente
  s.room.handle(c.id, { t: 'answer', qid: t.qid, option: q.correct });
  assert.equal(s.room.game.doneTasks, 0, 'penalización de espera');
  s.advance(6500);
  place(c, term.x, term.y + 40);
  s.room.handle(c.id, { t: 'answer', qid: t.qid, option: q.correct });
  assert.equal(s.lastMsg(c.id, 'answer_result').correct, true);
  assert.equal(s.room.game.doneTasks, 1);
  assert.equal(t.done, true);
});

test('tareas: alejarse de la terminal cancela la respuesta', () => {
  const s = setup(5);
  const c = s.crew[0];
  const t = taskOf(c, 'css');
  const term = terminalOfRoom('css');
  place(c, term.x, term.y + 40);
  s.room.handle(c.id, { t: 'interact', kind: 'terminal', roomId: 'css' });
  place(c, 1500, 900); // lejos
  const q = qFor(t.qid);
  s.room.handle(c.id, { t: 'answer', qid: t.qid, option: q.correct });
  assert.equal(t.done, false);
  assert.ok(s.lastMsg(c.id, 'error'));
});

test('victoria de tripulación por completar todas las tareas', () => {
  const s = setup(5);
  for (const c of s.crew) {
    for (const t of c.tasks) {
      const term = terminalOfRoom(t.roomId);
      place(c, term.x, term.y + 40);
      const q = qFor(t.qid);
      s.room.handle(c.id, { t: 'answer', qid: t.qid, option: q.correct });
    }
  }
  assert.equal(s.room.game.doneTasks, 24);
  assert.equal(s.room.phase, PHASES.END);
  const end = s.lastMsg(s.crew[0].id, 'end');
  assert.equal(end.winner, ROLES.CREW);
  assert.equal(end.reason, 'tasks');
});

test('matar: distancia, enfriamiento, rol y condición de victoria', () => {
  const s = setup(5);
  const imp = s.imp;
  const c0 = s.crew[0];
  const c1 = s.crew[1];
  place(imp, c0.pos.x + 500, c0.pos.y); // lejos
  s.room.handle(imp.id, { t: 'kill', target: c0.id });
  assert.equal(c0.alive, true, 'no mata de lejos');
  place(imp, c0.pos.x + 30, c0.pos.y);
  s.room.handle(imp.id, { t: 'kill', target: c0.id });
  assert.equal(c0.alive, true, 'cooldown inicial');
  s.advance(21000);
  place(imp, c0.pos.x + 30, c0.pos.y);
  s.room.handle(imp.id, { t: 'kill', target: c0.id });
  assert.equal(c0.alive, false);
  assert.equal(s.room.game.bodies.length, 1);
  assert.ok(s.lastMsg(c0.id, 'dead'), 'la víctima recibe dead');
  // inmediato: cooldown impide segundo asesinato
  place(imp, c1.pos.x + 30, c1.pos.y);
  s.room.handle(imp.id, { t: 'kill', target: c1.id });
  assert.equal(c1.alive, true);
  // la tripulación no puede matar
  const c2 = s.crew[1];
  s.room.handle(c2.id, { t: 'kill', target: imp.id });
  assert.equal(imp.alive, true);
});

test('victoria de impostor por superioridad numérica', () => {
  const s = setup(5);
  const imp = s.imp;
  s.advance(21000);
  const crew = [...s.crew];
  // 4 tripulantes; con 3 muertes (4 vivos: 3 crew+imp) imp 1 >= crew 3? no. Tras 3 muertes: 1 crew vs 1 imp -> gana imp
  for (let i = 0; i < 3; i++) {
    const c = crew[i];
    place(imp, c.pos.x + 20, c.pos.y);
    s.room.handle(imp.id, { t: 'kill', target: c.id });
    s.advance(26000);
  }
  assert.equal(s.room.phase, PHASES.END);
  assert.equal(s.lastMsg(s.crew[0].id, 'end').winner, ROLES.IMPOSTOR);
});

test('reunión: reportar cuerpo, votar y expulsar al impostor', () => {
  const s = setup(5);
  const imp = s.imp;
  const c0 = s.crew[0];
  s.advance(21000);
  place(imp, c0.pos.x + 20, c0.pos.y);
  s.room.handle(imp.id, { t: 'kill', target: c0.id });
  const body = s.room.game.bodies[0];
  const reporter = s.crew[1];
  place(reporter, body.x + 30, body.y + 30);
  s.room.handle(reporter.id, { t: 'report' });
  assert.equal(s.room.phase, PHASES.MEETING);
  // votar antes de la discusión falla
  s.room.handle(reporter.id, { t: 'vote', target: imp.id });
  assert.ok(s.lastMsg(reporter.id, 'error'));
  s.advance(31000); // termina discusión
  assert.equal(s.room.game.meeting.stage, 'vote');
  for (const p of s.room.alivePlayers()) {
    s.room.handle(p.id, { t: 'vote', target: imp.id });
  }
  assert.ok(s.room.game.meeting.votingEndsAt < s.now() + 5000);
  s.advance(1600);
  s.room.tick();
  assert.equal(s.room.phase, PHASES.END);
  assert.equal(s.lastMsg(s.crew[1].id, 'end').winner, ROLES.CREW);
});

test('votación: empate o salto de voto no expulsa', () => {
  const s = setup(5);
  s.room.startMeeting('emergency', s.crew[0].id, null);
  s.advance(31000);
  const alive = s.room.alivePlayers();
  // 4 vivos: 2 votan a crew A, 2 a skip -> empate, no expulsa
  s.room.handle(alive[0].id, { t: 'vote', target: 'skip' });
  s.room.handle(alive[1].id, { t: 'vote', target: 'skip' });
  s.room.handle(alive[2].id, { t: 'vote', target: alive[3].id });
  s.room.handle(alive[3].id, { t: 'vote', target: alive[2].id });
  s.room.handle(alive[4].id, { t: 'vote', target: 'skip' });
  s.advance(1600);
  s.room.tick();
  assert.equal(s.room.phase, PHASES.EJECTED);
  const ev = (s.outbox.get(s.crew[0].id) || []).filter((m) => m.t === 'ev' && m.kind === 'ejected').pop();
  assert.ok(ev.noEject || ev.tie);
});

test('sabotaje: reactor explota si no se repara', () => {
  const s = setup(5);
  s.advance(11000);
  s.room.handle(s.imp.id, { t: 'sabotage', type: 'reactor' });
  assert.ok(s.room.game.sabotage, 'sabotaje iniciado');
  assert.equal(s.room.game.sabotage.type, 'reactor');
  s.advance(46000);
  assert.equal(s.room.phase, PHASES.END);
  assert.equal(s.lastMsg(s.crew[0].id, 'end').winner, ROLES.IMPOSTOR);
  assert.equal(s.lastMsg(s.crew[0].id, 'end').reason, 'reactor');
});

test('sabotaje: reactor se repara con dos tripulantes', () => {
  const s = setup(5);
  s.advance(11000);
  s.room.handle(s.imp.id, { t: 'sabotage', type: 'reactor' });
  assert.ok(s.room.game.sabotage, 'sabotaje iniciado');
  const a = s.crew[0];
  const b = s.crew[1];
  place(a, FIX_POINTS.reactorA.x, FIX_POINTS.reactorA.y + 40);
  place(b, FIX_POINTS.reactorB.x, FIX_POINTS.reactorB.y + 40);
  s.room.handle(a.id, { t: 'fix', kind: 'reactor', action: 'start', console: 'A' });
  s.room.handle(b.id, { t: 'fix', kind: 'reactor', action: 'start', console: 'B' });
  s.advance(3800);
  assert.equal(s.room.game.sabotage, null, 'reactor reparado');
  assert.equal(s.room.phase, PHASES.PLAYING);
});

test('sabotaje: luces se reparan manteniendo pulsado', () => {
  const s = setup(5);
  s.advance(11000);
  s.room.handle(s.imp.id, { t: 'sabotage', type: 'lights' });
  assert.equal(s.room.game.sabotage.type, 'lights');
  const a = s.crew[0];
  place(a, FIX_POINTS.lights.x - 60, FIX_POINTS.lights.y);
  s.room.handle(a.id, { t: 'fix', kind: 'lights', action: 'start' });
  s.advance(3800);
  assert.equal(s.room.game.sabotage, null);
});

test('movimiento: el servidor rechaza posiciones fuera del piso', () => {
  const s = setup(5);
  const c = s.crew[0];
  const before = { ...c.pos };
  s.room.handle(c.id, { t: 'move', x: 5, y: 5, vx: 0, vy: 0, facing: 1, anim: 'walk' });
  assert.deepEqual(c.pos.x, before.x);
  // posición válida dentro del muelle (paso pequeño tras un instante)
  s.advance(500);
  const tx = c.pos.x + 10;
  const ty = c.pos.y;
  s.room.handle(c.id, { t: 'move', x: tx, y: ty, vx: 0, vy: 0, facing: 1, anim: 'walk' });
  assert.equal(c.pos.x, tx);
  // salto enorme en el tiempo se permite, pero fuera del piso no
  s.advance(3000);
  s.room.handle(c.id, { t: 'move', x: 2400, y: 500, vx: 0, vy: 0, facing: 1, anim: 'walk' });
  assert.notEqual(c.pos.x, 2400, 'posicion fuera del piso rechazada');
});

test('respiraderos: solo el impostor se teletransporta', () => {
  const s = setup(5);
  const imp = s.imp;
  const vent = VENTS.find((v) => v.id === 'v-css');
  place(imp, vent.x + 20, vent.y);
  s.room.handle(imp.id, { t: 'interact', kind: 'vent', ventId: 'v-css' });
  const evs = (s.outbox.get(imp.id) || []).filter((m) => m.t === 'ev').map((m) => m.kind);
  assert.ok(evs.includes('vented'), 'eventos: ' + evs.join(','));
  const c = s.crew[0];
  const pos = { ...c.pos };
  s.room.handle(c.id, { t: 'interact', kind: 'vent', ventId: 'v-css' });
  assert.deepEqual(c.pos, pos, 'tripulante no usa el respiradero');
});

test('tokens de reconexión: se encuentra el jugador por token', () => {
  const s = setup(5, { noStart: true });
  const p = s.players[2];
  assert.equal(s.room.playerByToken(p.token).id, p.id);
  assert.equal(s.room.playerByToken('nope'), null);
});

test('sala: tras terminar la partida el anfitrión puede volver al lobby', () => {
  const s = setup(5);
  s.room.endGame(ROLES.CREW, 'tasks');
  assert.equal(s.room.phase, PHASES.END);
  s.room.handle(s.players[1].id, { t: 'restart_game' });
  assert.equal(s.room.phase, PHASES.END, 'solo el anfitrión');
  s.room.handle(s.players[0].id, { t: 'restart_game' });
  assert.equal(s.room.phase, PHASES.LOBBY);
  for (const p of s.room.players.values()) { assert.equal(p.role, null); assert.equal(p.alive, true); }
});

test('estado del cliente: los roles ajenos permanecen ocultos durante la partida', () => {
  const s = setup(5);
  const crew = s.crew[0];
  const st = s.room.stateFor(crew.id);
  const impEntry = st.players.find((p) => p.id === s.imp.id);
  assert.equal(impEntry.role, null, 'la tripulación no ve quién es el impostor');
  const stImp = s.room.stateFor(s.imp.id);
  assert.equal(stImp.players.find((p) => p.id === s.imp.id).role, ROLES.IMPOSTOR);
  assert.equal(stImp.players.find((p) => p.id === crew.id).role, ROLES.CREW, 'el impostor conoce los roles');
});
