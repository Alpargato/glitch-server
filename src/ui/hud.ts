// HUD del juego: barra superior, tareas, botones de acción, pregunta CP2, reunión, expulsión, fin y mapa.
import { h, clear, icon, portrait, ChatBox, fmtClock, fmtClockShort, openModal, toast, colorHex } from './dom';
import { ROOM_META, QUICK_CHAT } from '../content/labels';
import type { App } from '../app/app';
import type { RoomState, PlayerInfo, Role, TaskQuestion, AnswerResult, EndMsg, EvMsg, ChatMsg, MeetingState } from '../types';
import type { World, ActionState } from '../game/world';
import { bindJoystick } from '../game/input';

interface ModalHandle { el: HTMLElement; close: () => void }

interface QModalState {
  q: TaskQuestion;
  chosen: number;
  locked: boolean;
  result: AnswerResult | null;
  retryAt: number;
  options: HTMLButtonElement[];
  feedback: HTMLElement;
  closeBtn: HTMLButtonElement | null;
  close: () => void;
}

const ROOM = (id: string) => ROOM_META.find((m) => m.id === id);

export class Hud {
  root: HTMLElement;
  private layer: HTMLElement;
  private topbar: HTMLElement;
  private roleBadge: HTMLElement;
  private progressBox: HTMLElement;
  private progressText: HTMLElement;
  private progressFill: HTMLElement;
  private taskBtn: HTMLButtonElement;
  private taskPanel: HTMLElement;
  private taskList: HTMLElement;
  private alertEl: HTMLElement;
  private promptEl: HTMLElement;
  private actionsEl: HTMLElement;
  private useBtn: HTMLButtonElement;
  private reportBtn: HTMLButtonElement;
  private killBtn: HTMLButtonElement;
  private ventBtn: HTMLButtonElement;
  private sabBtn: HTMLButtonElement;
  private killRing: HTMLElement;
  private useRing: HTMLElement;
  private latencyEl: HTMLElement;
  private ghostChatWrap: HTMLElement;
  private ghostChat: ChatBox | null = null;
  private deadBanner: HTMLElement;
  private modals = new Map<string, ModalHandle>();
  private q: QModalState | null = null;
  private meeting: { info: any; chat: ChatBox; grid: HTMLElement; stage: HTMLElement; timer: HTMLElement; skipBtn: HTMLButtonElement; votesEl: HTMLElement } | null = null;
  private ejected: { el: HTMLElement; timer: HTMLElement; endsAt: number } | null = null;
  private raf = 0;
  private lastTick = 0;
  private state: RoomState | null = null;
  private actions: ActionState | null = null;
  private role: Role | null = null;
  private thumb = '';
  private introEndsAt = 0;
  private lastAlertSig = '';

  constructor(private app: App, private world: World) {
    this.roleBadge = h('div', { class: 'role-badge' });
    this.progressBox = h('div', { class: 'progress-box' });
    this.progressText = h('div', { class: 'pt' });
    this.progressFill = h('div', { class: 'pf' });
    this.latencyEl = h('span', { class: 'latency', text: '' });
    this.taskBtn = h('button', { class: 'btn btn-icon btn-ghost tb-btn', type: 'button', 'aria-label': 'Tareas (T)', title: 'Tareas (T)', onClick: () => this.toggleTasks() }, icon('check', 20)) as HTMLButtonElement;
    const mapBtn = h('button', { class: 'btn btn-icon btn-ghost tb-btn', type: 'button', 'aria-label': 'Mapa (M)', title: 'Mapa (M)', onClick: () => this.openMap() }, icon('map', 20));
    const helpBtn = h('button', { class: 'btn btn-icon btn-ghost tb-btn', type: 'button', 'aria-label': 'Controles', title: 'Controles', onClick: () => this.openControls() }, icon('help', 20));
    const muteBtn = h('button', { class: 'btn btn-icon btn-ghost tb-btn', type: 'button', 'aria-label': 'Silenciar', title: 'Silenciar', onClick: () => { this.app.toggleMute(); } }, icon('sound', 20));
    this.muteBtn = muteBtn as HTMLButtonElement;
    this.topbar = h('div', { class: 'hud-top' },
      this.roleBadge, this.progressBox,
      h('div', { class: 'tb-right' }, this.latencyEl, this.taskBtn, mapBtn, helpBtn, muteBtn));
    this.taskList = h('div', { class: 'task-list' });
    this.taskPanel = h('aside', { class: 'task-panel' },
      h('div', { class: 'tp-head' }, h('span', { text: 'Tus tareas' }), h('button', { class: 'btn btn-icon btn-ghost tp-close', type: 'button', 'aria-label': 'Cerrar tareas', onClick: () => this.toggleTasks(false) }, icon('close', 16))),
      this.taskList);
    this.alertEl = h('div', { class: 'hud-alert', role: 'status' });
    this.promptEl = h('div', { class: 'hud-prompt', 'aria-live': 'polite' });
    this.useBtn = h('button', { class: 'ab ab-use', type: 'button' }) as HTMLButtonElement;
    this.reportBtn = h('button', { class: 'ab ab-report', type: 'button' }) as HTMLButtonElement;
    this.killBtn = h('button', { class: 'ab ab-kill', type: 'button' }) as HTMLButtonElement;
    this.ventBtn = h('button', { class: 'ab ab-vent', type: 'button' }) as HTMLButtonElement;
    this.sabBtn = h('button', { class: 'ab ab-sab', type: 'button' }) as HTMLButtonElement;
    this.killRing = h('div', { class: 'ab-ring' });
    this.useRing = h('div', { class: 'ab-ring' });
    this.killBtn.appendChild(this.killRing);
    this.useBtn.appendChild(this.useRing);
    this.actionsEl = h('div', { class: 'hud-actions' }, this.useBtn, this.reportBtn, this.killBtn, this.ventBtn, this.sabBtn);
    this.wireButtons();
    const joyBase = h('div', { class: 'joy-base' }, h('div', { class: 'joy-knob' }));
    const joyZone = h('div', { class: 'joy-zone' }, joyBase);
    bindJoystick(joyZone, joyBase.firstElementChild as HTMLElement, joyBase);
    this.ghostChatWrap = h('div', { class: 'ghost-chat hidden' });
    this.deadBanner = h('div', { class: 'dead-banner hidden' });
    this.layer = h('div', { class: 'hud-layer' });
    this.root = h('div', { class: 'hud hidden' },
      this.topbar, this.alertEl, this.taskPanel, this.ghostChatWrap, this.deadBanner,
      this.promptEl, this.actionsEl, joyZone, this.layer);
    if (matchMedia('(pointer: coarse)').matches) this.root.classList.add('touch');
  }
  private muteBtn: HTMLButtonElement;

  // ---------------------------------------------------------- montaje
  show() { this.root.classList.remove('hidden'); this.startLoop(); }
  hide() {
    this.root.classList.add('hidden');
    this.stopLoop();
    this.closeAll();
    this.hideGhostChat();
  }
  private startLoop() {
    if (this.raf) return;
    const loop = (t: number) => {
      this.raf = requestAnimationFrame(loop);
      if (t - this.lastTick < 90) return;
      this.lastTick = t;
      this.tick(t);
    };
    this.raf = requestAnimationFrame(loop);
  }
  private stopLoop() { if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; } }

  private wireButtons() {
    this.useBtn.addEventListener('click', () => { if (!this.world.doAction('use')) toast('Acércate a una terminal o panel para usar E', 'info'); });
    this.useBtn.addEventListener('pointerdown', (e) => {
      const a = this.world.actions();
      if (a.use.kind === 'fix-lights' || a.use.kind === 'fix-reactor') { e.preventDefault(); this.world.doAction('use'); }
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) this.useBtn.addEventListener(ev, () => { if (this.world.hold) this.world.endHold(); });
    this.reportBtn.addEventListener('click', () => this.world.doAction('report'));
    this.killBtn.addEventListener('click', () => this.world.doAction('kill'));
    this.ventBtn.addEventListener('click', () => this.world.doAction('vent'));
    this.sabBtn.addEventListener('click', () => this.openSabotage());
  }

  // ---------------------------------------------------------- estado
  setRole(role: Role | null) { this.role = role; this.refresh(); }
  setSelfId(_id: string) { /* reservado */ }
  setThumbnail(url: string) { this.thumb = url; }
  setLatency(ms: number) { this.latencyEl.textContent = `${ms} ms`; }

  updateState(s: RoomState) {
    this.state = s;
    this.refresh();
  }

  hasMeeting() { return !!this.meeting; }
  hasBlocking(): boolean {
    for (const k of ['question', 'map', 'controls', 'sab', 'vent', 'emerg', 'meeting', 'ejected', 'end']) if (this.modals.has(k)) return true;
    return false;
  }
  questionRoomId(): string | null { return this.q?.q.roomId || null; }

  setActions(a: ActionState) {
    this.actions = a;
    const prompt = a.prompt;
    this.promptEl.textContent = prompt || '';
    this.promptEl.classList.toggle('on', !!prompt);
    this.useBtn.disabled = !a.use.enabled;
    this.reportBtn.disabled = !a.report;
    this.killBtn.disabled = !a.kill.enabled;
    this.ventBtn.disabled = !a.vent;
    if (a.use.enabled) {
      const isHold = a.use.kind === 'fix-lights' || a.use.kind === 'fix-reactor';
      this.useLabel.textContent = a.use.label;
      this.useKey.textContent = isHold ? 'MANTÉN E' : 'E';
    }
    this.reportBtn.disabled = !a.report;
  }

  private useLabel = h('span', { class: 'ab-l' });
  private useKey = h('span', { class: 'ab-k' });

  refresh() {
    const s = this.state;
    const role = this.role;
    const me = s?.players.find((p) => p.id === this.app.selfId);
    const alive = me ? me.alive : true;
    const ghost = !!me && !me.alive;
    const imp = role === 'impostor';
    // badge de rol
    clear(this.roleBadge);
    if (ghost) this.roleBadge.append(icon('ghost', 18), h('span', { text: 'FANTASMA' }));
    else if (imp) this.roleBadge.append(icon('skull', 18), h('span', { text: 'EL GLITCH' }));
    else this.roleBadge.append(icon('eye', 18), h('span', { text: 'TRIPULACIÓN' }));
    this.roleBadge.className = `role-badge ${ghost ? 'ghost' : imp ? 'imp' : 'crew'}`;
    // progreso
    clear(this.progressBox);
    const total = s ? s.progress.total : 0;
    const done = s ? s.progress.done : 0;
    const pct = total ? Math.round((done / total) * 100) : 0;
    this.progressBox.append(
      h('div', { class: 'pt' }, icon('check', 14), h('span', { text: `TAREAS ${done}/${total}` }), imp ? h('span', { class: 'imp-tag', text: '· falsas' }) : null),
      h('div', { class: 'bar' }, h('div', { class: 'fill', style: { width: `${pct}%` } })));
    // botones
    this.useBtn.innerHTML = '';
    this.useBtn.append(h('div', { class: 'ab-ic' }, icon('bolt', 26)), this.useLabel, this.useKey, this.useRing);
    this.useLabel.textContent = 'Usar';
    this.useKey.textContent = 'E';
    this.reportBtn.innerHTML = '';
    this.reportBtn.append(h('div', { class: 'ab-ic' }, icon('alert', 24)), h('span', { class: 'ab-l', text: 'Reportar' }), h('span', { class: 'ab-k', text: 'R' }));
    this.killBtn.innerHTML = '';
    this.killBtn.append(h('div', { class: 'ab-ic' }, icon('skull', 26)), h('span', { class: 'ab-l', text: 'Matar' }), h('span', { class: 'ab-k', text: 'Q' }), this.killRing);
    this.ventBtn.innerHTML = '';
    this.ventBtn.append(h('div', { class: 'ab-ic' }, icon('ghost', 24)), h('span', { class: 'ab-l', text: 'Resp.' }), h('span', { class: 'ab-k', text: 'V' }));
    this.sabBtn.innerHTML = '';
    this.sabBtn.append(h('div', { class: 'ab-ic' }, icon('bolt', 24)), h('span', { class: 'ab-l', text: 'Sabotaje' }), h('span', { class: 'ab-k', text: 'F' }));
    this.killBtn.style.display = imp && !ghost ? '' : 'none';
    this.ventBtn.style.display = imp && !ghost ? '' : 'none';
    this.sabBtn.style.display = imp && !ghost ? '' : 'none';
    this.reportBtn.style.display = ghost ? 'none' : '';
    // mute icon
    this.muteBtn.innerHTML = '';
    this.muteBtn.appendChild(icon(this.app.muted ? 'mute' : 'sound', 20));
    // fantasmas
    this.deadBanner.classList.toggle('hidden', !ghost);
    if (ghost) this.deadBanner.innerHTML = '';
    if (ghost) {
      const d = this.app.deadInfo;
      this.deadBanner.append(
        h('div', { class: 'db-ic' }, icon('ghost', 22)),
        h('div', {}, h('b', { text: 'ESTÁS FUERA' }), h('span', { text: d?.text || 'Ahora eres un fantasma. Puedes completar tareas y hablar solo con otros fantasmas.' })),
        h('button', { class: 'btn btn-ghost db-btn', type: 'button', onClick: () => this.toggleGhostChat() }, 'Chat fantasmas'));
    }
    // tareas
    this.renderTasks(s, imp);
    this.renderAlert(s);
  }

  private renderTasks(s: RoomState | null, imp: boolean) {
    clear(this.taskList);
    if (!s || !s.myTasks) { this.taskList.append(h('p', { class: 'muted', text: 'Las tareas aparecerán al empezar.' })); return; }
    const doneN = s.myTasks.filter((t) => t.done).length;
    this.taskList.append(h('div', { class: 'tp-sub', text: imp ? `${doneN}/${s.myTasks.length} · Tareas de práctica (no cuentan)` : `${doneN}/${s.myTasks.length} completadas` }));
    for (const t of s.myTasks) {
      const meta = ROOM(t.roomId);
      this.taskList.append(h('div', { class: `task-row ${t.done ? 'done' : ''}`, style: { '--c': meta?.color || '#19f0ff' } },
        h('span', { class: 'tr-ic', text: meta?.icon || '•' }),
        h('span', { class: 'tr-name', text: meta ? meta.name : t.roomId }),
        h('span', { class: 'tr-st', text: t.done ? '✓' : t.fake ? 'falsa' : 'pendiente' })));
    }
    this.taskPanel.classList.toggle('open', this.app.tasksOpen);
  }

  toggleTasks(force?: boolean) {
    const open = force ?? !this.taskPanel.classList.contains('open');
    this.app.tasksOpen = open;
    this.taskPanel.classList.toggle('open', open);
  }

  private renderAlert(s: RoomState | null) {
    if (!s) { this.alertEl.classList.remove('on'); return; }
    const sab = s.sabotage;
    let text = '';
    let cls = '';
    if (s.phase === 'playing' && sab) {
      if (sab.type === 'reactor') { text = `¡ALARMA DE REACTOR! · repara A y B en Publicación · ${fmtClock((sab.endsAt || 0) - this.app.now())}`; cls = 'crit'; }
      else if (sab.type === 'lights') { text = 'LUCES APAGADAS · repara el cuadro eléctrico en Núcleo JavaScript'; cls = 'warn'; }
      else if (sab.type === 'doors') { const r = ROOM(sab.room || ''); text = `Compuertas cerradas · ${r ? r.name : ''}`; cls = 'warn'; }
    }
    const sig = `${text}|${cls}`;
    if (sig !== this.lastAlertSig) {
      this.lastAlertSig = sig;
      this.alertEl.textContent = text;
      this.alertEl.className = `hud-alert ${text ? 'on ' + cls : ''}`;
    }
  }

  private tick(t: number) {
    const s = this.state;
    const a = this.actions;
    const now = this.app.now();
    if (s) {
      // cooldown de matar
      if (a && this.role === 'impostor') {
        const cd = s.settings.killCooldown * 1000;
        const left = Math.max(0, (s.killCooldownEndsAt || 0) - now);
        const pct = Math.max(0, Math.min(1, 1 - left / cd));
        this.killRing.style.setProperty('--p', String(pct));
        this.killBtn.classList.toggle('cooling', left > 0);
        const kl = this.killBtn.querySelector('.ab-k') as HTMLElement;
        if (kl) kl.textContent = left > 0 ? `${Math.ceil(left / 1000)}s` : 'Q';
        this.killBtn.disabled = !a.kill.enabled || left > 0;
      }
      // anillo de mantener
      if (this.world.hold) {
        const p = Math.max(0, Math.min(1, (t - this.world.hold.start) / 3500));
        this.useRing.style.setProperty('--p', String(p));
        this.useBtn.classList.add('holding');
        this.useBtn.disabled = false;
      } else {
        this.useBtn.classList.remove('holding');
        this.useRing.style.setProperty('--p', '0');
        this.useBtn.disabled = !a || !a.use.enabled;
      }
      // alertas
      this.renderAlert(s);
      if (s.phase === 'meeting') this.tickMeeting(s);
      // pregunta: reintento
      if (this.q) this.tickQuestion();
    }
    if (this.ejected) this.ejected.timer.textContent = `Volver a la estación en ${fmtClockShort(this.ejected.endsAt - now)}`;
  }

  // ---------------------------------------------------------- modal base
  private openModal(name: string, el: HTMLElement, opts: { dismissable?: boolean; cls?: string; onClose?: () => void } = {}) {
    this.closeModal(name);
    const m = openModal(el, { dismissable: opts.dismissable, cls: opts.cls, onClose: () => { this.modals.delete(name); opts.onClose?.(); } });
    this.modals.set(name, m);
    return m;
  }
  closeModal(name: string) { const m = this.modals.get(name); if (m) { m.close(); this.modals.delete(name); } }
  closeAll() { for (const [k] of this.modals) this.closeModal(k); this.q = null; this.meeting = null; this.ejected = null; }

  // ---------------------------------------------------------- tarjeta de rol
  showIntro(role: Role, teammates: { id: string; name: string; color: number }[], count: number, endsAt: number) {
    // siempre deja al menos 3,5 s para leer el rol (aunque el mundo haya tardado en cargar)
    endsAt = Math.max(endsAt, this.app.now() + 3500);
    this.introEndsAt = endsAt;
    const imp = role === 'impostor';
    const me = this.app.settings.profile;
    const card = h('div', { class: `intro-card ${imp ? 'imp' : 'crew'}` },
      h('div', { class: 'ic-glow' }),
      h('div', { class: 'ic-eyebrow', text: 'TU ROL EN ESTA PARTIDA' }),
      h('div', { class: 'ic-portrait' }, portrait(me.color, me.topper, 190, { impostor: imp })),
      h('div', { class: 'ic-role', text: imp ? 'EL GLITCH' : 'TRIPULACIÓN' }),
      h('p', { class: 'ic-desc', text: imp
        ? 'Estás a bordo para corromper el protocolo. Elimina a los tripulantes, sabotea y no dejes que te descubran. Tus tareas son falsas.'
        : 'Completa las 6 tareas resolviendo preguntas de Confección de páginas web. Descubre quién es El Glitch y expúlsalo.' }),
      imp && teammates.length ? h('div', { class: 'ic-mates' },
        h('div', { class: 'im-title', text: `Tu compañero${teammates.length > 1 ? 's' : ''}:` }),
        ...teammates.map((t) => h('div', { class: 'im', style: { '--c': colorHex(t.color) } }, portrait(t.color, 0, 40, { impostor: true }), h('span', { text: t.name })))) : null,
      imp ? h('div', { class: 'ic-count', text: `Hay ${count} Glitch a bordo entre ${this.state?.players.length || '?'} tripulantes.` }) : null,
      h('div', { class: 'ic-bar' }, h('div', { class: 'ic-bar-fill' })),
      h('button', { class: 'btn btn-primary', type: 'button', onClick: () => this.closeModal('intro') }, 'Continuar'),
    );
    this.openModal('intro', card, { dismissable: false, cls: 'intro-back' });
    const fill = card.querySelector('.ic-bar-fill') as HTMLElement;
    const total = Math.max(1, endsAt - this.app.now());
    const iv = setInterval(() => {
      const left = endsAt - this.app.now();
      fill.style.width = `${Math.max(0, Math.min(100, (left / total) * 100))}%`;
      if (left <= 0) clearInterval(iv);
    }, 90);
  }

  // ---------------------------------------------------------- pregunta
  openQuestion(q: TaskQuestion) {
    this.closeQuestion();
    const meta = ROOM(q.roomId);
    const options: HTMLButtonElement[] = [];
    const feedback = h('div', { class: 'feedback' });
    const optBox = h('div', { class: 'opts' });
    const letters = ['A', 'B', 'C', 'D'];
    q.question.options.forEach((o, i) => {
      const b = h('button', { class: 'opt', type: 'button' }, h('span', { class: 'opt-l', text: letters[i] }), h('span', { class: 'opt-t', text: o })) as HTMLButtonElement;
      b.addEventListener('click', () => this.choose(i));
      options.push(b);
      optBox.appendChild(b);
    });
    const closeBtn = h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => this.closeQuestion() }, 'Cerrar') as HTMLButtonElement;
    const body = h('div', { class: `qcard ${q.fake ? 'fake' : ''}` },
      h('header', { class: 'q-head', style: { '--c': meta?.color || '#19f0ff' } },
        h('span', { class: 'q-ic', text: meta?.icon || '?' }),
        h('div', { class: 'q-title' }, h('div', { class: 'q-eyebrow', text: q.fake ? 'TAREA FALSA · PRACTICA SIN PENALIZACIÓN' : 'TAREA · CP2' }), h('h2', { text: meta?.name || '' })),
        h('button', { class: 'btn btn-icon btn-ghost', type: 'button', 'aria-label': 'Cerrar', onClick: () => this.closeQuestion() }, icon('close', 20))),
      h('div', { class: 'q-body' },
        h('p', { class: 'q-text', text: q.question.text }),
        q.question.code ? h('pre', { class: 'q-code' }, h('code', { text: q.question.code })) : null,
        optBox, feedback,
        h('footer', { class: 'q-foot' }, h('span', { class: 'q-tip', text: 'Si fallas, te explico la respuesta y podrás reintentarlo.' }), closeBtn)),
    );
    const m = this.openModal('question', body, { dismissable: true, cls: 'q-back', onClose: () => { this.q = null; this.app.world?.setTasking(false); this.app.onQuestionClosed(); } });
    this.app.world?.setTasking(true);
    this.q = { q, chosen: -1, locked: false, result: null, retryAt: 0, options, feedback, closeBtn, close: m.close };
  }

  private choose(i: number) {
    const q = this.q;
    if (!q || q.locked) return;
    q.locked = true;
    q.chosen = i;
    q.options.forEach((b, k) => { b.classList.toggle('sel', k === i); b.disabled = true; });
    q.feedback.innerHTML = '';
    q.feedback.append(h('div', { class: 'fb-wait' }, h('span', { class: 'spinner' }), 'Enviando respuesta…'));
    q.feedback.classList.add('show');
    this.app.sendAnswer(q.q.qid, i);
  }

  showAnswer(r: AnswerResult) {
    const q = this.q;
    if (!q || q.q.qid !== r.qid) return;
    q.result = r;
    q.retryAt = r.correct ? 0 : this.app.now() + r.retryAfterMs;
    const f = q.feedback;
    f.innerHTML = '';
    f.classList.add('show');
    f.className = `feedback show ${r.correct ? 'ok' : 'bad'}`;
    const correctText = q.q.question.options[r.correctIndex];
    f.append(...([
      h('div', { class: 'fb-title' }, icon(r.correct ? 'check' : 'x', 18), h('span', { text: r.correct ? '¡Correcto!' : 'Incorrecto' })),
      r.correct ? null : h('div', { class: 'fb-ans', text: `La respuesta correcta es ${['A', 'B', 'C', 'D'][r.correctIndex]}: ${correctText}` }),
      h('p', { class: 'fb-why', text: r.why }),
      r.done ? h('div', { class: 'fb-extra', text: r.fake ? 'Práctica completada (no cuenta para la tripulación).' : 'Tarea completada ✓' }) : h('div', { class: 'fb-extra', text: 'Puedes reintentarlo.' }),
    ] as (Node | null)[]).filter((x): x is Node => !!x));
    q.options.forEach((b, k) => {
      b.classList.add('locked');
      if (k === r.correctIndex) b.classList.add('right');
      if (!r.correct && k === q.chosen) b.classList.add('wrong');
    });
    if (q.closeBtn) {
      q.closeBtn.textContent = r.correct && r.done ? 'Cerrar' : 'Reintentar';
      q.closeBtn.className = r.correct && r.done ? 'btn btn-primary' : 'btn btn-secondary';
      q.closeBtn.disabled = false;
      q.closeBtn.onclick = () => {
        if (r.correct && r.done) { this.closeQuestion(); return; }
        if (this.app.now() < q.retryAt) return;
        this.retryQuestion();
      };
    }
    if (r.correct && r.done) {
      // cerrar automáticamente tras un momento, pero dejar tiempo para leer
      setTimeout(() => { if (this.q === q && q.result?.correct && q.result?.done) this.closeQuestion(); }, 2600);
    }
    if (r.correct && !r.done) this.retryQuestion();
  }

  private retryQuestion() {
    const q = this.q;
    if (!q || !q.result) return;
    const old = q.result;
    const fresh: TaskQuestion = { ...q.q, attempts: old.attempts, cooldownMs: old.retryAfterMs, question: q.q.question };
    this.closeQuestion(false);
    this.openQuestion(fresh);
    void old;
  }

  private tickQuestion() {
    const q = this.q;
    if (!q || !q.result || !q.closeBtn) return;
    if (q.result.correct) return;
    const left = q.retryAt - this.app.now();
    if (left > 0) { q.closeBtn.disabled = true; q.closeBtn.textContent = `Reintentar en ${Math.ceil(left / 1000)} s`; }
    else if (q.closeBtn.disabled) { q.closeBtn.disabled = false; q.closeBtn.textContent = 'Reintentar'; }
  }

  closeQuestion(notify = true) {
    if (!this.q) return;
    const m = this.modals.get('question');
    this.q = null;
    this.app.world?.setTasking(false);
    if (m) { m.close(); this.modals.delete('question'); }
    if (notify) this.app.onQuestionClosed();
  }

  // ---------------------------------------------------------- mapa
  openMap() {
    const wrap = h('div', { class: 'map-modal' });
    const img = h('img', { class: 'map-img-full', src: this.thumb, alt: 'Mapa de la estación' });
    const dots = h('div', { class: 'map-dots' });
    const legend = h('div', { class: 'map-legend' },
      h('span', {}, h('i', { class: 'ld self' }), 'Tú'), h('span', {}, h('i', { class: 'ld you' }), 'Jugadores'),
      h('span', {}, h('i', { class: 'ld body' }), 'Cuerpos'), h('span', {}, h('i', { class: 'ld task' }), 'Tus tareas'),
      h('span', {}, h('i', { class: 'ld sab' }), 'Sabotaje'));
    wrap.append(h('h2', { text: 'Estación CP2' }), h('div', { class: 'map-img-wrap' }, img, dots), legend);
    this.openModal('map', wrap, { cls: 'map-back' });
    const draw = () => {
      if (!this.modals.has('map')) return;
      const snap = this.world.snapshot();
      if (!snap) { requestAnimationFrame(draw); return; }
      clear(dots);
      const px = (x: number) => `${(x / snap.w) * 100}%`;
      const py = (y: number) => `${(y / snap.h) * 100}%`;
      for (const b of snap.bodies) dots.appendChild(h('div', { class: 'md body', style: { left: px(b.x), top: py(b.y) } }));
      for (const p of snap.players) {
        dots.appendChild(h('div', { class: `md you${p.self ? ' self' : ''}`, style: { left: px(p.x), top: py(p.y), background: p.color } }));
      }
      if (snap.sabotage) for (const s of snap.sabotage) dots.appendChild(h('div', { class: 'md sab', style: { left: px(s.x), top: py(s.y) }, title: s.label }));
      if (snap.tasks) for (const t of snap.tasks) dots.appendChild(h('div', { class: `md task${t.done ? ' done' : ''}`, style: { left: px(t.x), top: py(t.y), background: t.color } }));
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  openControls() {
    const ctrl = [
      ['W A S D / Flechas', 'Moverse'], ['E', 'Usar terminal / mantener para reparar'], ['R', 'Reportar cuerpo'], ['Q', 'Matar (Glitch)'],
      ['V', 'Respiradero (Glitch)'], ['F', 'Sabotaje (Glitch)'], ['M', 'Mapa'], ['T', 'Tareas'], ['Esc', 'Cerrar ventana'],
    ];
    this.openModal('controls', h('div', { class: 'controls-card' },
      h('h2', { text: 'Controles' }),
      h('div', { class: 'controls-grid' }, ...ctrl.map(([k, d]) => h('div', { class: 'ctrl' }, h('kbd', { text: k }), h('span', { text: d })))),
      h('p', { class: 'fine', text: 'En móvil: joystick táctil en la mitad izquierda de la pantalla. Los botones de acción están abajo a la derecha.' })), { cls: 'controls-back' });
  }

  // ---------------------------------------------------------- sabotaje / respiradero / emergencia
  openSabotage() {
    const cards = [
      ['lights', 'Apagar luces', 'La tripulación pierde visión hasta reparar el cuadro eléctrico (JS).'],
      ['reactor', 'Alarma de reactor', 'Cuenta atrás de 45 s: hay que mantener A y B en Publicación a la vez.'],
      ['doors', 'Cerrar compuertas', 'Bloquea una sala durante 12 s. Elige la sala.'],
    ] as const;
    const el = h('div', { class: 'sab-card' }, h('h2', { text: 'Sabotajes' }), h('p', { class: 'muted', text: 'Solo uno activo a la vez. Usa el caos para separar a la tripulación.' }));
    for (const [type, name, desc] of cards) {
      const b = h('button', { class: 'sab-opt', type: 'button', onClick: () => { if (type === 'doors') this.openDoorPick(); else { this.app.sabotage(type); this.closeModal('sab'); } } },
        h('div', { class: 'so-ic' }, icon(type === 'lights' ? 'eye' : type === 'reactor' ? 'alert' : 'lock', 24)),
        h('div', {}, h('b', { text: name }), h('span', { text: desc })));
      el.appendChild(b);
    }
    this.openModal('sab', el, { cls: 'sab-back' });
  }

  private openDoorPick() {
    const rooms = ROOM_META.filter((r) => r.id !== 'hub');
    const el = h('div', { class: 'sab-card' }, h('h2', { text: 'Cerrar compuertas' }), h('p', { class: 'muted', text: 'La sala quedará bloqueada 12 segundos.' }),
      h('div', { class: 'door-grid' }, ...rooms.map((r) => h('button', { class: 'door-btn', type: 'button', style: { '--c': r.color }, onClick: () => { this.app.sabotage('doors', r.id); this.closeModal('sab'); } },
        h('span', { class: 'db-ic', text: r.icon }), h('span', { text: r.short })))));
    this.openModal('sab', el, { cls: 'sab-back' });
  }

  openVentPick() {
    const vents = [
      ['v-html', 'Laboratorio HTML'], ['v-css', 'Estudio CSS'], ['v-js', 'Núcleo JavaScript'], ['v-a11y', 'Módulo Accesibilidad'], ['v-pub', 'Torre de Publicación'],
    ];
    const el = h('div', { class: 'sab-card' }, h('h2', { text: 'Respiraderos' }), h('p', { class: 'muted', text: 'Te mueves por los conductos. Los tripulantes no pueden.' }),
      h('div', { class: 'vent-grid' }, ...vents.map(([id, name]) => h('button', { class: 'vent-btn', type: 'button', onClick: () => { this.closeModal('vent'); this.world.ventTo(id); } }, icon('ghost', 18), name))),
      h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => this.closeModal('vent') }, 'Cancelar'));
    this.openModal('vent', el, { cls: 'sab-back' });
  }

  confirmEmergency(onYes: () => void) {
    const el = h('div', { class: 'sab-card' }, h('h2', { text: '¿Activar reunión de emergencia?' }),
      h('p', { class: 'muted', text: 'Solo tienes 1 uso por partida. Todos los vivos se reunirán para debatir y votar.' }),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn btn-danger', type: 'button', onClick: () => { this.closeModal('emerg'); onYes(); } }, 'Activar reunión'),
        h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => this.closeModal('emerg') }, 'Cancelar')));
    this.openModal('emerg', el, { cls: 'sab-back' });
  }

  // ---------------------------------------------------------- reunión
  showMeeting(info: any) {
    this.closeQuestion(false);
    this.closeModal('ejected');
    const chat = new ChatBox((t) => this.app.sendChat(t, 'meeting'), 'Habla durante la reunión…');
    this.app.recentMeetingChat.forEach((m) => chat.append(m));
    const grid = h('div', { class: 'meeting-grid' });
    const stage = h('div', { class: 'stage-lbl' });
    const timer = h('div', { class: 'm-timer' });
    const votesEl = h('div', { class: 'votes-lbl' });
    const skipBtn = h('button', { class: 'btn btn-secondary skip-btn', type: 'button', onClick: () => this.vote('skip') }, 'Saltar voto') as HTMLButtonElement;
    const quick = h('div', { class: 'quick-chat' }, ...QUICK_CHAT.slice(0, 6).map((q) => h('button', { class: 'qc', type: 'button', onClick: () => this.app.sendChat(q, 'meeting') }, q)));
    const el = h('div', { class: 'meeting-ov' },
      h('header', { class: 'm-head' },
        h('div', { class: 'm-title' }, h('div', { class: 'm-eyebrow', text: info.reason === 'body' ? 'CUERPO REPORTADO' : 'REUNIÓN DE EMERGENCIA' }),
          h('h1', { text: info.reason === 'body' ? `Han encontrado a ${info.victimName || 'un tripulante'}` : `Convocada por ${info.callerName || 'alguien'}` })),
        timer),
      h('div', { class: 'm-body' },
        h('div', { class: 'm-main' }, stage, votesEl, grid),
        h('aside', { class: 'm-side' }, chat.root, quick, skipBtn)),
    );
    this.meeting = { info, chat, grid, stage, timer, skipBtn, votesEl };
    this.openModal('meeting', el, { dismissable: false, cls: 'meeting-back' });
    if (this.state) this.updateMeeting(this.state);
  }

  updateMeeting(s: RoomState) {
    const m = this.meeting;
    const ms: MeetingState | null = s.meeting;
    if (!m || !ms) return;
    const me = s.players.find((p) => p.id === this.app.selfId);
    const alive = !!me?.alive;
    const voteStage = ms.stage === 'vote';
    m.stage.textContent = voteStage ? 'VOTACIÓN · ¿quién es El Glitch?' : 'DISCUSIÓN · habla y observa';
    m.stage.className = `stage-lbl ${voteStage ? 'vote' : 'disc'}`;
    m.votesEl.textContent = voteStage ? `${ms.votesCast}/${ms.aliveCount} votos` : '';
    m.skipBtn.style.display = voteStage && alive ? '' : 'none';
    m.skipBtn.disabled = !voteStage || !alive || !!ms.myVote;
    m.skipBtn.classList.toggle('on', ms.myVote === 'skip');
    clear(m.grid);
    const list = s.players.filter((p) => !p.left && (p.alive || !alive));
    for (const p of list) {
      const self = p.id === this.app.selfId;
      const canVote = voteStage && alive && p.alive && !self && !ms.myVote;
      const chosen = ms.myVote === p.id;
      const card = h('button', {
        class: `vcard${!p.alive ? ' dead' : ''}${chosen ? ' chosen' : ''}${canVote ? ' votable' : ''}`, type: 'button', disabled: !canVote,
        onClick: () => this.vote(p.id),
      },
        portrait(p.color, p.topper, 64, { dead: !p.alive, ghost: !p.alive }),
        h('div', { class: 'vc-name', text: p.name + (self ? ' (tú)' : '') }),
        h('div', { class: 'vc-sub', text: !p.alive ? 'eliminado' : p.host ? 'anfitrión' : p.voted ? 'ha votado' : '' }),
        chosen ? h('div', { class: 'vc-check' }, '✓') : null);
      m.grid.appendChild(card);
    }
    const msNow = this.app.now();
    const ends = voteStage ? ms.votingEndsAt : ms.discussionEndsAt;
    const total = voteStage ? s.settings.votingTime * 1000 : s.settings.discussionTime * 1000;
    const left = Math.max(0, ends - msNow);
    const pct = Math.max(0, Math.min(100, (left / Math.max(1, total)) * 100));
    m.timer.innerHTML = '';
    m.timer.append(h('div', { class: 'mt-t', text: fmtClock(left) }), h('div', { class: 'mt-bar' }, h('div', { class: 'mt-fill', style: { width: `${pct}%` } })));
    m.timer.className = `m-timer ${voteStage ? 'vote' : ''}`;
    m.chat.setEnabled(alive, alive ? 'Habla durante la reunión…' : 'Solo los vivos pueden hablar');
  }

  private tickMeeting(s: RoomState) {
    const m = this.meeting;
    const ms = s.meeting;
    if (!m || !ms) return;
    const voteStage = ms.stage === 'vote';
    const ends = voteStage ? ms.votingEndsAt : ms.discussionEndsAt;
    const total = voteStage ? s.settings.votingTime * 1000 : s.settings.discussionTime * 1000;
    const left = Math.max(0, ends - this.app.now());
    const pct = Math.max(0, Math.min(100, (left / Math.max(1, total)) * 100));
    const f = m.timer.querySelector('.mt-fill') as HTMLElement;
    const t = m.timer.querySelector('.mt-t') as HTMLElement;
    if (f) f.style.width = `${pct}%`;
    if (t) t.textContent = fmtClock(left);
  }

  private vote(target: string) {
    const m = this.meeting;
    const s = this.state;
    if (!m || !s || !s.meeting || s.meeting.stage !== 'vote' || s.meeting.myVote) return;
    this.app.sendVote(target);
  }

  appendMeetingChat(msg: ChatMsg) { this.meeting?.chat.append(msg); }

  closeMeeting() { this.closeModal('meeting'); this.meeting = null; }

  // ---------------------------------------------------------- expulsión
  showEjected(ev: EvMsg) {
    this.closeMeeting();
    const noEject = !!ev.noEject;
    const name = ev.ejectedName || '';
    const role = ev.role as Role | null;
    const reveal = !noEject && ev.confirm;
    const me = this.app.settings.profile;
    const timer = h('div', { class: 'e-timer' });
    const bot = h('div', { class: 'eject-bot' }, portrait(me.color, me.topper, 120, { ghost: true }));
    const el = h('div', { class: 'eject-ov' },
      h('div', { class: 'space-deco' }),
      noEject ? null : bot,
      h('h1', { class: noEject ? 'e-nobody' : 'e-name', text: noEject ? 'Nadie fue expulsado' : `${name} fue expulsado` }),
      noEject ? h('p', { class: 'e-nobody-sub', text: 'Los votos se dividieron o la mayoría saltó el voto. Nadie sale de la estación esta vez.' }) : null,
      !noEject && reveal ? h('div', { class: `e-role ${role === 'impostor' ? 'imp' : 'crew'}` },
        portrait(this.playerColor(ev.ejectedId), 0, 64, { impostor: role === 'impostor' }),
        h('span', { text: role === 'impostor' ? 'Era EL GLITCH' : 'Era TRIPULACIÓN' })) : null,
      !noEject && !reveal ? h('div', { class: 'e-unknown', text: 'Su rol no se revela en esta partida' }) : null,
      h('div', { class: 'e-votes' }, h('b', { text: 'Votos' }), ...((ev.votes || []) as { voter: string; target: string }[]).slice(0, 12).map((v) =>
        h('div', { class: 'e-vote', text: `${this.playerName(v.voter)} → ${v.target === 'skip' ? 'saltar' : this.playerName(v.target)}` }))),
      timer);
    const endsAt = this.app.now() + 8000;
    this.ejected = { el: h('div'), timer, endsAt };
    const m = this.openModal('ejected', el, { dismissable: false, cls: 'eject-back', onClose: () => { this.ejected = null; } });
    this.ejected.el = m.el;
  }

  closeEjected() { this.closeModal('ejected'); this.ejected = null; }

  private playerName(id: string): string { return this.state?.players.find((p) => p.id === id)?.name || '?'; }
  private playerColor(id: string): number { return this.state?.players.find((p) => p.id === id)?.color ?? 0; }

  // ---------------------------------------------------------- fantasma / chat
  appendDeadChat(msg: ChatMsg) { this.ghostChat?.append(msg); }
  toggleGhostChat(force?: boolean) {
    const show = force ?? this.ghostChatWrap.classList.contains('hidden');
    if (show && !this.ghostChat) {
      this.ghostChat = new ChatBox((t) => this.app.sendChat(t, 'dead'), 'Habla solo con los fantasmas…', true);
      this.app.recentDeadChat.forEach((m) => this.ghostChat?.append(m));
      this.ghostChatWrap.appendChild(this.ghostChat.root);
    }
    this.ghostChatWrap.classList.toggle('hidden', !show);
  }
  private hideGhostChat() { this.ghostChatWrap.classList.add('hidden'); }

  // ---------------------------------------------------------- fin de partida
  showEnd(e: EndMsg) {
    this.closeAll();
    this.deadBanner.classList.add('hidden');
    this.hideGhostChat();
    const crewWin = e.winner === 'crew';
    const reasonText: Record<string, string> = {
      tasks: 'La tripulación completó todas las tareas.',
      ejected_all: 'Todos los Glitch han sido expulsados.',
      numbers: 'El Glitch eliminó a tantos que los vivos se igualaron.',
      reactor: 'El reactor explotó: nadie lo reparó a tiempo.',
    };
    const st = e.stats;
    const stat = (k: string, v: number | string) => h('div', { class: 'stat' }, h('span', { class: 'st-v', text: String(v) }), h('span', { class: 'st-k', text: k }));
    const players = h('div', { class: 'end-players' }, ...e.players.filter((p) => !p.left).map((p) => h('div', { class: `ep ${p.role}${p.alive ? '' : ' gone'}` },
      portrait(p.color, p.topper, 56, { impostor: p.role === 'impostor', dead: !p.alive }),
      h('div', { class: 'ep-name', text: p.name }),
      h('div', { class: 'ep-role', text: p.role === 'impostor' ? 'EL GLITCH' : 'TRIPULACIÓN' }),
      !p.alive ? h('div', { class: 'ep-gone', text: p.ejected ? 'expulsado' : 'eliminado' }) : null)));
    const review = h('div', { class: 'review' });
    for (const r of e.review) {
      const meta = ROOM(r.room);
      const right = r.chosen === r.correctIndex;
      review.appendChild(h('details', { class: `rev ${right ? 'ok' : 'bad'}`, style: { '--c': meta?.color || '#19f0ff' } },
        h('summary', {},
          h('span', { class: 'rev-ic', text: meta?.icon || '?' }),
          h('span', { class: 'rev-q', text: r.text }),
          h('span', { class: `rev-st ${r.chosen < 0 ? 'skip' : right ? 'ok' : 'bad'}`, text: r.chosen < 0 ? 'sin respuesta' : right ? 'acertaste' : 'fallaste' })),
        h('div', { class: 'rev-body' },
          r.code ? h('pre', { class: 'q-code' }, h('code', { text: r.code })) : null,
          ...r.options.map((o, i) => h('div', { class: `rev-opt${i === r.correctIndex ? ' right' : i === r.chosen ? ' wrong' : ''}` },
            h('span', { class: 'ro-l', text: ['A', 'B', 'C', 'D'][i] }), h('span', { text: o }))),
          h('p', { class: 'rev-why', text: r.why }))));
    }
    const host = e.isHost;
    const restartBtn = h('button', { class: 'btn btn-primary btn-lg', type: 'button', disabled: !host, onClick: () => this.app.restart() }, host ? 'Volver al lobby' : 'Esperando al anfitrión…');
    const el = h('div', { class: `end-ov ${crewWin ? 'crew' : 'imp'}` },
      h('div', { class: 'end-banner' },
        h('div', { class: 'eb-ic' }, icon(crewWin ? 'star' : 'skull', 40)),
        h('div', {}, h('div', { class: 'eb-eyebrow', text: crewWin ? 'VICTORIA' : 'DERROTA' }), h('h1', { text: crewWin ? 'LA TRIPULACIÓN HA GANADO' : 'EL GLITCH HA GANADO' })),
      ),
      h('p', { class: 'end-reason', text: reasonText[e.reason] || e.reason }),
      h('div', { class: 'end-grid' },
        h('div', { class: 'panel' }, h('h2', { class: 'panel-title' }, icon('users', 18), 'Quién era quién'), players),
        h('div', { class: 'panel' },
          h('h2', { class: 'panel-title' }, icon('star', 18), 'Tus estadísticas'),
          h('div', { class: 'stats' }, stat('aciertos', st.correct), stat('fallos', st.wrong), st.fakeTasksDone ? stat('tareas falsas', st.fakeTasksDone) : stat('tareas', st.tasksDone), stat('eliminados', st.kills), stat('muertes', st.deaths))),
      ),
      h('div', { class: 'panel review-panel' }, h('h2', { class: 'panel-title' }, icon('help', 18), 'Revisa lo que aprendiste', h('span', { class: 'muted', text: ' · pulsa una pregunta para ver la explicación' })), review),
      h('footer', { class: 'end-foot' }, restartBtn, h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => this.app.confirmLeave() }, 'Salir al menú')),
    );
    this.openModal('end', el, { dismissable: false, cls: 'end-back' });
  }
}
