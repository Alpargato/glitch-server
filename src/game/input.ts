// Estado de entrada: teclado + joystick táctil (el joystick lo dibuja la HUD y escribe en `joy`).
export interface InputHandlers {
  onKeyDown?: (code: string, repeat: boolean, e: KeyboardEvent) => void;
  onKeyUp?: (code: string) => void;
}

export const inputState = {
  keys: new Set<string>(),
  joy: { x: 0, y: 0, active: false },
  /** bloquea movimiento cuando hay un modal/chat abierto */
  blocked: false,
};

let installed = false;

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function installInput(handlers: InputHandlers) {
  if (installed) return;
  installed = true;
  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (isTypingTarget(e.target)) {
      // Escape sigue funcionando desde un campo de texto
      if (code === 'Escape') handlers.onKeyDown?.(code, false, e);
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code) && !e.metaKey && !e.ctrlKey) {
      // solo preventDefault para flechas y espacio durante el juego
      if (code !== 'Tab') e.preventDefault();
    }
    if (!inputState.keys.has(code)) inputState.keys.add(code);
    handlers.onKeyDown?.(code, e.repeat, e);
  });
  window.addEventListener('keyup', (e) => {
    inputState.keys.delete(e.code);
    handlers.onKeyUp?.(e.code);
  });
  window.addEventListener('blur', () => {
    inputState.keys.clear();
    inputState.joy.x = 0; inputState.joy.y = 0; inputState.joy.active = false;
  });
}

export function moveVector(): { x: number; y: number } {
  let x = 0;
  let y = 0;
  if (inputState.keys.has('KeyA') || inputState.keys.has('ArrowLeft')) x -= 1;
  if (inputState.keys.has('KeyD') || inputState.keys.has('ArrowRight')) x += 1;
  if (inputState.keys.has('KeyW') || inputState.keys.has('ArrowUp')) y -= 1;
  if (inputState.keys.has('KeyS') || inputState.keys.has('ArrowDown')) y += 1;
  if (inputState.joy.active) {
    x += inputState.joy.x;
    y += inputState.joy.y;
  }
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  if (inputState.blocked || document.body.classList.contains('modal-open')) return { x: 0, y: 0 };
  return { x, y };
}

/** Joystick táctil DOM: se muestra al pulsar en la mitad izquierda. */
export function bindJoystick(zone: HTMLElement, knob: HTMLElement, base: HTMLElement) {
  let pointerId: number | null = null;
  let cx = 0;
  let cy = 0;
  const R = 56;
  const update = (px: number, py: number) => {
    let dx = px - cx;
    let dy = py - cy;
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const dead = 10;
    if (len < dead) { inputState.joy.x = 0; inputState.joy.y = 0; inputState.joy.active = false; }
    else { inputState.joy.x = dx / R; inputState.joy.y = dy / R; inputState.joy.active = true; }
  };
  const start = (e: PointerEvent) => {
    if (pointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // solo si se empieza en la mitad izquierda de la pantalla (o sobre la zona)
    if (e.target === zone || zone.contains(e.target as Node)) {
      if (e.clientX > window.innerWidth * 0.55 && e.target !== zone) return;
    }
    pointerId = e.pointerId;
    cx = e.clientX;
    cy = e.clientY;
    base.style.left = `${cx}px`;
    base.style.top = `${cy}px`;
    base.classList.add('on');
    knob.style.transform = 'translate(0,0)';
    update(e.clientX, e.clientY);
    try { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
  };
  const move = (e: PointerEvent) => {
    if (pointerId !== e.pointerId) return;
    update(e.clientX, e.clientY);
  };
  const end = (e: PointerEvent) => {
    if (pointerId !== e.pointerId) return;
    pointerId = null;
    base.classList.remove('on');
    inputState.joy.x = 0; inputState.joy.y = 0; inputState.joy.active = false;
  };
  zone.addEventListener('pointerdown', start);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}
