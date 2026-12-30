# Fishy Browser Extension (Chrome / Edge / Brave)

Send any **Chess.com** game straight to **Fishy** for instant **Stockfish 19** Game Review — even seconds after finishing, when Chess.com's public API is lagging behind.

- **Zero passwords, zero cookies, zero servers.**
- Runs strictly inside your own Chess.com tab.
- Sends the game privately via URL hash (`#pgn=...` / `#tcn=...`), which is never sent to any backend server.

## Install (Developer Mode — 30 seconds)
1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Toggle **Developer mode** ON (top right).
3. Click **Load unpacked** and select this folder: `d:\fishy\extension`.

## Use
- Open any Chess.com game page (`/game/live/...`, `/game/daily/...`, or `/analysis/game/...`).
- Click the green **Review in Fishy** button in the bottom-right corner (or click the Fishy toolbar icon).
- Toggle between **Live** (`fishychess.vercel.app`) and **Local** (`localhost:5173`) inside the popup anytime.
