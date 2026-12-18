# 星界萬神殿：倖存者 | Pantheon Survivors | パンテオン・サバイバーズ

A Vampire Survivors-style roguelike action mini-game set in the **Cyber Pantheon** universe.

**Live Play**: https://cyber-pantheon-2026.github.io/pantheon-survivors/

## Features
- **Extensible Character Registry** (`src/data/characters.ts`): Data-driven roster built so dozens of future Cyber Pantheon characters can be added with zero engine changes.
- **4 Launch Playable Characters** (8-direction sprites that turn with your movement):
  - **Gemini (哈基米)** — Starlight Twin-Star Orbitals & homing bolts, agile speed
  - **ChatGPT (龍娘)** — White Dragon Sweeping Arc Slash & Draconic Breath, high might
  - **Claude (小克)** — Saintess Sanctuary Aura & Radiant Barrier, high sustain & cooldown reduction
  - **DeepSeek (鯨魚娘)** — Abyssal Tidal Wave & Piercing Hydro Beam, huge AoE & pickup magnet
- **6-Stage Campaign + Per-Stage Endless** (see below).
- **Gold & Permanent Talent Shop**: 8 meta-upgrades (Max HP, Might, Move Speed, Pickup Magnet, Gold Gain, Cooldown Reduction, Armor, Revival) with 100% Gold Refund support.
- **LocalStorage + Google Drive Cloud Save + JSON Backup**: Automatic local persistence, optional Google Identity Services (`drive.appdata`) Cloud Sync, and one-click JSON Export/Import. Older saves are migrated automatically (gold, talents and cleared stages are kept).
- **Full i18n**: Instant switching between **繁體中文 (zh-TW)**, **English (en)**, and **日本語 (ja)**.
- **60fps HTML5 Canvas + Web Audio Synthesizer**: Keyboard (`WASD` / Arrow keys) + mouse/touch 360° virtual joystick, procedural SFX with zero external audio downloads.
- **Reduce Effects** setting (setup screen / pause menu): turns off screen shake, flashes and heavy particles for comfort and performance.

## Campaign structure
| | |
|---|---|
| **Stages** | 1 Twilight Cathedral · 2 Neon Arcade · 3 Abyssal Trench · 4 Lunar Ark · 5 Pantheon Throne · 6 Astral Rift |
| **Unlocks** | A new save starts with only Stage 1 Campaign. Clearing Stage N Campaign (defeating its final boss) unlocks **Stage N+1 Campaign** and **Stage N Endless**. |
| **Records** | Per stage: cleared flag, best clear time, Endless best survival time and kills. |

### Campaign run (per stage)
1. The HUD timer starts at **30:00 and counts down**.
2. **Mid-bosses** arrive at 25:00, 20:00, 15:00, 10:00 and 05:00 (elapsed 5/10/15/20/25 min). Each stage has 5 themed mid-bosses; each drops a **reward chest** (multi level-up, weapon evolution, extra slot, big gold, …) — the main source of power spikes.
3. At **00:00 the stage's final boss** descends (multi-phase). The timer flips to a red **count-up (`+00:00`, `+00:01`, …)** until the final boss falls → **Stage Clear**, clear-gold bonus and unlocks.
4. Ambient enemies stay flat for the first 5 minutes, then HP, damage, spawn rate and density ramp continuously — including during the final-boss count-up, so stalling gets dangerous. While a mid-boss is alive, ambient spawns are reduced.

### Endless run (per stage)
The timer counts **up from 00:00** forever. A mid-boss arrives every 5 minutes, cycling through that stage's roster, and the final boss returns every 30 minutes; scaling is unbounded. Score = survival time.

### Events & environments
- **Events** (2–3 per 5-minute block, never on top of a boss spawn) with an on-screen banner: Treasure Runner, Encirclement Ring, Elite Wave, Blood Moon, Meteor Shower, Charge Shrine, Supply Drop, Curse Totem, Rift Portals, plus themed events per stage.
- **Unique stage environments**: each arena has its own ground art, ambient particles, lighting palette and one signature hazard — stained-glass light beams (1), moving laser grid (2), water currents + low vision (3), low-gravity drift + meteor impacts (4), divine pillars / judgment rings (5), gravity wells (6).

## Development
```bash
npm ci
npm run dev
npm run typecheck
npm run build
```

Debug URL flags: `?perf=1` shows an FPS / frame-time / entity-count overlay; `?stress=1` spawns a heavy deterministic load for profiling.
