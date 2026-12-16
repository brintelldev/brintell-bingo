# Brintell Bingo 3D — Design System (Broadcast Studio)

Grounded in `anthropics/skills/frontend-design` and `pbakaus/impeccable`.

## Visual World
An architectural broadcast studio built for Brintell's live company gathering. All chrome stays quiet, matte, and structural so the 3D Quantum Gyro-Chamber carries the visual spectacle without competing decoration.

## Color Palette (Disciplined Core)
- `#0A0B0E` (`--surface-canvas`) — Seamless warm-obsidian studio canvas (shared with WebGL background)
- `#12141A` (`--surface-panel`) — Matte architectural panel surface
- `#1A1D26` (`--surface-elevated`) — Interactive controls, form inputs, bingo card tiles
- `#F4F5F7` (`--ink-primary`) — High-contrast primary typography (`>15:1`)
- `#9BA3B4` (`--ink-secondary`) — Cool slate secondary copy (`>6.5:1`)
- `#2E6BFF` (`--accent-brintell`) — Primary action and active focus color (solid, zero neon-violet gradients)
- `#E5A93B` (`--accent-gold`) — Reserved exclusively for winning states and "Falta 1" alerts

## Typography
- **Display & UI:** `Instrument Sans` (sentence case, tight intentional hierarchy, no all-caps eyebrows, no gradient text)
- **Tabular Data & Codes:** `IBM Plex Mono` (`font-variant-numeric: tabular-nums`, reserved strictly for room codes, 1–75 numbers, and counters)

## Restraint Rules
- Zero glassmorphism blur or rainbow radial background washes.
- Zero emoji icons — use the unified `1.75px`-stroke SVG set in `src/components/Icons.tsx`.
- Zero nested cards inside cards; use structural hairline dividers (`1px solid rgba(244, 245, 247, 0.09)`).
- Respect `prefers-reduced-motion` across CSS transitions.
