# Dropzone Royale

A cartoon top-down battle royale that runs entirely in the browser. Forty participants drop from a battle bus onto an 8000 x 8000 island, loot weapons and chests, and fight inside a shrinking storm circle. You play against bots in Solo, Duo or Squad. There is no multiplayer, no accounts and no build step.

This is an original game. It is not a copy of, and is not affiliated with, any other battle royale title or its assets.

## Play

Open `index.html` through any static server, or visit the GitHub Pages build.

```
python3 -m http.server 8000
# then open http://localhost:8000
```

## Controls

| Input | Action |
| --- | --- |
| WASD | Move / steer the parachute |
| Mouse | Aim |
| Left click | Shoot |
| Space | Jump from the bus |
| R | Reload |
| E | Pick up the loot under you, open a chest, hold to revive a teammate |
| 1 / 2 | Swap weapon slot |
| H / J / K | Bandage / shield potion / medkit |
| Esc | Pause |
| M | Mute |

On touch screens the left half of the screen is a movement stick and the right half aims and fires.

## Modes

| Mode | Teams | What you get |
| --- | --- | --- |
| Solo | 40 teams of 1 | No knockouts, no revives |
| Duo | 20 teams of 2 | One ally bot, knockouts and revives |
| Squad | 10 teams of 4 | Three ally bots, knockouts and revives |

Every mode fields 40 participants. Ally bots share your team colour, follow a squad target, revive you when you are down and can be revived by holding E next to them.

## Knockdowns and revives

When a player takes lethal damage while a team mate is still standing, they go down instead of dying. Downed players crawl at 62 px per second, cannot shoot and bleed out over 45 seconds. Holding E next to them for 3.6 seconds brings them back with 50 health. Damage taken while down drains the bleed timer, and a team is eliminated only when every member is down or dead.

## Progression

- Coins and XP are awarded after every match from kills, damage, placement and survival time.
- The battle pass has 30 tiers of coin drops, titles and ten unlockable character skins.
- The shop sells seven more outfits for coins, from 300 up to 1500, and buying one equips it straight away.
- The locker shows every skin from both the pass and the shop, marks what you own and equips your pick, which then appears on the player, the squad panel and the results screen.
- Career totals (matches, wins, kills, best placement) are kept alongside the pass.
- Progress is kept in a small first-party cookie so it survives a reload, with an in-memory fallback when cookies are blocked. Nothing leaves the browser.

## Features

- 40 participants with per-bot drop timing, landmark-aware landing spots, loot runs, strafing, burst fire, healing, cover use, last-known-position tracking and storm rotations.
- Team-aware AI: bots never shoot team mates, share targets through call-outs, break off to revive downed allies, bandage and drink shield potions between fights, and push when an enemy is reloading.
- Battle bus crossing the island on a random route, with a minimap route line and free parachute steering.
- Fourteen weapons (pistol, SMG, Uzi, assault rifle, burst rifle, marksman rifle, LMG, hand cannon, pump shotgun, tactical shotgun, sniper, minigun, rocket launcher, grenade launcher) in four rarity tiers that scale damage.
- Loot on the floor, inside buildings and in golden chests, plus ammo piles, bandages, shield potions and medkits. Ground loot is taken with E, never by walking over it.
- Eleven named landmarks, roughly 120 buildings with interiors, shipping containers, 850+ trees, rocks, three lakes and connecting roads on an 8000 x 8000 island.
- Eight storm phases with increasing damage per second, a live countdown, an on-screen edge glow and a minimap circle.
- Kill feed with knocked and eliminated states, damage numbers, hit flashes, muzzle flashes, explosions, screen shake, squad panel and a results screen that reports coins and XP earned.
- Procedural audio for gunshots, hits, pickups, chests, the storm and the bus.
- Responsive HUD for desktop and mobile, with a debug overlay showing frame rate, bullets and ground loot.

## Project layout

```
index.html        markup, HUD and menu screens
css/style.css     HUD, menu and responsive styling
js/main.js        input, fixed-timestep loop, HUD wiring, debug hooks
js/game.js        match lifecycle, bus, storm, bullets, loot, eliminations
js/world.js       island generation, buildings, spatial grid, collision, line of sight
js/meta.js        profile, coins, skins, battle pass tiers and rewards
js/actors.js      player and bot state, weapons, damage, healing
js/bots.js        bot AI: drop, loot, combat, healing, rotations
js/render.js      chunked terrain, characters, effects, storm, minimap
js/weapons.js     weapon table, rarities, ammo, gun art
js/audio.js       procedural sound engine
js/util.js        maths helpers
```

## Debug hooks

`window.advanceTime(ms)` steps the simulation deterministically and `window.render_game_to_text()` returns the current match state as JSON, which makes automated play-testing straightforward.

## Roadmap

- Weapon wraps and emotes in the locker.
- Throwables and a building system.
- More island layouts and a seeded map picker.
- Weapon skins and emotes in the locker.
- Daily challenges that feed extra coins into the pass.
