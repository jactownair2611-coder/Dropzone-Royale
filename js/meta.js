// Profile, currency, skins and battle pass progression. Stored locally when the
// browser allows it, otherwise kept in memory for the session.

export const SKINS = [
  { id: 'rookie', name: 'Rookie', tier: 0, shirt: '#ff7a3d', pants: '#39415c', skin: '#f7c79a', hair: '#2b1d16', hat: 'cap', hatColor: '#ffd23f' },
  { id: 'mint', name: 'Mint Medic', price: 350, shirt: '#2ec4b6', pants: '#2f4858', skin: '#e8b083', hair: '#4a2f1e', hat: 'beanie', hatColor: '#fff8e8' },
  { id: 'rooftop', name: 'Rooftop Runner', price: 400, shirt: '#3fa9f5', pants: '#2b2d42', skin: '#c98d5c', hair: '#1c1c28', hat: 'none', hatColor: '#3fa9f5' },
  { id: 'sunset', name: 'Sunset Scout', price: 450, shirt: '#ff5d8f', pants: '#5a4a42', skin: '#f2d0b0', hair: '#b33b3b', hat: 'cap', hatColor: '#ff7a3d' },
  { id: 'jungle', name: 'Jungle Ghost', price: 550, shirt: '#7bc950', pants: '#4a5d23', skin: '#9c6b43', hair: '#2b1d16', hat: 'helmet', hatColor: '#5d6b4a' },
  { id: 'violet', name: 'Violet Vandal', price: 600, shirt: '#8e6bff', pants: '#3b3b58', skin: '#f7c79a', hair: '#e0c068', hat: 'none', hatColor: '#8e6bff' },
  { id: 'frost', name: 'Frostbite', price: 700, shirt: '#bfe9ff', pants: '#39415c', skin: '#f2d0b0', hair: '#d9f6ff', hat: 'beanie', hatColor: '#4cc9f0' },
  { id: 'ember', name: 'Ember Chief', price: 800, shirt: '#ff9f43', pants: '#2b2d42', skin: '#6f4a2f', hair: '#1c1c28', hat: 'helmet', hatColor: '#ff7a3d' },
  { id: 'gold', name: 'Gold Standard', price: 950, shirt: '#ffd23f', pants: '#4a3d6b', skin: '#e8b083', hair: '#2b1d16', hat: 'cap', hatColor: '#fff8e8' },
  { id: 'shadow', name: 'Shadow Ops', price: 1100, shirt: '#3b3550', pants: '#241b3a', skin: '#c98d5c', hair: '#1c1c28', hat: 'helmet', hatColor: '#2a2233' },
  { id: 'pixel', name: 'Pixel Pal', price: 300, shirt: '#7cf5a0', pants: '#2a3f2f', skin: '#c98d5c', hair: '#1c1c28', hat: 'cap', hatColor: '#f7f7f7' },
  { id: 'dune', name: 'Desert Dune', price: 450, shirt: '#d9a15b', pants: '#6b4f2a', skin: '#9c6b43', hair: '#2b1d16', hat: 'cap', hatColor: '#f2e3c2' },
  { id: 'neon', name: 'Neon Racer', price: 650, shirt: '#ff2e88', pants: '#1b1030', skin: '#f2d0b0', hair: '#f7f7f7', hat: 'none', hatColor: '#ff2e88' },
  { id: 'arctic', name: 'Arctic Wolf', price: 850, shirt: '#dff3ff', pants: '#4b6a8a', skin: '#e8b083', hair: '#d9f6ff', hat: 'beanie', hatColor: '#2f4f6f' },
  { id: 'hazmat', name: 'Hazmat', price: 1000, shirt: '#e8ff5b', pants: '#3b3b2a', skin: '#f7c79a', hair: '#2b1d16', hat: 'helmet', hatColor: '#b8c62a' },
  { id: 'crimson', name: 'Crimson Guard', price: 1250, shirt: '#d7263d', pants: '#2b1d16', skin: '#c98d5c', hair: '#1c1c28', hat: 'helmet', hatColor: '#7a1420' },
  { id: 'midnight', name: 'Midnight Op', price: 1500, shirt: '#1f2740', pants: '#0f1526', skin: '#9c6b43', hair: '#1c1c28', hat: 'helmet', hatColor: '#3b4a7a' },
  // ---- Season 1: Lava Flows battle pass
  { id: 'ashwalker', name: 'Ash Walker', tier: 3, season: 1, shirt: '#6b6460', pants: '#2b2624', skin: '#c98d5c', hair: '#3b3330', hat: 'beanie', hatColor: '#9a8f88' },
  { id: 'magmaminer', name: 'Magma Miner', tier: 8, season: 1, shirt: '#ff8a2a', pants: '#3b2a24', skin: '#e8b083', hair: '#2b1d16', hat: 'helmet', hatColor: '#ffb020' },
  { id: 'cinder', name: 'Cinder', tier: 13, season: 1, shirt: '#3a2a2a', pants: '#1c1414', skin: '#9c6b43', hair: '#ff6a2a', hat: 'none', hatColor: '#ff6a2a' },
  { id: 'obsidian', name: 'Obsidian Knight', tier: 19, season: 1, shirt: '#2a2233', pants: '#14101a', skin: '#6f4a2f', hair: '#1c1c28', hat: 'helmet', hatColor: '#3b2f57' },
  { id: 'henchman', name: 'Fortress Guard', tier: 24, season: 1, shirt: '#8a2a1a', pants: '#2b1d16', skin: '#c98d5c', hair: '#1c1c28', hat: 'helmet', hatColor: '#5a1a10' },
  { id: 'lava', name: 'Lava', tier: 30, season: 1, boss: true, shirt: '#ff4d1a', pants: '#1a1212', skin: '#3b2b2b', hair: '#ff7a1a', hat: 'horns', hatColor: '#ffb020' },
];

// The outfit the Volcano boss wears in every match.
export const LAVA_SKIN = SKINS.find((s) => s.id === 'lava');
export const GUARD_SKIN = SKINS.find((s) => s.id === 'henchman');

export const GLIDERS = [
  { id: 'classic', name: 'Classic Chute', tier: 0, primary: '#ff7a3d', secondary: '#fff3d2', accent: '#3b2f57', pattern: 'stripes' },
  { id: 'skywave', name: 'Sky Wave', price: 300, primary: '#3fa9f5', secondary: '#bfe9ff', accent: '#fff8e8', pattern: 'split' },
  { id: 'leaflet', name: 'Leaflet', price: 400, primary: '#7bc950', secondary: '#e6ffcc', accent: '#2f6b2a', pattern: 'dots' },
  { id: 'sunburst', name: 'Sunburst', price: 600, primary: '#ffd23f', secondary: '#ff9f43', accent: '#7a4a2b', pattern: 'star' },
  { id: 'stormwing', name: 'Storm Wing', price: 800, primary: '#5f6caf', secondary: '#c9d4ff', accent: '#241b3a', pattern: 'split' },
  { id: 'bubble', name: 'Bubble Glide', price: 250, primary: '#ff8fc7', secondary: '#ffe3f1', accent: '#c2185b', pattern: 'dots' },
  { id: 'neonwing', name: 'Neon Wing', price: 550, primary: '#ff2e88', secondary: '#7cf5ff', accent: '#1b1030', pattern: 'stripes' },
  { id: 'comet', name: 'Comet Tail', price: 900, primary: '#ffb830', secondary: '#fff3d2', accent: '#c0392b', pattern: 'star' },
  { id: 'voidwing', name: 'Void Wing', price: 1400, primary: '#3b3550', secondary: '#8e6bff', accent: '#0f1526', pattern: 'star' },
  { id: 'emberwing', name: 'Ember Wing', tier: 6, season: 1, primary: '#ff6a2a', secondary: '#ffd23f', accent: '#3a1a10', pattern: 'split' },
  { id: 'lavalamp', name: 'Lava Lamp', tier: 16, season: 1, primary: '#ff3d2e', secondary: '#ffb020', accent: '#2a1010', pattern: 'dots' },
  { id: 'eruption', name: 'Eruption', tier: 27, season: 1, primary: '#2a1a1a', secondary: '#ff4d1a', accent: '#ffd23f', pattern: 'star' },
];

export const PICKAXES = [
  { id: 'basic', name: 'Field Pick', tier: 0, head: '#a7b0bf', handle: '#7a4a2b', glow: '#d7dee6', shape: 'pick' },
  { id: 'splinter', name: 'Splinter', price: 250, head: '#c98d5c', handle: '#4a3324', glow: '#f0c48a', shape: 'axe' },
  { id: 'tidal', name: 'Tidal Pick', price: 450, head: '#4cc9f0', handle: '#2f4858', glow: '#bfe9ff', shape: 'pick' },
  { id: 'emberaxe', name: 'Ember Axe', price: 650, head: '#ff7a3d', handle: '#2b1d16', glow: '#ffd23f', shape: 'axe' },
  { id: 'goldpick', name: 'Gold Pick', price: 900, head: '#ffd23f', handle: '#7a4a2b', glow: '#fff3d2', shape: 'pick' },
  { id: 'candy', name: 'Candy Cutter', price: 200, head: '#ff5d8f', handle: '#fff8e8', glow: '#ffd6e4', shape: 'axe' },
  { id: 'chrome', name: 'Chrome Breaker', price: 480, head: '#dfe8f0', handle: '#3b3b58', glow: '#ffffff', shape: 'hammer' },
  { id: 'toxic', name: 'Toxic Tap', price: 750, head: '#e8ff5b', handle: '#2a3f2f', glow: '#b8ff8a', shape: 'pick' },
  { id: 'midas', name: 'Midas Maul', price: 1200, head: '#ffb830', handle: '#4a3d6b', glow: '#fff3d2', shape: 'hammer' },
  { id: 'obsidianedge', name: 'Obsidian Edge', tier: 11, season: 1, head: '#2a2233', handle: '#ff6a2a', glow: '#ff9f43', shape: 'axe' },
  { id: 'magmahammer', name: 'Magma Hammer', tier: 22, season: 1, head: '#ff4d1a', handle: '#2b1d16', glow: '#ffd23f', shape: 'hammer' },
];

// ---- Season 1: Lava Flows
export const SEASON = { id: 1, name: 'Lava Flows', short: 'Season 1' };
export const MAX_TIER = 30;
// Tiers cost more as you climb: 1,240 xp for tier 1 up to 2,400 for tier 30.
export function tierCost(t) { return 1200 + 40 * (t + 1); }
// Kept for older callers: the cost of the first tier.
export const TIER_XP = tierCost(0);
const TIER_START = (() => {
  const out = [0];
  for (let t = 0; t < MAX_TIER; t++) out.push(out[t] + tierCost(t));
  return out;
})();
export const PASS_TOTAL_XP = TIER_START[MAX_TIER];

const TIER_REWARDS = (() => {
  const out = [];
  const pools = [['skin', SKINS], ['glider', GLIDERS], ['pickaxe', PICKAXES]];
  const titles = ['Ember', 'Scorched', 'Molten', 'Magma', 'Volcanic'];
  for (let t = 1; t <= MAX_TIER; t++) {
    let reward = null;
    for (const [type, pool] of pools) {
      const it = pool.find((x) => x.season === 1 && x.tier === t);
      if (it) reward = { tier: t, type, id: it.id, label: it.name + (type === 'skin' ? '' : type === 'glider' ? ' glider' : ' pickaxe'), boss: !!it.boss };
    }
    if (!reward) {
      if (t % 5 === 0) reward = { tier: t, type: 'coins', amount: 200, label: '200 coins' };
      else if (t % 4 === 0) reward = { tier: t, type: 'title', label: titles[Math.min(4, Math.floor(t / 7))] + ' badge' };
      else reward = { tier: t, type: 'coins', amount: 60, label: '60 coins' };
    }
    out.push(reward);
  }
  return out;
})();

export const PASS = TIER_REWARDS;

export const SHOP_SKINS = SKINS.filter((s) => (s.price || 0) > 0);
export const SHOP_GLIDERS = GLIDERS.filter((g) => (g.price || 0) > 0);
export const SHOP_PICKAXES = PICKAXES.filter((p) => (p.price || 0) > 0);
export const SKIN_COUNT = SKINS.length;

export const ITEM_POOLS = {
  skin: SKINS,
  glider: GLIDERS,
  pickaxe: PICKAXES,
};

export function itemById(kind, id) {
  const pool = ITEM_POOLS[kind] || [];
  return pool.find((it) => it.id === id) || null;
}

const SAVE_KEY = 'dropzone-royale-profile-v1';
const SEASON_ID = 1;

function defaults() {
  return {
    coins: 400,
    xp: 0,
    matches: 0,
    wins: 0,
    kills: 0,
    damage: 0,
    bestPlace: 100,
    ownedSkins: ['rookie'],
    equipped: 'rookie',
    ownedGliders: ['classic'],
    glider: 'classic',
    ownedPickaxes: ['basic'],
    pickaxe: 'basic',
    claimedTiers: 0,
    titles: [],
    season: SEASON_ID,
    bossKills: 0,
  };
}

const sessionSave = { raw: null };

function readSave() {
  try {
    const hit = document.cookie.match(new RegExp('(?:^|; )' + SAVE_KEY + '=([^;]*)'));
    if (hit) return decodeURIComponent(hit[1]);
  } catch (e) { /* cookies blocked */ }
  return sessionSave.raw;
}

function writeSave(raw) {
  sessionSave.raw = raw;
  try {
    document.cookie = SAVE_KEY + '=' + encodeURIComponent(raw) + '; path=/; max-age=31536000; SameSite=Lax';
  } catch (e) { /* cookies blocked: session memory only */ }
}

export const profile = {
  ...defaults(),
  load() {
    const raw = readSave();
    if (!raw) return;
    try {
      const data = JSON.parse(raw);
      Object.assign(this, defaults(), data);
      // A new season resets the pass. Coins, career stats and owned items stay.
      if ((data.season || 0) !== SEASON_ID) {
        this.xp = 0;
        this.claimedTiers = 0;
        this.season = SEASON_ID;
        this.seasonReset = true;
        this.save();
      }
    } catch (e) { /* corrupt save: keep defaults */ }
  },
  save() {
    writeSave(JSON.stringify({
      coins: this.coins, xp: this.xp, matches: this.matches, wins: this.wins,
      kills: this.kills, damage: this.damage, bestPlace: this.bestPlace,
      ownedSkins: this.ownedSkins, equipped: this.equipped,
      ownedGliders: this.ownedGliders, glider: this.glider,
      ownedPickaxes: this.ownedPickaxes, pickaxe: this.pickaxe,
      claimedTiers: this.claimedTiers, titles: this.titles,
      season: this.season, bossKills: this.bossKills,
    }));
  },
  tier() {
    let t = 0;
    while (t < MAX_TIER && this.xp >= TIER_START[t + 1]) t++;
    return t;
  },
  tierProgress() {
    const t = this.tier();
    if (t >= MAX_TIER) return { into: tierCost(MAX_TIER - 1), need: tierCost(MAX_TIER - 1), pct: 1 };
    const into = this.xp - TIER_START[t];
    const need = tierCost(t);
    return { into, need, pct: into / need };
  },
  skin() {
    return SKINS.find((s) => s.id === this.equipped) || SKINS[0];
  },
  gliderDef() {
    return GLIDERS.find((g) => g.id === this.glider) || GLIDERS[0];
  },
  pickaxeDef() {
    return PICKAXES.find((p) => p.id === this.pickaxe) || PICKAXES[0];
  },
  ownItem(kind, id) {
    if (kind === 'skin') return this.ownedSkins.includes(id);
    if (kind === 'glider') return this.ownedGliders.includes(id);
    if (kind === 'pickaxe') return this.ownedPickaxes.includes(id);
    return false;
  },
  equippedFor(kind) {
    if (kind === 'skin') return this.equipped;
    if (kind === 'glider') return this.glider;
    if (kind === 'pickaxe') return this.pickaxe;
    return null;
  },
  equipItem(kind, id) {
    if (!this.ownItem(kind, id)) return false;
    if (kind === 'skin') this.equipped = id;
    else if (kind === 'glider') this.glider = id;
    else if (kind === 'pickaxe') this.pickaxe = id;
    else return false;
    this.save();
    return true;
  },
  buyItem(kind, id) {
    const item = itemById(kind, id);
    if (!item || !item.price) return { ok: false, reason: 'not-for-sale' };
    if (this.ownItem(kind, id)) return { ok: false, reason: 'owned' };
    if (this.coins < item.price) return { ok: false, reason: 'coins', missing: item.price - this.coins };
    this.coins -= item.price;
    if (kind === 'skin') this.ownedSkins.push(id);
    else if (kind === 'glider') this.ownedGliders.push(id);
    else if (kind === 'pickaxe') this.ownedPickaxes.push(id);
    else return { ok: false, reason: 'kind' };
    this.save();
    return { ok: true, spent: item.price };
  },
  ownSkin(id) {
    return this.ownedSkins.includes(id);
  },
  equip(id) {
    if (!this.ownSkin(id)) return false;
    this.equipped = id;
    this.save();
    return true;
  },
  buySkin(id) {
    const skin = SKINS.find((s) => s.id === id);
    if (!skin || !skin.price) return { ok: false, reason: 'not-for-sale' };
    if (this.ownSkin(id)) return { ok: false, reason: 'owned' };
    if (this.coins < skin.price) return { ok: false, reason: 'coins', missing: skin.price - this.coins };
    this.coins -= skin.price;
    this.ownedSkins.push(id);
    this.save();
    return { ok: true, spent: skin.price };
  },
  grantUpToTier(tier) {
    const gained = { coins: 0, skins: [], titles: [] };
    while (this.claimedTiers < tier) {
      this.claimedTiers++;
      const reward = TIER_REWARDS.find((r) => r.tier === this.claimedTiers);
      if (!reward) continue;
      if (reward.type === 'coins') { this.coins += reward.amount; gained.coins += reward.amount; }
      if (reward.type === 'skin' && !this.ownedSkins.includes(reward.id)) { this.ownedSkins.push(reward.id); gained.skins.push(reward.id); }
      if (reward.type === 'glider' && !this.ownedGliders.includes(reward.id)) this.ownedGliders.push(reward.id);
      if (reward.type === 'pickaxe' && !this.ownedPickaxes.includes(reward.id)) this.ownedPickaxes.push(reward.id);
      if (reward.type === 'title') this.titles.push(reward.label);
    }
    return gained;
  },
  addMatch({ kills = 0, damage = 0, place = 100, teams = 100, won = false, seconds = 0, bossKill = false, guards = 0 }) {
    const tierBefore = this.tier();
    const placementBonus = won ? 320 : place <= 3 ? 160 : place <= 10 ? 70 : 20;
    const coins = Math.round(kills * 28 + damage / 12 + placementBonus + (won ? 120 : 0) + (bossKill ? 150 : 0));
    // Season 1 pays out less xp per match and tiers cost more, so the pass
    // takes roughly four times as many matches as before.
    const xp = Math.round(kills * 30 + (won ? 420 : place <= 3 ? 200 : place <= 10 ? 90 : 25)
      + seconds * 0.35 + (bossKill ? 250 : 0) + guards * 8);
    if (bossKill) this.bossKills = (this.bossKills || 0) + 1;

    this.coins += coins;
    this.xp = Math.min(PASS_TOTAL_XP, this.xp + xp);
    this.matches++;
    this.kills += kills;
    this.damage += Math.round(damage);
    if (won) this.wins++;
    this.bestPlace = Math.min(this.bestPlace, place);

    const tierAfter = this.tier();
    const rewards = this.grantUpToTier(tierAfter);
    this.save();
    return { coins, xp, tierBefore, tierAfter, rewards, teams };
  },
};

profile.load();
