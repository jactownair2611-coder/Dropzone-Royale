// Local meta overrides — Season 2 forced live, 0 start coins, harder coin payouts.
export * from 'https://cdn.jsdelivr.net/gh/jactownair2611-coder/Dropzone-Royale@f0ce0a0c/js/meta.js';

import {
  profile as baseProfile,
  MAX_TIER,
  tierCost,
  PASS_PRICE,
  SEASON2,
  SEASON1,
} from 'https://cdn.jsdelivr.net/gh/jactownair2611-coder/Dropzone-Royale@f0ce0a0c/js/meta.js';

// Always treat Season 2 as live for any local importer.
export function season2Live() {
  return true;
}
export const SEASON = SEASON2 || {
  id: 2,
  name: 'Agents',
  short: 'Season 2',
  tier30: 'Chalo',
  hero: 'Two agencies are at war.',
};

// New profiles: 0 coins instead of 400.
function isFreshStarter(p) {
  if (!p) return false;
  return (p.matches | 0) === 0
    && (p.xp | 0) === 0
    && (p.wins | 0) === 0
    && (p.kills | 0) === 0
    && (p.coins | 0) === 400
    && Array.isArray(p.ownedSkins)
    && p.ownedSkins.length <= 1;
}
if (isFreshStarter(baseProfile)) {
  baseProfile.coins = 0;
  if (typeof baseProfile.save === 'function') baseProfile.save();
}

// Harder coins (~22% of original payout).
const COIN_SCALE = 0.22;
if (baseProfile && typeof baseProfile.addMatch === 'function' && !baseProfile._hardCoins) {
  baseProfile._hardCoins = true;
  const orig = baseProfile.addMatch.bind(baseProfile);
  baseProfile.addMatch = function hardCoinsAddMatch(res) {
    const before = this.coins | 0;
    const out = orig(res) || {};
    const gained = Math.max(0, (this.coins | 0) - before);
    const keep = Math.max(0, Math.round(gained * COIN_SCALE));
    const floor = res && res.won ? 12 : 0;
    if (gained > 0) this.coins = before + Math.max(keep, floor);
    if (typeof this.save === 'function') this.save();
    out.coins = Math.max(0, (this.coins | 0) - before);
    return out;
  };
}

export const profile = baseProfile;
export { MAX_TIER, tierCost, PASS_PRICE };
