# Riftfall

A 3D falling-block puzzle adventure: nine themed realms and a boss battle.
Built with Three.js. All music and sound is synthesized at runtime, so there are no asset files.

## Play

Double-click `Riftfall.html`. It is one self-contained file and works offline in any modern browser.

| Key | Action |
| --- | --- |
| Left / Right, or A / D | Move |
| Up or X | Rotate clockwise |
| Z or Ctrl | Rotate counter-clockwise |
| Down or S | Soft drop |
| Space | Hard drop |
| C or Shift | Hold |
| Esc or P | Pause |
| M | Mute |
| Mouse drag / wheel | Peek around the well / zoom |

To jump straight to any realm: Settings, then "Unlock all realms".

## Realms

| # | Realm | Goal | Speed (rows/s) | Hazard |
| --- | --- | --- | --- | --- |
| 1 | The Sunken Reef | 15 lines | 0.9 to 1.5 | None |
| 2 | The Hollow Grove | 18 lines | 1.2 to 2.0 | Vine blocks drop onto the stack. Clear a line during the warning to cut them back. |
| 3 | The Glass Dunes | 20 lines | 1.6 to 2.5 | Sandstorms hide the Next queue. |
| 4 | The Ember Forge | 20 lines | 1.9 to 3.0 | Eruptions push rows up. Clear a line during the warning to block them. |
| 5 | Frostbound Peaks | 22 lines | 2.4 to 3.8 | Gales shove the falling piece sideways. |
| 6 | Stormcrown Isles | 24 lines | 2.8 to 4.4 | Downdrafts make pieces fall 1.8x faster. |
| 7 | The Prism Caverns | 25 lines | 3.2 to 5.0 | Reflection shifts swap left and right. |
| 8 | Neon Overdrive | 28 lines | 3.8 to 6.4 | Power cuts hide the stack and ghost piece. |
| 9 | The Bloodmoon Crypts | 30 lines | 4.2 to 7.5 | Rising rows and eclipses, one after the other. |
| 10 | The Rift Warden | 2,100 HP | 3.2 to 6.4 | Boss with three phases and six attacks. |

Boss rules: line clears deal damage (70 / 160 / 260 / 420 for 1 to 4 lines, plus combo bonuses).
Clearing lines during a Void Barrage blocks its rows, and blocking all of them staggers the Warden.
Clearing 3 or more lines during any other charge also staggers it.

## Develop

```
npm install
npm run build    # bundles src/ into Riftfall.html
npm test         # rules tests and bot playthroughs of every level
npm run e2e      # real keyboard and mouse test in installed Chrome (needs a build)
npm run shots    # saves screenshots of every realm to ./shots
```

| File | Purpose |
| --- | --- |
| `src/core.js` | Game rules, with no rendering |
| `src/levels.js` | Level settings, hazards and boss logic. Tune difficulty here. |
| `src/audio.js` | Songs, ambience and sound effects for each realm |
| `src/stage.js` | Renderer, camera, bloom and screen effects |
| `src/blocks.js` | The 3D well, blocks and clear effects |
| `src/boss.js` | The Warden's model and attack visuals |
| `src/themes/` | One scene file per realm: palette, lights and background |
| `src/main.js` | Game flow and event wiring |
