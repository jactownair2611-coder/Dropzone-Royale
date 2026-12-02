// Profile, currency, skins and battle pass progression. Stored locally when the
// browser allows it, otherwise kept in memory for the session.

export const SKINS = [
  { id: 'rookie', name: 'Rookie', tier: 0, shirt: '#ff7a3d', pants: '#39415c', skin: '#f7c79a', hair: '#2b1d16', hat: 'cap', hatColor: '#ffd23f' },
  { id: 'mint', name: 'Mint Medic', tier: 2, shirt: '#2ec4b6', pants: '#2f4858', skin: '#e8b083', hair: '#4a2f1e', hat: 'beanie', hatColor: '#fff8e8' },
  { id: 'rooftop', name: 'Rooftop Runner', tier: 4, shirt: '#3fa9f5', pants: '#2b2d42', skin: '#c98d5c', hair: '#1c1c28', hat: 'none', hatColor: '#3fa9f5' },
  { id: 'sunset', name: 'Sunset Scout', tier: 6, shirt: '#ff5d8f', pants: '#5a4a42', skin: '#f2d0b0', hair: '#b33b3b', hat: 'cap', hatColor: '#ff7a3d' },
  { id: 'jungle', name: 'Jungle Ghost', tier: 9, shirt: '#7bc950', pants: '#4a5d23', skin: '#9c6b43', hair: '#2b1d16', hat: 'helmet', hatColor: '#5d6b4a' },
  { id: 'violet', name: 'Violet Vandal', tier: 12, shirt: '#8e6bff', pants: '#3b3b58', skin: '#f7c79a', hair: '#e0c068', hat: 'none', hatColor: '#8e6bff' },
  { id: 'frost', name: 'Frostbite', tier: 16, shirt: '#bfe9ff', pants: '#39415c', skin: '#f2d0b0', hair: '#d9f6ff', hat: 'beanie', hatColor: '#4cc9f0' },
  { id: 'ember', name: 'Ember Chief', tier: 20, shirt: '#ff9f43', pants: '#2b2d42', skin: '#6f4a2f', hair: '#1c1c28', hat: 'helmet', hatColor: '#ff7a3d' },
  { id: 'gold', name: 'Gold Standard', tier: 25, shirt: '#ffd23f', pants: '#4a3d6b', skin: '#e8b083', hair: '#2b1d16', hat: 'cap', hatColor: '#fff8e8' },
  { id: 'shadow', name: 'Shadow Ops', tier: 30, shirt: '#3b3550', pants: '#241b3a', skin: '#c98d5c', hair: '#1c1c28', hat: 'helmet', hatColor: '#2a2233' },
  { id: 'pixel', name: 'Pixel Pal', price: 300, shirt: '#7cf5a0', pants: '#2a3f2f', skin: '#c98d5c', hair: '#1c1c28', hat: 'cap', hatColor: '#f7f7f7' },
  { id: 'dune', name: 'Desert Dune', price: 450, shirt: '#d9a15b', pants: '#6b4f2a', skin: '#9c6b43', hair: '#2b1d16', hat: 'cap', hatColor: '#f2e3c2' },
  { id: 'neon', name: 'Neon Racer', price: 650, shirt: '#ff2e88', pants: '#1b1030', skin: '#f2d0b0', hair: '#f7f7f7', hat: 'none', hatColor: '#ff2e88' },
  { id: 'arctic', name: 'Arctic Wolf', price: 850, shirt: '#dff3ff', pants: '#4b6a8a', skin: '#e8b083', hair: '#d9f6ff', hat: 'beanie', hatColor: '#2f4f6f' },
  { id: 'hazmat', name: 'Hazmat', price: 1000, shirt: '#e8ff5b', pants: '#3b3b2a', skin: '#f7c79a', hair: '#2b1d16', hat: 'helmet', hatColor: '#b8c62a' },
  { id: 'crimson', name: 'Crimson Guard', price: 1250, shirt: '#d7263d', pants: '#2b1d16', skin: '#c98d5c', hair: '#1c1c28', hat: 'helmet', hatColor: '#7a1420' },
  { id: 'midnight', name: 'Midnight Op', price: 1500, shirt: '#1f2740', pants: '#0f1526', skin: '#9c6b43', hair: '#1c1c28', hat: 'helmet', hatColor: '#3b4a7a' },
];

export const TIER_XP = 900;
export const MAX_TIER = 30;

const TIER_REWARDS = (() => {
  const out = [];
  const skinTiers = SKINS.filter((s) => s.tier > 0).map((s) => s.tier);
  for (let t = 1; t <= MAX_TIER; t++) {
    const skin = SKINS.find((s) => s.tier === t);
    if (skin) out.push({ tier: t, type: 'skin', id: skin.id, label: skin.name });
    else if (t % 5 === 0) out.push({ tier: t, type: 'coins', amount: 250, label: '250 coins' });
    else if (t % 3 === 0) out.push({ tier: t, type: 'title', label: ['Rookie', 'Scout', 'Veteran', 'Elite', 'Champion'][Math.min(4, Math.floor(t / 6))] + ' badge' });
    else out.push({ tier: t, type: 'coins', amount: 90, label: '90 coins' });
  }
  return out;
})();

export const PASS = TIER_REWARDS;

export const SHOP_SKINS = SKINS.filter((s) => (s.price || 0) > 0);
export const SKIN_COUNT = SKINS.length;

const SAVE_KEY = 'dropzone-royale-profile-v1';

function defaults() {
  return {
    coins: 400,
    xp: 0,
    matches: 0,
    wins: 0,
    kills: 0,
    damage: 0,
    bestPlace: 40,
    ownedSkins: ['rookie'],
    equipped: 'rookie',
    claimedTiers: 0,
    titles: [],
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
      Object.assign(this, defaults(), JSON.parse(raw));
    } catch (e) { /* corrupt save: keep defaults */ }
  },
  save() {
    writeSave(JSON.stringify({
      coins: this.coins, xp: this.xp, matches: this.matches, wins: this.wins,
      kills: this.kills, damage: this.damage, bestPlace: this.bestPlace,
      ownedSkins: this.ownedSkins, equipped: this.equipped,
      claimedTiers: this.claimedTiers, titles: this.titles,
    }));
  },
  tier() {
    return Math.min(MAX_TIER, Math.floor(this.xp / TIER_XP));
  },
  tierProgress() {
    if (this.tier() >= MAX_TIER) return { into: TIER_XP, need: TIER_XP, pct: 1 };
    const into = this.xp % TIER_XP;
    return { into, need: TIER_XP, pct: into / TIER_XP };
  },
  skin() {
    return SKINS.find((s) => s.id === this.equipped) || SKINS[0];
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
      if (reward.type === 'title') this.titles.push(reward.label);
    }
    return gained;
  },
  addMatch({ kills = 0, damage = 0, place = 40, teams = 40, won = false, seconds = 0 }) {
    const tierBefore = this.tier();
    const placementBonus = won ? 320 : place <= 3 ? 160 : place <= 10 ? 70 : 20;
    const coins = Math.round(kills * 28 + damage / 12 + placementBonus + (won ? 120 : 0));
    const xp = Math.round(kills * 55 + (won ? 600 : place <= 3 ? 300 : place <= 10 ? 140 : 40) + seconds * 0.9);

    this.coins += coins;
    this.xp = Math.min(TIER_XP * MAX_TIER, this.xp + xp);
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
