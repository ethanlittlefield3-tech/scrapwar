# SCRAPWAR

A first-person co-op mech shooter for up to six friends. You pilot a junkyard mech from its cockpit, hold out against ten waves of enemy mechs and a boss, rip parts off the wrecks to bolt onto your own machine, and pick up cars to hide behind or hurl.

**Play:** https://ethanlittlefield3-tech.github.io/scrapwar/

No accounts and no installs. Best on a laptop with a mouse, in Chrome, Edge or Firefox.

## Playing with friends

1. One person opens the link, builds a mech, and presses **Host co-op room**. They get a 5-letter room code.
2. Everyone else opens the same link, types the code and presses **Join** (or the host sends the invite link, which fills in the code).
3. When the crew is in the lobby, the host presses **Start match**.

The host's browser runs the match, so pick the person with the best connection. If the host leaves, the match ends. Talk on Discord or a call: there is no voice chat.

## Modes

- **Co-op Siege** (default): hold out together against 10 waves, ending with the Juggernaut. Downed pilots can be rebooted by a crewmate holding E next to them, and everyone is patched up between waves.
- **Versus Scrapyard**: the host switches the mode in the lobby. Free-for-all, first pilot to 10 scraps wins, and every kill drops one of the victim's parts.

## The yard

One big map: the gritty junkyard in the west and middle, and a clean district of light panels and teal strips through three gates in the east wall, with a plaza and two towers. Stacks of blocks there come down when you break the bottom ones or throw a car into them.

- **Compactor** (west): red beacons and an alarm, then the press slams. Anything under it is crushed. Lure enemies in.
- **Magnet crane** (west): picks up cars and wrecks and drops them on enemies (or on rival pilots in Versus). Shoot the magnet to drop its load early. It drags nearby mechs toward it when it comes down.
- **Molten pit** (south): burns anything standing in it and melts anything thrown in. Knock enemies into it.
- **Airdrops**: every 2 or 3 waves mid-fight, and every 3 minutes in Versus, a crate falls under a beam of light. Hold E by it, or break it, for 2 or 3 rare parts and a repair kit for everyone nearby (only the opener in Versus).

## Controls

| Key | Does |
| --- | --- |
| Mouse | Aim (click the screen first to lock the mouse) |
| Left / right click | Fire the left / right arm |
| W A S D | Walk |
| Space | Jump |
| Shift | Leg boost: sprint (Strider), dash and ram (Sprinter), stomp (Tread Walker), jump jets (Hopper) |
| E | Pick up a car, van, barrel, crate or wreck. You hold it in front of you as a shield |
| Click or E | Throw what you hold. F drops it |
| Hold E | Bolt on a glowing part (it also fully repairs that limb), reboot a downed crewmate, or open an airdrop |
| Q | Overdrive when the meter is full: no heat, faster fire, half damage taken |
| R | Emergency heat vent |
| H / Tab | Horn / crew status |
| Arrows, J, K | Keyboard-only aim and fire |

## Tips

- Shoot the glowing orange chest vent for triple damage.
- Shoot arms off enemies to disarm them. A mech with no arms charges at you and blows itself up.
- Lancers paint you with a red laser before they fire. Get behind something, or hold up a car.
- Bruisers and the Juggernaut throw cars too.
- Overheating locks your weapons and fogs the glass. Watch the heat bar.

## Building

`index.html` is the whole game in one file, built from `src/`:

```bash
npm install
npm run build
```

To test multiplayer on one machine without the public signaling server, run `node tools/peerserver.cjs` and open `index.html?peerhost=127.0.0.1&peerport=9000` in several windows, or open `index.html?net=local` in several tabs of one browser.
