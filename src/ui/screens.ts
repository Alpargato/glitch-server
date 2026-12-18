// Pantallas de fuera de partida: menú, ajustes, ayuda y navegador de salas.
import { h, clear, icon, toast, COLORS } from './dom';
import { ProfileEditor, sanitizeNameClient } from './profileEditor';
import { GAME_TITLE, GAME_SUBTITLE, GAME_TAGLINE, ROOM_META, HOW_TO, TIPS, CONTROLS } from '../content/labels';
import { GLOSSARY } from '../content/glossary';
import type { App } from '../app/app';
import type { RoomPublic, Phase } from '../types';
import { normalizeServerUrl } from '../app/settings';

// ------------------------------------------------------------------ logo
export function logoMark(size = 120): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const s = size / 128;
  g.scale(s, s);
  g.translate(64, 64);
  // fondo
  const bg = g.createLinearGradient(-60, -60, 60, 60);
  bg.addColorStop(0, '#151d3f');
  bg.addColorStop(1, '#070a18');
  g.beginPath();
  g.roundRect(-62, -62, 124, 124, 30);
  g.fillStyle = bg;
  g.fill();
  g.strokeStyle = 'rgba(25,240,255,0.55)';
  g.lineWidth = 2.5;
  g.stroke();
  // rejilla
  g.save();
  g.beginPath();
  g.roundRect(-62, -62, 124, 124, 30);
  g.clip();
  g.strokeStyle = 'rgba(120,200,255,0.10)';
  g.lineWidth = 1;
  for (let i = -60; i <= 60; i += 12) {
    g.beginPath(); g.moveTo(i, -62); g.lineTo(i, 62); g.stroke();
    g.beginPath(); g.moveTo(-62, i); g.lineTo(62, i); g.stroke();
  }
  g.restore();
  // personaje
  g.save();
  g.translate(0, 14);
  const body = g.createLinearGradient(-34, -50, 34, 30);
  body.addColorStop(0, '#9ff5ff');
  body.addColorStop(0.5, '#2bb8e8');
  body.addColorStop(1, '#135e96');
  g.beginPath();
  g.roundRect(-34, -44, 68, 74, 32);
  g.fillStyle = body;
  g.fill();
  g.strokeStyle = '#05060f';
  g.lineWidth = 4;
  g.stroke();
  // mochila
  g.beginPath();
  g.roundRect(-48, -24, 20, 34, 8);
  g.fillStyle = '#1b5a86';
  g.fill();
  g.stroke();
  // visor
  g.beginPath();
  g.roundRect(-22, -34, 48, 26, 12);
  g.fillStyle = '#0a0d1f';
  g.fill();
  g.save();
  g.beginPath();
  g.roundRect(-19, -31, 42, 20, 10);
  g.clip();
  const glass = g.createLinearGradient(-19, -31, 23, -11);
  glass.addColorStop(0, '#f2ffff');
  glass.addColorStop(0.5, '#8ff2ff');
  glass.addColorStop(1, '#1b9ed8');
  g.fillStyle = glass;
  g.fillRect(-19, -31, 42, 20);
  g.fillStyle = '#0b1530';
  g.fillRect(-19, -23, 42, 2.5);
  g.fillStyle = 'rgba(10,20,44,0.9)';
  g.beginPath();
  g.ellipse(8, -21, 5, 6, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // antena
  g.strokeStyle = '#c7d2ff';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(14, -44);
  g.quadraticCurveTo(22, -60, 28, -66);
  g.stroke();
  g.fillStyle = '#ff2e88';
  g.shadowColor = '#ff2e88';
  g.shadowBlur = 12;
  g.beginPath();
  g.arc(29, -67, 5, 0, Math.PI * 2);
  g.fill();
  g.shadowBlur = 0;
  g.restore();
  // glitch
  g.save();
  g.globalCompositeOperation = 'source-atop';
  for (const [y, w, x, col] of [[-18, 46, -52, 'rgba(255,46,136,0.55)'], [16, 34, -30, 'rgba(25,240,255,0.35)'], [-52, 26, 6, 'rgba(255,255,255,0.25)']] as const) {
    g.fillStyle = col;
    g.fillRect(x, y, w, 3.5);
  }
  g.restore();
  return c;
}

export function screenHeader(title: string, sub: string | null, onBack: (() => void) | null, extra?: HTMLElement): HTMLElement {
  return h('header', { class: 'scr-head' },
    onBack ? h('button', { class: 'btn btn-icon btn-ghost', type: 'button', 'aria-label': 'Volver', onClick: onBack }, icon('back')) : null,
    h('div', { class: 'scr-title' }, h('h1', { text: title }), sub ? h('p', { text: sub }) : null),
    extra ? h('div', { class: 'scr-extra' }, extra) : null);
}

// ------------------------------------------------------------------ MENÚ
export class MenuScreen {
  root: HTMLElement;
  profileEditor: ProfileEditor;
  private statusChip: HTMLElement;
  private statusText: HTMLElement;
  private banner: HTMLElement;
  private nameWarn: HTMLElement;

  constructor(private app: App) {
    const logo = logoMark(132);
    logo.className = 'brand-logo';
    this.statusChip = h('span', { class: 'chip chip-warn' }, h('span', { class: 'dot' }), h('span', { text: 'Sin servidor' }));
    this.statusText = h('span', { class: 'srv-text', text: 'Configura tu servidor para jugar online.' });
    this.banner = h('div', { class: 'banner-warn' },
      h('div', { class: 'bw-ic' }, icon('alert', 22)),
      h('div', { class: 'bw-body' },
        h('strong', { text: 'Servidor no configurado' }),
        h('span', { text: 'Configura la conexión del servidor para jugar online.' })),
      h('button', { class: 'btn btn-primary', type: 'button', onClick: () => app.goto('settings') }, 'Abrir ajustes'));
    this.nameWarn = h('div', { class: 'name-warn', text: 'Ponle un nombre a tu Minibot para continuar.' });
    this.profileEditor = new ProfileEditor(app.settings.profile, {
      onChange: (p) => { app.applyProfile(p); this.refreshName(); },
    });
    const chips = ROOM_META.map((r, i) => h('div', {
      class: 'orb', style: { color: r.color, '--i': String(i), '--c': r.color },
    }, h('span', { class: 'orb-ic', text: r.icon }), h('span', { class: 'orb-name', text: r.short })));
    this.root = h('section', { class: 'view screen menu-screen' },
      h('div', { class: 'menu-deco' }, ...chips),
      h('header', { class: 'brand' },
        logo,
        h('div', { class: 'wordmark' },
          h('div', { class: 'wm-top', text: GAME_TITLE }),
          h('div', { class: 'wm-bot', text: GAME_SUBTITLE }),
          h('p', { class: 'tagline', text: GAME_TAGLINE }))),
      h('div', { class: 'menu-main' },
        h('div', { class: 'panel profile-panel' },
          h('h2', { class: 'panel-title' }, icon('users', 18), 'Tu Minibot'),
          this.profileEditor.root,
          this.nameWarn,
        ),
        h('div', { class: 'panel actions-panel' },
          this.banner,
          h('button', { class: 'btn btn-primary btn-xl', type: 'button', onClick: () => app.goto('browser') }, icon('play', 26), h('span', { class: 'bl-main', text: 'Jugar' }), h('span', { class: 'bl-sub', text: 'Ver salas abiertas o crear una' })),
          h('div', { class: 'actions-row' },
            h('button', { class: 'btn btn-secondary btn-lg', type: 'button', onClick: () => app.createRoom() }, icon('users', 22), 'Crear sala'),
            h('button', { class: 'btn btn-secondary btn-lg', type: 'button', onClick: () => app.goto('browser', { focus: 'code' }) }, icon('key', 22), 'Unirse con código'),
          ),
          h('div', { class: 'actions-small' },
            h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => app.goto('help') }, icon('help', 18), 'Cómo jugar'),
            h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => app.goto('help', { tab: 'glossary' }) }, icon('eye', 18), 'Glosario'),
            h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => app.goto('settings') }, icon('gear', 18), 'Ajustes'),
          ),
          h('div', { class: 'server-status' }, this.statusChip, this.statusText),
        )),
      h('footer', { class: 'menu-foot' },
        h('span', { text: 'Juego didáctico para el Certificado de Profesionalidad de Confección de páginas web (CP2).' }),
        h('span', { class: 'foot-dim', text: '4 a 10 jugadores · salas por código · sin registro' })),
    );
    this.refreshName();
  }

  private refreshName() {
    const ok = sanitizeNameClient(this.app.settings.profile.name).length >= 1;
    this.nameWarn.classList.toggle('show', !ok);
  }

  refresh() {
    const ok = this.app.hasServer();
    this.statusChip.className = `chip ${ok ? (this.app.connStatus === 'open' ? 'chip-ok' : 'chip-warn') : 'chip-bad'}`;
    const txt = !ok ? 'Sin servidor' : this.app.connStatus === 'open' ? `Conectado · ${this.app.latency} ms` : this.app.statusDetail || 'Conectando…';
    (this.statusChip.lastElementChild as HTMLElement).textContent = txt;
    this.statusText.textContent = ok ? 'Servidor: ' + (this.app.serverDisplay() || '') : 'Configura tu servidor para jugar online.';
    this.banner.classList.toggle('show', !ok);
    this.profileEditor.setProfile(this.app.settings.profile);
    this.refreshName();
  }
}

// ------------------------------------------------------------------ AJUSTES
export class SettingsScreen {
  root: HTMLElement;
  editor: ProfileEditor;
  private urlInput: HTMLInputElement;
  private testOut: HTMLElement;
  private sfx: HTMLInputElement;
  private music: HTMLInputElement;
  private testing = false;

  constructor(private app: App) {
    this.urlInput = h('input', {
      class: 'input mono', type: 'url', placeholder: 'wss://servidor-de-partidas.example', value: app.settings.serverUrl, autocomplete: 'off', spellcheck: false, 'aria-label': 'URL del servidor',
    }) as HTMLInputElement;
    this.testOut = h('div', { class: 'test-out', 'aria-live': 'polite' });
    this.sfx = h('input', { type: 'range', min: 0, max: 100, value: Math.round(app.settings.sfx * 100), 'aria-label': 'Volumen de efectos' }) as HTMLInputElement;
    this.music = h('input', { type: 'range', min: 0, max: 100, value: Math.round(app.settings.music * 100), 'aria-label': 'Volumen de música' }) as HTMLInputElement;
    this.sfx.addEventListener('input', () => app.setSound(this.sfx.valueAsNumber / 100, this.music.valueAsNumber / 100));
    this.music.addEventListener('input', () => app.setSound(this.sfx.valueAsNumber / 100, this.music.valueAsNumber / 100));
    this.editor = new ProfileEditor(app.settings.profile, { onChange: (p) => { app.applyProfile(p, false); } });
    this.root = h('section', { class: 'view screen settings-screen' },
      screenHeader('Ajustes', 'Servidor, perfil y sonido', () => app.saveAndBack()),
      h('div', { class: 'settings-grid' },
        h('div', { class: 'panel' },
          h('h2', { class: 'panel-title' }, icon('wifi', 18), 'Servidor de partidas'),
          h('p', { class: 'muted', text: 'Conexión del servidor de partidas. Se acepta https://…, wss://… o solo el host.' }),
          this.urlInput,
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn btn-secondary', type: 'button', onClick: () => this.test() }, 'Probar conexión'),
            h('button', { class: 'btn btn-primary', type: 'button', onClick: () => this.save() }, icon('check', 18), 'Guardar y conectar'),
          ),
          this.testOut,
          h('p', { class: 'fine', text: 'El servidor puede tardar unos segundos en responder después de un periodo sin actividad.' }),
        ),
        h('div', { class: 'panel' },
          h('h2', { class: 'panel-title' }, icon('users', 18), 'Perfil'),
          this.editor.root,
        ),
        h('div', { class: 'panel' },
          h('h2', { class: 'panel-title' }, icon('sound', 18), 'Sonido'),
          h('div', { class: 'slider-row' }, h('label', { text: 'Efectos' }), this.sfx),
          h('div', { class: 'slider-row' }, h('label', { text: 'Música' }), this.music),
          h('p', { class: 'fine', text: 'Todo el audio es procedural (WebAudio) y se genera en tu navegador.' }),
          h('h2', { class: 'panel-title' }, icon('key', 18), 'Controles'),
          h('div', { class: 'controls-mini' }, ...CONTROLS.map(([k, d]) => h('div', {}, h('kbd', { text: k }), h('span', { text: d })))),
        ),
      ));
  }

  refresh() {
    this.urlInput.value = this.app.settings.serverUrl;
    this.editor.setProfile(this.app.settings.profile);
    this.sfx.value = String(Math.round(this.app.settings.sfx * 100));
    this.music.value = String(Math.round(this.app.settings.music * 100));
  }

  private save() {
    const url = normalizeServerUrl(this.urlInput.value);
    if (this.urlInput.value.trim() && !url) { toast('URL de servidor no válida', 'bad'); return; }
    this.app.saveSettings({ serverUrl: url });
    this.app.saveAndBack();
  }

  private async test() {
    if (this.testing) return;
    const url = normalizeServerUrl(this.urlInput.value);
    if (!url) { this.testOut.className = 'test-out bad'; this.testOut.textContent = 'Escribe primero la URL de tu servidor.'; return; }
    this.testing = true;
    this.testOut.className = 'test-out';
    this.testOut.textContent = 'Probando conexión…';
    const r = await this.app.testServer(url);
    this.testing = false;
    this.testOut.className = `test-out ${r.ok ? 'ok' : 'bad'}`;
    this.testOut.textContent = r.msg;
  }
}

// ------------------------------------------------------------------ AYUDA
export class HelpScreen {
  root: HTMLElement;
  private tabs: [string, string, () => HTMLElement][];
  private body: HTMLElement;
  private tabRow: HTMLElement;
  private current = 'how';

  constructor(private app: App) {
    this.body = h('div', { class: 'help-body' });
    this.tabRow = h('div', { class: 'tabs', role: 'tablist' });
    this.tabs = [
      ['how', 'Cómo jugar', () => this.tabHow()],
      ['controls', 'Controles', () => this.tabControls()],
      ['rooms', 'Las 6 salas', () => this.tabRooms()],
      ['glossary', 'Glosario', () => this.tabGlossary()],
      ['tips', 'Consejos CP2', () => this.tabTips()],
    ];
    for (const [id, label] of this.tabs) {
      this.tabRow.appendChild(h('button', {
        class: 'tab', type: 'button', role: 'tab', 'data-tab': id, onClick: () => this.showTab(id),
      }, label));
    }
    this.root = h('section', { class: 'view screen help-screen' },
      screenHeader('Cómo jugar', 'Todo lo que necesitas para no quedar en evidencia', () => app.goto('menu')),
      this.tabRow, this.body);
    this.showTab('how');
  }

  showTab(id: string) {
    this.current = id;
    for (const b of this.tabRow.querySelectorAll('.tab')) b.classList.toggle('sel', (b as HTMLElement).dataset.tab === id);
    const t = this.tabs.find((x) => x[0] === id);
    clear(this.body);
    if (t) this.body.appendChild(t[2]());
  }

  private tabHow(): HTMLElement {
    return h('div', { class: 'help-cols' },
      h('div', { class: 'steps' }, ...HOW_TO.map((s, i) => h('div', { class: 'step' },
        h('div', { class: 'step-n', text: String(i + 1) }),
        h('div', {}, h('h3', { text: s.title.replace(/^\d+\.\s*/, '') }), h('p', { text: s.text }))))),
      h('div', { class: 'panel side-panel' },
        h('h3', {}, icon('eye', 18), 'Resumen de reglas'),
        h('ul', { class: 'bullets' },
          h('li', {}, h('b', { text: '4–10 jugadores' }), ' en una sala. Con menos de 7 hay 1 impostor; con 7 o más, 2 (auto).'),
          h('li', {}, h('b', { text: '6 tareas por tripulante' }), ': una por sala, respondiendo una pregunta de CP2.'),
          h('li', {}, h('b', { text: 'Gana la tripulación' }), ' si completa todas las tareas o expulsa a todos los Glitch.'),
          h('li', {}, h('b', { text: 'Gana el Glitch' }), ' si los vivos se igualan o el reactor explota.'),
          h('li', {}, h('b', { text: 'Fantasmas' }), ' completan tareas, practican preguntas y chatean entre ellos.'),
          h('li', {}, h('b', { text: 'Sin registro' }), ': elige nombre, color y accesorio, y comparte el código.')),
        h('p', { class: 'fine', text: 'Las preguntas y sus explicaciones son contenido del curso de Confección de páginas web (CP2). Aprender bien te ayuda a ganar.' })),
    );
  }

  private tabControls(): HTMLElement {
    return h('div', { class: 'panel controls-panel' },
      h('h3', { text: 'Teclado y ratón' }),
      h('div', { class: 'controls-grid' }, ...CONTROLS.map(([k, d]) => h('div', { class: 'ctrl' }, h('kbd', { text: k }), h('span', { text: d })))),
      h('h3', { class: 'mt', text: 'Móvil' }),
      h('p', { class: 'muted', text: 'Mantén pulsada la mitad izquierda de la pantalla para moverte con el joystick virtual. Los botones de acción (usar, reportar, matar, respiradero, sabotaje) están abajo a la derecha. Para reparar luces o reactor mantén pulsado "Usar".' }),
    );
  }

  private tabRooms(): HTMLElement {
    return h('div', { class: 'room-cards' }, ...ROOM_META.map((r) => h('div', { class: 'room-card', style: { '--c': r.color } },
      h('div', { class: 'rc-ic', text: r.icon }),
      h('div', {}, h('h3', { text: r.name }), h('div', { class: 'rc-sub', text: r.subject }), h('p', { text: r.hint })))));
  }

  private tabGlossary(): HTMLElement {
    const search = h('input', { class: 'input', type: 'search', placeholder: 'Buscar término…', 'aria-label': 'Buscar término' }) as HTMLInputElement;
    const list = h('div', { class: 'gloss-list' });
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      clear(list);
      const items = GLOSSARY.filter((g) => !q || g.term.toLowerCase().includes(q) || g.def.toLowerCase().includes(q));
      if (!items.length) { list.appendChild(h('p', { class: 'muted', text: 'Nada por aquí.' })); return; }
      for (const g of items) {
        const meta = ROOM_META.find((m) => m.id === g.room);
        list.appendChild(h('div', { class: 'gloss-item', style: { '--c': meta ? meta.color : '#19f0ff' } },
          h('div', { class: 'gi-term', text: g.term }),
          h('div', { class: 'gi-room', text: meta ? meta.short : '' }),
          h('p', { text: g.def })));
      }
    };
    search.addEventListener('input', draw);
    draw();
    return h('div', {}, search, list);
  }

  private tabTips(): HTMLElement {
    return h('div', { class: 'tips-grid' }, ...TIPS.map((t) => h('div', { class: 'tip' }, icon('bolt', 18), h('span', { text: t }))));
  }
}

// ------------------------------------------------------------------ NAVEGADOR DE SALAS
const PHASE_LABEL: Record<Phase, string> = { lobby: 'Lobby', intro: 'Empezando', playing: 'En partida', meeting: 'Reunión', ejected: 'Expulsión', end: 'Fin' };

export class BrowserScreen {
  root: HTMLElement;
  private list: HTMLElement;
  private codeInput: HTMLInputElement;
  private count: HTMLElement;
  private emptyState: HTMLElement;
  private rooms: RoomPublic[] = [];
  private nameWarn: HTMLElement;

  constructor(private app: App) {
    this.list = h('div', { class: 'rooms-list' });
    this.count = h('span', { class: 'chip chip-dim' }, '0 salas');
    this.codeInput = h('input', {
      class: 'input code-input', type: 'text', maxlength: 8, placeholder: 'CÓDIGO', autocomplete: 'off', spellcheck: false, 'aria-label': 'Código de sala',
    }) as HTMLInputElement;
    this.codeInput.addEventListener('input', () => { this.codeInput.value = this.codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    this.codeInput.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); this.join(); } });
    this.emptyState = h('div', { class: 'empty-state' },
      h('div', { class: 'es-ic' }, icon('users', 34)),
      h('h3', { text: 'Todavía no hay salas abiertas' }),
      h('p', { text: 'Crea una sala, comparte su código o enlace con tus compañeros y empieza cuando estéis al menos 4.' }),
      h('button', { class: 'btn btn-primary', type: 'button', onClick: () => app.createRoom() }, 'Crear sala'));
    this.nameWarn = h('div', { class: 'name-warn', text: 'Escribe un nombre para tu Minibot en el menú antes de entrar.' });
    this.root = h('section', { class: 'view screen browser-screen' },
      screenHeader('Salas abiertas', 'Entra en una sala por código o crea la tuya', () => app.goto('menu'),
        h('div', { class: 'head-extra' }, this.count, h('button', { class: 'btn btn-icon btn-ghost', type: 'button', 'aria-label': 'Actualizar', onClick: () => app.requestRooms(true) }, icon('bolt', 18)))),
      h('div', { class: 'browser-grid' },
        h('div', { class: 'panel rooms-panel' }, h('h2', { class: 'panel-title' }, icon('users', 18), 'Salas'), this.list, this.emptyState),
        h('div', { class: 'browser-side' },
          h('div', { class: 'panel' },
            h('h2', { class: 'panel-title' }, icon('key', 18), 'Unirse con código'),
            h('div', { class: 'join-row' }, this.codeInput, h('button', { class: 'btn btn-primary', type: 'button', onClick: () => this.join() }, 'Entrar')),
            this.nameWarn,
            h('p', { class: 'fine', text: 'El código tiene 5 caracteres (letras y números). Pide el enlace a quien creó la sala.' })),
          h('div', { class: 'panel' },
            h('h2', { class: 'panel-title' }, icon('play', 18), 'Crear sala'),
            h('p', { class: 'muted', text: 'Tú serás el anfitrión: eliges ajustes, inicias la partida y puedes expulsar jugadores en el lobby. Mínimo 4 jugadores para empezar (máximo 10).' }),
            h('button', { class: 'btn btn-primary btn-block', type: 'button', onClick: () => app.createRoom() }, icon('users', 20), 'Crear sala nueva')),
          h('div', { class: 'panel dim' },
            h('p', { class: 'fine', text: this.app.serverDisplay() ? `Servidor: ${this.app.serverDisplay()}` : 'Sin servidor configurado. Abre Ajustes para configurarlo.' }))),
      ));
  }

  focusCode() {
    setTimeout(() => this.codeInput.focus(), 60);
  }

  setRooms(rooms: RoomPublic[]) {
    this.rooms = rooms;
    this.render();
  }

  refresh() {
    this.render();
    if (this.app.pendingCode) { this.codeInput.value = this.app.pendingCode; this.app.pendingCode = ''; }
  }

  private render() {
    this.count.textContent = `${this.rooms.length} ${this.rooms.length === 1 ? 'sala' : 'salas'}`;
    const hasName = sanitizeNameClient(this.app.settings.profile.name).length >= 1;
    this.nameWarn.classList.toggle('show', !hasName);
    clear(this.list);
    const rooms = this.rooms;
    this.emptyState.style.display = rooms.length ? 'none' : '';
    for (const r of rooms) {
      const canJoin = r.phase === 'lobby' && r.players < r.max;
      const row = h('div', { class: 'room-row' },
        h('div', { class: 'rr-code', text: r.code }),
        h('div', { class: 'rr-info' },
          h('div', { class: 'rr-host', text: r.host }),
          h('div', { class: 'rr-sub', text: `${r.connected} conectados · ${r.players}/${r.max} jugadores` })),
        h('span', { class: `chip ${r.phase === 'lobby' ? 'chip-ok' : 'chip-warn'}`, text: PHASE_LABEL[r.phase] || r.phase }),
        h('button', {
          class: 'btn btn-secondary', type: 'button', disabled: !canJoin, onClick: () => this.app.joinRoom(r.code),
        }, canJoin ? 'Entrar' : r.phase !== 'lobby' ? 'En partida' : 'Llena'));
      this.list.appendChild(row);
    }
  }

  private join() {
    const code = this.codeInput.value.trim().toUpperCase();
    if (code.length < 4) { toast('Escribe el código de 5 caracteres', 'warn'); this.codeInput.focus(); return; }
    this.app.joinRoom(code);
  }
}
