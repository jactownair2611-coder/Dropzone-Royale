# Dropzone Royale

A cartoon top-down battle royale that runs entirely in the browser. Forty players drop from a battle bus onto a 3200 x 3200 island, loot weapons and chests, and fight inside a shrinking storm circle. You play against 39 bots. There is no multiplayer, no accounts and no build step.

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
| E | Open a chest |
| 1 / 2 | Swap weapon slot |
| H / J / K | Bandage / shield potion / medkit |
| Esc | Pause |
| M | Mute |

On touch screens the left half of the screen is a movement stick and the right half aims and fires.

## Features

- 40 participants: the player plus 39 bots with their own drop timing, landing spots, loot runs, strafing, burst fire, healing and storm rotations.
- Battle bus crossing the island on a random route, with a minimap route line and free parachute steering.
- Six weapons (pistol, SMG, assault rifle, shotgun, sniper, rocket launcher) in four rarity tiers that scale damage.
- Loot on the floor, inside buildings and in golden chests, plus ammo piles, bandages, shield potions and medkits.
- Five named towns, houses with interiors, crates, trees, rocks, a lake and connecting roads.
- Six storm phases with increasing damage per second, a live countdown, an on-screen edge glow and a minimap circle.
- Kill feed, damage numbers, hit flashes, muzzle flashes, explosions, screen shake and a placement screen at the end of the match.
- Procedural audio for gunshots, hits, pickups, chests, the storm and the bus.
- Responsive HUD for desktop and mobile, with a debug overlay showing frame rate, bullets and ground loot.

## Project layout

```
index.html        markup, HUD and menu screens
css/style.css     HUD, menu and responsive styling
js/main.js        input, fixed-timestep loop, HUD wiring, debug hooks
js/game.js        match lifecycle, bus, storm, bullets, loot, eliminations
js/world.js       island generation, buildings, collision, line of sight
js/actors.js      player and bot state, weapons, damage, healing
js/bots.js        bot AI: drop, loot, combat, healing, rotations
js/render.js      world baking, characters, effects, storm, minimap
js/weapons.js     weapon table, rarities, ammo, gun art
js/audio.js       procedural sound engine
js/util.js        maths helpers
```

## Debug hooks

`window.advanceTime(ms)` steps the simulation deterministically and `window.render_game_to_text()` returns the current match state as JSON, which makes automated play-testing straightforward.

## Roadmap

- Squad mode with bot teammates and revives.
- Throwables and a building system.
- More island layouts and a seeded map picker.
- Weapon skins earned from match placements.
