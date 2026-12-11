// temporary restore marker - full content follows in next commit
export function season2Live() { return true; }
export function earlyPassActive() { return false; }
export const SEASON2 = { id: 2, name: 'Agents', short: 'Season 2', tier30: 'Chalo', hero: 'Two agencies are at war.', liveAt: 0 };
export const SEASON1 = { id: 1, name: 'Lava Flows', short: 'Season 1', tier30: 'Lava', hero: 'The Volcano has erupted.' };
export const SEASON = SEASON2;
export const MAX_TIER = 30;
export function tierCost(t) { return 1200 + 40 * (t + 1); }
export const TIER_XP = tierCost(0);
export const PASS_PRICE = 1800;
export const PASS_TOTAL_XP = 54000;
export const SKINS = [{ id: 'rookie', name: 'Rookie', tier: 0, shirt: '#ff7a3d', pants: '#39415c', skin: '#f7c79a', hair: '#2b1d16', hat: 'cap', hatColor: '#ffd23f' }, { id: 'chalo', name: 'Chalo', tier: 30, season: 2, boss: true, crown: true, aura: true, shirt: '#ffd23f', pants: '#8a6a12', skin: '#f5c05a', hair: '#ffe27a', hat: 'crown', hatColor: '#fff3b0' }, { id: 'frenzy', name: 'Frenzy', tier: 28, season: 2, boss: true, shirt: '#22304f', pants: '#131a2b', skin: '#f7c79a', hair: '#dfe8f5', hat: 'helmet', hatColor: '#9fc4ff' }, { id: 'lava', name: 'Lava', tier: 30, season: 1, boss: true, shirt: '#ff4d1a', pants: '#1a1212', skin: '#3b2b2b', hair: '#ff7a1a', hat: 'horns', hatColor: '#ffb020' }, { id: 'henchman', name: 'Fortress Guard', tier: 24, season: 1, shirt: '#8a2a1a', pants: '#2b1d16', skin: '#c98d5c', hair: '#1c1c28', hat: 'helmet', hatColor: '#5a1a10' }];
export const LAVA_SKIN = SKINS.find(s => s.id === 'lava');
export const GUARD_SKIN = SKINS.find(s => s.id === 'henchman');
export const CHALO_SKIN = SKINS.find(s => s.id === 'chalo');
export const FRENZY_SKIN = SKINS.find(s => s.id === 'frenzy');
export const ORDER_GUARD_SKIN = { shirt: '#2b3f66', pants: '#161e30', skin: '#f2d0b0', hair: '#dfe8f5', hat: 'helmet', hatColor: '#7ea9ff' };
export const REGIME_GUARD_SKIN = { shirt: '#e6c24a', pants: '#3d310f', skin: '#f5c05a', hair: '#3b2a10', hat: 'helmet', hatColor: '#ffd23f' };
export const GLIDERS = [{ id: 'classic', name: 'Classic Chute', tier: 0, primary: '#ff7a3d', secondary: '#fff3d2', accent: '#3b2f57', pattern: 'stripes' }];
export const PICKAXES = [{ id: 'basic', name: 'Field Pick', tier: 0, head: '#a7b0bf', handle: '#7a4a2b', glow: '#d7dee6', shape: 'pick' }];
export const FREE_PASS = [];
export const PREMIUM_PASS = [];
export const PASS = { free: FREE_PASS, premium: PREMIUM_PASS };
export const SHOP_SKINS = [];
export const SHOP_GLIDERS = [];
export const SHOP_PICKAXES = [];
export const ITEM_POOLS = { skin: SKINS, glider: GLIDERS, pickaxe: PICKAXES };
export function itemById(kind, id) { return (ITEM_POOLS[kind] || []).find(x => x.id === id); }
export const RANKS = [];
export const MAX_RANK = 16;
export const RANK_REWARDS = {};
export const profile = { coins: 0, xp: 0, tier: 0, load() {}, save() {}, addXp() { return { completed: false, rp: 0, rank: 0 }; } };
