import { clamp, dist, angleTo, rand, formatTime, TAU } from './util.js';
import { stepHuman, humanAction, downedAllyNear as downedAllyNearOf } from './control.js';
import { Game, MODES, REVIVE_TIME, HENCHMEN } from './game.js';
import { Renderer } from './render.js';
import { Sfx } from './audio.js';
import { RARITIES, weaponLabel, AMMO } from './weapons.js';
import {
  profile, SKINS, GLIDERS, PICKAXES, SHOP_SKINS, SHOP_GLIDERS, SHOP_PICKAXES,
  ITEM_POOLS, itemById, PASS, MAX_TIER, FREE_PASS, PREMIUM_PASS, PASS_PRICE,
  RANKS, MAX_RANK, RANK_REWARDS, SEASON, season2Live, earlyPassActive,
} from './meta.js';
import { QUEST_NPCS, dayKey, msToReset } from './challenges.js';
import { net } from './net.js';

const canvas = document.getElementById('game');
const mini = document.getElementById('minimap');
const renderer = new Renderer(canvas, mini);
const sfx = new Sfx();
const game = new Game(sfx);

const el = (id) => document.getElementById(id);
const ui = {
  hud: el('hud'), menu: el('menu'), end: el('endScreen'), pause: el('pauseScreen'),
  pass: el('shopScreen'),
  stormLabel: el('stormLabel'), stormPill: el('stormPill'), aliveCount: el('aliveCount'),
  killfeed: el('killfeed'), shieldFill: el('shieldFill'), shieldText: el('shieldText'),
  healthFill: el('healthFill'), healthText: el('healthText'), stormTag: el('stormTag'),
  slots: [...document.querySelectorAll('#weaponbar .slot[data-slot]')].filter((n) => n.dataset.slot !== 'tool'),
  toolSlot: document.querySelector('#weaponbar .slot.tool'),
  toolName: el('toolName'),
  medkit: el('medkitCount'), wood: el('woodCount'),
  bandage: el('bandageCount'), smallPot: el('smallPotCount'), bigPot: el('bigPotCount'),
  passSeasonHead: el('passSeasonHead'), passGoal: el('passGoal'),
  bossName: el('bossName'),
  dropHint: el('dropHint'), prompt: el('prompt'), promptText: el('promptText'), promptFill: el('promptFill'),
  toast: el('toast'), crosshair: el('crosshair'), debug: el('debug'),
  endTitle: el('endTitle'), endSub: el('endSub'), endKills: el('endKills'),
  endPlace: el('endPlace'), endDamage: el('endDamage'), endCard: el('endCard'),
  endCoins: el('endCoins'), endXp: el('endXp'), tierUp: el('tierUp'), bossBonus: el('bossBonus'),
  bossBar: el('bossBar'), bossHpFill: el('bossHpFill'), bossShieldFill: el('bossShieldFill'), bossGuards: el('bossGuards'),
  buildPill: el('buildPill'), supplyPill: el('supplyPill'), supplyDist: el('supplyDist'), seasonReset: el('seasonReset'),
  menuBots: el('menuBots'), hintbar: el('hintbar'), killCount: el('killCount'),
  mates: el('matesPanel'), downBanner: el('downBanner'), downFill: el('downFill'),
  downSub: el('downSub'),
  coinCount: el('coinCount'), tierNum: el('tierNum'), passPct: el('passPct'),
  menuPassFill: el('menuPassFill'), passXp: el('passXp'),
  careerMatches: el('careerMatches'), careerWins: el('careerWins'),
  careerKills: el('careerKills'), careerBest: el('careerBest'),
  passTier: el('passTier'), passXpBig: el('passXpBig'), passCoins: el('passCoins'),
  passFill: el('passFill'), passTrack: el('passTrack'), locker: el('locker'),
  modeRow: el('modeRow'), shopGrid: el('shopGrid'), shopTabs: el('shopTabs'),
  shopTitle: el('shopTitle'), shopSub: el('shopSub'), shopMsg: el('shopMsg'),
  shopCats: el('shopCats'), lockerCats: el('lockerCats'),
  panelShop: el('panelShop'), panelLocker: el('panelLocker'), panelPass: el('panelPass'),
  bigmap: el('bigmap'), bigmapCanvas: el('bigmapCanvas'),
  carPanel: el('carPanel'), carName: el('carName'), carSpeed: el('carSpeed'),
  carHpFill: el('carHpFill'), carSeats: el('carSeats'),
  panelRanked: el('panelRanked'), panelQuests: el('panelQuests'),
  rankGem: el('rankGem'), rankName: el('rankName'), rankFill: el('rankFill'), rankXp: el('rankXp'), crownTag: el('crownTag'),
  questSummary: el('questSummary'), questReset: el('questReset'), questResetBig: el('questResetBig'), questGrid: el('questGrid'),
  rankLadder: el('rankLadder'), rankGemBig: el('rankGemBig'), rankNameBig: el('rankNameBig'), rankXpBig: el('rankXpBig'),
  passBuy: el('passBuy'), passBuyText: el('passBuyText'), buyPassBtn: el('buyPassBtn'),
  questTrack: el('questTrack'), questCard: el('questCard'), questCardName: el('questCardName'),
  questCardRole: el('questCardRole'), questCardLine: el('questCardLine'), questCardList: el('questCardList'),
  endCrown: el('endCrown'), endRank: el('endRank'), endQuests: el('endQuests'),
  playType: el('playType'), online: el('onlineScreen'), onlineMsg: el('onlineMsg'), openBox: el('openBox'),
  acctOut: el('acctOut'), acctIn: el('acctIn'), acctName: el('acctName'), onlineGrid: el('onlineGrid'),
  serverList: el('serverList'), onlineMode: el('onlineMode'), queueBox: el('queueBox'), findBtn: el('findBtn'),
  cancelQueueBtn: el('cancelQueueBtn'), partyBox: el('partyBox'), inviteBox: el('inviteBox'),
  requestBox: el('requestBox'), friendList: el('friendList'), onlineTag: el('onlineTag'),
  netPill: el('netPill'), netServer: el('netServer'), pauseSub: el('pauseSub'),
};

const input = {
  keys: new Set(),
  mouse: { x: 0, y: 0, down: false },
  touchMove: null,
  touchAim: null,
};

let phase = 'menu';
let paused = false;
let selectedMode = 'solo';

// Season 2 only appears once it goes live (or with ?season=2 in the URL).
const SEASON_TWO = season2Live();
// True once the public date has passed, false while a pass code is carrying the preview.
function seasonLiveNaturally() {
  return SEASON.id === 2 && Date.now() >= SEASON.liveAt;
}
function applySeasonUi() {
  document.body.classList.toggle('season2', SEASON_TWO);
  const hero1 = el('seasonHero1');
  const hero2 = el('seasonHero2');
  const chip = document.getElementById('seasonChip2');
  if (chip) chip.textContent = earlyPassActive() && !seasonLiveNaturally()
    ? 'Season 2 · Agents · early access'
    : 'Season 2 · Agents';
  if (hero1) hero1.classList.toggle('hidden', SEASON_TWO);
  if (hero2) hero2.classList.toggle('hidden', !SEASON_TWO);
  for (const n of document.querySelectorAll('.s1c')) n.classList.toggle('hidden', SEASON_TWO);
  for (const n of document.querySelectorAll('.s2c')) n.classList.toggle('hidden', !SEASON_TWO);
  const brawl = ui.modeRow && ui.modeRow.querySelector('[data-mode="brawl"]');
  if (brawl && !SEASON_TWO && selectedMode === 'brawl') {
    selectedMode = 'solo';
    syncModeCards();
  }
}
applySeasonUi();
let playType = 'casual';
let questCardT = 0;
let selectedServer = 1;
let shopCat = 'skin';
let lockerCat = 'skin';
let last = performance.now();
let acc = 0;
let fps = 60;
let fpsAcc = 0, fpsFrames = 0;

// ---------------------------------------------------------------- meta screens
function refreshMeta() {
  const t = profile.tier();
  const prog = profile.tierProgress();
  ui.coinCount.textContent = String(profile.coins);
  ui.passCoins.textContent = String(profile.coins);
  ui.tierNum.textContent = String(Math.min(MAX_TIER, t + 1));
  ui.passPct.textContent = `${Math.round(prog.pct * 100)}%`;
  ui.menuPassFill.style.width = `${Math.round(((t + prog.pct) / MAX_TIER) * 100)}%`;
  ui.passXp.textContent = t >= MAX_TIER ? 'Season pass complete' : `${prog.into} / ${prog.need} xp`;
  if (ui.seasonReset) ui.seasonReset.classList.toggle('hidden', !profile.seasonReset);
  if (ui.passSeasonHead) ui.passSeasonHead.textContent = `Season ${SEASON.id} pass`;
  if (ui.passGoal) ui.passGoal.innerHTML = `Tier ${MAX_TIER} unlocks the <b>${SEASON.tier30 || SEASON.name}</b> outfit`;
  ui.careerMatches.textContent = String(profile.matches);
  ui.careerWins.textContent = String(profile.wins);
  ui.careerKills.textContent = String(profile.kills);
  ui.careerBest.textContent = profile.bestPlace >= 100 ? '-' : `#${profile.bestPlace}`;
  const rk = profile.rank();
  const rp = profile.rankProgress();
  ui.rankGem.style.setProperty('--gem', rk.color);
  ui.rankName.textContent = rk.name;
  ui.rankFill.style.width = `${Math.round(rp.pct * 100)}%`;
  ui.rankFill.style.background = rk.color;
  ui.rankXp.textContent = rp.max ? 'Top rank reached' : `${rp.into} / ${rp.need} rank xp`;
  ui.crownTag.classList.toggle('hidden', !profile.crown);
  const list = profile.challengeList();
  ui.questSummary.textContent = `${list.filter((c) => c.done).length} / ${list.length}`;
  ui.questReset.textContent = `New set in ${resetLabel()}`;
}

function resetLabel() {
  const ms = msToReset();
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return h ? `${h}h ${m}m` : `${m}m`;
}

function itemLabelFor(r) {
  if (!r || r.type === 'none') return '';
  return r.label;
}

function itemSwatch(kind, item) {
  if (kind === 'skin') {
    return `<span class="shop-swatch"><i style="background:${item.shirt}"></i><i style="background:${item.pants}"></i><i style="background:${item.hatColor}"></i></span>`;
  }
  if (kind === 'glider') {
    return `<span class="shop-swatch glider"><i style="background:${item.primary}"></i><i style="background:${item.secondary}"></i><i style="background:${item.accent}"></i></span>`;
  }
  return `<span class="shop-swatch pick"><i style="background:${item.head}"></i><i style="background:${item.handle}"></i><i style="background:${item.glow}"></i></span>`;
}

function itemCard(kind, item, mode) {
  const owned = profile.ownItem(kind, item.id);
  const equipped = profile.equippedFor(kind) === item.id;
  const swatch = itemSwatch(kind, item);
  if (mode === 'shop') {
    const act = equipped ? 'Equipped' : owned ? 'Equip' : 'Buy';
    const price = item.price
      ? `<span class="price"><span class="coin" aria-hidden="true"></span>${item.price}</span>`
      : '<span class="price">pass</span>';
    return `<div class="shop-item ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''}" data-kind="${kind}" data-id="${item.id}">
      ${swatch}<span class="shop-name">${item.name}</span>
      <span class="shop-foot">${price}<button class="act" data-act="${equipped ? 'equipped' : owned ? 'equip' : 'buy'}" ${equipped || (!owned && profile.coins < (item.price || 0)) ? 'disabled' : ''}>${act}</button></span>
    </div>`;
  }
  const tag = owned ? (equipped ? 'equipped' : 'tap to equip') : item.price ? `shop ${item.price}`
    : item.rank ? `rank ${RANKS[item.rank].name}` : `tier ${item.tier}`;
  return `<button class="skin-card ${equipped ? 'equipped' : ''} ${owned ? '' : 'locked'}" data-kind="${kind}" data-id="${item.id}">
    ${swatch}<span>${item.name}</span><small>${tag}</small>
  </button>`;
}

function renderPass() {
  const t = profile.tier();
  const prog = profile.tierProgress();
  ui.passTier.textContent = String(Math.min(MAX_TIER, t + 1));
  ui.passXpBig.textContent = t >= MAX_TIER ? 'max tier' : `${prog.into} / ${prog.need} xp to tier ${t + 2}`;
  ui.passCoins.textContent = String(profile.coins);
  ui.passFill.style.width = `${((t + prog.pct) / MAX_TIER) * 100}%`;
  const prem = profile.passPremium;
  ui.passBuy.classList.toggle('owned', prem);
  ui.buyPassBtn.classList.toggle('hidden', prem);
  ui.buyPassBtn.disabled = profile.coins < PASS_PRICE;
  ui.passBuyText.textContent = prem ? 'Premium pass owned. Both reward paths unlock as you level up.'
    : profile.coins < PASS_PRICE ? `Unlock the premium reward path. You need ${PASS_PRICE - profile.coins} more coins.`
      : 'Unlock the premium reward path. Tiers you already reached pay out right away.';
  const cell = (r, track) => {
    const done = t >= r.tier && (track === 'free' || prem);
    const locked = track === 'premium' && !prem;
    const empty = r.type === 'none';
    const big = ['skin', 'glider', 'pickaxe'].includes(r.type);
    return `<div class="tier-card ${track} ${done ? 'done' : ''} ${locked ? 'locked' : ''} ${empty ? 'empty' : ''} ${big ? 'item' : ''} ${r.tier === MAX_TIER && track === 'premium' ? 'lava' : ''}">
      <span>${empty ? '' : itemLabelFor(r)}</span><em>${empty ? '' : done ? 'claimed' : locked ? 'pass' : 'locked'}</em>
    </div>`;
  };
  ui.passTrack.innerHTML = PREMIUM_PASS.map((r, i) => {
    const next = t + 1 === r.tier;
    return `<div class="tier-col ${next ? 'next' : ''} ${t >= r.tier ? 'reached' : ''}"><b>${r.tier}</b>${cell(FREE_PASS[i], 'free')}${cell(r, 'premium')}</div>`;
  }).join('');
}

function gem(color, cls = '') { return `<span class="rank-gem ${cls}" style="--gem:${color}" aria-hidden="true"></span>`; }

function renderRanked() {
  const r = profile.rankIdx();
  const rk = RANKS[r];
  const rp = profile.rankProgress();
  ui.rankGemBig.style.setProperty('--gem', rk.color);
  ui.rankNameBig.textContent = rk.name;
  ui.rankXpBig.textContent = rp.max ? 'Top rank reached' : `${rp.into} / ${rp.need} rank xp to ${RANKS[r + 1].name}`
    + ` · ${profile.rankedWins || 0} ranked wins · ${profile.crownWins || 0} Crown Victories`;
  ui.passCoins.textContent = String(profile.coins);
  ui.rankLadder.innerHTML = RANKS.map((x, i) => {
    const rw = RANK_REWARDS.find((q) => q.rank === i);
    const items = rw ? rw.items.map((it) => `<span class="${it.champion ? 'champ' : ''}">${it.label}</span>`).join('') : '<span class="muted">Starting rank</span>';
    return `<div class="rank-row ${i <= r ? 'done' : ''} ${i === r ? 'current' : ''} ${i === MAX_RANK ? 'top' : ''}">
      ${gem(x.color)}<b>${x.name}</b><div class="rank-items">${items}${rw ? `<span class="muted">+${rw.coins} coins</span>` : ''}</div>
    </div>`;
  }).join('');
}

function renderQuests() {
  const list = profile.challengeList();
  ui.questResetBig.textContent = `New set in ${resetLabel()}.`;
  ui.questGrid.innerHTML = QUEST_NPCS.map((npc, i) => {
    const mine = list.filter((c) => c.npc === i);
    const accepted = mine.length && mine[0].accepted;
    return `<article class="quest-npc ${accepted ? 'accepted' : ''}">
      <header><span class="npc-dot" style="background:${npc.skin.shirt}"></span><b>${npc.name}</b><em>${npc.role}</em></header>
      <p>${accepted ? 'Challenges accepted' : 'Find them on the island and press E to take these'}</p>
      <ul>${mine.map((c) => `<li class="${c.done ? 'done' : ''}"><span>${c.text}</span><i><span style="width:${(c.progress / c.target) * 100}%"></span></i><small>${c.done ? 'Done' : `${c.progress} / ${c.target}`} · ${c.rp} rank xp</small></li>`).join('')}</ul>
    </article>`;
  }).join('');
}

const SHOP_POOLS = { skin: SHOP_SKINS, glider: SHOP_GLIDERS, pickaxe: SHOP_PICKAXES };

function markCats(row, cat) {
  if (!row) return;
  for (const b of row.querySelectorAll('.cat')) b.classList.toggle('active', b.dataset.cat === cat);
}

function renderShop() {
  ui.passCoins.textContent = String(profile.coins);
  markCats(ui.shopCats, shopCat);
  ui.shopGrid.innerHTML = (SHOP_POOLS[shopCat] || []).map((s) => itemCard(shopCat, s, 'shop')).join('');
}

function renderLocker() {
  ui.passCoins.textContent = String(profile.coins);
  markCats(ui.lockerCats, lockerCat);
  ui.locker.innerHTML = (ITEM_POOLS[lockerCat] || []).map((s) => itemCard(lockerCat, s, 'locker')).join('');
}

function setTab(tab) {
  for (const t of ui.shopTabs.querySelectorAll('.tab')) t.classList.toggle('active', t.dataset.tab === tab);
  ui.panelShop.classList.toggle('hidden', tab !== 'shop');
  ui.panelLocker.classList.toggle('hidden', tab !== 'locker');
  ui.panelPass.classList.toggle('hidden', tab !== 'pass');
  ui.panelRanked.classList.toggle('hidden', tab !== 'ranked');
  ui.panelQuests.classList.toggle('hidden', tab !== 'quests');
  const titles = { shop: 'Shop', locker: 'Locker', pass: 'Battle Pass', ranked: 'Ranked', quests: 'Daily challenges' };
  const subs = {
    shop: 'Spend coins on outfits, gliders and pickaxes',
    locker: 'Equip anything you own from the shop, the pass or Ranked',
    pass: `Season ${SEASON.id}: ${SEASON.name}. A free path for everyone, a premium path for ${PASS_PRICE} coins`,
    ranked: SEASON_TWO ? 'Climb 17 ranks for crystal gear, plus new Cipher rewards at ranks 4, 7 and 12' : 'Climb 17 ranks from Rookie to Crystal and earn crystal gear',
    quests: '12 challenges from 4 quest givers. They change every day at midnight',
  };
  ui.shopTitle.textContent = titles[tab];
  ui.shopSub.textContent = subs[tab];
  if (tab === 'ranked') renderRanked();
  if (tab === 'quests') renderQuests();
  if (tab === 'shop') renderShop();
  if (tab === 'locker') renderLocker();
  if (tab === 'pass') renderPass();
}

function openCustomize(tab) {
  ui.shopMsg.textContent = '';
  ui.shopMsg.classList.remove('warn');
  setTab(tab);
  ui.pass.classList.remove('hidden');
}
function showPass() { openCustomize('pass'); }
function showShop() { openCustomize('shop'); }
function showLocker() { openCustomize('locker'); }

ui.buyPassBtn.addEventListener('click', () => {
  const res = profile.buyPass();
  if (!res.ok) {
    shopMessage(res.reason === 'coins' ? `Need ${res.missing} more coins` : 'You already own the premium pass', true);
    return;
  }
  const n = res.gained.items.length;
  shopMessage(`Premium pass unlocked${n ? `. ${n} item${n > 1 ? 's' : ''} added to your locker` : ''}`);
  refreshMeta();
  renderPass();
});

function shopMessage(text, warn = false) {
  ui.shopMsg.textContent = text;
  ui.shopMsg.classList.toggle('warn', warn);
}

ui.shopTabs.addEventListener('click', (e) => {
  const tab = e.target.closest('.tab');
  if (tab) setTab(tab.dataset.tab);
});

ui.shopCats.addEventListener('click', (e) => {
  const b = e.target.closest('.cat');
  if (!b) return;
  shopCat = b.dataset.cat;
  renderShop();
});
ui.lockerCats.addEventListener('click', (e) => {
  const b = e.target.closest('.cat');
  if (!b) return;
  lockerCat = b.dataset.cat;
  renderLocker();
});

ui.shopGrid.addEventListener('click', (e) => {
  const card = e.target.closest('[data-kind]');
  if (!card) return;
  const kind = card.dataset.kind;
  const id = card.dataset.id;
  const item = itemById(kind, id);
  if (!item) return;
  if (!profile.ownItem(kind, id)) {
    const res = profile.buyItem(kind, id);
    if (!res.ok) {
      if (res.reason === 'coins') shopMessage(`Need ${res.missing} more coins`, true);
      return;
    }
    profile.equipItem(kind, id);
    refreshMeta();
    renderShop();
    shopMessage(`${item.name} bought and equipped`);
    return;
  }
  profile.equipItem(kind, id);
  refreshMeta();
  renderShop();
  shopMessage(`${item.name} equipped`);
});

ui.locker.addEventListener('click', (e) => {
  const card = e.target.closest('[data-kind]');
  if (!card) return;
  const kind = card.dataset.kind;
  const id = card.dataset.id;
  const item = itemById(kind, id);
  if (!item) return;
  if (!profile.ownItem(kind, id)) {
    shopMessage(item.price ? `${item.name} is ${item.price} coins in the shop`
      : item.rank ? `${item.name} unlocks at ${RANKS[item.rank].name} in Ranked` : `${item.name} unlocks at tier ${item.tier}`, true);
    return;
  }
  profile.equipItem(kind, id);
  renderLocker();
  refreshMeta();
  shopMessage(`${item.name} equipped`);
});

// ---------------------------------------------------------------- match flow
function startMatch() {
  if (net.active) { net.leave(); }
  game.newMatch(selectedMode, profile.skin(), {
    glider: profile.gliderDef(), tool: profile.pickaxeDef(),
    ranked: playType === 'ranked', rankIdx: profile.rankIdx(), crown: profile.crown,
  });
  renderer.buildWorld(game.world);
  enterPlaying();
}

function enterPlaying() {
  phase = 'playing';
  paused = false;
  ui.menu.classList.add('hidden');
  ui.end.classList.add('hidden');
  ui.pause.classList.add('hidden');
  ui.pass.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  ui.killfeed.innerHTML = '';
  ui.mates.innerHTML = '';
  setBuildMode(false);
  sfx.init();
  sfx.resume();
  sfx.bus();
  game.toastT = 0;
  questCardT = 0;
  ui.questCard.classList.add('hidden');
  ui.netPill.classList.toggle('hidden', !net.active);
  if (net.active) ui.netServer.textContent = `Server ${net.match ? net.match.server : ''}`;
  last = performance.now();
}

function endMatch(serverResult = null) {
  if (phase === 'end') return;
  showBigMap(false);
  phase = 'end';
  const res = serverResult || game.finishMatch(game.won ? 1 : game.aliveTeams() + 1);
  const earned = profile.addMatch(res);
  refreshMeta();
  ui.endTitle.textContent = res.won ? 'Victory' : 'Eliminated';
  ui.endSub.textContent = res.won
    ? `Last team standing in ${MODES[res.mode].name}`
    : `Placed #${res.place} of ${res.teams} ${res.mode === 'solo' ? 'players' : 'teams'}`;
  showEndExtras(res, earned);
  ui.endKills.textContent = String(res.kills);
  ui.endPlace.textContent = `#${res.place}`;
  ui.endDamage.textContent = String(res.damage);
  ui.endCoins.textContent = `+${earned.coins}`;
  ui.endXp.textContent = `+${earned.xp}`;
  ui.tierUp.classList.toggle('hidden', earned.tierAfter === earned.tierBefore);
  if (ui.bossBonus) {
    ui.bossBonus.classList.toggle('hidden', !res.bossKill && !res.guards);
    ui.bossBonus.textContent = res.bossKill ? `${res.bossName || 'Lava'} defeated` : `${res.guards} guards down`;
  }
  if (profile.seasonReset) { profile.seasonReset = false; }
  if (earned.tierAfter > earned.tierBefore) ui.tierUp.textContent = `Tier ${earned.tierAfter} unlocked`;
  ui.endCard.classList.toggle('lose', !res.won);
  ui.endCard.classList.toggle('win', res.won);
  ui.end.classList.remove('hidden');
  ui.crosshair.style.display = 'none';
}

function showEndExtras(res, earned) {
  let crown = '';
  if (earned.crownVictory) crown = `Crown Victory · +300 rank xp · ${profile.crownWins} total`;
  else if (earned.gotCrown) crown = 'You earned the Victory Crown. Win again while wearing it for a Crown Victory';
  else if (earned.lostCrown) crown = 'You lost the crown';
  ui.endCrown.textContent = crown;
  ui.endCrown.classList.toggle('hidden', !crown);
  ui.endCrown.classList.toggle('gold', !!(earned.crownVictory || earned.gotCrown));
  if (earned.crownVictory) ui.endTitle.textContent = 'Crown Victory';
  const totalRank = earned.rankXp + (earned.challenges ? earned.challenges.rp : 0);
  const rk = earned.rank;
  ui.endRank.classList.toggle('hidden', !totalRank);
  if (totalRank) {
    const up = rk && rk.after > rk.before;
    ui.endRank.innerHTML = `${gem(RANKS[profile.rankIdx()].color, 'small')} +${totalRank} rank xp${up ? ` · Ranked up to ${RANKS[rk.after].name}` : ''}`
      + (rk && rk.rewards.length ? ` · unlocked ${rk.rewards.join(', ')}` : '');
  }
  const done = earned.challenges ? earned.challenges.completed : [];
  ui.endQuests.classList.toggle('hidden', !done.length);
  ui.endQuests.innerHTML = done.map((c) => `<li><b>Challenge complete</b> ${escapeHtml(c.text)} <em>+${c.rp}</em></li>`).join('');
  if (res.ranked) ui.endSub.textContent = `Ranked · ${ui.endSub.textContent}`;
}

function toMenu() {
  if (net.active) net.leave();
  game.netMode = false;
  ui.netPill.classList.add('hidden');
  phase = 'menu';
  paused = false;
  ui.menu.classList.remove('hidden');
  ui.end.classList.add('hidden');
  ui.pause.classList.add('hidden');
  ui.pass.classList.add('hidden');
  ui.hud.classList.add('hidden');
  ui.crosshair.style.display = 'none';
  ui.downBanner.classList.add('hidden');
  sfx.setStorm(0);
  refreshMeta();
}

function togglePause() {
  showBigMap(false);
  if (phase !== 'playing') return;
  paused = !paused;
  ui.pauseSub.textContent = net.active ? 'Online matches keep running while this is open.' : 'Storm, bots and bullets are frozen.';
  ui.pause.classList.toggle('hidden', !paused);
  ui.crosshair.style.display = paused ? 'none' : 'block';
  if (!paused) last = performance.now();
}

// ---------------------------------------------------------------- input
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (k === 'escape' && !ui.online.classList.contains('hidden')) { ui.online.classList.add('hidden'); return; }
  if (phase === 'menu' && !ui.online.classList.contains('hidden')) return;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (phase === 'menu' && (k === 'enter' || k === ' ')) { startMatch(); return; }
  if (k === 'escape') {
    if (phase === 'end') return;
    if (phase === 'playing') togglePause();
    if (phase === 'menu' && !ui.pass.classList.contains('hidden')) ui.pass.classList.add('hidden');
    return;
  }
  if (k === 'm') { sfx.setMuted(!sfx.muted); game.toast(sfx.muted ? 'Muted' : 'Sound on'); return; }
  if (k === 'tab') {
    e.preventDefault();
    if (phase === 'playing' && !paused) showBigMap(true);
    return;
  }
  if (k === 'g' && phase === 'playing' && !paused) {
    doAction({ type: 'ping', ...aimPoint() });
    game.sfx.pickup(0);
    return;
  }
  if (phase !== 'playing' || paused) return;
  input.keys.add(k);
  let act = null;
  if (k === ' ') act = { type: 'jump' };
  if (k === 'r') act = { type: 'reload' };
  if (k >= '1' && k <= '5') act = { type: 'slot', n: Number(k) - 1 };
  if (k === '6') act = { type: 'tool' };
  if (k === 'h') act = { type: 'heal' };
  if (k === 'b') act = { type: 'bandage' };
  if (k === 'v') act = { type: 'smallpot' };
  if (k === 'n') act = { type: 'bigpot' };
  if (k === 'q') act = { type: 'drop' };
  if (k === 'f') act = { type: 'build' };
  if (k === 'e') act = { type: 'use' };
  if (act) doAction(act);
});

// Key actions run locally, or go to the server in an online match.
function doAction(act) {
  if (net.active) {
    net.send({ t: 'act', act });
    if (act.type === 'build') { buildToggleAt = performance.now(); setBuildMode(!game.player.buildMode); }
    if (act.type === 'slot' || act.type === 'tool') setBuildMode(false);
    return;
  }
  const p = game.player;
  const res = humanAction(game, p, act);
  setBuildMode(p.buildMode);
  if (res && res.quest != null) openQuest(res.quest);
}

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  input.keys.delete(k);
  if (k === 'tab') showBigMap(false);
});

function showBigMap(on) {
  if (!ui.bigmap) return;
  ui.bigmap.classList.toggle('hidden', !on);
  if (on) {
    renderer.resize();
    renderer.drawBigMap(game);
  }
}

canvas.addEventListener('mousemove', (e) => {
  input.mouse.x = e.clientX;
  input.mouse.y = e.clientY;
});

canvas.addEventListener('mousedown', (e) => {
  if (phase !== 'playing' || paused) return;
  sfx.resume();
  input.mouse.down = true;
  input.mouse.clicked = true;
  input.mouse.x = e.clientX;
  input.mouse.y = e.clientY;
});

window.addEventListener('mouseup', () => { input.mouse.down = false; });
window.addEventListener('blur', () => { input.mouse.down = false; input.keys.clear(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Touch: left half drags a stick for movement, right half aims and fires.
canvas.addEventListener('touchstart', (e) => {
  if (phase !== 'playing' || paused) return;
  sfx.resume();
  for (const t of e.changedTouches) {
    if (t.clientX < window.innerWidth * 0.45) {
      input.touchMove = { id: t.identifier, ox: t.clientX, oy: t.clientY, dx: 0, dy: 0 };
    } else {
      input.touchAim = { id: t.identifier, x: t.clientX, y: t.clientY };
      input.mouse.x = t.clientX;
      input.mouse.y = t.clientY;
      input.mouse.down = true;
      input.mouse.clicked = true;
    }
  }
}, { passive: true });

canvas.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (input.touchMove && t.identifier === input.touchMove.id) {
      const dx = t.clientX - input.touchMove.ox;
      const dy = t.clientY - input.touchMove.oy;
      const m = Math.hypot(dx, dy) || 1;
      const cap = Math.min(1, m / 60);
      input.touchMove.dx = (dx / m) * cap;
      input.touchMove.dy = (dy / m) * cap;
    }
    if (input.touchAim && t.identifier === input.touchAim.id) {
      input.mouse.x = t.clientX;
      input.mouse.y = t.clientY;
    }
  }
}, { passive: true });

const endTouch = (e) => {
  for (const t of e.changedTouches) {
    if (input.touchMove && t.identifier === input.touchMove.id) input.touchMove = null;
    if (input.touchAim && t.identifier === input.touchAim.id) { input.touchAim = null; input.mouse.down = false; }
  }
};
canvas.addEventListener('touchend', endTouch, { passive: true });
canvas.addEventListener('touchcancel', endTouch, { passive: true });

function downedAllyNear() { return downedAllyNearOf(game, game.player); }

// ---------------------------------------------------------------- player step
function aimPoint() {
  return {
    wx: game.cam.x + (input.mouse.x - renderer.w / 2) / renderer.zoom,
    wy: game.cam.y + (input.mouse.y - renderer.h / 2) / renderer.zoom,
  };
}

function moveInput() {
  let ix = 0, iy = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) ix -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) ix += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) iy -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) iy += 1;
  if (input.touchMove) { ix += input.touchMove.dx; iy += input.touchMove.dy; }
  const m = Math.hypot(ix, iy);
  if (m > 1) { ix /= m; iy /= m; }
  return { ix, iy };
}

function currentCmd() {
  const clicked = input.mouse.clicked;
  input.mouse.clicked = false;
  return { ...moveInput(), ...aimPoint(), fire: input.mouse.down, click: !!clicked, use: input.keys.has('e') };
}

function stepPlayer(dt) {
  const p = game.player;
  const wasBuild = !!p.buildMode;
  stepHuman(game, p, currentCmd(), dt);
  if (wasBuild !== !!p.buildMode) setBuildMode(p.buildMode);
}

// ---------------------------------------------------------------- HUD
let lastFeedKey = '';
function setBuildMode(on) {
  const p = game.player;
  if (!p) return;
  p.buildMode = !!on;
  if (ui.buildPill) ui.buildPill.classList.toggle('hidden', !p.buildMode);
  ui.crosshair.classList.toggle('build', p.buildMode);
}

function updateSeasonHud(p) {
  const pickBoss = game.hudBoss ? game.hudBoss() : (game.boss ? { boss: game.boss, d: dist(p.x, p.y, game.boss.x, game.boss.y) } : null);
  const boss = pickBoss && pickBoss.d < 1300 ? pickBoss.boss : null;
  ui.bossBar.classList.toggle('hidden', !boss);
  if (boss) {
    ui.bossHpFill.style.width = `${clamp(boss.hp / boss.maxHp, 0, 1) * 100}%`;
    ui.bossShieldFill.style.width = `${clamp(boss.maxShield ? boss.shield / boss.maxShield : 0, 0, 1) * 100}%`;
    if (ui.bossName) {
      ui.bossName.textContent = boss.bossName || 'LAVA';
      ui.bossName.style.color = boss.bossHex || '';
    }
    const guards = (game.npcs || []).filter((n) => n.alive && n !== boss && n.team === boss.team).length;
    ui.bossGuards.textContent = guards ? `${guards} of ${HENCHMEN} guards left` : 'All guards down';
  }
  let best = null, bd = Infinity;
  for (const c of game.chests || []) {
    if (!c.supply || c.opened) continue;
    const d = dist(p.x, p.y, c.x, c.y);
    if (d < bd) { bd = d; best = c; }
  }
  ui.supplyPill.classList.toggle('hidden', !best);
  if (best) ui.supplyDist.textContent = `${Math.round(bd / 10)} m${best.alt > 0 ? ' · falling' : ''}`;
}

function updateHud() {
  const p = game.player;
  const s = game.storm;
  ui.healthFill.style.width = `${clamp(p.hp, 0, 100)}%`;
  ui.healthText.textContent = String(Math.ceil(p.hp));
  ui.shieldFill.style.width = `${clamp(p.shield, 0, 100)}%`;
  ui.shieldText.textContent = String(Math.ceil(p.shield));
  ui.aliveCount.textContent = String(game.aliveCount());
  updateSeasonHud(p);
  ui.killCount.textContent = String(p.kills);
  ui.medkit.textContent = String(p.heals);
  ui.wood.textContent = String(p.wood);
  if (ui.bandage) ui.bandage.textContent = String(p.bandages || 0);
  if (ui.smallPot) ui.smallPot.textContent = String(p.smallPots || 0);
  if (ui.bigPot) ui.bigPot.textContent = String(p.bigPots || 0);
  const counts = {
    medkit: p.heals, wood: p.wood, bandage: p.bandages || 0,
    smallpot: p.smallPots || 0, bigpot: p.bigPots || 0,
  };
  for (const node of document.querySelectorAll('.heal')) {
    const kind = node.dataset.heal;
    const usable = kind === 'wood' ? p.wood >= 25 : counts[kind] > 0;
    node.classList.toggle('usable', usable && p.healT <= 0 && !p.downed);
  }

  if (ui.carPanel) {
    const car = p.car;
    ui.carPanel.classList.toggle('hidden', !car);
    if (car) {
      ui.carName.textContent = car.name;
      ui.carSpeed.textContent = String(Math.round(Math.abs(car.speed) * 0.22));
      ui.carHpFill.style.width = `${clamp(car.hp / car.maxHp, 0, 1) * 100}%`;
      ui.carSeats.textContent = `${car.occupantCount()}/${car.seats.length}`;
    }
  }

  if (s.state === 'wait') {
    ui.stormLabel.textContent = `Storm shrinks in ${formatTime(s.timer)}`;
    ui.stormPill.classList.remove('danger');
  } else {
    ui.stormLabel.textContent = `Storm closing ${formatTime(s.timer)}`;
    ui.stormPill.classList.add('danger');
  }
  const zoneD = dist(p.x, p.y, s.cx, s.cy);
  const outside = zoneD > s.radius;
  ui.stormTag.textContent = outside ? 'In storm' : 'Safe';
  ui.stormTag.classList.toggle('danger', outside);

  ui.slots.forEach((slot, i) => {
    const w = p.weapons[i];
    const nameEl = slot.querySelector('.gun');
    const ammoEl = slot.querySelector('.ammo');
    if (!w) {
      nameEl.textContent = 'Empty';
      ammoEl.textContent = '-';
      slot.style.setProperty('--rar', 'rgba(255,255,255,0.2)');
      slot.classList.remove('has');
    } else {
      nameEl.textContent = `${RARITIES[w.rarity].name} ${w.def.name}`;
      nameEl.style.color = RARITIES[w.rarity].color;
      ammoEl.textContent = `${w.mag} / ${p.ammoFor(w)}`;
      slot.style.setProperty('--rar', RARITIES[w.rarity].color);
      slot.classList.add('has');
    }
    slot.classList.toggle('active', p.slot === i && !p.toolActive);
  });
  if (ui.toolSlot) {
    const tool = p.tool || profile.pickaxeDef();
    ui.toolName.textContent = tool.name;
    ui.toolSlot.style.setProperty('--rar', tool.glow || '#a7b0bf');
    ui.toolSlot.classList.add('has');
    ui.toolSlot.classList.toggle('active', !!p.toolActive);
  }

  // Squad panel.
  const mates = game.actors.filter((a) => a.team === p.team && a !== p);
  if (mates.length) {
    ui.mates.innerHTML = mates.map((a) => {
      const hp = a.downed ? clamp(a.bleed / 45, 0, 1) * 100 : clamp(a.hp, 0, 100);
      const rank = net.active ? (net.humanIds && net.humanIds.has(a.id) ? 'Player' : 'Bot') : a.skill ? a.skill.name : '';
      const lead = !net.active && typeof game.leaderFor === 'function' && game.leaderFor(p.team) === a;
      return `<div class="mate-row ${a.alive ? '' : 'dead'} ${a.downed ? 'down' : ''}">
        <b>${a.alive ? escapeHtml(a.name) : 'out'}<em>${rank}</em>${lead ? '<i class="lead">Lead</i>' : ''}</b>
        <i><span style="width:${a.alive ? hp : 0}%"></span></i>
      </div>`;
    }).join('');
  } else ui.mates.innerHTML = '';

  ui.dropHint.classList.toggle('hidden', !(p.state === 'bus' && phase === 'playing'));
  const chest = p.alive && !p.downed ? game.nearestChest(p.x, p.y, 56) : null;
  const revTarget = p.alive && !p.downed ? downedAllyNear() : null;
  const loot = p.alive && !p.downed && !revTarget ? game.nearestItem(p.x, p.y, 58) : null;
  const nearCar = p.alive && !p.downed && !p.car && p.state === 'ground' ? game.nearestCar(p.x, p.y, 96) : null;
  const npc = p.alive && !p.downed && !p.car && p.state === 'ground' && !nearCar ? game.nearestQuestNpc(p, 90) : null;
  ui.prompt.classList.toggle('hidden', !chest && !revTarget && !loot && !nearCar && !p.car && !npc);
  if (npc) {
    const took = profile.dailyState().accepted[npc.questNpc];
    ui.promptText.textContent = `${took ? 'check in with' : 'talk to'} ${npc.name}`;
    ui.promptFill.style.width = '0%';
  } else if (p.car) {
    ui.promptText.textContent = 'leave the car';
    ui.promptFill.style.width = '0%';
  } else if (nearCar) {
    const seat = nearCar.seats[0] ? 'ride' : 'drive';
    ui.promptText.textContent = `${seat} the ${nearCar.name.toLowerCase()}`;
    ui.promptFill.style.width = '0%';
  } else if (revTarget) {
    ui.promptText.textContent = `Hold to revive ${revTarget.name}`;
    ui.promptFill.style.width = `${clamp(p.reviveT / REVIVE_TIME, 0, 1) * 100}%`;
  } else if (loot) {
    const name = loot.kind === 'weapon' ? weaponLabel(loot.weap)
      : loot.kind === 'ammo' ? `+${loot.amount} ${AMMO[loot.ammo].name}`
        : `Med kit x${loot.amount || 1}`;
    ui.promptText.textContent = `take ${name}`;
    ui.promptFill.style.width = '0%';
  } else if (chest) {
    ui.promptText.textContent = 'open chest';
    ui.promptFill.style.width = '0%';
  }

  ui.downBanner.classList.toggle('hidden', !p.downed);
  if (p.downed) {
    ui.downFill.style.width = `${clamp(p.bleed / 45, 0, 1) * 100}%`;
    const rescuer = game.actors.find((a) => a.reviving === p && a.reviveT > 0);
    ui.downSub.textContent = rescuer
      ? `${rescuer.name} is reviving you`
      : mates.some((a) => a.alive && !a.downed) ? `Crawl to a teammate · ${Math.ceil(p.bleed)}s` : `No one left · ${Math.ceil(p.bleed)}s`;
  }

  if (p.reloadT > 0) ui.toast.textContent = 'Reloading…';
  if (game.toastT > 0 && game.toastText) {
    ui.toast.textContent = game.toastText;
    ui.toast.classList.add('show');
  } else if (p.reloadT <= 0) {
    ui.toast.classList.remove('show');
  }

  const feed = game.killfeed.map((k) => `${k.killer}|${k.victim}|${k.knock ? 'k' : 'e'}`).join(',');
  if (feed !== lastFeedKey) {
    lastFeedKey = feed;
    ui.killfeed.innerHTML = game.killfeed.slice(-4).map((k) => (
      `<div class="kill-row ${k.mine ? 'mine' : ''}"><b>${escapeHtml(k.killer)}</b> ${k.knock ? 'knocked' : 'eliminated'} <span class="victim">${escapeHtml(k.victim)}</span></div>`
    )).join('');
  }

  if (p.state === 'fall') ui.dropHint.classList.add('hidden');
  if (p.healT > 0) {
    const HEAL_TEXT = { medkit: 'Using med kit', bandage: 'Wrapping bandages', small: 'Sipping a small shield', big: 'Sipping a big shield' };
    ui.toast.textContent = HEAL_TEXT[p.healKind] || 'Using med kit';
    ui.toast.classList.add('show');
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------------------------------------------------------------- quests in match
let netSendT = 0;
let netClick = false;
let buildToggleAt = 0;
function openQuest(i) {
  const npc = QUEST_NPCS[i];
  if (!npc) return;
  profile.acceptNpc(i);
  const list = profile.challengeList().filter((c) => c.npc === i);
  ui.questCardName.textContent = npc.name;
  ui.questCardRole.textContent = npc.role;
  ui.questCardLine.textContent = npc.line;
  ui.questCardList.innerHTML = list.map((c) => `<li class="${c.done ? 'done' : ''}">${escapeHtml(c.text)} <em>${c.rp} rank xp</em></li>`).join('');
  ui.questCard.classList.remove('hidden');
  questCardT = 7;
  sfx.pickup(2);
}

let questTrackKey = '';
function updateQuestHud(dt) {
  if (questCardT > 0) {
    questCardT -= dt;
    if (questCardT <= 0) ui.questCard.classList.add('hidden');
  }
  const live = profile.liveChallenges(game.player.ev || {}).filter((c) => !c.done).slice(0, 5);
  const key = live.map((c) => `${c.id}:${c.live}`).join('|');
  if (key === questTrackKey) return;
  questTrackKey = key;
  ui.questTrack.classList.toggle('hidden', !live.length);
  ui.questTrack.innerHTML = live.map((c) => `<div class="${c.live >= c.target ? 'ready' : ''}"><span>${escapeHtml(c.text)}</span><b>${c.live}/${c.target}</b></div>`).join('');
}

// ---------------------------------------------------------------- loop
function update(dt) {
  if (net.active && (phase === 'playing' || phase === 'end')) {
    const cmd = paused || phase !== 'playing' ? { ix: 0, iy: 0, fire: false, click: false, use: false, ...aimPoint() } : currentCmd();
    net.frame(game, dt, cmd);
    if (cmd.click) netClick = true;
    netSendT -= dt;
    if (netSendT <= 0 && phase === 'playing') { netSendT = 0.05; net.send({ t: 'in', cmd: { ...cmd, click: netClick } }); netClick = false; }
    const p = game.player;
    if (p && p.serverBuild != null && p.buildMode !== p.serverBuild && performance.now() - buildToggleAt > 500) setBuildMode(p.serverBuild);
    return;
  }
  if (phase === 'playing' && !paused) {
    stepPlayer(dt);
    game.update(dt);
    if (game.playerDead && game.playerDeathT <= 0 && !game.player.alive && !game.over) endMatch();
    if (game.over && phase === 'playing') endMatch();
  }
}

function frame(now) {
  const raw = Math.min(50, now - last);
  last = now;
  if (phase !== 'paused') {
    acc += raw;
    let guard = 0;
    while (acc >= 1000 / 60 && guard++ < 6) {
      update(1 / 60);
      acc -= 1000 / 60;
    }
  }
  fpsAcc += raw;
  fpsFrames++;
  if (fpsAcc >= 500) {
    fps = Math.round((fpsFrames * 1000) / fpsAcc);
    fpsAcc = 0;
    fpsFrames = 0;
  }

  renderer.resize();
  renderer.draw(game, input.mouse);

  if (phase === 'playing' || phase === 'paused') {
    updateHud();
    updateQuestHud(raw / 1000);
    positionCrosshair();
  }
  if (ui.bigmap && !ui.bigmap.classList.contains('hidden')) {
    const now = performance.now();
    if (now - (ui.bigmapT || 0) > 90) {
      ui.bigmapT = now;
      renderer.drawBigMap(game);
    }
  }
  ui.debug.textContent = `FPS ${fps} · ${game.aliveCount()} alive · ${game.bullets.length} bullets · ${game.items.length} loot`;

  requestAnimationFrame(frame);
}

function positionCrosshair() {
  const c = ui.crosshair;
  if (phase !== 'playing' || paused) { c.style.display = 'none'; return; }
  c.style.display = 'block';
  c.style.left = `${input.mouse.x}px`;
  c.style.top = `${input.mouse.y}px`;
  c.style.transform = `translate(-50%, -50%) scale(${1 + game.crosshairPulse * 0.02})`;
}

// ---------------------------------------------------------------- wiring
el('playBtn').addEventListener('click', startMatch);
el('howBtn').addEventListener('click', () => el('howCard').classList.toggle('hidden'));
el('howClose').addEventListener('click', () => el('howCard').classList.add('hidden'));
el('passBtn').addEventListener('click', showPass);
el('shopBtn').addEventListener('click', showShop);
el('lockerBtn').addEventListener('click', showLocker);
el('passClose').addEventListener('click', () => ui.pass.classList.add('hidden'));
el('againBtn').addEventListener('click', () => {
  if (net.active) { toMenu(); showOnline(); return; }
  startMatch();
});
el('endMenuBtn').addEventListener('click', toMenu);
el('resumeBtn').addEventListener('click', togglePause);
el('quitBtn').addEventListener('click', toMenu);
ui.modeRow.addEventListener('click', (e) => {
  const card = e.target.closest('.mode-card');
  if (!card) return;
  selectedMode = card.dataset.mode;
  for (const c of ui.modeRow.querySelectorAll('.mode-card')) c.classList.toggle('active', c === card);
  // Team Brawl is casual only: bounce ranked back to casual.
  if (MODES[selectedMode] && MODES[selectedMode].casual && playType === 'ranked') setPlayType('casual');
  ui.menuBots.textContent = modeRivals();
});
window.addEventListener('resize', () => renderer.resize());

// ---------------------------------------------------------------- online
const MODE_NAMES = { solo: 'Solo', duo: 'Duo', squad: 'Squad', brawl: 'Team Brawl' };
let onlinePollT = null;
let serverInfo = null;

function onlineMessage(text, warn = false) {
  ui.onlineMsg.textContent = text || '';
  ui.onlineMsg.classList.toggle('warn', !!warn);
}

function countdownText(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${d ? `${d}d ` : ''}${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
}

function isOnlineOpen() {
  if (!serverInfo) return false;
  return serverInfo.open || Date.now() + serverInfo.skew >= serverInfo.openAt;
}

function renderOpenBox() {
  if (!serverInfo) {
    ui.openBox.innerHTML = '<b>Online servers are not reachable right now.</b> You can still play against bots from the main menu.';
    ui.openBox.className = 'open-box warn';
    return;
  }
  if (isOnlineOpen()) {
    ui.openBox.innerHTML = '<b>Multiplayer is open.</b> Pick a server, invite friends and find a match.';
    ui.openBox.className = 'open-box ok';
  } else {
    const left = serverInfo.openAt - (Date.now() + serverInfo.skew);
    ui.openBox.innerHTML = `<b>Multiplayer opens Friday, December 4 at 8:30 AM Eastern.</b> <span>${countdownText(left)}</span> You can make an account and add friends now.`;
    ui.openBox.className = 'open-box';
  }
}

function friendRank(xp) {
  let r = 0, acc = 0;
  for (let i = 0; i < MAX_RANK; i++) { acc += 300 + 120 * i; if (xp >= acc) r = i + 1; }
  return RANKS[r];
}

function renderOnline() {
  renderOpenBox();
  const signed = !!net.account;
  ui.acctOut.classList.toggle('hidden', signed);
  ui.acctIn.classList.toggle('hidden', !signed);
  ui.onlineGrid.classList.toggle('hidden', !signed || !serverInfo);
  if (!signed) return;
  ui.acctName.textContent = net.account.name;
  const st = net.state || {};
  // Servers.
  const list = serverInfo ? serverInfo.servers : [];
  ui.serverList.innerHTML = list.map((sv) => `<button class="server ${sv.id === selectedServer ? 'active' : ''}" data-server="${sv.id}">
    <b>${escapeHtml(sv.name)}</b><span>${sv.players} playing · ${sv.queued} in queue</span><em>${sv.matches}/${sv.maxMatches} matches</em></button>`).join('');
  for (const b of ui.onlineMode.querySelectorAll('button')) {
    b.classList.toggle('active', b.dataset.mode ? b.dataset.mode === selectedMode : b.dataset.type === playType);
  }
  // Party.
  const party = st.party;
  const me = net.account.username;
  if (party) {
    const lead = party.leader === me;
    ui.partyBox.innerHTML = party.members.map((m) => `<div class="friend"><span class="dot ${m.online ? 'on' : ''}"></span><b>${escapeHtml(m.name)}</b>
      ${m.username === party.leader ? '<em>Leader</em>' : ''}${lead && m.username !== me ? `<button class="ghost tiny" data-kick="${escapeHtml(m.username)}">Remove</button>` : ''}</div>`).join('')
      + `<div class="party-foot"><span>${party.members.length} / 4 · ${party.members.length === 1 ? 'any mode' : party.members.length === 2 ? 'Duo or Squad' : 'Squad'}</span><button class="ghost tiny" id="leavePartyBtn">Leave party</button></div>`;
  } else ui.partyBox.innerHTML = '<p class="fine">Invite online friends to play Duo or Squad together.</p>';
  ui.inviteBox.innerHTML = (st.invites || []).map((i) => `<div class="invite"><span><b>${escapeHtml(i.name)}</b> invited you to a party</span>
    <button class="primary tiny" data-join="${escapeHtml(i.party)}">Join</button><button class="ghost tiny" data-nojoin="${escapeHtml(i.party)}">No</button></div>`).join('');
  ui.requestBox.innerHTML = (st.requests || []).map((r) => `<div class="invite"><span><b>${escapeHtml(r.name)}</b> wants to be friends</span>
    <button class="primary tiny" data-accept="${escapeHtml(r.username)}">Accept</button><button class="ghost tiny" data-decline="${escapeHtml(r.username)}">No</button></div>`).join('');
  const inParty = new Set(party ? party.members.map((m) => m.username) : []);
  ui.friendList.innerHTML = (st.friends || []).length ? st.friends.map((f) => {
    const rk = friendRank(f.rank || 0);
    return `<div class="friend"><span class="dot ${f.online ? 'on' : ''}"></span><b>${escapeHtml(f.name)}</b><span class="rk" style="color:${rk.color}">${rk.name}</span><small>${escapeHtml(f.status)}</small>
      ${f.online && !inParty.has(f.username) ? `<button class="ghost tiny" data-invite="${escapeHtml(f.username)}">Invite</button>` : ''}
      <button class="ghost tiny quiet" data-unfriend="${escapeHtml(f.username)}" aria-label="Remove friend">Remove</button></div>`;
  }).join('') : '<p class="fine">No friends yet. Add someone by their player name.</p>';
  // Queue.
  const q = st.queue;
  const lead = !party || party.leader === me;
  ui.findBtn.classList.toggle('hidden', !!q);
  ui.cancelQueueBtn.classList.toggle('hidden', !q);
  ui.findBtn.disabled = !isOnlineOpen() || !lead;
  ui.findBtn.textContent = !lead ? 'Party leader starts the match' : `Find ${playType === 'ranked' ? 'ranked ' : ''}${MODE_NAMES[selectedMode]} match`;
  ui.queueBox.innerHTML = q ? `<b>Searching on ${escapeHtml(q.serverName)}</b> · ${q.players} player${q.players === 1 ? '' : 's'} in the lobby · ${q.busy ? 'waiting for a free match slot' : `match starts in ${q.startsIn}s`}. Bots fill the rest of the 100.`
    : `<span class="fine">${MODE_NAMES[selectedMode]} · ${playType === 'ranked' ? 'Ranked' : 'Casual'} · bots fill every match to 100 players</span>`;
}

async function pollOnline() {
  const sv = await net.api('/api/servers');
  if (sv.ok) serverInfo = { ...sv, skew: sv.now - Date.now() };
  else serverInfo = null;
  if (net.account) {
    const st = await net.refresh();
    if (st && st.ok && st.match && !net.active && phase !== 'playing') joinOnlineMatch();
  }
  if (!ui.online.classList.contains('hidden')) renderOnline();
  updateOnlineTag();
}

function updateOnlineTag() {
  if (!ui.onlineTag) return;
  if (!serverInfo) { ui.onlineTag.textContent = 'online'; return; }
  ui.onlineTag.textContent = isOnlineOpen() ? 'open now' : `opens in ${countdownText(serverInfo.openAt - (Date.now() + serverInfo.skew)).replace(/ \d+s$/, '')}`;
}

async function showOnline() {
  ui.online.classList.remove('hidden');
  onlineMessage('');
  renderOnline();
  await pollOnline();
  clearInterval(onlinePollT);
  onlinePollT = setInterval(() => {
    if (ui.online.classList.contains('hidden') && !(net.state && net.state.queue)) return;
    pollOnline();
  }, 1500);
}

function joinOnlineMatch() {
  net.connect(onNetMessage);
}

function onNetMessage(m) {
  if (m.t === 'start') {
    net.setup(game, m, { name: net.account ? net.account.name : 'You', skin: profile.skin(), glider: profile.gliderDef(), tool: profile.pickaxeDef(), crown: profile.crown });
    net.active = true;
    selectedMode = m.mode;
    renderer.buildWorld(game.world);
    ui.online.classList.add('hidden');
    enterPlaying();
    game.toast(`${m.ranked ? 'Ranked ' : ''}${MODE_NAMES[m.mode]} on Server ${m.server}. Press Space to jump`);
  } else if (m.t === 'snap') {
    if (!net.active) return;
    net.applySnap(game, m, m.names);
  } else if (m.t === 'quest') {
    openQuest(m.npc);
  } else if (m.t === 'end') {
    if (!net.active) return;
    game.over = true;
    game.won = !!m.result.won;
    endMatch(m.result);
  }
}

el('onlineBtn').addEventListener('click', showOnline);
el('onlineClose').addEventListener('click', () => ui.online.classList.add('hidden'));

async function doAuth(kind) {
  const u = el('authUser').value.trim();
  const pw = el('authPass').value;
  if (!u || !pw) { onlineMessage('Enter a username and password', true); return; }
  onlineMessage(kind === 'register' ? 'Creating your account…' : 'Signing in…');
  const r = await net.auth(kind, u, pw, profile.data());
  if (!r.ok) { onlineMessage(r.error, true); return; }
  // An existing account brings its saved progress to this device.
  if (r.profile && kind === 'login') { profile.apply(r.profile); profile.save(); refreshMeta(); }
  else net.pushProfile(profile.data());
  el('authPass').value = '';
  onlineMessage(kind === 'register' ? `Welcome, ${r.name}. Your progress now saves to your account` : `Signed in as ${r.name}`);
  await pollOnline();
  renderOnline();
}
el('authForm').addEventListener('submit', (e) => { e.preventDefault(); doAuth('login'); });
el('registerBtn').addEventListener('click', () => doAuth('register'));
el('logoutBtn').addEventListener('click', async () => { await net.logout(); onlineMessage('Signed out. Progress stays on this device'); renderOnline(); });
el('nameForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = el('nameInput').value.trim();
  if (!name) return;
  const r = await net.api('/api/name', 'POST', { name });
  if (!r.ok) { onlineMessage(r.error, true); return; }
  net.account.name = r.name;
  el('nameInput').value = '';
  onlineMessage(`You now show up as ${r.name}`);
  renderOnline();
});
el('friendForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = el('friendInput').value.trim();
  if (!name) return;
  const r = await net.api('/api/friends/add', 'POST', { name });
  onlineMessage(r.ok ? r.msg : r.error, !r.ok);
  if (r.ok) el('friendInput').value = '';
  pollOnline();
});
ui.online.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  let r = null;
  if (d.server) { selectedServer = Number(d.server); renderOnline(); return; }
  if (d.mode && b.parentElement === ui.onlineMode) { selectedMode = d.mode; syncModeCards(); renderOnline(); return; }
  if (d.type && b.parentElement === ui.onlineMode) { setPlayType(d.type); renderOnline(); return; }
  if (d.invite) r = await net.api('/api/party/invite', 'POST', { name: d.invite });
  else if (d.join) r = await net.api('/api/party/accept', 'POST', { party: d.join });
  else if (d.nojoin) r = await net.api('/api/party/decline', 'POST', { party: d.nojoin });
  else if (d.accept) r = await net.api('/api/friends/accept', 'POST', { name: d.accept });
  else if (d.decline) r = await net.api('/api/friends/decline', 'POST', { name: d.decline });
  else if (d.unfriend) r = await net.api('/api/friends/remove', 'POST', { name: d.unfriend });
  else if (d.kick) r = await net.api('/api/party/kick', 'POST', { name: d.kick });
  else if (b.id === 'leavePartyBtn') r = await net.api('/api/party/leave', 'POST');
  else if (b.id === 'findBtn') {
    r = await net.api('/api/queue', 'POST', {
      server: selectedServer, mode: selectedMode, ranked: playType === 'ranked', crown: profile.crown, rankIdx: profile.rankIdx(),
      loadout: { skin: profile.equipped, glider: profile.glider, pickaxe: profile.pickaxe },
    });
    if (r.ok) { net.state = r.state; joinOnlineMatch(); }
  } else if (b.id === 'cancelQueueBtn') r = await net.api('/api/queue/cancel', 'POST');
  else return;
  if (r) onlineMessage(r.ok ? (r.msg || '') : r.error, !r.ok);
  pollOnline();
});

function setPlayType(t) {
  playType = t === 'ranked' ? 'ranked' : 'casual';
  for (const b of ui.playType.querySelectorAll('button')) b.classList.toggle('active', b.dataset.type === playType);
  el('playBtn').textContent = playType === 'ranked' ? 'Deploy ranked' : 'Deploy';
}
function syncModeCards() {
  for (const c of ui.modeRow.querySelectorAll('.mode-card')) c.classList.toggle('active', c.dataset.mode === selectedMode);
  ui.menuBots.textContent = modeRivals();
}

function modeRivals() {
  const size = (MODES[selectedMode] || MODES.solo).teamSize;
  return String(Math.max(1, 100 - size));
}
ui.playType.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) setPlayType(b.dataset.type);
});
el('rankedBtn').addEventListener('click', () => openCustomize('ranked'));
el('questBtn').addEventListener('click', () => openCustomize('quests'));

// Progress follows you to any device you sign in on.
profile.onSave = (data) => net.pushProfile(data);
net.restore().then(() => pollOnline());
setInterval(updateOnlineTag, 30000);

// Debug hooks used by automated play-testing.
if (ui.bigmapCanvas) renderer.bigmap = ui.bigmapCanvas;

window.__game = game;
window.__renderer = renderer;
window.__profile = profile;
window.showBigMap = showBigMap;
window.__input = input;
window.__net = net;
window.advanceTime = (ms) => {
  let left = ms;
  while (left > 0) {
    update(1 / 60);
    left -= 1000 / 60;
  }
  renderer.resize();
  renderer.draw(game, input.mouse);
  updateHud();
};
// ?dev exposes the live match object for testing and bug reports.
if (new URLSearchParams(location.search).has('dev')) window.__dzgame = game;
window.render_game_to_text = () => JSON.stringify({
  phase,
  paused,
  mode: game.mode,
  busT: +game.bus.t.toFixed(2),
  player: {
    x: Math.round(game.player.x), y: Math.round(game.player.y),
    hp: Math.round(game.player.hp), shield: Math.round(game.player.shield),
    state: game.player.state, alive: game.player.alive, alt: Math.round(game.player.alt),
    slot: game.player.slot, downed: game.player.downed, bleed: Math.round(game.player.bleed),
    team: game.player.team,
    mates: game.actors.filter((a) => a.team === game.player.team && a !== game.player).map((a) => ({ name: a.name, hp: Math.round(a.hp), downed: a.downed, alive: a.alive, dist: Math.round(dist(a.x, a.y, game.player.x, game.player.y)) })),
    weapons: game.player.weapons.map((w) => (w ? `${RARITIES[w.rarity].name}_${w.def.id}` : null)),
    mags: game.player.weapons.map((w) => (w ? w.mag : null)),
    ammo: game.player.ammo,
    heals: game.player.heals,
    wood: game.player.wood,
    tool: game.player.tool ? game.player.tool.name : null,
    glider: game.player.glider ? game.player.glider.name : null,
    toolActive: !!game.player.toolActive,
    kills: game.player.kills,
    damage: Math.round(game.player.damage),
    place: game.player.place,
  },
  alive: game.aliveCount(),
  teams: game.teams,
  shots: game.shots || 0,
  profile: { coins: profile.coins, xp: profile.xp, tier: profile.tier(), equipped: profile.equipped, matches: profile.matches },
  storm: { cx: Math.round(game.storm.cx), cy: Math.round(game.storm.cy), radius: Math.round(game.storm.radius), state: game.storm.state, timer: +game.storm.timer.toFixed(1), dps: game.storm.dps },
  bus: { x: Math.round(game.bus.x), y: Math.round(game.bus.y) },
  world: { size: game.world ? game.world.size : 0, buildings: game.world ? game.world.buildings.length : 0, trees: game.world ? game.world.trees.length : 0, pois: game.world ? game.world.pois.length : 0 },
  loot: game.items.slice(0, 6).map((i) => ({ kind: i.kind, x: Math.round(i.x), y: Math.round(i.y) })),
  nearbyItems: game.items.filter((i) => dist(i.x, i.y, game.player.x, game.player.y) < 220).length,
  chestsOpen: game.chests.filter((c) => c.opened).length,
  killfeed: game.killfeed.map((k) => `${k.killer} > ${k.victim}`),
});

// Seed a world for the menu backdrop.
import('./world.js').then(({ World }) => {
  game.world = new World(12345);
  renderer.buildWorld(game.world);
  const mid = game.world.size / 2;
  game.player = { x: mid, y: mid, aim: 0, state: 'menu', alive: false, weapons: [null, null, null, null, null], hp: 100, shield: 0, heals: 0, wood: 0, name: 'You', team: 0, downed: false, skill: null };
  game.actors = [];
  game.cam.x = mid;
  game.cam.y = mid;
  game.storm = { cx: mid, cy: mid, radius: game.world.size * 0.4, state: 'wait', timer: 30, dps: 1 };
  refreshMeta();
  requestAnimationFrame(frame);
});
