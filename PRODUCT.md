# Fishy — Product Context

## Register
`product` — A fast, focused, local-first Chess Game Review tool built for active players who want Stockfish 19 analysis without subscriptions or paywalls.

## Platform
`web` (runs against a local Node + native Stockfish 19 server, or statically on Vercel using Stockfish 19 Lite WASM).

## Core Surfaces
- **Games / Overview (`GamesView.jsx`, `StatsTab.jsx`, `SearchGamesDrawer.jsx`)**: Connect a Chess.com username or paste a PGN, filter/search games, inspect accuracy & rating trends.
- **Game Review (`ReviewView.jsx`, `EvalBar.jsx`, `EvalGraph.jsx`)**: Interactive move-by-move review with Stockfish 19 evaluations, Multi-PV lines, Retry mistakes, Free Exploration with live coaching, custom classification & king badges, and PGN clock sync.
- **Settings (`SettingsView.jsx`)**: Piece sets (21), board themes (12), wallpapers (20 + custom upload), panel transparency (default 25%), accent color (12), analysis depth, review toggles, and 4 languages (`en`, `hi`, `sa`, `sat`).

## Constraints
- Local-first privacy: reviews cached in IndexedDB; zero tracking or accounts required.
- Preserve proportional glass transparency ratio (`18 : 16 : 12`, default `25%`).
- Full key parity across English (`en`), Hindi (`hi`), Sanskrit (`sa`), and Santali (`sat`).
