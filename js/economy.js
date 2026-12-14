// Economy + building polish for Dropzone Royale.
// - Higher wood cap so building stays fundamental
// - Buy battle-pass levels with coins
// - Tougher walls
//
// Loaded after main.js. Uses window.__game / profile from meta.

import {
  profile,
  MAX_TIER,
  tierCost,
  PASS_PRICE,
} from './meta.js';

// Building is meant to matter — raise the old 100 hard-cap significantly.
export const WOOD_CAP = 400;
export const WOOD_PER_TREE = 30;
export const WALL_COST = 25;
// Stronger walls so builds actually change fights.
export const WALL_HP_BONUS = 120;

/** Coins to buy the next pass level when you are currently at tier `tier`. */
export function levelBuyPrice(tier) {
  // Scarcer coins → levels cost a real grind, not a free skip.
  const xp = tierCost(tier);
  return Math.max(180, Math.round(xp * 0.12 + tier * 14));
}

function tierStartAt(t) {
  let s = 0;
  for (let i = 0; i < t; i++) s += tierCost(i);
  return s;
}

/** Spend coins to skip XP and advance one or more pass tiers. */
export function buyLevels(n = 1) {
  const p = profile;
  n = Math.max(1, Math.min(10, n | 0));
  let bought = 0;
  let spent = 0;
  const gainedAll = { coins: 0, skins: [], titles: [], items: [] };

  while (bought < n) {
    const t = p.tier();
    if (t >= MAX_TIER) break;
    const cost = levelBuyPrice(t);
    if ((p.coins || 0) < cost) {
      return {
        ok: bought > 0,
        reason: bought > 0 ? 'partial' : 'coins',
        bought,
        spent,
        missing: cost - (p.coins || 0),
        nextCost: cost,
        gained: gainedAll,
      };
    }
    p.coins -= cost;
    spent += cost;
    p.xp = tierStartAt(t + 1);
    if (typeof p.grantUpToTier === 'function') {
      const g = p.grantUpToTier(p.tier());
      gainedAll.coins += g.coins || 0;
      for (const x of g.items || []) gainedAll.items.push(x);
      for (const x of g.skins || []) gainedAll.skins.push(x);
      for (const x of g.titles || []) gainedAll.titles.push(x);
    }
    bought++;
  }

  if (bought > 0 && typeof p.save === 'function') p.save();
  return {
    ok: bought > 0,
    reason: bought > 0 ? 'ok' : 'max',
    bought,
    spent,
    nextCost: p.tier() < MAX_TIER ? levelBuyPrice(p.tier()) : 0,
    gained: gainedAll,
  };
}

if (profile && typeof profile.buyLevels !== 'function') {
  profile.buyLevels = (n) => buyLevels(n);
  profile.levelBuyPrice = (t) => levelBuyPrice(t == null ? profile.tier() : t);
}

function patchGame(game) {
  if (!game || game._economyPatched) return;
  game._economyPatched = true;

  if (typeof game.swingTool === 'function') {
    const orig = game.swingTool.bind(game);
    game.swingTool = function (a) {
      const before = a && a.wood;
      const ok = orig(a);
      if (ok && a && typeof before === 'number') {
        const intended = before + WOOD_PER_TREE;
        a.wood = Math.min(WOOD_CAP, Math.max(a.wood || 0, Math.min(WOOD_CAP, intended)));
        if (before < WOOD_CAP && (a.wood | 0) <= before) {
          a.wood = Math.min(WOOD_CAP, before + WOOD_PER_TREE);
        }
        a.wood = Math.min(WOOD_CAP, a.wood);
      }
      return ok;
    };
  }

  if (typeof game.buildWall === 'function') {
    const origBuild = game.buildWall.bind(game);
    game.buildWall = function (a, tx, ty) {
      const wall = origBuild(a, tx, ty);
      if (wall && typeof wall === 'object' && wall.hp != null) {
        wall.hp += WALL_HP_BONUS;
        wall.maxHp = (wall.maxHp || wall.hp) + WALL_HP_BONUS;
      }
      return wall;
    };
  }

  if (typeof game.update === 'function') {
    const origUpdate = game.update.bind(game);
    game.update = function (dt) {
      const r = origUpdate(dt);
      const p = this.player;
      if (p && p.wood > WOOD_CAP) p.wood = WOOD_CAP;
      return r;
    };
  }
}

function el(id) {
  return document.getElementById(id);
}

function shopMessage(text, warn = false) {
  const box = el('shopMsg');
  if (!box) return;
  box.textContent = text;
  box.classList.toggle('warn', !!warn);
}

function refreshLevelButtons() {
  const t = profile.tier();
  const atMax = t >= MAX_TIER;
  const cost1 = atMax ? 0 : levelBuyPrice(t);
  const btn1 = el('buyLevelBtn');
  const btn5 = el('buyLevel5Btn');
  const label = el('buyLevelText');
  if (label) {
    label.textContent = atMax
      ? 'Battle pass is maxed.'
      : `Spend coins to skip XP. Next level: ${cost1} coins.`;
  }
  if (btn1) {
    btn1.disabled = atMax || (profile.coins || 0) < cost1;
    btn1.textContent = atMax ? 'Max tier' : `Buy 1 level · ${cost1}`;
  }
  if (btn5) {
    let total = 0;
    let ct = t;
    for (let i = 0; i < 5 && ct < MAX_TIER; i++) {
      total += levelBuyPrice(ct);
      ct++;
    }
    btn5.disabled = atMax || (profile.coins || 0) < levelBuyPrice(t);
    btn5.textContent = atMax ? '—' : `Buy 5 · ~${total}`;
  }
  const coins = el('passCoins');
  if (coins) coins.textContent = String(profile.coins || 0);
  const menuCoins = el('coinCount');
  if (menuCoins) menuCoins.textContent = String(profile.coins || 0);
}

function onBuyLevels(n) {
  const res = buyLevels(n);
  if (!res.ok) {
    if (res.reason === 'coins') shopMessage(`Need ${res.missing} more coins for the next level`, true);
    else if (res.reason === 'max') shopMessage('Already at max tier', true);
    else shopMessage('Could not buy levels', true);
    refreshLevelButtons();
    return;
  }
  const extra = res.gained.items?.length
    ? ` · ${res.gained.items.length} reward${res.gained.items.length > 1 ? 's' : ''} unlocked`
    : '';
  shopMessage(`Bought ${res.bought} level${res.bought > 1 ? 's' : ''} (−${res.spent} coins)${extra}`);
  refreshLevelButtons();
  try {
    const passPanel = el('panelPass');
    if (passPanel && !passPanel.classList.contains('hidden')) {
      const tab = document.querySelector('#shopTabs .tab[data-tab="pass"]');
      if (tab) tab.click();
    }
  } catch (_) { /* ok */ }
}

function ensureLevelUi() {
  if (el('buyLevelBtn')) return;
  const passBuy = el('passBuy');
  if (!passBuy || !passBuy.parentElement) return;
  const wrap = document.createElement('div');
  wrap.className = 'pass-buy levels';
  wrap.id = 'passLevels';
  wrap.style.cssText = 'margin-top:10px;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;justify-content:space-between';
  wrap.innerHTML = `
    <div><b>Buy levels</b><span id="buyLevelText">Spend coins to skip XP and claim the next pass tier.</span></div>
    <div class="level-btns" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
      <button id="buyLevelBtn" class="primary small" type="button">Buy 1 level</button>
      <button id="buyLevel5Btn" class="ghost small" type="button">Buy 5 levels</button>
    </div>`;
  passBuy.parentElement.insertBefore(wrap, passBuy.nextSibling);
}

function wireUi() {
  ensureLevelUi();
  const btn1 = el('buyLevelBtn');
  const btn5 = el('buyLevel5Btn');
  if (btn1 && !btn1._econWired) {
    btn1._econWired = true;
    btn1.addEventListener('click', () => onBuyLevels(1));
  }
  if (btn5 && !btn5._econWired) {
    btn5._econWired = true;
    btn5.addEventListener('click', () => onBuyLevels(5));
  }

  const passBtn = el('passBtn');
  if (passBtn && !passBtn._econWired) {
    passBtn._econWired = true;
    passBtn.addEventListener('click', () => setTimeout(() => { ensureLevelUi(); wireUi(); refreshLevelButtons(); }, 50));
  }
  const shopTabs = el('shopTabs');
  if (shopTabs && !shopTabs._econWired) {
    shopTabs._econWired = true;
    shopTabs.addEventListener('click', (e) => {
      if (e.target.closest?.('.tab[data-tab="pass"]')) {
        setTimeout(() => { ensureLevelUi(); refreshLevelButtons(); }, 50);
      }
    });
  }

  refreshLevelButtons();
}

function patchWoodHud() {
  const node = el('woodCount');
  if (!node || node._econHud) return;
  node._econHud = true;
  const obs = new MutationObserver(() => {
    const g = window.__game;
    const p = g && g.player;
    if (!p) return;
    const n = Math.min(WOOD_CAP, p.wood | 0);
    const text = `${n}/${WOOD_CAP}`;
    if (node.textContent !== text) {
      if (/^\d+$/.test(node.textContent.trim()) || node.textContent.includes('/')) node.textContent = text;
    }
  });
  obs.observe(node, { childList: true, characterData: true, subtree: true });
}

function boot() {
  if (window.__game) patchGame(window.__game);
  else {
    let n = 0;
    const id = setInterval(() => {
      n++;
      if (window.__game) {
        patchGame(window.__game);
        clearInterval(id);
      } else if (n > 80) clearInterval(id);
    }, 50);
  }
  wireUi();
  patchWoodHud();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
