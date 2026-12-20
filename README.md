# SCRAPWAR

A first-person co-op mech shooter for up to six friends. You pilot a junkyard mech from its cockpit, hold out against endless, ever harder waves of enemy mechs and bosses, rip upgrades and rare weapons off the wrecks to bolt onto your own machine, and pick up cars to hide behind or hurl.

**Play:** https://ethanlittlefield3-tech.github.io/scrapwar/

No accounts and no installs. Best on a laptop with a mouse, in Chrome, Edge or Firefox.

## Playing with friends

1. One person opens the link, builds a mech, and presses **Host co-op room**. They get a 5-letter room code.
2. Everyone else opens the same link, types the code and presses **Join** (or the host sends the invite link, which fills in the code).
3. In the lobby everyone presses **Ready up**. When the whole crew is ready a 5-second countdown starts the match (anyone can cancel their ready to stop it). The host can also press **Start now**.

The host picks the match options in the lobby and everyone sees them: the **weather** (random, dusk, night, dust storm or morning), the **difficulty** for Waves (Relaxed, Normal or Brutal: fewer or more enemies, softer or harder hits), the **match length** for Versus (10, 20 or 30 minutes), the Versus **objective** and **score limit**, and the **Titan's armor** (x0.75 to x2). Solo runs use the weather and difficulty set under **Solo match** in the garage.

The lobby has a short text chat and quick emotes (Ready!, Wait, GG, Let's go). In a match, press **Z** or the middle mouse button (d-pad right on a controller) to ping what you aim at for the whole crew: an enemy, a car, a part, a downed crewmate, or a spot on the ground. The ping shows in the world, on the compass and on the radar. Hold the ping key for the quick-chat wheel, or press **1** to **4**: Need help! (also pings where you are), On my way, Fall back, Nice one!

The host's browser runs the match, so pick the person with the best connection. If the host leaves, the match ends. Talk on Discord or a call: there is no voice chat.

## Modes

- **Waves** (default): hold out together against endless waves that keep getting harder, with a Juggernaut every fifth wave. Each pilot can be rebooted once by a crewmate holding E next to them (a second down scraps you, and you watch your crew), and everyone is patched up between waves.
  - **The enemies**: Scrappers rush in and blow up when their arms are gone, Gunners strafe and fire, Bruisers carry cars as shields and hurl them, Lancers paint you with a red laser before their rail shot. From wave 4 **Drone swarms** of 3 to 6 small flyers orbit you, zap, and dive in to peck after a beep and a flashing eye: splash, scatter and flame shred them. From wave 6 **Mortar Walkers** hang back and lob shells from the tube on their back: a red circle on the ground shows where each lands, about two seconds ahead, so keep moving.
  - **Elites** show up from wave 6, more every wave, each with a glowing ring at its feet, a halo and a name tag in its color, and a sound as it drops in. **Armored** (steel blue): plates take 55% off every hit except on the bare, framed vent. **Berserker** (red): faster, spiked, rears back and roars, then lunges and knocks you back. **Shielded** (blue): a frontal energy shield soaks everything from the front until it breaks (it comes back at half after 9 s), so flank it or break it; flamers, arcs and hammers are blocked from the front too. **Volatile** (amber): blows up a beat after it dies, with a blinking ring around the blast, and takes its friends with it. **Repairer** (green): a cross on its back and a green circle around it; it mends every enemy inside, and hurt enemies fall back to it. Past wave 16 an elite can carry two.
  - **Late waves get meaner, not just longer**: the count grows slower after wave 9 while enemy damage keeps climbing, and from wave 5 a growing share of enemies swing wide and come at the crew from the sides, single out a pilot who is hurt or cut off from the crew, close in on a pilot low on armor, and fire a little faster and straighter (all capped by wave 16).
  - **Wave events**, announced with a banner: **Blackout** (the lamps die and the sky goes black: watch for visors), **Scrap Rain** (scrap falls near the crew all wave, and kills drop more), **Elite Pack** (fewer enemies, every one elite), **Drone Swarm** (three extra swarms), and on every tenth wave a Juggernaut variant: the **Warlord** (with a shielded escort) or **Twin Juggernauts**.
  - **Magnet storm** (a wave event from wave 4): a siren, a banner and a tall blue marker on open ground. 5 seconds later every loose prop on the map (not one a pilot or an enemy holds, not an airdrop still falling) is dragged there over 5 seconds into a swirling ball of junk, and mechs within 25 m are pulled toward it. Then it bursts: the junk flies out as thrown props, hurting whatever it hits (a pilot takes 40%), and a shock wave hits enemies under it. Everything comes back to rest on the ground.
  - **Hacked crewmate** (waves 8, 18, 28 and so on, with 2 or more pilots standing): "SIGNAL BREACH" names a pilot (never the same one twice in a row), and 4 seconds later their mech is hijacked: 1.8 times as big, red and glitching, with a red shield on the boss bar (4000 for each crewmate at wave 8, 6% more each wave after). A small escort drops in with it. The hacked pilot hunts the crew: their shots hurt the crew (and only the crew), enemies leave them alone, and they cannot bolt on parts, reboot anyone or open airdrops. The crew drains the shield (the vent takes 50% more); at zero the hack breaks, the pilot is back at normal size with their own parts, fully repaired, and the mech bursts into boss loot. The wave ends when the escort is scrapped too. If the whole crew goes down the match is over; if the hacked pilot leaves, the wave goes on as a normal one. The results name the **Best Traitor**: the most damage dealt while hacked.
- **Versus Scrapyard**: the host switches the mode in the lobby. Free-for-all, a 20-minute match (or 10 or 30, the host's pick), most points wins, and every kill drops an upgrade kit for the victim's best legs or core and leaves their wreck, arms and all (see **Frankenmech** below).
- **Team Scrap**: two teams, **EMBER** (orange) and **VOLT** (green), balanced as pilots join. In the lobby each pilot can switch with the button in the other team's column (the last pilot of a team stays, so no team is ever empty). No friendly fire of any kind: shots pass through teammates, and splash, thrown cars, fire and a hazard a teammate set off do nothing to them. Teammates wear their team's color as a lit band, shoulder bars and a ring at the feet, and show in it on name tags, compass and radar. Teams start at opposite ends, and you come back near a teammate and clear of the enemy. Works with 2 to 6 pilots, uneven teams too.
- **Versus options** (Scrapyard and Team Scrap, not Titan), set by the host:
  - **Objective**: *Kills only*, or **Hold the core**: a glowing ring 9 m across with a beam over it. A pilot (or a team) alone in it scores a point every 3 seconds; if rivals are in it together, nobody scores. It moves every 90 seconds, with a 10-second warning that marks the next spot. The compass and radar show it in its holder's color, and the HUD says who holds it and when it moves.
  - **Score limit**: off, or first to 15, 25 or 40 points. The clock still ends the match too.
- **In every Scrapyard and Team Scrap match**:
  - A live scoreboard sits under the clock: the top 3 and you, or the two team bars. **Tab** lists every pilot with points, scraps and downs.
  - **Bounty**: a pilot on a 3 streak has a bounty on them: marked on compass, radar and name tag, and worth 2 points instead of 1. The feed calls out streaks of 3, 5 and 7.
  - **Spawn shield**: 3 seconds after you come back nothing hurts you; firing, bashing or throwing drops it early. Others see a pale shell around you.
  - While you are scrapped a card shows who did it, with what, how much core they had left and the seconds until you are back.
  - **Sudden death**: if the clock runs out on a tie, the first pilot or team to take the lead wins. Still tied after 2 minutes is a draw.
  - The results show the winner (EMBER WINS, VOLT WINS or the pilot), the scoreboard best first, and the MVP.
  - **Frankenmech**: a scrapped mech's wreck lies where it fell for 20 seconds, an orange ring and beam over it, with the arms it still had: the very weapons, with their Mk, mods and, for a special or super weapon, the shots left. Hold E by it for 1.2 seconds to rip one off onto your arm (G picks the other arm, as with parts on the ground): "Rip Rail Laser Mk II off Vesta". The better arm comes off first, the second rip takes the other, then it is empty. Whoever scored the kill has 4 seconds of dibs, and in Team Scrap only enemy wrecks can be ripped. The HUD marks a stolen arm "Rail Laser Mk II · from Vesta", and a kill with it reads "Kip's stolen Rail Laser scrapped Rook". The scrapped pilot comes back with their garage loadout. The host checks every rip: the wreck, the distance, the arm, the dibs and the hold.
  - **Magnet storm**: about 2 to 3 minutes in, and every 3.5 to 4.5 minutes after, the same storm as in Waves: the junk ball bursts as thrown props that hurt everyone (a storm kill scores for nobody).
- **Versus Titan**: one pilot is a giant Titan with five times the armor. Scrap the Titan for 3 points and you become it.
- **Junk King** (2 to 6 players): one player is the **King**. He has no mech: he watches the yard from above and spends **scrap** on enemies, strikes and hazards. Everyone else is the **crew**, in their mechs, under the co-op rules (one reboot each, fresh salvage in the middle every 90 seconds, patched up 25% when it lands). The crew wins by surviving the clock (20 minutes, or 10 or 30, the host's pick); the King wins the moment every crew mech is down.
  - **Who is King**: the lobby has a King slot. The host holds it by default; anyone can press **Claim the crown** while it is free or only held by default, and **Step down** to give it back. A match needs at least 2 players.
  - **Scrap**: the King starts with 60 and earns more every second, faster with a bigger crew and faster as the match goes on, plus 12 every time a crew mech goes down (300 at most). The first 8 seconds the yard is closed.
  - **Cards** (cost in scrap, cooldown in seconds): **1** Scrappers 14 / 5 (3 of them, 4 for a crew of 3 or more), **2** Gunner 18 / 4, **3** Lancer 24 / 7, **4** Bruiser 32 / 9, **5** Drone swarm 26 / 12 (3 to 6 drones), **6** Mortar walker 34 / 14, **7** Juggernaut 170 / 150 (locked for the first 4 minutes, 2:30 in a 10-minute match), **8** Mortar strike 22 / 9 (three shells, a red ring 2 seconds ahead), **9** Car rain 24 / 14, **0** Hazard 28 / 12 (sets off the press, the pit, the crane's magnet or the gate, whichever is under the pointer, if its console is ready), **B** Blackout 45 / 80 (lights out for 20 seconds). **Elite** (E) makes the next drop an elite for 1.6 times the price.
  - **Where**: units drop on open ground inside the yard, never within 16 m of a crew mech (red rings show it while a unit card is up), and never more than the co-op cap of enemies at once. The ring under the pointer is red when a spot will not do, and the line above the cards says why. The host checks every card again.
  - **The crew sees** a purple ring and a line in the feed where each drop lands, red rings for strikes, and the clock and the King's name at the top. Tab lists the King on top, marked KING. The King has no blip and nothing can target him.
  - **The King's controls**: mouse: pick a card (or press its key), click the ground, right-click or Esc to cancel, Shift to keep the card; WASD, arrows or a drag pan, the wheel zooms, Space jumps to the crew, the map in the corner moves the view. Controller: LB and RB pick a card, A places it at the reticle in the middle, B cancels, Y Elite, X finds the crew, d-pad up Blackout, left stick pans, triggers zoom. Touch: tap a card, then the ground; drag to pan, pinch to zoom.
  - If the King leaves, the match goes on and a director spends his scrap for him.
  - The results say KING WINS or CREW SURVIVES, with the King's numbers (mechs dropped, damage to the crew, downs caused, scrap spent) and the crew's awards and table.

## Co-op extras: the repair drone and the salvage draft

**Repair drone.** In Waves with two or more pilots, a pilot who is scrapped for good (second down) launches a small repair drone above the wreck about 3 seconds later, as long as someone is still standing. It flies anywhere in the yard below a ceiling and bumps into walls. Its beam (fire 1) patches the most damaged part of a crewmate within about 14 m by 4% a second, drawing on a beam charge that refills when you let go; held on a downed crewmate who still has their reboot, it reboots them in about 5 seconds of beam. Its mark (fire 2) tags the enemy under the crosshair for 6 seconds: everyone sees it in magenta and the crew does 15% more damage to it (5-second cooldown). The drone has a thin hull: enemy blasts and flying drones can shoot it down, and it rebuilds after 12 seconds. Everyone sees it with its pilot's name tag. It picks up nothing, and it does not keep the run going: when every mech is down, the run ends. The pilot who patched the most earns **Guardian Angel** on the results.

| | Keyboard and mouse | Controller | Touch |
| --- | --- | --- | --- |
| Fly | WASD, look with the mouse | Left stick, right stick | Stick, drag on the right |
| Up / down | Space or Shift / V or Ctrl | A / B | UP / DOWN |
| Beam / mark | Left click / right click | LT / RT | BEAM / MARK |
| Free camera | C | D-pad up | CAM |

**Salvage draft.** After waves 3, 6, 9 and so on, the wave-clear scrap is replaced by a draft: one card more than there are standing pilots (at least 3, at most 7), drawn from the same drops as the yard (Mk kits, mods that fit the crew, field weapons, from wave 6 elite parts, sometimes a full repair) and growing with the wave. Pilots pick one card each, fewest scraps first, 10 seconds a pick; when time runs out the best fit is taken for you. A card goes on exactly like the same drop in the yard, and an arm card lets you choose the left or the right arm. The cards nobody took drop in the yard, and the next wave starts about 8 seconds after the draft. Solo, it is 1 of 3. Scrapped pilots watch; a pilot who leaves is skipped. Keyboard: 1 to 7 selects a card and the same number again takes it, arrows move, G switches arm, E or Enter takes; you can also click. Controller: d-pad left and right move, Y switches arm, A takes. Touch: tap a card, then TAKE or LEFT ARM / RIGHT ARM.

## Learning to play

The first time you press **Play solo**, a short training walks you through moving, looking, firing each arm, lifting and throwing a car, bolting on a part, venting heat, Overdrive and a hazard console. Each step ticks off when you do it, with the key (or controller button) to press, and the first wave waits a little longer. Pause and press **Skip training** to stop it. The **Training** button in the garage runs it again, and holds the first wave until you finish. **How to play** in the garage has the short version.

## Sound

Settings has a small mixer: master, effects, music and interface. Far-off gunfire and explosions are quieter, muffled and panned to the side they come from. The music stays in the background: a calm loop between waves, drums when a wave drops, a heavier line when a Juggernaut or the Titan is near, and short cues when a wave is cleared and when the match ends. Low on armor, one warning beep and then a soft heartbeat.

## Garage

Every part is open from the start. Pick a **class** for a ready-made loadout and its small perk, then change any part you like: the perk stays with the class.

| Class | Loadout | Perk |
| --- | --- | --- |
| Assault | Autocannon, Rocket Pod, Strider Legs, Cold Reactor | Weapons run 15% cooler |
| Brawler | Wrecking Hammer, Flamer, Sprinter Legs, Overclock Core | Hammer and bash hit 20% harder |
| Sniper | Autocannon, Rail Laser, Hopper Jets, Cold Reactor | +20% damage on hits past 40 m |
| Tank | Riot Shield, Rocket Pod, Tread Walker, Bulwark Core | Takes 10% less damage |
| Scout | Grapple Hook, Autocannon, Hover Skids, Overclock Core | Boost recharges 30% faster |
| Engineer | Arc Coil, Scatter Cannon, Strider Legs, Patch Core | Bolts on parts and reboots twice as fast |

Each part shows bars for what it does, and the loadout card adds them up: firepower, range, armor, speed, jump, and how long you can fire both arms before overheating. Paint with a preset or pick any color. Cycling a part shows what changes against the one it replaces, in green and red.

The look is all free and everyone in the room sees it: a paint and a trim color (presets or any color), a pattern (hazard, camo, digital, rust-worn, chevrons), the visor glow, a decal and where it sits, and a cockpit trinket (a bobblehead, fuzzy dice, a plushie or a hula dancer) that sways on your dash as you walk, turn and take hits. Drag the mech (or push the right stick) to turn it on its pedestal. Randomize the look or everything, and save up to three named presets in this browser.

Settings add an enemy color for colorblind pilots (magenta or white instead of red), a HUD size, screen shake on or off, and floating damage numbers on or off.

New parts: the **Flamer** (a short cone that hits everything in front), the **Arc Coil** (lightning that jumps to two more enemies), the **Riot Shield** (hold its fire button to raise it; it blocks 80% of hits from the front and can be shot off), **Hover Skids** (fast, glide and drift, Shift boosts) and the **Patch Core** (slowly repairs every standing limb when you are out of fire).

Each leg type handles differently: treads build speed slowly and coast, sprinters start and stop on a dime, hover skids drift. Settings has mouse speed, invert mouse Y and field of view.

## Scavenging: upgrades, mods and field weapons

The garage already lets you pick any part, so the scrap in the yard gives you what the garage can't: upgrades to the parts you carry, rare elite parts and limited-shot special weapons. Hold E on a glowing drop to take it; the prompt says exactly what you get, which part it goes on (G picks the other arm) and which stats move, or why it can't go on.

| Drop | Looks like | What it does |
| --- | --- | --- |
| **Mk kit** | A crate with cyan chevrons | Raises one part a Mk: Mk II, then Mk III (the cap). Per Mk: arms +15% damage, 5% faster fire, 12% less heat, +12% armor; legs +5% speed and jump, +15% armor; core +15% armor, +10% heat sink, +12% cooling. It goes on the arm with the lower Mk unless you press G |
| **Mod kit** | A canister with green rings | One effect on one part, 2 mods per part at most. Weapon mods: Extra Pellets (Scatter, +3 pellets), Twin-Feed (Autocannon, 35% faster), Splash+ (Rockets, +50% blast, +10% dmg), Charge Capacitor (Rail, +35% dmg, pierces 5 deep), Fork Coil (Arc, jumps to 2 more), Napalm Mix (Flamer), Heavy Head (Hammer), Fast Reel (Grapple), Brace Struts (Shield, blocks 92%). Any heating weapon: Coolant (-35% heat). Any part: Reinforced Plating (+25% armor). Legs: Servo Boost. Core: Overdrive Cell (Overdrive charges 50% faster), Heat Sink |
| **Salvage** | A crate with a green cross | Patches every limb 30% |
| **Elite part** | A part under a tall beam in its Mk color | A whole part that comes Mk II with a mod built in. Elites drop them 4 times in 10, the Juggernaut and every airdrop drop one |
| **Special weapon** | A weapon under a beacon in its own color | A limited-shot arm weapon found only in the field (below) |

Plain part swaps are rare now: a drop is a whole stock part only 1 time in 7 for a shot-off arm and 1 in 10 for a kill. The mod kits that drop are ones someone in the crew can use (a Scatter drops Extra Pellets when somebody has a Scatter). Between waves the scrap near the crew is Mk kits, mod kits and salvage.

Upgrades stay with you between waves. They go when that limb is shot off, when you bolt a different part into that slot, or when your mech goes down (Versus: when you are scrapped). A Mk kit or mod also fully repairs the part it goes on. Your cockpit arm shows a glowing band per Mk (cyan Mk II, orange Mk III) and a green stud per mod; other pilots see the same bands on your shoulders, hips and chest, and your Mk on your name tag. The HUD shows the weapon as "Autocannon Mk III ●●" and the legs and core the same way in the limb readout.

Your client applies its own upgrades and tells the host, which checks them: an unknown tier counts as stock, mods have to fit the part and there are at most 2, and a kit that doesn't fit the part you carry stays on the ground. Rockets fly with the host's checked copy of your upgrades.

### Special weapons (field only)

They work like the super weapons below: their own shots instead of heat, an ammo readout, and when the last shot is gone the weapon falls off and the arm goes back to the part it replaced, upgrades and all. They come from airdrops (one in every crate), now and then from an elite (12%) or a big enemy (3%), rarely from anything else, at most two lying around and two from kills a wave.

| Special weapon | Shots | What it does |
| --- | --- | --- |
| Gauss Shotgun | 10 | 8 magnetic slugs × 18 damage that punch through one mech and shove what they hit |
| Harpoon Gun | 8 | Spears a target for 70 and reels it in: enemies are pulled toward you, cars and barrels yanked over; the Juggernaut is too heavy, so you are reeled to it, and a wall pulls you across |
| Shock Launcher | 6 | Lobs a grenade onto the crosshair: a 9 m blast that stops every enemy in it dead for 2.5 s (the Juggernaut for half that) and fizzles a charging rail shot |

## Super weapons

Bosses drop unique arm weapons you cannot pick in the garage. They run on their own shots instead of heat, and when the last shot is gone the weapon falls off and the arm goes back to the part it replaced. A super weapon pickup glows in its own color under a beam you can see across the map, shows on the radar, and lies there for two and a half minutes.

| Super weapon | Dropped by | Shots | What it does |
| --- | --- | --- | --- |
| Juggernaut Cannon | The Juggernaut (first, third, fifth...) | 10 | Half-second charge, then a 210-damage beam that goes through every enemy and prop in line until a wall stops it, and knocks them back |
| Siege Mortar | The Juggernaut (second, fourth...) | 12 | Lobs a shell onto whatever the crosshair is on (a ring marks the spot): 170 damage and a 12 m blast |
| Titan Fist | A dethroned Titan (Versus Titan) | 8 | Rocket punch: lunges about 9 m and smashes everything in a wide arc for 240, sending them flying |

The Titan cannot use super weapons. A pilot who is scrapped in Versus, or scrapped for good in Waves, drops the super weapon they carried with the shots it had left.

## Maps

Three maps. The host picks one in the lobby next to the weather (or **Random**), everyone sees the pick, and it holds for Waves and both Versus modes. A solo run uses the map set under **Solo match** in the garage. Training is always in the Scrapyard.

- **The Scrapyard**: the original, described below. Big, a junkyard and a clean district.
- **The Foundry**: small and close. A smelting hall at night, lit by its own fire, with a channel of molten slag across the middle and three bridges over it. Anything in the slag burns, and the **Flood** console makes it surge over the banks. On the north bank a **stamping press** (console: Slam) and a catwalk along the furnaces, on the south bank a **ladle crane** (console: Drop) and a casting gantry. Four jump pads: two throw you across the slag, two up onto the catwalk and the gantry. Slag heaps, ingot stacks, containers, sheet walls and fences for cover, and lamp and signal posts that topple.
- **The Drydock**: big and open, white steel and cyan under work lights. A half-built ship's hull on stands fills the middle: fight round it, under it between the keel blocks, or on its deck, up two gangways or off five jump pads. Long sight lines down the aprons, container canyons in the west and north, two gantry cranes over the hull. In the north-east a **thruster test stand**: its scorched strip burns whoever stands in it, and the **Fire** console lights the engine and washes the whole strip. A **plate press** (Slam) and a **magnet crane** (Drop) stand on the south apron. Enemies walk under the hull, but a Juggernaut is too tall and goes round by the bow or the stern.

Each map has its own start points for Versus, landmarks for callouts and pings, radar outline and enemy drop zones. A map is one entry in `MAPS` (`src/data.js` for the yard's, `src/maps.js` for the other two) and a function that builds it.

## The yard

The Scrapyard is one big map: the gritty junkyard in the west and middle, and a clean district of light panels and teal strips through three gates in the east wall, with a plaza and two towers. Stacks of blocks there come down when you break the bottom ones or throw a car into them.

- **Compactor** (west): red beacons and an alarm, then the press slams. Anything under it is crushed. Lure enemies in.
- **Magnet crane** (west): picks up cars and wrecks and drops them on enemies (or on rival pilots in Versus). Shoot the magnet to drop its load early. It drags nearby mechs toward it when it comes down.
- **Molten pit** (south): burns anything standing in it and melts anything thrown in. Knock enemies into it.
- **Hazard consoles**: a striped console stands by each hazard, its screen lit in the hazard's color. Hold E at it to set the hazard off now: **SLAM** brings the press down in a second and a half, **DROP** sends the crane at full speed to where you aim (onto the enemy or rival nearest that spot) and slams its load down, grabbing the nearest metal first if it holds nothing, and **ERUPT** sprays slag over the rim for a few seconds, burning everything within about 5 m of the pit and leaving fire on both sides. The kill is yours. The bar on the screen fills as it recharges (SLAM 40 s, DROP 30 s, ERUPT 45 s), and the lamp blinks when it is ready. Works in Versus too.
- **Fuel depots**: red gas tanks packed with barrels around the yard. Shoot a tank and it vents and rockets away from you, then blows up big wherever it hits. Barrels, tanks and wrecks leave a fire puddle when they blow. The fire burns legs, and cooks off any barrel or tank in it, so one shot can set off a whole depot.
- **Burning wrecks**: a car, van or wreck that has taken a beating catches fire. It burns for about 3 seconds and then explodes, so throw it while it burns.
- **Breakable walls**: chain-link fences and rusted sheet-metal walls in the yard, glass storefront panels in the district, every other single container in the old yard's ring and four panels of the district's dividing wall can all be broken. Bullets chew through fences, sheet metal and glass (glass goes in a couple of shots, so it hides you but doesn't protect you). Containers and the district wall shrug off bullets: blow them open with explosions (rockets, mortar shells, a fuel depot going up), the Wrecking Hammer, a thrown car or a sprinter dash. Each piece dents and darkens before it goes, then bursts into chunks thrown away from the hit and leaves a hole you can shoot and walk through (containers and wall panels leave a crushed wreck you walk over). A hole in the district wall is a new way through for everyone: enemies use it too. Enemies that get stuck on a wall bash through it, and the Juggernaut and the Titan walk straight through.
- **Toppling posts and billboards**: the yard's lamp posts, the district's light posts and two billboards on legs fall over when their base is shot, blasted, rammed or hit by a thrown car. They fall away from what hit them and crush the mechs (and cars and walls) under them: the kill is yours. A fallen billboard is a slab of low cover. A fallen lamp goes dark.
- **North gate**: the north gate in the district wall has a striped door and a console on each side. Hold E at either to slide it shut (enemies then go round by the middle and south gates) or open again. The lamp on the gate is green when it is open.
- **Wall marks**: shots leave bullet holes on walls and blasts scorch them. The marks go with the piece they are on.
- **Jump pads**: four teal rings with arrows. Two by the central deck throw you up onto it, two throw you onto the container tops in the middle of the yard.
- **Airdrops**: every 2 or 3 waves mid-fight, and every 3 minutes in Versus, a crate falls under a beam of light. Hold E by it, or break it, for a special weapon, an elite part, sometimes a Mk kit, and a repair kit for everyone nearby (only the opener in Versus).

Each match picks its weather from the match seed, so everyone in the room sees the same sky: **dusk** (the usual look), **night** (moonlit, the lamps and every glow matter), **dust storm** (thick fog and wind, grit streaking across the glass; enemy visors and vents still show through it) or **overcast morning**. Add `?tod=dusk`, `night`, `storm` or `morning` to the host's address to choose one.

## Controls

| Key | Does |
| --- | --- |
| Mouse | Aim (click the screen first to lock the mouse) |
| Left / right click | Fire the left / right arm (hold to raise a Riot Shield) |
| W A S D | Walk |
| Space | Jump |
| Shift | Leg boost: sprint (Strider), dash and ram (Sprinter), stomp (Tread Walker), jump jets (Hopper), boost (Hover Skids) |
| E | Pick up a car, van, barrel, crate or wreck. You hold it in front of you as a shield |
| Click or E | Throw what you hold. Right-click drops it |
| Hold E | Bolt on a glowing part or kit, reboot a downed crewmate, or open an airdrop. The prompt names what it is, the arm or slot it goes on, what you get (Mk II: +15% dmg...; a mod's effect; a weapon's shots) and which stats go up or down, or why it can't go on; the part comes fully repaired |
| G | While bolting on an arm part or kit: put it on the other arm |
| Q | Overdrive when the meter is full: no heat, faster fire, half damage taken |
| R | Emergency heat vent |
| H / Tab | Horn / crew status |
| Z or middle click | Ping what you aim at. Hold Z for the quick-chat wheel |
| 1 to 4 | Quick chat: Need help!, On my way, Fall back, Nice one! |
| Arrows, J, K | Keyboard-only aim and fire |

### Controller

An Xbox controller (or any pad the browser reports with the standard layout) works in the match and in every menu, alongside the mouse and keyboard. Plug it in or switch it on and press a button: the last device you touch wins, and every on-screen hint switches to the pad's buttons.

| Button | Does |
| --- | --- |
| Left stick | Walk (analog). Click it to sprint until you let the stick go |
| Right stick | Aim. Slows down a little over a target, speeds up when held at full tilt |
| LT / RT | Fire the left / right arm (hold to raise a Riot Shield). While holding a prop, LT throws and RT drops |
| A | Jump |
| RB | Leg boost |
| X | Pick up, throw. Hold to bolt on a part, reboot a crewmate or open an airdrop |
| B | Shoulder bash |
| Y | Overdrive |
| LB | Emergency heat vent |
| D-pad down | Drop what you hold |
| D-pad up | Free camera while scrapped (RT steps to the next pilot or back) |
| D-pad right | Ping what you aim at. Hold it for the quick-chat wheel, then A / B / X / Y picks a line |
| R3 / View | Horn / crew status |
| Menu | Pause and settings |

In menus the d-pad or left stick moves the highlight, A picks, B goes back (out of the pause screen or the lobby), LB / RB step through the classes, and left / right change a slider. Type a name or room code on the keyboard. Settings has stick speed and rumble on or off; invert look Y covers both the mouse and the stick. Rumble is short and light: heavy weapons, hits, nearby blasts and heavy footsteps.

### Mobile: phones and tablets

SCRAPWAR runs in the phone's browser (Chrome on Android, Safari on iPhone and iPad) and joins the same rooms as laptops: type the room code or open the invite link. Play it sideways. In portrait a match shows a "Turn your phone sideways" card (iPhone cannot lock the screen; on Android, Play solo, Host and Join go fullscreen and lock landscape, and the ⛶ button toggles fullscreen). The first touch turns the sound on, which phones only allow after a tap.

| Touch | Does |
| --- | --- |
| Left thumb | A stick appears where you touch the left half: walk (analog). Push past its ring, forward, to sprint on Strider or hover legs |
| Right thumb | Drag anywhere on the right half to aim. No acceleration; it slows a little over a target |
| L FIRE / R FIRE | Fire each arm (hold for a Riot Shield). Keep holding and slide the same finger to aim while firing. While holding a prop they read THROW and DROP; scrapped, NEXT watches the next pilot |
| JUMP, BOOST, BASH | Jump, leg boost, shoulder bash |
| USE | Shows up beside a car, a part, a downed crewmate, an airdrop or a console: tap to grab or throw, hold to bolt on, reboot, open or work the console. SWAP puts a part on the other arm |
| VENT, OD | Heat vent, Overdrive (glows green when charged) |
| PING | Ping what you aim at. Hold it for the quick-chat wheel and slide toward a line before letting go |
| ☰, CREW | Pause and settings, crew status (hold). CAM shows while scrapped for the free camera |

Moving, aiming and firing work together with three fingers. On touch the aim assist is a little stronger than with a mouse: a near miss counts as a hit a bit more often, and while you fire the aim eases onto a co-op enemy right next to the crosshair (never onto a rival in Versus). Settings has a touch look speed; invert look Y covers touch too. Buttons are at least 56 px, the garage's arrows, swatches and chips grow for a thumb, and the HUD shrinks on short screens. Auto graphics starts on Low on a phone (one pixel per screen point, no bloom, no shadows, fewer particles); pick Medium or High in Settings to override it. Touching a key, the mouse or a controller hands the hints back to that device.

The page never zooms by accident. To a phone's browser a button tapped twice is a double tap and two fingers moving apart are a pinch, and an iPhone ignores what a page says about zooming, so the game refuses those gestures itself (`src/nozoom.js`, the studio kit's): the match's controls outright, and in the menus a second finger and the second of two quick taps, whose tap it passes on as a click, so tapping an arrow fast still counts every tap. If the page is zoomed all the same, a bar across the top says so and a pinch zooms it back out, in a match too.

## Tips

- Shoot the glowing orange chest vent for triple damage.
- Mk kits are worth more on the arm you fire most. Keep that limb out of fire: shot off, it loses its upgrades.
- Shoot arms off enemies to disarm them. A mech with no arms charges at you and blows itself up.
- Lancers paint you with a red laser before they fire. Get behind something, or hold up a car.
- Bruisers and the Juggernaut walk to a nearby car, carry it in front of them as a shield while they close in, then throw it.
- Enemies route through the district gates, climb the deck by its ramps, and keep out of the molten pit and the compactor on their own: knock or throw them in, or stand by the rim and work the console as they close in. They walk straight through fire.
- Enemies only shoot what they can see. Breaking line of sight stops the fire, and a Lancer's charged shot hits whatever you ducked behind.
- Overheating locks your weapons and fogs the glass. Watch the heat bar.

## Building

`index.html` is the whole game in one file, built from `src/`:

```bash
npm install
npm run build
```

To test multiplayer on one machine without the public signaling server, run `node tools/peerserver.cjs` and open `index.html?peerhost=127.0.0.1&peerport=9000` in several windows, or open `index.html?net=local` in several tabs of one browser.

Two headless tests run on every push and decide whether it is published (they need Playwright with Chromium; build first):

```bash
node tests/smoke.mjs   # a host and two friends: join, start, move, the first wave, solo
node tests/zoom.mjs    # a phone that ignores the page's zoom settings, as an iPhone does: the garage, a match and the Junk King's map with real fingers
```
