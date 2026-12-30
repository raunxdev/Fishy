<p align="center">
  <img src="public/logo-lockup.webp" alt="Fishy — Free Local Chess Game Review" width="320" />
</p>

<p align="center">
  <strong>Free, open-source, local Chess Game Review powered by Stockfish 19.</strong><br/>
  No subscriptions. No paywalls. All analysis runs locally on your machine.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/TailwindCSS-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Engine-Stockfish_19-81B64C?style=flat-square" alt="Stockfish 19" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" />
</p>

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/review.png" alt="Fishy Game Review — Paul Morphy's Opera Game" width="100%" />
</p>

| Overview & Profile Sync | Stats & Rating Graph |
| :---: | :---: |
| ![Overview](docs/screenshots/overview.png) | ![Stats](docs/screenshots/stats.png) |

<p align="center">
  <img src="docs/screenshots/settings.png" alt="Fishy Settings — Themes, Pieces & Engine" width="100%" />
</p>

---

## Features

### Game Review & Local Stockfish 19
- **Unlimited Local Analysis** — Review any Chess.com game or pasted PGN locally using native **Stockfish 19** (`depth 8–18`).
- **Plain-English Coach Explanations** — Friendly commentary explaining *why* a move was strong, an inaccuracy, a mistake, or a blunder.
- **12 Original Move Badges** — Custom 3D-rimmed transparent badges (`brilliant`, `great`, `tricky`, `forced`, `best`, `excellent`, `good`, `book`, `inaccuracy`, `mistake`, `miss`, `blunder`).
- **Always-On Free Exploration** — Drag or click pieces directly on the board at any point during review to explore variations with **live Stockfish commentary**, **Undo**, **Line breadcrumb**, and **Reset**.
- **Interactive Learning Tools**
  - **`Show`** — Animates Stockfish's top continuation line move-by-move on the board.
  - **`Retry`** — Interactive quiz mode for mistakes, misses, and blunders so you can find the stronger move yourself.
  - **`Key (N)`** — Jumps directly to the next key turning point.
  - **`Lines` (Multi-PV)** — Toggleable panel showing Stockfish's top 1–5 candidate lines with live evals; click any line to play it immediately.
- **Pro Board Ergonomics**
  - Chess.com-style legal move **dots** and **capture rings**.
  - Seamless single-polygon **Best Move arrow** and **right-click tactical arrows & square highlights** (`Shift` = red, `Alt` = blue, `Ctrl` = orange).
  - **Pawn promotion picker** (`Q / R / B / N`, or optional auto-promote to Queen).
  - **Captured pieces & `+N` material lead** updated live.
  - **Live Opening Name (ECO)** tracking both game moves and exploration deviations.
  - **Copy FEN** and **Download PGN** right from the Review header.
- **Persistent Review Cache (IndexedDB)** — Completed reviews save locally so reopening a reviewed game is instant even after restarting the server.

### Profile Sync, Stats & Customization
- **Chess.com Public API Sync** — Sync your profile, archive, ratings, and puzzle high score (`Overview`, `Games`, and `Stats` tabs), or paste any PGN manually.
- **Rich Stats** — Smooth interactive rating graph, animated W/D/L results breakdown, average opponent ratings, top openings, and reviewed phase averages.
- **21 Original Piece Sets** — Professional/compact sets (`Fishy`, `Minimal`, `Neo`, `Compact`, `Vintage`, `Classic Pro`, `Ivory`, `Tournament`, `Artisan`, `Sovereign`, `Oak 3D`, `Wood`, `Marble`, `Angular`) plus stylized sets (`Royal`, `Metal`, `Crystal`, `Gothic`, `Forest`, `Cyber`, `Pixel`).
- **12 Board Themes & 20 Dark Wallpapers** — Plus a dedicated **Custom Image** tile.
- **12 Live Accent Colors** — Dynamically recolors buttons, active states, eval graphs, icons, progress bars, and the Fishy logo.
- **Proportional Glass Transparency Slider** — Dial panel darkness (`0%–65%`) while preserving balanced depth hierarchy.
- **Review & Board Preferences** — Persistent toggles for legal move dots, auto-promote queen, move sounds, best move arrow, auto-open lines, Multi-PV count, opening name, and captured pieces.

---

## Getting Started

### Prerequisites
- **[Node.js (LTS)](https://nodejs.org/)**
- **[Stockfish 19](https://github.com/official-stockfish/Stockfish/releases)** binary

### Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/raunxdev/Fishy.git
   cd Fishy
   ```

2. **Add the Stockfish binary:**
   Download Stockfish for your OS from the [official Stockfish releases](https://github.com/official-stockfish/Stockfish/releases) and place the executable at:
   ```
   bin/stockfish.exe
   ```
   *(On Linux/macOS, you can also set the `STOCKFISH_PATH` environment variable.)*

3. **Install dependencies & build:**
   ```bash
   npm install
   npm run build
   ```

4. **Launch Fishy:**
   - **Windows:** double-click **`start.bat`**
   - **CLI:** run `node server/index.js`
   - Open **`http://localhost:3001`**, enter any Chess.com username (or paste a PGN), and start reviewing.

---

## Browser Extension (Chrome / Edge / Brave)

Review any Chess.com game **seconds after finishing** — even when Chess.com's public API is lagging behind.

- **Zero passwords, zero cookies, zero tracking.**
- Works on post-game pages (`/game/<id>`), live/daily games, and analysis pages.
- Sends the game privately via URL hash (`#pgn=` / `#tcn=`).

**Install (30 seconds):**
1. Download **[fishy-extension-v1.0.0.zip](https://github.com/raunxdev/Fishy/releases/download/ext-v1.0.0/fishy-extension-v1.0.0.zip)** and unzip it.
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Turn on **Developer mode** (top right) → click **Load unpacked** → select the unzipped folder.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, Tailwind CSS v4, `react-chessboard`, `chess.js`, `lucide-react`
- **Backend:** Node.js, Express 5, custom UCI Stockfish 19 wrapper with Multi-PV & FEN caching
- **Storage:** IndexedDB (full game reviews) + `localStorage` (preferences & summaries)

---

## Privacy

Fishy is **local-first** — there is no backend database, no analytics, and no account system:

- **What gets fetched:** Only when you enter a Chess.com username, Fishy requests your public profile, stats, and game archive from `https://api.chess.com/pub/player/...`. Clicking **Check for Updates** in Settings queries GitHub’s public Stockfish releases API.
- **What stays on your PC:** All Stockfish 19 analysis runs locally on your machine. Your preferences, favorites, review summaries (`localStorage`), and full cached game reviews (`IndexedDB`) never leave your browser.

---

## Credits & Licensing

- **License:** MIT (see [LICENSE](LICENSE)) — the Fishy source code is open source.
- **Engine:** Powered by [Stockfish](https://stockfishchess.org/) (GPLv3). The binary is not committed to git; download it from official Stockfish releases.
- **Audio:** Chess move sound effects sourced from open-source [Lichess](https://github.com/lichess-org/lila).
- **Art & Assets:** All 21 piece sets, 12 move badges, 20 wallpapers, coach portrait, and Fishy branding are original assets.
- **Game Data:** Uses the public [Chess.com Published-Data API](https://www.chess.com/news/view/published-data-api). *Fishy is an independent project and is not affiliated with or endorsed by Chess.com.*

---

<p align="center">
  Built by <strong>Raunak</strong> · Co-built with Antigravity
</p>
