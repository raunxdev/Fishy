# Privacy Policy — Fishy & Fishy Browser Extension

**Last updated:** December 30, 2026

Fishy is a free, open-source chess game review tool. Privacy is built into how it works:

## 1. Fishy Browser Extension
- **No data collected:** The extension does not collect, store, track, or transmit any personal information, browsing history, cookies, or passwords to any external server.
- **No analytics or ads:** Zero telemetry, zero tracking scripts, zero third-party ad networks.
- **How it works:** When you click **Review in Fishy** on a Chess.com game page (`chess.com/game/*` or `chess.com/analysis/game/*`), the extension reads that game's public/open-tab data locally in your browser, encodes it as a URL hash fragment (`#pgn=...` or `#tcn=...`), and opens Fishy (`https://fishychess.vercel.app` or `http://localhost:5173`).
- **URL hash privacy:** URL hash fragments (`#...`) are handled purely client-side by your browser and are never sent to web servers.
- **Local preference only:** Your chosen destination (`Live` or `Local`) is saved locally in `chrome.storage.local` on your device.

## 2. Fishy Web App
- **Game analysis:** Runs locally on your device using Stockfish 19 (native binary in local mode, or Stockfish 19 Lite WASM in browser mode).
- **Local storage:** Settings, themes, cached game lists, and completed game reviews are stored locally in your browser (`localStorage` and `IndexedDB`).
- **Chess.com public API:** If you enter a Chess.com username, Fishy fetches that username's publicly available profile, stats, and game archives directly from `https://api.chess.com/pub/`.

## 3. Contact
For questions or issues, please open an issue at:
https://github.com/raunxdev/Fishy/issues
