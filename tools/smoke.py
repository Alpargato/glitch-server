#!/usr/bin/env python3
"""Prueba de humo end-to-end de Glitch a Bordo: Protocolo C2.

Arranca 5 navegadores (4 escritorio + 1 móvil), juega una partida completa contra un
servidor local: menú -> lobby -> rol -> mover -> tarea -> matar -> reunión -> votación ->
expulsión -> victoria -> volver al lobby. Guarda capturas en /tmp/shots y falla con
código != 0 si algo no cuadra o hay errores de JavaScript.

Uso:
  PORT=8080 node server/server.js &          # servidor de partidas local
  npm run dev -- --port 3000 &               # servidor de desarrollo Vite
  python3 tools/smoke.py [--base URL] [--ws URL] [--shots DIR]
"""
import argparse
import json
import os
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright, expect
from playwright.sync_api import Page as _Page

# Con 5 navegadores y WebGL por software, requestAnimationFrame va muy lento:
# sondeamos por intervalo en lugar de por fotograma.
_orig_wff = _Page.wait_for_function
def _wff(self, expression, arg=None, timeout=None, polling=None):
    return _orig_wff(self, expression, arg=arg, timeout=timeout, polling=polling or 300)
_Page.wait_for_function = _wff

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--base', default='http://localhost:3000')
ap.add_argument('--ws', default='ws://localhost:8080')
ap.add_argument('--shots', default='/tmp/shots')
ap.add_argument('--headed', action='store_true')
args = ap.parse_args()
os.makedirs(args.shots, exist_ok=True)

QMAP = {}
raw = subprocess.check_output(
    ['node', '-e', 'import("./server/questions.js").then(m=>process.stdout.write(JSON.stringify(m.QUESTIONS)))'],
    cwd=ROOT)
for _room, lst in json.loads(raw).items():
    for q in lst:
        QMAP[q['q']] = q

INIT = """(p) => {
  try {
    if (!/^https?:$/.test(location.protocol)) return;
    const k = 'glitchc2.settings.v1';
    const cur = JSON.parse(localStorage.getItem(k) || '{}');
    cur.profile = Object.assign({}, cur.profile || {}, { name: p.name, color: p.color, topper: p.topper });
    localStorage.setItem(k, JSON.stringify(cur));
  } catch (e) {}
}"""

errors = []
steps = []


def ok(msg):
    steps.append(msg)
    print('  ✔', msg, flush=True)


def watch(page, label):
    page.on('pageerror', lambda e: errors.append(f'{label} pageerror: {e}'))
    page.on('console', lambda m: errors.append(f'{label} console.error: {m.text}') if m.type == 'error' else None)


def shot(page, name, full=False):
    t = time.time()
    page.screenshot(path=os.path.join(args.shots, name), full_page=full, timeout=90000)
    print(f'    (captura {name} en {time.time() - t:.1f}s)', flush=True)


def phase(page):
    return page.evaluate("() => window.__glitch && window.__glitch.app.state && window.__glitch.app.state.phase")


def world_ready(page):
    return page.evaluate("() => !!(window.__glitch && window.__glitch.app.world && window.__glitch.app.world.snapshot())")


def snap(page):
    return page.evaluate("() => window.__glitch.app.world.snapshot()")


def st(page):
    return page.evaluate("() => window.__glitch.app.state")


def self_id(page):
    return page.evaluate("() => window.__glitch.app.selfId")


def tp(page, x, y):
    page.evaluate("([x, y]) => { const a = window.__glitch.app; a.world.teleportSelf(x, y); a.sock.send({ t: 'move', x, y, vx: 0, vy: 0, facing: 1, anim: 'idle' }); }", [x, y])
    page.wait_for_timeout(350)


def action(page, name):
    return page.evaluate("(n) => window.__glitch.app.world.doAction(n)", name)


def view_pos(page, who_id):
    """Posición de otro jugador según el propio cliente (sincronizada por el servidor)."""
    for p in snap(page)['players']:
        if p['id'] == who_id:
            return p['x'], p['y']
    return None


def my_pos(page):
    me = self_id(page)
    for p in snap(page)['players']:
        if p['id'] == me or p['self']:
            return p['x'], p['y']
    return None


def wait_phase(page, ph, timeout=40000):
    page.wait_for_function("(ph) => window.__glitch && window.__glitch.app.state && window.__glitch.app.state.phase === ph", arg=ph, timeout=timeout)


def wait_world(page):
    page.wait_for_function("() => !!(window.__glitch && window.__glitch.app.world && window.__glitch.app.world.snapshot())", timeout=40000)


def do_kill(imp, victim, target_id):
    """Se coloca junto a la víctima (según la posición sincronizada) y la elimina.
    El servidor limita la distancia por salto (anti-trampas), así que se espera a que
    crezca la ventana y se comprueba, en la vista de la víctima, que el servidor ya nos
    ha colocado cerca antes de matar."""
    imp_id = self_id(imp)
    for _ in range(8):
        p = view_pos(imp, target_id)
        if not p:
            time.sleep(0.5)
            continue
        imp.wait_for_timeout(1300)
        tp(imp, p[0], p[1])
        imp.wait_for_timeout(700)
        try:
            victim.wait_for_function(
                "([iid, x, y]) => (window.__glitch.app.world.snapshot() || {players: []}).players.some(q => q.id === iid && Math.hypot(q.x - x, q.y - y) < 90)",
                arg=[imp_id, p[0], p[1]], timeout=4000)
        except Exception:
            continue
        if action(imp, 'kill'):
            return True
        time.sleep(0.4)
    return False


def kill_ready(page):
    page.wait_for_function("() => { const a = window.__glitch.app; return !a.state || a.now() >= a.state.killCooldownEndsAt; }", timeout=40000)


def toasts(page):
    return page.evaluate("() => Array.from(document.querySelectorAll('.toast')).map(t => t.textContent)")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None, headless=not args.headed, args=['--autoplay-policy=no-user-gesture-required', '--disable-gpu'])
    people = [('Ana', 0), ('Beto', 1), ('Clara', 2), ('Dani', 3)]
    ctxs, pages = [], []
    for name, color in people:
        c = browser.new_context(viewport={'width': 1440, 'height': 900})
        c.add_init_script(script='(%s)(%s)' % (INIT, json.dumps({'name': name, 'color': color, 'topper': color % 6})))
        pages.append(c.new_page())
        ctxs.append(c)
    mob = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    mob.add_init_script(script='(%s)(%s)' % (INIT, json.dumps({'name': 'Eva', 'color': 4, 'topper': 2})))
    pages.append(mob.new_page())
    names = [n for n, _ in people] + ['Eva']
    labels = names
    for p, l in zip(pages, labels):
        watch(p, l)
        p.set_default_timeout(20000)

    host, p2, p3, p4, pmob = pages
    import atexit
    atexit.register(lambda: errors and (print('\nERRORES DE JAVASCRIPT (dump):', flush=True), [print('  ✘', e, flush=True) for e in errors[:40]]))

    # 1. Menú + crear sala ---------------------------------------------------------
    print('[1] Menú y crear sala')
    host.goto(f'{args.base}/?server={args.ws}')
    host.fill('.pe-name', 'Ana')
    host.wait_for_timeout(500)
    shot(host, '01_menu.png', full=True)
    ok('menú renderizado con nombre')
    host.click('button:has-text("Crear sala")')
    host.wait_for_function("() => { const e = document.querySelector('.lobby-code'); return e && /^[A-Z0-9]{5}$/.test(e.textContent.trim()); }")
    code = host.inner_text('.lobby-code').strip()
    ok(f'sala creada con código {code}')

    # 2. Unirse los demás ---------------------------------------------------------
    print('[2] Unirse 4 jugadores')
    for p in pages[1:]:
        p.goto(f'{args.base}/?server={args.ws}#room={code}')
    for l, p in zip(labels, pages):
        try:
            p.wait_for_function("(code) => { const e = document.querySelector('.lobby-code'); return e && e.textContent.trim() === code; }", arg=code, timeout=60000)
        except Exception:
            shot(p, f'fallo_lobby_{l}.png')
            print(f"  ✘ {l} no llegó al lobby: view={p.evaluate('() => window.__glitch && window.__glitch.app.view')} code={p.evaluate('() => [...document.querySelectorAll(".lobby-code")].map(e => e.textContent)')}", flush=True)
            raise
    host.wait_for_function("() => document.querySelectorAll('.pcard:not(.slot)').length === 5", timeout=30000)
    ok('5 jugadores en el lobby')
    host.evaluate("() => window.__glitch.app.updateSettings({ killCooldown: 15, discussionTime: 15, votingTime: 15 })")
    host.wait_for_function("() => window.__glitch.app.state.settings.killCooldown === 15")
    wait_world(host)
    host.wait_for_timeout(700)
    shot(host, '02_lobby.png', full=True)
    shot(pmob, '02_lobby_movil.png', full=True)

    # 3. Listos + empezar ---------------------------------------------------------
    print('[3] Listo y empezar')
    for p in pages:
        p.click('.btn-ready')
    host.wait_for_function("() => !document.querySelector('.start-btn, .start-col button').disabled", timeout=20000)
    host.click('.start-col button')
    for p, l in zip(pages, labels):
        try:
            # el cartel de rol se muestra al empezar (o en cuanto el mundo termina de cargar)
            p.wait_for_function("() => window.__glitch && window.__glitch.app.introKey !== ''", timeout=90000)
            if l in ('Ana', 'Eva'):
                p.wait_for_timeout(700)
                shot(p, '03_intro_rol.png' if l == 'Ana' else '03_intro_rol_movil.png')
        except Exception:
            print(f'  ✘ intro no visible en {l}: view={p.evaluate("() => window.__glitch.app.view")} phase={p.evaluate("() => window.__glitch.app.state && window.__glitch.app.state.phase")} world={p.evaluate("() => !!window.__glitch.app.world")}', flush=True)
            raise
    roles = {}
    for p, l in zip(pages, labels):
        roles[l] = 'EL GLITCH' if p.evaluate("() => window.__glitch.app.state.myRole") == 'impostor' else 'TRIPULACIÓN'
    imps = [l for l, r in roles.items() if 'GLITCH' in r]
    crews = [l for l, r in roles.items() if 'GLITCH' not in r]
    ok(f'cartel de rol mostrado: {roles}')
    assert len(imps) == 1 and len(crews) == 4, f'roles incorrectos: {roles}'
    imp = pages[labels.index(imps[0])]
    crew_pages = {l: p for l, p in zip(labels, pages) if l in crews}

    # 4. Jugar --------------------------------------------------------------------
    print('[4] Fase de juego')
    for p in pages:
        wait_phase(p, 'playing', 40000)
        wait_world(p)
        if p.is_visible('.intro-card button:has-text("Continuar")'):
            p.click('.intro-card button:has-text("Continuar")')
            p.wait_for_function("() => !document.querySelector('.intro-card')", timeout=15000)
    host.wait_for_timeout(1200)
    shot(host, '04_juego.png')
    shot(pmob, '04_juego_movil.png')
    ok('fase playing en los 5 clientes, canvas Phaser activo')

    # 5. Movimiento con teclado ---------------------------------------------------
    p2 = crew_pages[crews[0]]
    x0, y0 = my_pos(p2)
    p2.keyboard.down('d')
    p2.wait_for_timeout(1200)
    p2.keyboard.up('d')
    p2.wait_for_timeout(300)
    x1, y1 = my_pos(p2)
    # headless con WebGL por software renderiza a pocos FPS: basta con que se mueva
    assert x1 - x0 > 10, f'movimiento a la derecha no detectado: {x0} -> {x1}'
    ok(f'movimiento con teclado ({x0:.0f} -> {x1:.0f})')

    # 6. Tarea CP2 en la terminal del Muelle --------------------------------------
    print('[6] Tarea CP2')
    tp(p2, 2211, 400)
    assert action(p2, 'use'), 'la acción "usar" no estaba disponible junto a la terminal'
    p2.wait_for_selector('.qcard', state='visible', timeout=15000)
    qtext = p2.inner_text('.q-text').strip()
    q = QMAP.get(qtext)
    assert q, f'pregunta no encontrada en el banco: {qtext!r}'
    assert len(p2.query_selector_all('.opt')) == 4
    p2.wait_for_timeout(500)
    shot(p2, '05_pregunta.png')
    p2.locator('.opt').nth(q['correct']).click()
    p2.wait_for_selector('.fb-title', state='visible', timeout=15000)
    expect(p2.locator('.fb-title')).to_contain_text('Correcto')
    p2.wait_for_timeout(400)
    shot(p2, '06_respuesta_correcta.png')
    # tras acertar, la pregunta se cierra sola a los 2,6 s (deja leer la explicación)
    p2.wait_for_function("() => !document.querySelector('.qcard')", timeout=15000)
    p2.wait_for_function("() => { const a = window.__glitch.app; return a.state.myTasks.some(t => t.roomId === 'hub' && t.done); }", timeout=15000)
    ok(f'pregunta de CP2 resuelta y tarea marcada ({q["id"]})')

    # 7. El Glitch mata ------------------------------------------------------------
    print('[7] Eliminación')
    kill_ready(imp)
    victim_label = crews[1]
    victim = crew_pages[victim_label]
    victim_id = self_id(victim)
    imp.wait_for_function("(vid) => window.__glitch.app.world.snapshot()['players'].some(p => p.id === vid)", arg=victim_id, timeout=15000)
    assert do_kill(imp, victim, victim_id), f'kill no disponible: toasts={toasts(imp)}'
    imp.wait_for_timeout(600)
    print('    debug imp pos', my_pos(imp), 'victim pos', my_pos(victim), 'toasts', toasts(imp), 'cooldown', st(imp)['killCooldownEndsAt'] - imp.evaluate('() => window.__glitch.app.now()'), flush=True)
    try:
        imp.wait_for_function("() => window.__glitch.app.state.bodies.length >= 1", timeout=10000)
    except Exception:
        print('    debug fail toasts', toasts(imp), 'victim alive', [p['alive'] for p in st(victim)['players'] if p['id'] == self_id(victim)], 'phase', phase(imp), flush=True)
        raise
    victim.wait_for_function("() => { const a = window.__glitch.app; const me = a.state.players.find(p => p.id === a.selfId); return me && !me.alive; }", timeout=10000)
    ok(f'El Glitch ({imps[0]}) eliminó a {victim_label}; {victim_label} es fantasma')
    imp.wait_for_timeout(600)
    shot(imp, '07_tras_matar.png')

    # 8. Reportar cuerpo -> reunión -> votación -> expulsión ----------------------
    print('[8] Reunión y votación')
    reporter = crew_pages[crews[0]]
    body = st(reporter)['bodies'][0]
    tp(reporter, body['x'], body['y'] + 20)
    assert action(reporter, 'report'), 'reportar no disponible junto al cuerpo'
    for p in pages:
        p.wait_for_selector('.meeting-ov', state='visible', timeout=15000)
    host.wait_for_timeout(800)
    shot(host, '08_reunion.png')
    ok('reunión abierta en todos los clientes')
    host.wait_for_function("() => { const e = document.querySelector('.stage-lbl'); return e && /VOTACIÓN/.test(e.textContent); }", timeout=40000)
    for l, p in zip(labels, pages):
        me = [x for x in st(p)['players'] if x['id'] == self_id(p)][0]
        if not me['alive']:
            continue  # los fantasmas no votan
        p.wait_for_selector('.skip-btn', state='visible', timeout=20000)
        p.click('.skip-btn')
    host.wait_for_selector('.eject-ov', state='visible', timeout=20000)
    host.wait_for_timeout(800)
    shot(host, '09_expulsion.png')
    ejected_txt = host.inner_text('.eject-ov')
    ok('pantalla de expulsión mostrada (saltaron el voto)')
    for p in pages:
        wait_phase(p, 'playing', 40000)

    # 9. Seguir matando hasta que gane El Glitch ---------------------------------
    print('[9] Ronda de eliminatorias hasta el final')
    kills = 1
    guard = 0
    while phase(host) == 'playing' and guard < 6:
        guard += 1
        alive = [l for l, cp in crew_pages.items() if any(p['id'] == self_id(cp) and p['alive'] for p in st(cp)['players'])]
        if not alive:
            break
        kill_ready(imp)
        target_label = alive[0]
        tid = self_id(crew_pages[target_label])
        imp.wait_for_function("(vid) => window.__glitch.app.world.snapshot()['players'].some(p => p.id === vid)", arg=tid, timeout=15000)
        assert do_kill(imp, crew_pages[target_label], tid), f'kill no disponible: toasts={toasts(imp)}'
        kills += 1
        ok(f'eliminación {kills}: {target_label}')
        time.sleep(1.5)
    for p in pages:
        p.wait_for_selector('.end-ov', state='visible', timeout=30000)
    txt = host.inner_text('.end-ov')
    assert 'EL GLITCH HA GANADO' in txt, txt[:300]
    assert host.query_selector_all('.end-players .ep').__len__() >= 5
    ok('pantalla final con victoria de El Glitch, quién era quién y revisión de preguntas')
    host.wait_for_timeout(1000)
    shot(host, '10_final.png', full=True)
    shot(pmob, '10_final_movil.png', full=True)

    # 10. Volver al lobby ---------------------------------------------------------
    host.click('.end-ov button:has-text("Volver al lobby")')
    wait_phase(host, 'lobby', 20000)
    host.wait_for_selector('.lobby-code', state='visible')
    ok('vuelta al lobby tras la partida')

    browser.close()

def _dump():
    for e in errors[:40]:
        print('  ✘', e, flush=True)

if errors:
    print('\nERRORES DE JAVASCRIPT:', flush=True)
    _dump()
    sys.exit(1)
print('\nTODO OK (%d comprobaciones). Capturas en %s' % (len(steps), args.shots))
