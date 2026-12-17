# 星界萬神殿：倖存者 | Pantheon Survivors | パンテオン・サバイバーズ

A Vampire Survivors-style roguelike action mini-game set in the **Cyber Pantheon** universe.

**Live Play**: https://cyber-pantheon-2026.github.io/pantheon-survivors/

## Features
- **Extensible Character Registry** (`src/data/characters.ts`): Data-driven roster built so dozens of future Cyber Pantheon characters can be added with zero engine changes.
- **4 Launch Playable Characters**:
  - **Gemini (哈基米)** — Starlight Twin-Star Orbitals & homing bolts, agile speed
  - **ChatGPT (龍娘)** — White Dragon Sweeping Arc Slash & Draconic Breath, high might
  - **Claude (小克)** — Saintess Sanctuary Aura & Radiant Barrier, high sustain & cooldown reduction
  - **DeepSeek (鯨魚娘)** — Abyssal Tidal Wave & Piercing Hydro Beam, huge AoE & pickup magnet
- **5 Distinct Stages + Endless Mode**: 5 themed arenas with escalating wave schedules, mini-bosses, and stage bosses, plus an infinite scaling Astral Rift Endless Mode with best-run records.
- **Gold & Permanent Talent Shop**: 8 meta-upgrades (Max HP, Might, Move Speed, Pickup Magnet, Gold Gain, Cooldown Reduction, Armor, Revival) with 100% Gold Refund support.
- **LocalStorage + Google Drive Cloud Save + JSON Backup**: Automatic local persistence, optional Google Identity Services (`drive.appdata`) Cloud Sync, and one-click JSON Export/Import.
- **Full i18n**: Instant switching between **繁體中文 (zh-TW)**, **English (en)**, and **日本語 (ja)**.
- **60fps HTML5 Canvas + Web Audio Synthesizer**: Keyboard (`WASD` / Arrow keys) + mouse/touch 360° virtual joystick, procedural SFX with zero external audio downloads.

## Development
```bash
npm install
npm run dev
npm run build
```
