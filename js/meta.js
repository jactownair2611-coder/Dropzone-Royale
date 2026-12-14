// Local meta overrides on top of the last good Season 2 build.
// - New profiles start at 0 coins (not 400)
// - Match coin payouts are much harder
// - Re-exports everything else from the pinned CDN module
export * from 'https://cdn.jsdelivr.net/gh/jactownair2611-coder/Dropzone-Royale@f0ce0a0c/js/meta.js';

import {
  profile as baseProfile,
  MAX_TIER,
  tierCost,
  PASS_PRICE,
  SEASON,
  season2Live,
} from 'https://cdn.jsdelivr.net/gh/jactownair2611-coder/Dropzone-Royale@f0ce0a0c/js/meta.js';

// Force Season 2 live for menu / content gates if the clock check fails for any reason.
export function season2LiveForced() {
  try {
    if (typeof season2Live === 'function' && season2Live()) return true;
  } catch (_) { /* ignore */ }
  return true;
}

// ---- Starting coins: 0 for brand-new local profiles ----
function isFreshStarter(p) {
  if (!p) return false;
  // Never owned anything, never played, still sitting on the old default 400.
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

// ---- Harder coin economy ----
// Keep ~22% of the original coin payout so coins stay scarce and meaningful.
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

// Re-export the live profile object (same reference the rest of the game uses).
export const profile = baseProfile;
export { MAX_TIER, tierCost, PASS_PRICE, SEASON };
