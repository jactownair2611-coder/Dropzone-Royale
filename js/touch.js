// Touch controls + mobile/desktop toggle.
// Buttons send the same key events main.js already listens for.
const STORE = 'dz.mobileControls.v1';
const isTouchDevice = 'ontouchstart' in window || window.matchMedia('(pointer: coarse)').matches;

function key(type, k) {
  window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));
}
function tap(k) {
  key('keydown', k);
  setTimeout(() => key('keyup', k), 60);
}
function buzz(ms = 8) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

function preferMobileByDefault() {
  try {
    const saved = localStorage.getItem(STORE);
    if (saved != null) return saved === '1' || saved === 'true';
  } catch { /* ignore */ }
  return isTouchDevice;
}

const BUTTONS = [
  { id: 'use',    label: 'E',     key: 'e', hold: true, cls: 'big' },
  { id: 'jump',   label: 'Jump',  key: ' ' },
  { id: 'reload', label: 'Reload', key: 'r' },
  { id: 'heal',   label: 'Heal',  key: 'h', badge: 'medkitCount' },
  { id: 'build',  label: 'Wall',  key: 'f', badge: 'woodCount' },
  { id: 'bandage', label: 'Bnd',  key: 'b', badge: 'bandageCount', cls: 'small med' },
  { id: 'smallpot', label: 'Sm',  key: 'v', badge: 'smallPotCount', cls: 'small med' },
  { id: 'bigpot', label: 'Bg',    key: 'n', badge: 'bigPotCount', cls: 'small med' },
  { id: 'tool',   label: 'Pick',  key: '6' },
  { id: 'drop',   label: 'Drop',  key: 'q', cls: 'small' },
  { id: 'ping',   label: 'Ping',  key: 'g', cls: 'top' },
  { id: 'map',    label: 'Map',   key: 'tab', cls: 'top' },
  { id: 'pause',  label: 'Pause', key: 'escape', cls: 'top' },
];

let mobileOn = preferMobileByDefault();
let root, rotate, toggleBtn;

function setMobileEnabled(on, silent = false) {
  mobileOn = !!on;
  try { localStorage.setItem(STORE, mobileOn ? '1' : '0'); } catch { /* */ }
  document.body.classList.toggle('touch', mobileOn);
  document.body.classList.toggle('desktop-controls', !mobileOn);
  if (toggleBtn) {
    toggleBtn.classList.toggle('on', mobileOn);
    toggleBtn.textContent = mobileOn ? '📱 ON' : '📱';
    toggleBtn.title = mobileOn ? 'Switch to desktop controls' : 'Switch to mobile controls';
  }
  // Hide on-screen pad when desktop mode is selected
  if (root && !mobileOn) root.classList.add('hidden');
  if (rotate && !mobileOn) rotate.classList.add('hidden');
  if (!silent && window.__dzSay) {
    window.__dzSay(mobileOn ? 'Mobile controls on' : 'Desktop controls on');
  }
}

function init() {
  // Always build UI so desktop users can switch to mobile too
  root = document.createElement('div');
  root.id = 'touch';
  root.className = 'hidden';
  root.innerHTML =
    BUTTONS.map((b) =>
      `<button type="button" class="tbtn ${b.cls || ''}" data-id="${b.id}">` +
      `<span>${b.label}</span>` +
      (b.badge ? `<i class="badge" data-badge="${b.id}">0</i>` : '') +
      '</button>'
    ).join('') +
    '<div class="stick-base hidden"><div class="stick-knob"></div></div>';
  document.body.appendChild(root);

  rotate = document.createElement('div');
  rotate.id = 'rotate';
  rotate.className = 'hidden';
  rotate.innerHTML =
    '<div class="rotate-icon" aria-hidden="true"></div><b>Turn your phone sideways</b><span>Dropzone Royale plays in landscape.</span>';
  document.body.appendChild(rotate);

  // Floating toggle — always available
  toggleBtn = document.createElement('button');
  toggleBtn.id = 'mctlToggle';
  toggleBtn.type = 'button';
  toggleBtn.textContent = '📱';
  document.body.appendChild(toggleBtn);
  toggleBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setMobileEnabled(!mobileOn);
  });
  toggleBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setMobileEnabled(!mobileOn);
  }, { passive: false });

  setMobileEnabled(mobileOn, true);

  for (const b of BUTTONS) {
    const node = root.querySelector(`[data-id="${b.id}"]`);
    const start = (e) => {
      if (!mobileOn) return;
      e.preventDefault();
      node.classList.add('down');
      buzz();
      if (b.id === 'map') { setMap(!mapOpen); return; }
      if (b.hold) key('keydown', b.key);
      else tap(b.key);
    };
    const release = (e) => {
      e.preventDefault();
      node.classList.remove('down');
      if (b.hold) key('keyup', b.key);
    };
    node.addEventListener('touchstart', start, { passive: false });
    node.addEventListener('pointerdown', start);
    node.addEventListener('touchend', release, { passive: false });
    node.addEventListener('touchcancel', release, { passive: false });
    node.addEventListener('pointerup', release);
    node.addEventListener('pointercancel', release);
    node.addEventListener('click', (e) => e.preventDefault());
  }

  // weapon slots
  const bar = document.getElementById('weaponbar');
  if (bar) {
    bar.addEventListener('touchstart', (e) => {
      if (!mobileOn) return;
      const slot = e.target.closest('.slot');
      if (!slot) return;
      e.preventDefault();
      const s = slot.dataset.slot;
      buzz();
      tap(s === 'tool' ? '6' : String(Number(s) + 1));
    }, { passive: false });
  }

  // big map
  const bigmap = document.getElementById('bigmap');
  let mapOpen = false;
  function setMap(on) {
    if (on === mapOpen) return;
    mapOpen = on;
    key(on ? 'keydown' : 'keyup', 'tab');
    if (on) {
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'map-close';
      close.textContent = 'X';
      close.addEventListener('touchstart', (e) => { e.preventDefault(); setMap(false); }, { passive: false });
      close.addEventListener('click', (e) => { e.preventDefault(); setMap(false); });
      bigmap.querySelectorAll('.map-close').forEach((n) => n.remove());
      bigmap.appendChild(close);
    } else {
      bigmap.querySelectorAll('.map-close').forEach((n) => n.remove());
    }
  }
  const mini = document.querySelector('.minimap-wrap');
  if (mini) {
    mini.style.pointerEvents = 'auto';
    mini.addEventListener('touchstart', (e) => {
      if (!mobileOn) return;
      e.preventDefault();
      buzz();
      setMap(!mapOpen);
    }, { passive: false });
  }

  const watchBadge = (srcId, btnId) => {
    const src = document.getElementById(srcId);
    const badge = root.querySelector(`[data-badge="${btnId}"]`);
    if (!src || !badge) return;
    const sync = () => {
      const n = (src.textContent || '').trim();
      badge.textContent = n;
      badge.parentElement.classList.toggle('empty', n === '0' || n === '');
    };
    sync();
    new MutationObserver(sync).observe(src, { childList: true, characterData: true, subtree: true });
  };
  watchBadge('medkitCount', 'heal');
  watchBadge('woodCount', 'build');
  watchBadge('bandageCount', 'bandage');
  watchBadge('smallPotCount', 'smallpot');
  watchBadge('bigPotCount', 'bigpot');

  // Show controls only while a match is playing AND mobile mode is on
  const hud = document.getElementById('hud');
  const syncVisible = () => {
    const playing = hud && !hud.classList.contains('hidden');
    root.classList.toggle('hidden', !(playing && mobileOn));
    // Landscape hint only on real phones in portrait while mobile mode is on
    const needRotate = mobileOn && isTouchDevice && window.matchMedia('(orientation: portrait)').matches && playing;
    rotate.classList.toggle('hidden', !needRotate);
  };
  if (hud) new MutationObserver(syncVisible).observe(hud, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', syncVisible);
  addEventListener('orientationchange', syncVisible);
  setInterval(syncVisible, 500);
  syncVisible();

  // Virtual stick (left half of screen)
  const base = root.querySelector('.stick-base');
  const knob = root.querySelector('.stick-knob');
  const canvas = document.getElementById('game');
  let stickId = null, ox = 0, oy = 0;
  if (canvas) {
    canvas.addEventListener('touchstart', (e) => {
      if (!mobileOn) return;
      for (const t of e.changedTouches) {
        if (stickId === null && t.clientX < window.innerWidth * 0.45) {
          stickId = t.identifier; ox = t.clientX; oy = t.clientY;
          base.style.left = `${ox}px`;
          base.style.top = `${oy}px`;
          knob.style.transform = 'translate(-50%, -50%)';
          base.classList.remove('hidden');
        }
      }
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (!mobileOn) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== stickId) continue;
        const dx = t.clientX - ox, dy = t.clientY - oy;
        const m = Math.hypot(dx, dy) || 1, c = Math.min(m, 56);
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
  }

  const hint = document.getElementById('dropHint');
  if (hint && isTouchDevice) hint.innerHTML = 'Tap <b>Jump</b> to leave the bus';
}

// Always init so the 📱 toggle is available on phone and desktop
init();
