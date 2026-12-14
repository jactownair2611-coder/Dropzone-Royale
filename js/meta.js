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
  { id: 'basalt', name: 'Basalt Brawler', tier: 1, season: 1, shirt: '#4a3f3c', pants: '#1f1a19', skin: '#c98d5c', hair: '#1c1c28', hat: 'cap', hatColor: '#ff6a2a' },
  // ---- Season 2: Agents
  { id: 'orderrecruit', name: 'Order Recruit', tier: 3, season: 2, shirt: '#2f4a7a', pants: '#1d2b47', skin: '#f2d0b0', hair: '#2b1d16', hat: 'cap', hatColor: '#9fc4ff' },
  { id: 'regimetrooper', name: 'Regime Trooper', tier: 8, season: 2, shirt: '#e0b93a', pants: '#4a3a12', skin: '#c98d5c', hair: '#1c1c28', hat: 'helmet', hatColor: '#ffd23f' },
  { id: 'caseofficer', name: 'Case Officer', tier: 13, season: 2, shirt: '#33405c', pants: '#1a2033', skin: '#e8b083', hair: '#3b3330', hat: 'none', hatColor: '#9fc4ff' },
  { id: 'goldagent', name: 'Gold Agent', tier: 19, season: 2, shirt: '#ffd23f', pants: '#3a2f0a', skin: '#e8b083', hair: '#1c1c28', hat: 'none', hatColor: '#fff3d2' },
  { id: 'frenzy', name: 'Frenzy', tier: 28, season: 2, boss: true, shirt: '#22304f', pants: '#131a2b', skin: '#f7c79a', hair: '#dfe8f5', hat: 'helmet', hatColor: '#9fc4ff' },
  { id: 'chalo', name: 'Chalo', tier: 30, season: 2, boss: true, crown: true, aura: true, shirt: '#ffd23f', pants: '#8a6a12', skin: '#f5c05a', hair: '#ffe27a', hat: 'crown', hatColor: '#fff3b0' },
  { id: 'orderagent', name: 'New Order Agent', price: 950, season: 2, shirt: '#2b3f66', pants: '#161e30', skin: '#f2d0b0', hair: '#dfe8f5', hat: 'helmet', hatColor: '#7ea9ff' },
  { id: 'regimeagent', name: 'Regime Agent', price: 950, season: 2, shirt: '#e6c24a', pants: '#3d310f', skin: '#f5c05a', hair: '#3b2a10', hat: 'cap', hatColor: '#ffd23f' },
  // ---- Ranked: crystal outfits earned by climbing the ranks
  { id: 'quartzcadet', name: 'Quartz Cadet', rank: 3, crystal: true, gem: '#e8f1ff', shirt: '#c9d6ea', pants: '#5a6680', skin: '#f2d0b0', hair: '#e8f1ff', hat: 'beanie', hatColor: '#dfe9ff' },
  { id: 'citrineguard', name: 'Citrine Sentinel', rank: 5, crystal: true, gem: '#ffd86b', shirt: '#f5c04a', pants: '#6b4a12', skin: '#e8b083', hair: '#3b2a10', hat: 'helmet', hatColor: '#ffcf4a' },
  { id: 'diamondduke', name: 'Diamond Duke', rank: 8, crystal: true, gem: '#9ff3ff', shirt: '#7ee0f5', pants: '#1f4a63', skin: '#f7c79a', hair: '#d9f6ff', hat: 'tiara', hatColor: '#bff6ff' },
  { id: 'rubyroyal', name: 'Ruby Royal', rank: 11, crystal: true, gem: '#ff5a7a', shirt: '#d6224a', pants: '#3a0b18', skin: '#c98d5c', hair: '#1c1c28', hat: 'tiara', hatColor: '#ff7a95' },
  { id: 'unrealwraith', name: 'Unreal Wraith', rank: 13, crystal: true, gem: '#c79bff', shirt: '#6b3fc9', pants: '#1b1030', skin: '#9c6b43', hair: '#e2c8ff', hat: 'helmet', hatColor: '#a77bff' },
  { id: 'godlyaurora', name: 'Godly Aurora', rank: 15, crystal: true, gem: '#9effc9', shirt: '#4fe0a8', pants: '#16384a', skin: '#f2d0b0', hair: '#fff3c2', hat: 'tiara', hatColor: '#ffe27a' },
  { id: 'cipher', name: 'Cipher Agent', rank: 4, crystal: true, gem: '#9fc4ff', shirt: '#2b3f66', pants: '#161e30', skin: '#f2d0b0', hair: '#dfe8f5', hat: 'helmet', hatColor: '#9fc4ff' },
  { id: 'champcrystal', name: 'Champion Crystal', rank: 16, crystal: true, champion: true, gem: '#ffffff', shirt: '#bfe9ff', pants: '#4a2f8a', skin: '#e8b083', hair: '#f4fbff', hat: 'crown', hatColor: '#e9f7ff' },
];

// The outfit the Volcano boss wears in every match.
export const LAVA_SKIN = SKINS.find((s) => s.id === 'lava');
export const GUARD_SKIN = SKINS.find((s) => s.id === 'henchman');
// Season 2 agency leaders and their guards.
export const CHALO_SKIN = SKINS.find((s) => s.id === 'chalo');
export const FRENZY_SKIN = SKINS.find((s) => s.id === 'frenzy');
export const ORDER_GUARD_SKIN = { shirt: '#2b3f66', pants: '#161e30', skin: '#f2d0b0', hair: '#dfe8f5', hat: 'helmet', hatColor: '#7ea9ff' };
export const REGIME_GUARD_SKIN = { shirt: '#e6c24a', pants: '#3d310f', skin: '#f5c05a', hair: '#3b2a10', hat: 'helmet', hatColor: '#ffd23f' };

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
  { id: 'scorchwing', name: 'Scorch Wing', tier: 10, season: 1, primary: '#3a2a2a', secondary: '#ff9f43', accent: '#ffd23f', pattern: 'stripes' },
  { id: 'orderwing', name: 'Order Wing', tier: 6, season: 2, primary: '#2b3f66', secondary: '#9fc4ff', accent: '#12182a', pattern: 'split' },
  { id: 'regimewing', name: 'Regime Wing', tier: 16, season: 2, primary: '#ffd23f', secondary: '#8a6a12', accent: '#2a200a', pattern: 'star' },
  { id: 'aurachute', name: 'Gold Aura', tier: 27, season: 2, primary: '#ffd23f', secondary: '#fff3b0', accent: '#a8791a', pattern: 'dots' },
  { id: 'handlerchute', name: 'Handler Chute', tier: 10, season: 2, primary: '#33405c', secondary: '#dfe8f5', accent: '#9fc4ff', pattern: 'stripes' },
  { id: 'agencyglide', name: 'Agency Glider', price: 700, season: 2, primary: '#1f2b45', secondary: '#7ea9ff', accent: '#9fc4ff', pattern: 'split' },
  { id: 'regimeglide', name: 'Regime Glider', price: 700, season: 2, primary: '#ffb830', secondary: '#fff3b0', accent: '#7a5410', pattern: 'star' },
  { id: 'quartzwing', name: 'Quartz Wing', rank: 2, crystal: true, primary: '#dfe9ff', secondary: '#ffffff', accent: '#8fa3c7', pattern: 'prism' },
  { id: 'prismglide', name: 'Diamond Prism', rank: 6, crystal: true, primary: '#7ee0f5', secondary: '#e6fbff', accent: '#1f4a63', pattern: 'prism' },
  { id: 'rubywing', name: 'Ruby Wing', rank: 9, crystal: true, primary: '#d6224a', secondary: '#ff9db0', accent: '#3a0b18', pattern: 'prism' },
  { id: 'unrealveil', name: 'Unreal Veil', rank: 12, crystal: true, primary: '#6b3fc9', secondary: '#e2c8ff', accent: '#1b1030', pattern: 'prism' },
  { id: 'cipherwing', name: 'Cipher Wing', rank: 7, crystal: true, primary: '#9fc4ff', secondary: '#e6f0ff', accent: '#12182a', pattern: 'prism' },
  { id: 'auroraglide', name: 'Aurora Glider', rank: 15, crystal: true, primary: '#4fe0a8', secondary: '#c6b8ff', accent: '#16384a', pattern: 'prism' },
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
  { id: 'pumicepick', name: 'Pumice Pick', tier: 4, season: 1, head: '#a89a90', handle: '#3a2a24', glow: '#ffb020', shape: 'pick' },
  { id: 'signalbatons', name: 'Signal Baton', tier: 4, season: 2, head: '#9fc4ff', handle: '#1f2b45', glow: '#dfe8f5', shape: 'pick' },
  { id: 'ordersplitter', name: 'Order Splitter', tier: 11, season: 2, head: '#7ea9ff', handle: '#161e30', glow: '#c9e0ff', shape: 'axe' },
  { id: 'crownscepter', name: 'Crown Scepter', tier: 22, season: 2, head: '#ffd23f', handle: '#4a3a12', glow: '#fff3b0', shape: 'hammer' },
  { id: 'regimeaxe', name: 'Regime Axe', price: 750, season: 2, head: '#e6c24a', handle: '#3d310f', glow: '#fff3d2', shape: 'axe' },
  { id: 'shardpick', name: 'Crystal Shard', rank: 1, crystal: true, head: '#cfe3ff', handle: '#5a6680', glow: '#ffffff', shape: 'crystal' },
  { id: 'citrinepick', name: 'Citrine Pick', rank: 4, crystal: true, head: '#ffcf4a', handle: '#6b4a12', glow: '#fff3c2', shape: 'crystal' },
  { id: 'diamondedge', name: 'Diamond Edge', rank: 7, crystal: true, head: '#9ff3ff', handle: '#1f4a63', glow: '#ffffff', shape: 'crystal' },
  { id: 'rubycleaver', name: 'Ruby Cleaver', rank: 10, crystal: true, head: '#ff3d66', handle: '#3a0b18', glow: '#ffc2cf', shape: 'crystal' },
  { id: 'cipherpick', name: 'Cipher Cutter', rank: 12, crystal: true, head: '#9fc4ff', handle: '#12182a', glow: '#ffffff', shape: 'crystal' },
  { id: 'godlyhalo', name: 'Godly Halo', rank: 14, crystal: true, head: '#ffe27a', handle: '#16384a', glow: '#ffffff', shape: 'crystal' },
  { id: 'champcrystalpick', name: 'Champion Crystal Pick', rank: 16, crystal: true, champion: true, head: '#f4fbff', handle: '#4a2f8a', glow: '#bfe9ff', shape: 'crystal' },
];

// ---- Seasons
export const SEASON1 = { id: 1, name: 'Lava Flows', short: 'Season 1', tier30: 'Lava', hero: 'The Volcano has erupted.' };
// Season 2 opens Thursday, December 10, 2026 at 2:00 PM Eastern.
export const SEASON2 = { id: 2, name: 'Agents', short: 'Season 2', tier30: 'Chalo', hero: 'Two agencies are at war.', liveAt: Date.parse('2026-12-10T14:00:00-05:00') };

// ---- Season switch
// The public flips over on its own at SEASON2.liveAt. Until then the next
// season is reachable in two private ways:
//   ?pass=<code>   unlocks this browser for good (stored locally)
//   ?pass=off      takes the unlock back off
//   ?season=1      stays on the old season, handy for checking it still works
// Only a hash of the code ships in the file, so reading the source does not
// hand anyone the code.
const EARLY_KEY = 'dz.earlypass';
const EARLY_CODE_HASH = 0x9f7c7e5f;

function codeHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function readParam(name) {
  try {
    const search = globalThis.location ? globalThis.location.search : '';
    return new URLSearchParams(search).get(name) || '';
  } catch (e) { return ''; }
}

function earlyPassActive() {
  try {
    const store = globalThis.localStorage;
    const code = readParam('pass').trim();
    if (code) {
      if (code.toLowerCase() === 'off') store.removeItem(EARLY_KEY);
      else if (codeHash(code.toUpperCase()) === EARLY_CODE_HASH) store.setItem(EARLY_KEY, '1');
    }
    return store.getItem(EARLY_KEY) === '1';
  } catch (e) { return false; }
}
export { earlyPassActive };

// ?season=2 previews the next season, ?season=1 keeps the old one.
function seasonOverride() {
  const v = readParam('season');
  if (v === '1') return 1;
  if (v === '2') return earlyPassActive() ? 2 : 0;
  return 0;
}
export function season2Live() {
  const o = seasonOverride();
  if (o) return o === 2;
  if (earlyPassActive()) return true;
  return Date.now() >= SEASON2.liveAt;
}
export const SEASON = season2Live() ? SEASON2 : SEASON1;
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

// Two reward tracks. The free track is open to everyone; the premium track
// needs the Season 1 pass, which costs PASS_PRICE coins.
export const PASS_PRICE = 1800;
// Season 1 pass.
const FREE_ITEMS_S1 = { 3: ['skin', 'ashwalker'], 6: ['glider', 'emberwing'], 11: ['pickaxe', 'obsidianedge'] };
const PREMIUM_ITEMS_S1 = {
  1: ['skin', 'basalt'], 4: ['pickaxe', 'pumicepick'], 8: ['skin', 'magmaminer'], 10: ['glider', 'scorchwing'],
  13: ['skin', 'cinder'], 16: ['glider', 'lavalamp'], 19: ['skin', 'obsidian'], 22: ['pickaxe', 'magmahammer'],
  24: ['skin', 'henchman'], 27: ['glider', 'eruption'], 30: ['skin', 'lava'],
};
// Season 2 pass: Agents. Both agency leaders are on the premium track.
const FREE_ITEMS_S2 = { 3: ['skin', 'orderrecruit'], 6: ['glider', 'orderwing'], 11: ['pickaxe', 'ordersplitter'] };
const PREMIUM_ITEMS_S2 = {
  1: ['skin', 'regimetrooper'], 4: ['pickaxe', 'signalbatons'], 8: ['skin', 'caseofficer'], 10: ['glider', 'handlerchute'],
  13: ['skin', 'goldagent'], 16: ['glider', 'regimewing'], 19: ['pickaxe', 'crownscepter'], 22: ['skin', 'frenzy'],
  27: ['glider', 'aurachute'], 28: ['skin', 'chalo'],
};
const FREE_ITEMS = SEASON.id === 2 ? FREE_ITEMS_S2 : FREE_ITEMS_S1;
const PREMIUM_ITEMS = SEASON.id === 2 ? PREMIUM_ITEMS_S2 : PREMIUM_ITEMS_S1;
const KIND_POOLS = { skin: SKINS, glider: GLIDERS, pickaxe: PICKAXES };
function itemReward(t, track, kind, id) {
  const it = KIND_POOLS[kind].find((x) => x.id === id);
  return { tier: t, track, type: kind, id, label: it.name + (kind === 'skin' ? '' : kind === 'glider' ? ' glider' : ' pickaxe'), boss: !!it.boss };
}
const titles = SEASON.id === 2
  ? ['Agent', 'Operative', 'Handler', 'Chief', 'Director']
  : ['Ember', 'Scorched', 'Molten', 'Magma', 'Volcanic'];
export const FREE_PASS = (() => {
  const out = [];
  for (let t = 1; t <= MAX_TIER; t++) {
    if (FREE_ITEMS[t]) out.push(itemReward(t, 'free', ...FREE_ITEMS[t]));
    else if (t % 8 === 0) out.push({ tier: t, track: 'free', type: 'title', label: titles[Math.min(4, Math.floor(t / 7))] + ' badge' });
    else if (t % 5 === 0) out.push({ tier: t, track: 'free', type: 'coins', amount: 100, label: '100 coins' });
    else if (t % 2 === 0) out.push({ tier: t, track: 'free', type: 'coins', amount: 30, label: '30 coins' });
    else out.push({ tier: t, track: 'free', type: 'none', label: '-' });
  }
  return out;
})();
export const PREMIUM_PASS = (() => {
  const out = [];
  for (let t = 1; t <= MAX_TIER; t++) {
    if (PREMIUM_ITEMS[t]) out.push(itemReward(t, 'premium', ...PREMIUM_ITEMS[t]));
    else if (t % 5 === 0) out.push({ tier: t, track: 'premium', type: 'coins', amount: 200, label: '200 coins' });
    else out.push({ tier: t, track: 'premium', type: 'coins', amount: 60, label: '60 coins' });
  }
  return out;
})();
// Older callers read PASS: it is the premium track.
export const PASS = PREMIUM_PASS;

// ---- Ranked
export const RANKS = [
  { id: 'rookie', name: 'Rookie', color: '#a7b0bf' },
  { id: 'bronze', name: 'Bronze', color: '#cd7f4a' },
  { id: 'silver1', name: 'Silver I', color: '#c9d1dc' },
  { id: 'silver2', name: 'Silver II', color: '#dfe6ee' },
  { id: 'gold1', name: 'Gold I', color: '#ffcf4a' },
  { id: 'gold2', name: 'Gold II', color: '#ffd86b' },
  { id: 'diamond1', name: 'Diamond I', color: '#7ee0f5' },
  { id: 'diamond2', name: 'Diamond II', color: '#9ff3ff' },
  { id: 'diamond3', name: 'Diamond III', color: '#c4f8ff' },
  { id: 'ruby1', name: 'Ruby I', color: '#ff5a7a' },
  { id: 'ruby2', name: 'Ruby II', color: '#ff3d66' },
  { id: 'ruby3', name: 'Ruby III', color: '#ff1f52' },
  { id: 'unreal1', name: 'Unreal I', color: '#a77bff' },
  { id: 'unreal2', name: 'Unreal II', color: '#c79bff' },
  { id: 'godly1', name: 'Godly I', color: '#ffe27a' },
  { id: 'godly2', name: 'Godly II', color: '#fff0a8' },
  { id: 'crystal', name: 'Crystal', color: '#e9f7ff' },
];
export const MAX_RANK = RANKS.length - 1;
// Rank xp needed to climb from rank i to rank i + 1.
export function rankCost(i) { return 300 + 120 * i; }
const RANK_START = (() => {
  const out = [0];
  for (let i = 0; i < MAX_RANK; i++) out.push(out[i] + rankCost(i));
  return out;
})();
export const RANK_TOTAL_XP = RANK_START[MAX_RANK];
// What each rank unlocks: crystal outfits, gliders and pickaxes, plus coins.
export const RANK_REWARDS = (() => {
  const out = [];
  for (let r = 1; r <= MAX_RANK; r++) {
    const items = [];
    for (const [kind, pool] of Object.entries(KIND_POOLS)) {
      for (const it of pool) if (it.rank === r) items.push({ type: kind, id: it.id, label: it.name, champion: !!it.champion });
    }
    out.push({ rank: r, items, coins: r === MAX_RANK ? 500 : 100 });
  }
  return out;
})();
export const CROWN_RANK_BONUS = 300;

export const SHOP_SKINS = SKINS.filter((s) => (s.price || 0) > 0);
export const CRYSTAL_ITEMS = { skin: SKINS.filter((s) => s.rank), glider: GLIDERS.filter((g) => g.rank), pickaxe: PICKAXES.filter((p) => p.rank) };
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

import { dayKey, dailyChallenges, evValue } from './challenges.js';

const SAVE_KEY = 'dropzone-royale-profile-v1';
const SEASON_ID = SEASON.id;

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
    claimedFree: 0,
    claimedPremium: 0,
    passPremium: false,
    titles: [],
    season: SEASON_ID,
    bossKills: 0,
    rankXp: 0,
    rankClaimed: 0,
    rankedMatches: 0,
    rankedWins: 0,
    crown: false,
    crownWins: 0,
    daily: null,
    updatedAt: 0,
  };
}
const SAVE_FIELDS = Object.keys(defaults());

const sessionSave = { raw: null };

function readSave() {
  try {
    const v = globalThis.localStorage && globalThis.localStorage.getItem(SAVE_KEY);
    if (v) return v;
  } catch (e) { /* storage blocked */ }
  try {
    const hit = document.cookie.match(new RegExp('(?:^|; )' + SAVE_KEY + '=([^;]*)'));
    if (hit) return decodeURIComponent(hit[1]);
  } catch (e) { /* cookies blocked */ }
  return sessionSave.raw;
}

function writeSave(raw) {
  sessionSave.raw = raw;
  let stored = false;
  try {
    if (globalThis.localStorage) { globalThis.localStorage.setItem(SAVE_KEY, raw); stored = true; }
  } catch (e) { /* storage blocked */ }
  if (stored) return;
  try {
    document.cookie = SAVE_KEY + '=' + encodeURIComponent(raw) + '; path=/; max-age=31536000; SameSite=Lax';
  } catch (e) { /* cookies blocked: session memory only */ }
}

function grantItem(prof, kind, id) {
  const list = kind === 'skin' ? prof.ownedSkins : kind === 'glider' ? prof.ownedGliders : prof.ownedPickaxes;
  if (!list.includes(id)) { list.push(id); return true; }
  return false;
}

export const profile = {
  ...defaults(),
  // Called after every save, used to sync the profile to a cloud account.
  onSave: null,
  load() {
    const raw = readSave();
    if (!raw) return;
    try { this.apply(JSON.parse(raw), true); } catch (e) { /* corrupt save: keep defaults */ }
  },
  // Replace this profile with saved data (local or from the cloud).
  apply(data, local = false) {
    Object.assign(this, defaults(), data || {});
    // Older saves had one pass track: everything claimed counts as free.
    if (data && data.claimedFree == null && data.claimedTiers) this.claimedFree = data.claimedTiers;
    // A new season resets the pass. Coins, career stats and owned items stay.
    if ((this.season || 0) !== SEASON_ID) {
      this.xp = 0;
      this.claimedTiers = 0; this.claimedFree = 0; this.claimedPremium = 0; this.passPremium = false;
      this.season = SEASON_ID;
      this.seasonReset = true;
      if (local) this.save();
    }
  },
  data() {
    const out = {};
    for (const k of SAVE_FIELDS) out[k] = this[k];
    return out;
  },
  save() {
    this.updatedAt = Date.now();
    writeSave(JSON.stringify(this.data()));
    if (typeof this.onSave === 'function') { try { this.onSave(this.data()); } catch (e) { /* offline */ } }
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
  // ---- ranked
  rankIdx() {
    let r = 0;
    while (r < MAX_RANK && this.rankXp >= RANK_START[r + 1]) r++;
    return r;
  },
  rank() { return RANKS[this.rankIdx()]; },
  rankProgress() {
    const r = this.rankIdx();
    if (r >= MAX_RANK) return { into: 0, need: 0, pct: 1, max: true };
    const into = this.rankXp - RANK_START[r];
    const need = rankCost(r);
    return { into, need, pct: into / need, max: false };
  },
  // Add rank xp and hand out every crystal reward for ranks reached.
  addRankXp(n) {
    const before = this.rankIdx();
    this.rankXp = Math.min(RANK_TOTAL_XP, this.rankXp + Math.max(0, Math.round(n)));
    const after = this.rankIdx();
    const rewards = [];
    while (this.rankClaimed < after) {
      this.rankClaimed++;
      const rw = RANK_REWARDS.find((x) => x.rank === this.rankClaimed);
      if (!rw) continue;
      for (const it of rw.items) if (grantItem(this, it.type, it.id)) rewards.push(it.label);
      this.coins += rw.coins;
    }
    return { before, after, rewards };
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
    if (!grantItem(this, kind, id)) return { ok: false, reason: 'kind' };
    this.save();
    return { ok: true, spent: item.price };
  },
  ownSkin(id) {
    return this.ownedSkins.includes(id);
  },
  equip(id) { return this.equipItem('skin', id); },
  buySkin(id) { return this.buyItem('skin', id); },
  // Unlock the premium track. Tiers already reached pay out right away.
  buyPass() {
    if (this.passPremium) return { ok: false, reason: 'owned' };
    if (this.coins < PASS_PRICE) return { ok: false, reason: 'coins', missing: PASS_PRICE - this.coins };
    this.coins -= PASS_PRICE;
    this.passPremium = true;
    const gained = this.grantUpToTier(this.tier());
    this.save();
    return { ok: true, gained };
  },
  grantReward(reward, gained) {
    if (!reward) return;
    if (reward.type === 'coins') { this.coins += reward.amount; gained.coins += reward.amount; }
    if (['skin', 'glider', 'pickaxe'].includes(reward.type) && grantItem(this, reward.type, reward.id)) gained.items.push(reward.label);
    if (reward.type === 'skin') gained.skins.push(reward.id);
    if (reward.type === 'title' && !this.titles.includes(reward.label)) this.titles.push(reward.label);
  },
  grantUpToTier(tier) {
    const gained = { coins: 0, skins: [], titles: [], items: [] };
    while (this.claimedFree < tier) {
      this.claimedFree++;
      this.grantReward(FREE_PASS.find((r) => r.tier === this.claimedFree), gained);
    }
    if (this.passPremium) {
      while (this.claimedPremium < tier) {
        this.claimedPremium++;
        this.grantReward(PREMIUM_PASS.find((r) => r.tier === this.claimedPremium), gained);
      }
    }
    this.claimedTiers = this.claimedFree;
    return gained;
  },
  // ---- daily challenges
  ensureDay(day) {
    if (!this.daily || this.daily.day !== day) {
      this.daily = { day, accepted: [false, false, false, false], progress: {}, done: {} };
    }
    return this.daily;
  },
  addMatch({ kills = 0, damage = 0, place = 100, teams = 100, won = false, seconds = 0, bossKill = false, guards = 0, ranked = false, crowned = false, ev = null }) {
    const tierBefore = this.tier();
    const placementBonus = won ? 320 : place <= 3 ? 160 : place <= 10 ? 70 : 20;
    const coins = Math.round(kills * 28 + damage / 12 + placementBonus + (won ? 120 : 0) + (bossKill ? 150 : 0));
    // Season 1 pays out less xp per match and tiers cost more, so the pass
    // takes roughly four times as many matches as before.
    let xp = Math.round(kills * 30 + (won ? 420 : place <= 3 ? 200 : place <= 10 ? 90 : 25)
      + seconds * 0.35 + (bossKill ? 250 : 0) + guards * 8);
    if (bossKill) this.bossKills = (this.bossKills || 0) + 1;

    // Crowns: a win earns the Victory Crown, a win while wearing it is a
    // Crown Victory. Losing a match loses the crown.
    const crownVictory = won && crowned;
    const gotCrown = won && !crowned;
    const lostCrown = !won && crowned;
    if (won) { this.crown = true; if (crownVictory) this.crownWins = (this.crownWins || 0) + 1; }
    else this.crown = false;
    if (crownVictory) xp += 200;

    // Ranked matches and Crown Victories pay rank xp.
    let rankXp = 0;
    if (ranked) {
      const frac = place / Math.max(1, teams);
      rankXp = Math.round(kills * 30 + (won ? 400 : frac <= 0.05 ? 240 : frac <= 0.1 ? 160 : frac <= 0.25 ? 90 : frac <= 0.5 ? 40 : 10));
      this.rankedMatches = (this.rankedMatches || 0) + 1;
      if (won) this.rankedWins = (this.rankedWins || 0) + 1;
    }
    if (crownVictory) rankXp += CROWN_RANK_BONUS;
    const rank = this.addRankXp(rankXp);
    let challenges = { completed: [], rp: 0, rank: null };
    if (ev) {
      if (place <= 10) ev.top10 = 1;
      if (place <= 5) ev.top5 = 1;
      if (won) ev.wins = 1;
      challenges = this.applyChallenges(ev);
      if (challenges.rank) rank.rewards.push(...challenges.rank.rewards), rank.after = challenges.rank.after;
    }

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
    return { coins, xp, tierBefore, tierAfter, rewards, teams, rankXp, rank, crownVictory, gotCrown, lostCrown, challenges };
  },
};

// ---- daily challenges (quest givers)
Object.assign(profile, {
  dailyState(day = dayKey()) { return this.ensureDay(day); },
  challengeList(day = dayKey()) {
    const st = this.ensureDay(day);
    return dailyChallenges(day).map((c) => ({
      ...c,
      accepted: !!st.accepted[c.npc],
      progress: Math.min(c.target, st.progress[c.id] || 0),
      done: !!st.done[c.id],
    }));
  },
  acceptNpc(ni, day = dayKey()) {
    const st = this.ensureDay(day);
    if (st.accepted[ni]) return false;
    st.accepted[ni] = true;
    this.save();
    return true;
  },
  // Live progress during a match, without saving.
  liveChallenges(ev, day = dayKey()) {
    return this.challengeList(day).filter((c) => c.accepted).map((c) => ({
      ...c, live: Math.min(c.target, c.progress + (c.done ? 0 : evValue(ev, c.key))),
    }));
  },
  // Bank a finished match's counters. Completed challenges pay rank xp.
  applyChallenges(ev, day = dayKey()) {
    const st = this.ensureDay(day);
    const completed = [];
    let rp = 0;
    for (const c of dailyChallenges(day)) {
      if (!st.accepted[c.npc] || st.done[c.id]) continue;
      const v = evValue(ev, c.key);
      if (!v) continue;
      st.progress[c.id] = Math.min(c.target, (st.progress[c.id] || 0) + v);
      if (st.progress[c.id] >= c.target) { st.done[c.id] = true; completed.push(c); rp += c.rp; }
    }
    const rank = rp ? this.addRankXp(rp) : null;
    return { completed, rp, rank };
  },
});

if (typeof document !== 'undefined') profile.load();


// Season 2 economy tuning kept local (no external CDN imports).
function isFreshStarter(p) {
  return !!p && (p.matches | 0) === 0 && (p.xp | 0) === 0
    && (p.wins | 0) === 0 && (p.kills | 0) === 0
    && (p.coins | 0) === 400 && Array.isArray(p.ownedSkins)
    && p.ownedSkins.length <= 1;
}
if (isFreshStarter(profile)) {
  profile.coins = 0;
  if (typeof profile.save === 'function') profile.save();
}
const COIN_SCALE = 0.22;
if (profile && typeof profile.addMatch === 'function' && !profile._hardCoins) {
  profile._hardCoins = true;
  const originalAddMatch = profile.addMatch.bind(profile);
  profile.addMatch = function hardCoinsAddMatch(result) {
    const before = this.coins | 0;
    const out = originalAddMatch(result) || {};
    const gained = Math.max(0, (this.coins | 0) - before);
    const keep = Math.max(0, Math.round(gained * COIN_SCALE));
    const floor = result && result.won ? 12 : 0;
    if (gained > 0) this.coins = before + Math.max(keep, floor);
    if (typeof this.save === 'function') this.save();
    out.coins = Math.max(0, (this.coins | 0) - before);
    return out;
  };
}
