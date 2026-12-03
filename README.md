# Dropzone Royale

A cartoon top-down battle royale that runs entirely in the browser. One hundred participants drop from a battle bus onto an irregular 32,000 x 32,000 island split into seven biomes (meadows, deep forest, frozen peaks, desert, swamp, autumn woods and the Season 1 volcano), loot weapons and chests, chop trees for building material and fight inside a shrinking storm circle. You play against bots in Solo, Duo or Squad. There is no multiplayer, no accounts and no build step.

This is an original game. It is not a copy of, and is not affiliated with, any other battle royale title or its assets.

## Season 1: Lava Flows

- New main menu with a Season 1 banner, news cards and a darker lava theme.
- The Volcano: a new biome on the east side with ash ground, charred trees and lava pools that burn anyone standing in them.
- Magma Keep: a large town around a stone fortress with four gates, corner towers, barracks and a central keep.
- Boss Lava holds the keep with 100 shield and 200 health, a mythic sniper and a mythic pistol. Beat him and he drops both mythic guns, a med kit and ammo. A boss bar appears when you get close.
- Seven guards (100 health, no shield) hold posts around the fortress, call each other in when one is attacked and fall back to their posts. Lava and his guards never count toward the players-left number and do not block a Victory.
- Supply drops: five crates parachute in over the match at spots inside the storm, with a beacon, a landing ring, map markers and a distance readout. Each one holds three gold (legendary) weapons. Bots go for them too.
- Four new weapons: Flamethrower, Heavy Sniper, Drum Shotgun and Cinder SMG.
- New Mythic rarity, only from the boss.
- The battle pass was reset for the season (coins and owned items are kept). Tiers cost more xp and matches pay less, so the pass takes roughly four times as long. Season rewards include the Lava outfit at tier 30, a Fortress Guard outfit, three gliders and two pickaxes.
- Cars cut to 20 to 30 per match. Less ground loot overall, and higher rarities are much rarer (about 2% legendary, 9% epic).
- Bots now hold the trigger on automatic guns: 10 to 22 rounds for assault rifles, 12 to 25 for SMGs, 30 to 60 for the LMG and 40 to 70 for the minigun, with spread that grows during the burst.
- Bot drivers scan ahead with whisker probes and brake, steer around or reverse away from buildings, walls, rocks, trees, water, lava and other cars.

## Play

Open `index.html` through any static server, or visit the GitHub Pages build.

```
python3 -m http.server 8000
# then open http://localhost:8000
```

For online play, run the game server, which also serves the client:

```
npm install
npm start
# then open http://localhost:8130
```

Settings come from environment variables: `PORT` (default 8130), `DATA_DIR` (account storage, default `./data`), `MP_OPEN_AT` (when matchmaking opens, default Friday, December 4, 2026 at 8:30 AM Eastern), `MP_OPEN_NOW=1` to open it immediately and `LOBBY_SECONDS` (how long a lobby waits for more players, default 20). `npm run build` copies the client into `dist/`.

## Online play

- Four game servers (Server 1 to 4), each running up to three matches at once in its own worker thread. The server runs the full simulation at 30 ticks a second and sends each player what is near them 15 times a second, so real players and bots share the same match. Bots fill every match to 100.
- Accounts with a username and password. Your coins, items, pass, rank and challenges save to your account, so you pick up where you left off on any device. A new account starts with whatever progress is already on that device.
- Change your display name at any time from the online screen.
- Friends: add players by name, accept or decline requests and see who is online, in a queue or in a match.
- Parties of up to four friends. Two players can queue Duo or Squad, three or four play Squad, and the party leader picks the server and mode. Teams with fewer than the full number of players are filled with bot team mates.
- Casual and Ranked queues for Solo, Duo and Squad.
- A player who disconnects or goes quiet for 25 seconds is handed over to a bot until they come back.
- Progress is reported by the client, so this is built for playing with friends rather than as a cheat-proof competitive ladder.

## Controls

| Input | Action |
| --- | --- |
| WASD | Move, steer the parachute, or drive a car |
| Mouse | Aim |
| Left click | Shoot, or swing the pickaxe when it is equipped |
| Space | Jump from the bus |
| R | Reload |
| E | Pick up the loot under you, open a chest, enter or leave a car, hold to revive a teammate |
| 1 - 5 | Select a weapon slot |
| 6 | Equip the pickaxe |
| Q | Drop the equipped gun |
| F | Enter or leave build mode (click places a wall at the cursor) |
| H | Use a med kit from the stack |
| G | Ping the spot under your cursor for your squad |
| Tab (hold) | Full island map with storm ring, bus route, squad markers and pings |
| Esc | Pause |
| M | Mute |

On touch screens the left half of the screen is a movement stick and the right half aims and fires.

## Modes

| Mode | Teams | What you get |
| --- | --- | --- |
| Solo | 100 teams of 1 | No knockouts, no revives |
| Duo | 50 duos | One ally bot, knockouts and revives |
| Squad | 25 squads of 4 | Three ally bots, knockouts and revives |

Every mode fields 100 participants. Ally bots share your team colour, follow a squad target, revive you when you are down and can be revived by holding E next to them. Every squad in the match, yours and the enemy ones, runs the same teamwork code.

## Knockdowns and revives

When a player takes lethal damage while a team mate is still standing, they go down instead of dying. Downed players crawl at 62 px per second, cannot shoot and bleed out over 45 seconds. Holding E next to them for 3.6 seconds brings them back with 50 health. Damage taken while down drains the bleed timer, and a team is eliminated only when every member is down or dead.

## Inventory and building

- Five weapon slots, switched with 1 to 5. Walking over loot never picks it up; E takes the item under you.
- One med kit type replaces bandages, shield potions and med kits. Kits stack up to eight and each one restores 45 health and 25 shield over 2.8 seconds.
- Press 6 for the pickaxe. Three swings fell a tree and give 30 wood.
- Press F to enter build mode. The ghost wall follows your cursor (up to about 230 px away) and turns to face the way you are aiming, so walls go down at any angle. Click to spend 25 wood on a 320 health wall. The ghost turns red when trees, rocks or buildings are in the way. Press F again, or 1 to 6, to go back to your weapons.
- Bullets, explosions and cars damage walls, and walls break when their health runs out. Bots build at any angle too.
- Q drops the equipped gun so a team mate can take it.
- Hold Tab for the full island map: terrain, storm ring, bus route, landmark names, squad markers, your arrow and active pings. It pauses nothing and closes on release.
- G marks the ground under your cursor. The mark shows on the minimap, in the world and on the full map for nine seconds, and your squad walks to it. A knocked team mate drops a red danger ping automatically.

## Squad behaviour

- Every squad picks its leader at random when the match starts, and the player is only the leader some of the time. The squad panel marks whoever currently leads with a Lead tag.
- Leaders keep the squad together: followers hold formation behind them, body-block toward a threat while a mate heals or revives, and never chase a fight far from the squad.
- A bot leading your squad plans its moves around you, so the squad cannot wander off and leave you behind.
- Squads of the same team land in a cluster around their first member, and anyone stranded more than 820 px from the leader walks back before doing anything else.
- They carry spare guns to a team mate with an empty slot, hand over a med kit when a team mate is hurt and out of kits, and pick up kits themselves.
- Bots switch weapons by range before firing, so a shotgun comes out in a building and a marksman rifle at distance.
- Bots chop trees, build cover while healing and under fire, revive downed team mates and rotate with the storm.
- Gear first: after landing, bots look for guns, ammo, wood, chests and supply drops before they go hunting. Bots that are not geared up only fight when someone threatens them or a team mate.
- Boss rush: at the start of each match a few teams jump near the closest point of the bus route and glide to the volcano fortress to take on Lava for the mythic guns. Once Lava is down, nearby bots go after the mythic drops.
- Smooth aim: bot aim follows a spring with a little sway and lead, so it tracks instead of snapping. Idle bots look around.
- Combat loop: bots fight, peek from cover, hide to reload or heal, then pop back out. When low on health they build or run.
- Natural squads: each ally picks a loose spot near the leader that changes every few seconds, lingers, wanders and only jogs to catch up when it falls behind.
- Storm and buildings: bots plan rotations early, leave through doorways and fortress gates instead of getting stuck on walls, and break free when they are stuck.
- Four skill tiers (Recruit, Regular, Veteran, Elite) change accuracy, reaction time, damage, aggression and sight range. Squads roll Regular to Elite, enemies can be any tier.
- Bots wear skins, gliders and pickaxes from the same pools the player can buy and equip.

## Progression

- Coins and XP are awarded after every match from kills, damage, placement and survival time.
- The Season 1 battle pass has 30 tiers with two reward paths. The free path is open to everyone. The premium path costs 1800 coins, holds the outfits, gliders and pickaxes and ends with the Lava outfit, and buying it pays out every premium tier you have already reached. Each tier costs more xp than the last.
- The shop sells seven outfits (300 to 1500), four gliders (250 to 1400) and four pickaxes (200 to 1200). Buying equips the item straight away.
- The locker has Outfits, Gliders and Pickaxes tabs, shows every skin and item from both the pass and the shop, marks what you own and equips your pick. The outfit appears on the player, the squad panel and the results screen, and the glider and pickaxe appear in the air and in hand.
- Career totals (matches, wins, kills, best placement) are kept alongside the pass.
- Progress is kept in local storage (with a cookie and in-memory fallback) so it survives a reload. When you sign in online it also saves to your account.

## Ranked

- Ranked versions of Solo, Duo and Squad, offline against bots or online. Bots in ranked matches play a little sharper as your rank goes up.
- 17 ranks: Rookie, Bronze, Silver I and II, Gold I and II, Diamond I to III, Ruby I to III, Unreal I and II, Godly I and II and Crystal. Placement, eliminations and daily challenges earn rank xp.
- A ranked win gives you the gold Victory Crown, shown above your head in matches. Winning again while wearing it is a Crown Victory worth +300 rank xp and +200 xp, which also counts toward your battle pass. Losing a match drops the crown. A few bots wear crowns too.
- Every rank unlocks crystal gear: outfits, gliders and pickaxes with a sparkle, plus coins. Reaching Crystal unlocks the Champion Crystal outfit and Champion Crystal Pick.

## Daily challenges

- Four quest givers stand around the island in every match, each marked with a ! on the map. Walk up and press E to take their three challenges.
- 12 challenges a day, such as eliminating players with an SMG, finding a legendary sniper, chopping trees, landing in a biome, searching supply drops or beating fortress guards. They change every day at midnight local time.
- Completed challenges pay rank xp, and progress carries across matches until the reset.

## Features

- 100 participants with per-bot drop timing, landmark-aware landing spots, loot runs, strafing, burst fire, healing, cover use, last-known-position tracking and storm rotations.
- Squad pings: a fresh player ping becomes the walking goal for every team mate that has a gun, ahead of looting but behind a live fight, and danger pings come from knocked allies.
- Team-aware AI: bots never shoot team mates, share targets through call-outs, break off to revive downed allies, heal between fights, build cover, chop wood, swap guns by range and push when an enemy is reloading.
- Battle bus crossing the island on a random route over land and sea, with a minimap route line and free parachute steering.
- 20 to 30 drivable cars per match, spread along the roads and around the landmarks: sedan, pickup, buggy, van and sport, with two or four seats, a speed and hull bar on the HUD, and damage that ends in a burning wreck that hurts everyone nearby. Anyone in the car can shoot out of it, drivers included.
- Squads use the cars too: bots take the wheel, carry a team mate or three to a far landmark, promote a passenger when the driver is knocked, then park and fight. A car that grinds to a halt is abandoned.
- Eighteen weapons (pistol, SMG, Uzi, Cinder SMG, assault rifle, burst rifle, marksman rifle, LMG, hand cannon, pump shotgun, tactical shotgun, drum shotgun, sniper, heavy sniper, minigun, flamethrower, rocket launcher, grenade launcher) in five rarity tiers that scale damage, with Mythic only from the boss.
- Loot on the floor, inside buildings and in golden chests, plus ammo piles and stackable med kits. Ground loot is taken with E, never by walking over it.
- 43 named landmarks, about 450 buildings with interiors, shipping containers, trees, rocks, lakes, lava pools and connecting roads on an irregular 32,000 x 32,000 island split into seven biomes (meadows, deep forest, frozen peaks, desert, swamp, autumn woods and volcano): a generated coastline of bays, peninsulas and a sandy shore, with deep water beyond it that nobody can enter.
- Eight storm phases scaled to the island with increasing damage per second, a live countdown, an on-screen edge glow and a minimap circle.
- Kill feed with knocked and eliminated states, damage numbers, hit flashes, muzzle flashes, explosions, screen shake, squad panel and a results screen that reports coins and XP earned.
- Procedural audio for gunshots, hits, pickups, chests, the storm and the bus.
- Responsive HUD for desktop and mobile with five weapon slots, a pickaxe slot, med kit count and wood count, plus a debug overlay showing frame rate, bullets and ground loot.

## Project layout

```
index.html        markup, HUD and menu screens
css/style.css     HUD, menu and responsive styling
js/main.js        input, fixed-timestep loop, HUD wiring, debug hooks
js/game.js        match lifecycle, bus, storm, bullets, loot, eliminations
js/cars.js        car types, driving physics, seats, damage and wrecks
js/world.js       island generation, buildings, spatial grid, collision, line of sight
js/meta.js        profile, coins, skins, gliders, pickaxes, battle pass tracks, ranks and rewards
js/challenges.js  quest givers and the daily challenge generator
js/control.js     shared player input and actions, used by the browser and the server
js/net.js         accounts, friends, parties and the online match client
js/actors.js      player and bot state, weapons, damage, healing
js/bots.js        bot AI: drop, squad cohesion, looting, gifting, combat, building, rotations
js/render.js      chunked terrain, characters, effects, storm, minimap
js/weapons.js     weapon table, rarities, ammo, gun art
js/audio.js       procedural sound engine
js/util.js        maths helpers
server/index.js   accounts, friends, parties, matchmaking and the WebSocket gateway
server/sim.js     authoritative match simulation, one worker per server
server/build.js   copies the client into dist/
```

## Debug hooks

`window.advanceTime(ms)` steps the simulation deterministically and `window.render_game_to_text()` returns the current match state as JSON, which makes automated play-testing straightforward.

## Roadmap

- Weapon wraps and emotes in the locker.
- Throwables and wall upgrades.
- More island layouts and a seeded map picker.
- Weapon skins and emotes in the locker.
