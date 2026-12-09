# Touchline

A football manager game in the browser. Real leagues, real clubs and real players with their real
ratings. Play matches on an animated 2D pitch. Buy and sell players.

## What is in it

- 14 real leagues in 8 countries: England (2 tiers), Spain (2), Italy (2), Germany (2), France (2),
  Netherlands, Portugal, Türkiye, Belgium.
- 265 real clubs and about 6,900 real players, with the EA FC career database ratings (pace, shooting,
  passing, dribbling, defending, physicality and 20 more attributes per player).
- A full season: fixtures, league tables, form, top scorers, promotion and relegation.
- Squad screen, player profiles, tactics board with 8 formations and player roles.
- Match engine: chances, shots, expected goals, cards, possession, morale effects.
- Live 2D match view: 22 players and the ball on a top-down pitch, with 1x / 2x / 4x speed and commentary.
- Transfer market: search every player, bids, counter offers, incoming bids, budgets, contracts.
- Training and development: young players improve, older players decline, injuries and morale.
- Overview dashboard: next fixture, board confidence, form, top performers, inbox.
- Player pages with a six-axis radar chart and the full real attribute set.
- Shortlist, quick search (⌘K / Ctrl+K), keyboard shortcuts (Space = continue).
- Saves in the browser (IndexedDB). No account, no server.

## Run it

```bash
bun install
bun run dev
```

Open the URL that Vite prints (http://localhost:5173).

## Rebuild the data

The player data is a snapshot. To rebuild it from `data-raw/players.csv`:

```bash
bun run data
```

This writes `public/data/world.json`. The CSV is not in the repo (size and data licence). It is a
public EA FC player snapshot. Put the file at `data-raw/players.csv` before you run the script.

## Build for release

```bash
bun run build
```

The output is in `dist/`. It is a static site, so any static host works (GitHub Pages, Netlify, Cloudflare Pages).

## Data credit

Player ratings: EA Sports FC career-mode database (public snapshot). Club and league names are real.
This is a fan project. It is not connected to Sports Interactive, Sega or EA.
