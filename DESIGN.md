# Fishy — Design System

## Tokens (`src/index.css`)
- **Background & Surfaces**: `--bg-app: #1f2734`, `--surface-panel: rgba(255,255,255,0.06)`, `--surface-sub: rgba(255,255,255,0.04)`, `--glass-bg` (default `rgba(0,0,0,0.25)`), `--glass-strong-bg`, `--glass-sub-bg`
- **Ink**: `--ink-primary: #f0efe9`, `--ink-secondary: #d4d1c9`, `--ink-muted: #b8b5ad`
- **Borders**: `--border-subtle: rgba(255,255,255,0.1)`
- **Dynamic Accent** (switched live via Settings): `--accent` (default `#81b64c`), `--accent-light`, `--accent-dark`, `--accent-border`

## Typography
- **UI & Body**: `-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans Devanagari", "Noto Sans Ol Chiki", system-ui, sans-serif`
- **Headings & Numerals**: `Montserrat` (`.font-heading`) with `tabular-nums` for clocks, ratings, and evals
- **Minimum Label Floor**: `11px` (`text-[11px]`) for labels/badges (exception: narrow vertical `EvalBar` readout)

## Core Component Patterns
- **Tactile Buttons**: `.cc-btn-green` (primary accent CTA), `.cc-btn-secondary` (secondary action), `.cc-ctrl-btn` (board playback controls)
- **Custom Badges** (`public/badges-fishy/*.png`): Circular flat-3D badges for all move classifications (`brilliant`, `great`, `tricky`, `best`, `excellent`, `good`, `forced`, `book`, `inaccuracy`, `mistake`, `miss`, `blunder`) plus end-of-game king/mate badges (`win`, `resigned`, `checkmate`, `draw`)
- **Scrollbar-Free Overflow**: `.no-scrollbar` with dynamic bottom fade gradient on the Coach speech bubble

## Accessibility & Motion
- `prefers-reduced-motion: reduce` disables pop/fly/fade animations and transitions
- Accent-synced `:focus-visible` outlines on `button`, `select`, `input`, and `textarea`
- `44px` minimum touch target height on coarse pointers
- Never animate `<img>` elements on hover
- Wallpaper renders on a single `fixed inset-0 -z-10 pointer-events-none` backdrop layer (no `backgroundAttachment: 'fixed'`)
