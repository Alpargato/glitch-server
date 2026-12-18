// Utilidades de UI: creación de elementos, iconos, retratos, toasts y caja de chat.
import * as M from '../../shared/map.js';
import { heroPortrait } from './portrait';
import type { ChatMsg } from '../types';

const COLORS = M.COLORS as { id: number; name: string; hex: string }[];
const TOPPERS = M.TOPPERS as { id: number; name: string }[];

export function colorHex(idx: number): string {
  const c = COLORS[Math.max(0, Math.min(COLORS.length - 1, idx | 0))];
  return c ? c.hex : '#3aa0ff';
}
export { COLORS, TOPPERS };

type Child = Node | string | number | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, any> | null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k in el && k !== 'list' && k !== 'title') (el as any)[k] = v;
      else el.setAttribute(k, v);
    }
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el: HTMLElement) { while (el.firstChild) el.removeChild(el.firstChild); }

export function icon(name: string, size = 20): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const paths: Record<string, string[]> = {
    play: ['M7 4.5v15l12-7.5z'],
    users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8', 'M22 21v-2a4 4 0 0 0-3-3.9', 'M16 3.1a4 4 0 0 1 0 7.8'],
    gear: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'],
    help: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3', 'M12 17h.01'],
    close: ['M18 6 6 18', 'M6 6l12 12'],
    back: ['M19 12H5', 'M12 19l-7-7 7-7'],
    copy: ['M9 9h10v10H9z', 'M5 15V5h10'],
    link: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
    check: ['M20 6 9 17l-5-5'],
    x: ['M18 6 6 18', 'M6 6l12 12'],
    alert: ['M12 2 1 22h22z', 'M12 9v5', 'M12 17.5h.01'],
    skull: ['M12 2C7 2 4 5.4 4 10v4c0 2 1.4 3.5 3 4.2V21h2v-3h2v3h2v-3h2v3h2v-2.8c1.6-.7 3-2.2 3-4.2v-4c0-4.6-3-8-8-8z', 'M9 11a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 9 11z', 'M15 11a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 15 11z', 'M10.5 15h3'],
    ghost: ['M4 21V10a8 8 0 0 1 16 0v11l-2.6-2-2.7 2-2.7-2-2.7 2z', 'M9 10h.01', 'M15 10h.01'],
    map: ['M1 6v15l7-3 8 3 7-3V3l-7 3-8-3z', 'M8 3v15', 'M16 6v15'],
    sound: ['M11 5 6 9H2v6h4l5 4z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M19 5a10 10 0 0 1 0 14'],
    mute: ['M11 5 6 9H2v6h4l5 4z', 'M22 9l-6 6', 'M16 9l6 6'],
    bolt: ['M13 2 3 14h9l-1 8 10-12h-9z'],
    eye: ['M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
    key: ['M21 2 9 14', 'M19 4l-1.5 1.5', 'M15.5 7.5 18 10', 'M9 14a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
    wifi: ['M5 12.55a11 11 0 0 1 14 0', 'M8.5 16a6 6 0 0 1 7 0', 'M12 20h.01', 'M1.5 9a16 16 0 0 1 21 0'],
    send: ['M22 2 11 13', 'M22 2 15 22l-4-9-9-4z'],
    star: ['M12 2 15 9l7 .6-5.3 4.6 1.6 7L12 17.7 5.7 21l1.6-7L2 9.6 9 9z'],
    lock: ['M5 11h14v11H5z', 'M8 11V7a4 4 0 0 1 8 0v4'],
    skullKill: ['M12 2C7 2 4 5.4 4 10v4c0 2 1.4 3.5 3 4.2V21h10v-2.8c1.6-.7 3-2.2 3-4.2v-4c0-4.6-3-8-8-8z'],
  };
  for (const d of paths[name] || paths.alert) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

export function portrait(colorIdx: number, topper: number, size = 72, opts: { impostor?: boolean; ghost?: boolean; dead?: boolean } = {}): HTMLCanvasElement {
  return heroPortrait(colorIdx, topper, size, opts);
}

export function fmtClock(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function fmtClockShort(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return t >= 60 ? fmtClock(ms) : `${t}s`;
}

// ------------------------------------------------------------------ toasts
let toastHost: HTMLElement | null = null;
export function toast(text: string, kind: 'info' | 'ok' | 'bad' | 'warn' = 'info', ms = 3200) {
  if (!toastHost) {
    toastHost = h('div', { class: 'toast-host', 'aria-live': 'polite' });
    document.getElementById('ui-root')?.appendChild(toastHost);
  }
  const t = h('div', { class: `toast toast-${kind}` },
    h('span', { class: 'toast-ic' }, icon(kind === 'ok' ? 'check' : kind === 'bad' ? 'x' : kind === 'warn' ? 'alert' : 'bolt', 18)),
    h('span', { text }));
  toastHost.appendChild(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => {
    t.classList.remove('in');
    setTimeout(() => t.remove(), 300);
  }, ms);
  while (toastHost.children.length > 4) toastHost.firstElementChild?.remove();
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch { return false; }
  }
}

// ------------------------------------------------------------------ chat
export class ChatBox {
  root: HTMLElement;
  listEl: HTMLElement;
  input: HTMLInputElement;
  private form: HTMLFormElement;
  private sendBtn: HTMLButtonElement;

  constructor(private onSend: (text: string) => void, placeholder = 'Escribe un mensaje…', private compact = false) {
    this.listEl = h('div', { class: 'chat-list' });
    this.input = h('input', {
      class: 'chat-input', type: 'text', maxlength: 140, placeholder, autocomplete: 'off', 'aria-label': placeholder,
    }) as HTMLInputElement;
    this.sendBtn = h('button', { class: 'btn btn-icon btn-send', type: 'submit', 'aria-label': 'Enviar' }, icon('send', 18)) as HTMLButtonElement;
    this.form = h('form', { class: 'chat-form', onSubmit: (e: Event) => { e.preventDefault(); this.submit(); } }, this.input, this.sendBtn) as HTMLFormElement;
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); this.submit(); }
    });
    this.root = h('div', { class: `chat-box${this.compact ? ' compact' : ''}` }, this.listEl, this.form);
  }

  private submit() {
    const t = this.input.value.trim();
    if (!t) return;
    this.onSend(t);
    this.input.value = '';
  }

  setEnabled(on: boolean, placeholder?: string) {
    this.input.disabled = !on;
    this.sendBtn.disabled = !on;
    if (placeholder) this.input.placeholder = placeholder;
  }

  append(m: ChatMsg) {
    const stick = this.listEl.scrollTop + this.listEl.clientHeight >= this.listEl.scrollHeight - 30;
    if (m.ch === 'system' || !m.from) {
      this.listEl.appendChild(h('div', { class: 'chat-sys', text: m.text }));
    } else {
      this.listEl.appendChild(h('div', { class: 'chat-msg' },
        h('span', { class: 'chat-name', text: m.from.name, style: { color: colorHex(m.from.color) } }),
        h('span', { class: 'chat-text', text: m.text })));
    }
    while (this.listEl.children.length > 80) this.listEl.firstElementChild?.remove();
    if (stick) this.listEl.scrollTop = this.listEl.scrollHeight;
  }

  setLog(list: ChatMsg[]) {
    clear(this.listEl);
    for (const m of list) this.append(m);
    this.listEl.scrollTop = this.listEl.scrollHeight;
  }

  focus() { this.input.focus(); }
  clear() { clear(this.listEl); }
}

// ------------------------------------------------------------------ overlay base
export interface Modal { el: HTMLElement; close: () => void; }
let modalCount = 0;
export function modalOpen(): boolean { return modalCount > 0; }
export function openModal(content: HTMLElement, opts: { cls?: string; dismissable?: boolean; onClose?: () => void } = {}): Modal {
  const root = document.getElementById('ui-root')!;
  const back = h('div', { class: `modal-back ${opts.cls || ''}` });
  const box = h('div', { class: 'modal-box', role: 'dialog', 'aria-modal': 'true' }, content);
  back.appendChild(box);
  let closed = false;
  modalCount++;
  document.body.classList.add('modal-open');
  const close = () => {
    if (closed) return;
    closed = true;
    modalCount = Math.max(0, modalCount - 1);
    if (modalCount === 0) document.body.classList.remove('modal-open');
    back.classList.remove('in');
    setTimeout(() => back.remove(), 220);
    window.removeEventListener('keydown', onKey, true);
    opts.onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && opts.dismissable !== false) { e.stopPropagation(); close(); }
  };
  window.addEventListener('keydown', onKey, true);
  if (opts.dismissable !== false) back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  root.appendChild(back);
  requestAnimationFrame(() => back.classList.add('in'));
  return { el: back, close };
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, any> | null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  return h(tag, props, ...children);
}
