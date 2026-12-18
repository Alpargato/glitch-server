// Lobby de sala: jugadores, chat, listo/empezar y ajustes del anfitrión.
import { h, clear, icon, ChatBox, toast, copyText, openModal } from './dom';
import type { App } from '../app/app';
import type { RoomState, PlayerInfo, ChatMsg } from '../types';
import { ROOM_META } from '../content/labels';
import { heroPortrait } from './portrait';

export class LobbyScreen {
  root: HTMLElement;
  chat: ChatBox;
  private playersGrid: HTMLElement;
  private count: HTMLElement;
  private codeEl: HTMLElement;
  private readyBtn: HTMLButtonElement;
  private startBtn: HTMLButtonElement;
  private hint: HTMLElement;
  private settingsPanel: HTMLElement;
  private mapImg: HTMLImageElement;
  private mapWrap: HTMLElement;
  private linkRow: HTMLElement;
  private settingsSig = '';

  constructor(private app: App) {
    this.codeEl = h('div', { class: 'lobby-code' });
    this.count = h('span', { class: 'chip chip-dim' }, '0/10');
    this.playersGrid = h('div', { class: 'players-grid' });
    this.chat = new ChatBox((t) => app.sendChat(t), 'Escribe en el lobby…');
    this.readyBtn = h('button', { class: 'btn btn-ready btn-lg', type: 'button', onClick: () => this.toggleReady() }, icon('check', 22), '¡Estoy listo!') as HTMLButtonElement;
    this.startBtn = h('button', { class: 'btn btn-primary btn-lg', type: 'button', onClick: () => app.startGame() }, icon('play', 22), 'Empezar partida') as HTMLButtonElement;
    this.hint = h('div', { class: 'lobby-hint' });
    this.settingsPanel = h('div', { class: 'settings-body' });
    this.mapImg = h('img', { class: 'map-img', alt: 'Mapa de la estación' }) as HTMLImageElement;
    this.mapWrap = h('button', { class: 'map-preview', type: 'button', 'aria-label': 'Ver mapa', onClick: () => this.openMap() }, this.mapImg);
    this.linkRow = h('div', { class: 'link-row' });
    this.root = h('section', { class: 'view screen lobby-screen' },
      h('header', { class: 'lobby-head' },
        h('button', { class: 'btn btn-icon btn-ghost', type: 'button', 'aria-label': 'Salir de la sala', onClick: () => app.confirmLeave() }, icon('back', 20)),
        h('div', { class: 'lobby-title' }, h('div', { class: 'eyebrow', text: 'Sala' }), this.codeEl),
        this.count,
        h('div', { class: 'lobby-head-actions' },
          h('button', { class: 'btn btn-secondary', type: 'button', onClick: () => this.copyCode() }, icon('copy', 18), 'Copiar código'),
          h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => this.copyLink() }, icon('link', 18), 'Copiar enlace'),
        )),
      h('div', { class: 'lobby-grid' },
        h('div', { class: 'panel lobby-main' },
          h('div', { class: 'players-head' }, h('h2', { class: 'panel-title' }, icon('users', 18), 'Tripulación en la sala'), h('span', { class: 'muted', text: 'Mínimo 4 · máximo 10' })),
          this.playersGrid,
          h('div', { class: 'lobby-bottom' },
            h('div', { class: 'ready-col' }, this.readyBtn, this.hint),
            h('div', { class: 'start-col' }, this.startBtn),
          ),
          this.mapWrap,
        ),
        h('aside', { class: 'lobby-side' },
          h('div', { class: 'panel chat-panel' },
            h('h2', { class: 'panel-title' }, icon('send', 18), 'Chat de la sala'),
            this.chat.root),
          h('div', { class: 'panel settings-panel' },
            h('h2', { class: 'panel-title' }, icon('gear', 18), 'Ajustes de la partida'),
            this.settingsPanel),
        ),
      ));
  }

  private toggleReady() {
    const me = this.me();
    if (!me) return;
    this.app.setReady(!me.ready);
  }

  private me(): PlayerInfo | undefined {
    return this.app.state?.players.find((p) => p.id === this.app.selfId);
  }

  private copyCode() {
    const code = this.app.code;
    copyText(code).then((ok) => toast(ok ? `Código ${code} copiado` : code, ok ? 'ok' : 'info'));
  }

  private copyLink() {
    const url = this.app.shareLink();
    copyText(url).then((ok) => toast(ok ? 'Enlace copiado: pásaselo a tus compañeros' : url, ok ? 'ok' : 'info', 4200));
  }

  private openMap() {
    if (!this.app.thumbnail) { toast('El mapa se está preparando…', 'info'); return; }
    const m = openModal(h('div', { class: 'map-modal' },
      h('h2', { text: 'Estación Protocolo C2' }),
      h('img', { class: 'map-img-full', src: this.app.thumbnail, alt: 'Mapa de la estación' }),
      h('p', { class: 'muted', text: 'Muelle central con botón de emergencia, y cinco módulos temáticos conectados por pasillos en anillo: HTML, CSS, JavaScript, Accesibilidad y Publicación. Una terminal por sala.' })), { cls: 'map-back' });
    void m;
  }

  update(s: RoomState) {
    this.codeEl.textContent = s.code;
    const me = s.players.find((p) => p.id === this.app.selfId);
    const host = s.players.find((p) => p.id === s.hostId);
    const n = s.players.length;
    const isHost = s.hostId === this.app.selfId;
    this.count.textContent = `${n}/10`;
    this.readyBtn.classList.toggle('on', !!me?.ready);
    this.readyBtn.innerHTML = '';
    this.readyBtn.append(icon('check', 22), document.createTextNode(me?.ready ? 'Cancelar "listo"' : '¡Estoy listo!'));
    const readyCount = s.players.filter((p) => p.ready).length;
    const allReady = n >= 4 && s.players.every((p) => p.ready);
    this.startBtn.style.display = isHost ? '' : 'none';
    this.startBtn.disabled = !allReady;
    let hint = '';
    if (n < 4) hint = `Faltan ${4 - n} jugadores para poder empezar (mínimo 4).`;
    else if (!allReady) hint = `Esperando a que todos estén listos (${readyCount}/${n}).`;
    else hint = '¡Todos listos! El anfitrión puede empezar.';
    this.hint.textContent = hint;
    this.startBtn.lastChild && (this.startBtn.lastChild.textContent = `Empezar partida (${n})`);
    this.chat.setEnabled(true, 'Escribe en el lobby…');
    // grid
    clear(this.playersGrid);
    const empty = Math.max(0, Math.min(10, 10 - n));
    for (const p of s.players) {
      const isMe = p.id === this.app.selfId;
      const card = h('div', { class: `pcard${p.ready ? ' ready' : ''}${p.connected ? '' : ' off'}${isMe ? ' me' : ''}` },
        h('div', { class: 'pc-portrait' }, heroPortrait(p.color, p.topper, 84), p.host ? h('span', { class: 'crown', title: 'Anfitrión' }, '★') : null),
        h('div', { class: 'pc-name', text: p.name + (isMe ? ' (tú)' : '') }),
        h('div', { class: 'pc-flags' },
          p.ready ? h('span', { class: 'chip chip-ok' }, icon('check', 12), 'Listo') : h('span', { class: 'chip chip-dim', text: 'Esperando' }),
          !p.connected ? h('span', { class: 'chip chip-bad', text: 'Desconectado' }) : null,
          isHost && !isMe ? h('button', { class: 'kick', type: 'button', title: 'Expulsar del lobby', 'aria-label': 'Expulsar', onClick: () => this.app.kick(p.id) }, icon('close', 14)) : null,
        ));
      this.playersGrid.appendChild(card);
    }
    for (let i = 0; i < empty; i++) this.playersGrid.appendChild(h('div', { class: 'pcard slot' }, h('div', { class: 'slot-ic' }, '+'), h('div', { class: 'slot-t', text: 'Plaza libre' })));
    void host;
    // mapa
    if (this.app.thumbnail && this.mapImg.src !== this.app.thumbnail) this.mapImg.src = this.app.thumbnail;
    // ajustes
    const sig = JSON.stringify(s.settings) + isHost;
    if (sig !== this.settingsSig) { this.settingsSig = sig; this.renderSettings(s, isHost); }
  }

  private renderSettings(s: RoomState, isHost: boolean) {
    clear(this.settingsPanel);
    if (!isHost) {
      this.settingsPanel.append(
        h('p', { class: 'muted', text: 'Los ajustes los controla el anfitrión. Así está la partida:' }),
        h('div', { class: 'rules-list' },
          h('div', {}, h('b', { text: 'Impostores: ' }), h('span', { text: s.settings.impostors === 0 ? 'automático (1 o 2)' : String(s.settings.impostors) })),
          h('div', {}, h('b', { text: 'Enfriamiento de eliminar: ' }), h('span', { text: `${s.settings.killCooldown} s` })),
          h('div', {}, h('b', { text: 'Discusión: ' }), h('span', { text: `${s.settings.discussionTime} s` })),
          h('div', {}, h('b', { text: 'Votación: ' }), h('span', { text: `${s.settings.votingTime} s` })),
          h('div', {}, h('b', { text: 'Confirmar expulsión: ' }), h('span', { text: s.settings.confirmEject ? 'Sí' : 'No' }))));
      return;
    }
    const impSel = h('select', { class: 'input' },
      h('option', { value: '0', text: 'Automático (1 o 2)' }),
      h('option', { value: '1', text: '1 impostor' }),
      h('option', { value: '2', text: '2 impostores' })) as HTMLSelectElement;
    impSel.value = String(s.settings.impostors);
    impSel.addEventListener('change', () => this.app.updateSettings({ impostors: Number(impSel.value) }));
    const slider = (label: string, key: 'killCooldown' | 'discussionTime' | 'votingTime', min: number, max: number, val: number, suffix: string) => {
      const out = h('span', { class: 'sv', text: `${val}${suffix}` });
      const r = h('input', { class: 'range', type: 'range', min, max, value: val, 'aria-label': label }) as HTMLInputElement;
      r.addEventListener('input', () => { out.textContent = `${r.valueAsNumber}${suffix}`; });
      r.addEventListener('change', () => this.app.updateSettings({ [key]: r.valueAsNumber }));
      return h('div', { class: 'set-row' }, h('label', {}, h('span', { text: label }), out), r);
    };
    const confirm = h('input', { type: 'checkbox' }) as HTMLInputElement;
    confirm.checked = !!s.settings.confirmEject;
    confirm.addEventListener('change', () => this.app.updateSettings({ confirmEject: confirm.checked }));
    this.settingsPanel.append(
      h('div', { class: 'set-row' }, h('label', {}, h('span', { text: 'Impostores' })), impSel),
      slider('Enfriamiento al eliminar', 'killCooldown', 15, 45, s.settings.killCooldown, ' s'),
      slider('Discusión', 'discussionTime', 15, 90, s.settings.discussionTime, ' s'),
      slider('Votación', 'votingTime', 15, 90, s.settings.votingTime, ' s'),
      h('label', { class: 'check-row' }, confirm, h('span', { text: 'Confirmar expulsión antes de votar' })),
      h('p', { class: 'fine', text: 'Con 7 o más jugadores se necesitan 2 impostores. Las preguntas son distintas en cada partida.' }));
  }

  appendChat(m: ChatMsg) { this.chat.append(m); }
  setLog(list: ChatMsg[]) { this.chat.setLog(list); }

  refresh() {
    if (this.app.thumbnail && this.mapImg.src !== this.app.thumbnail) this.mapImg.src = this.app.thumbnail;
    if (this.app.state) this.update(this.app.state);
  }
}
