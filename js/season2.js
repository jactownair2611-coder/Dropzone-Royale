// Force Season 2 (Agents) for every player on this build.
const EARLY_KEY = 'dz.earlypass';

function ensureEarlyPass() {
  try {
    if (localStorage.getItem(EARLY_KEY) !== '1') {
      localStorage.setItem(EARLY_KEY, '1');
      if (!sessionStorage.getItem('dz.s2reload')) {
        sessionStorage.setItem('dz.s2reload', '1');
        location.reload();
        return false;
      }
    }
  } catch (_) { /* private mode */ }
  return true;
}

function forceSeason2Dom() {
  document.body.classList.add('season2');
  document.body.classList.remove('season1');

  const hero1 = document.getElementById('seasonHero1');
  const hero2 = document.getElementById('seasonHero2');
  if (hero1) hero1.classList.add('hidden');
  if (hero2) {
    hero2.classList.remove('hidden');
    if (!hero2.querySelector('.hero-art') && !hero2.dataset.filled) {
      hero2.dataset.filled = '1';
      const art = document.createElement('div');
      art.className = 'hero-art';
      art.style.cssText = 'min-height:120px;display:flex;align-items:center;justify-content:center;font-size:42px;opacity:0.9';
      art.textContent = '👑 ⚔️ 🏰';
      hero2.appendChild(art);
    }
  }

  for (const n of document.querySelectorAll('.s1c')) n.classList.add('hidden');
  for (const n of document.querySelectorAll('.s2c')) n.classList.remove('hidden');

  const chip = document.getElementById('seasonChip2');
  if (chip) chip.textContent = 'Season 2 · Agents';

  const shell = document.querySelector('.menu-shell');
  if (shell) { shell.classList.remove('s1'); shell.classList.add('s2'); }

  const head = document.getElementById('passSeasonHead');
  if (head) head.textContent = 'Season 2 pass';

  const goal = document.getElementById('passGoal');
  if (goal) goal.innerHTML = 'Tier 30 unlocks the <b>Chalo</b> outfit';

  const screen = document.getElementById('menu');
  if (screen) { screen.classList.remove('s1-screen'); screen.classList.add('s2-screen'); }
}

function boot() {
  if (!ensureEarlyPass()) return;
  forceSeason2Dom();
  let n = 0;
  const id = setInterval(() => {
    forceSeason2Dom();
    n += 1;
    if (n > 25) clearInterval(id);
  }, 100);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
