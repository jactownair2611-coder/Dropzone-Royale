// Mobile touch controls. Buttons dispatch the same key events main.js
// already listens for, so game and online logic stay unchanged.
const isTouch = 'ontouchstart' in window || window.matchMedia('(pointer: coarse)').matches;
if (isTouch) init();

function key(type, k) {
  window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));
}
function tap(k) {
  key('keydown', k);
  setTimeout(() => key('keyup', k), 60);
}

const BUTTONS = [
  { id: 'use',    label: 'E',      key: 'e', hold: true, cls: 'big' },
  { id: 'jump',   label: 'Jump',   key: ' ' },
  { id: 'reload', label: 'R',      key: 'r' },
  { id: 'heal',   label: 'Heal',   key: 'h' },
  { id: 'build',  label: 'Build',  key: 'f' },
  { id: 'tool',   label: 'Pick',   key: '6' },
  { id: 'drop',   label: 'Drop',   key: 'q' },
  { id: 'ping',   label: 'Ping',   key: 'g', cls: 'top' },
  { id: 'map',    label: 'Map',    key: 'tab', toggle: true, cls: 'top' },
  { id: 'pause',  label: 'II',     key: 'escape', cls: 'top' },
];

function init() {
  document.body.classList.add('touch');

  const root = document.createElement('div');
  root.id = 'touch';
  root.className = 'hidden';
  root.innerHTML =
    BUTTONS.map((b) => `<button type="button" class="tbtn ${b.cls || ''}" data-id="${b.id}">${b.label}</button>`).join('') +
    '<div class="stick-base hidden"><div class="stick-knob"></div></div>';
  document.body.appendChild(root);

  const rotate = document.createElement('div');
  rotate.id = 'rotate';
  rotate.className = 'hidden';
  rotate.innerHTML = '<div>Rotate your phone to landscape to play</div>';
  document.body.appendChild(rotate);

  let mapOn = false;
  for (const b of BUTTONS) {
    const node = root.querySelector(`[data-id="${b.id}"]`);
    node.addEventListener('touchstart', (e) => {
      e.preventDefault();
      node.classList.add('down');
      if (b.toggle) { mapOn = !mapOn; key(mapOn ? 'keydown' : 'keyup', b.key); }
      else if (b.hold) key('keydown', b.key);
      else tap(b.key);
    }, { passive: false });
    const release = (e) => {
      e.preventDefault();
      node.classList.remove('down');
      if (b.hold) key('keyup', b.key);
    };
    node.addEventListener('touchend', release, { passive: false });
    node.addEventListener('touchcancel', release, { passive: false });
  }

  const bar = document.getElementById('weaponbar');
  if (bar) {
    bar.addEventListener('touchstart', (e) => {
      const slot = e.target.closest('.slot');
      if (!slot) return;
      e.preventDefault();
      const s = slot.dataset.slot;
      tap(s === 'tool' ? '6' : String(Number(s) + 1));
    }, { passive: false });
  }

  const hud = document.getElementById('hud');
  const sync = () => {
    const playing = !hud.classList.contains('hidden');
    root.classList.toggle('hidden', !playing);
    rotate.classList.toggle('hidden', !playing);
    if (!playing) { mapOn = false; }
  };
  new MutationObserver(sync).observe(hud, { attributes: true, attributeFilter: ['class'] });
  sync();

  const base = root.querySelector('.stick-base');
  const knob = root.querySelector('.stick-knob');
  const canvas = document.getElementById('game');
  let stickId = null, ox = 0, oy = 0;
  canvas.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) {
      if (stickId === null && t.clientX < window.innerWidth * 0.45) {
        stickId = t.identifier; ox = t.clientX; oy = t.clientY;
        base.style.left = `${ox}px`; base.style.top = `${oy}px`;
        knob.style.transform = 'translate(-50%, -50%)';
        base.classList.remove('hidden');
      }
    }
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== stickId) continue;
      const dx = t.clientX - ox, dy = t.clientY - oy;
      const m = Math.hypot(dx, dy) || 1, c = Math.min(m, 60);
      knob.style.transform = `translate(calc(-50% + ${(dx / m) * c}px), calc(-50% + ${(dy / m) * c}px))`;
    }
  }, { passive: true });
  const endStick = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) { stickId = null; base.classList.add('hidden'); }
    }
  };
  canvas.addEventListener('touchend', endStick, { passive: true });
  canvas.addEventListener('touchcancel', endStick, { passive: true });

  const hint = document.getElementById('dropHint');
  if (hint) hint.innerHTML = 'Tap <b>Jump</b> to leave the bus';
}
