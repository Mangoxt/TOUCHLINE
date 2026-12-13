# Football engine

This folder holds the match simulation from
[`tbleckert/football-simulator`](https://github.com/tbleckert/football-simulator),
version 2.0.0, under the MIT license (see `LICENSE`).

Only the real-time engine is kept: `RealTimeEngine`, `Player`, `Team`, `Field`,
`enums/`, `lib/` and `types/`. The demo, tests, legacy engine and reporter are
not used.

Changes made here:

- Two unused parameters renamed with a leading `_`, so the strict TypeScript
  settings of this project accept the code.
- Shot aim is tighter and the goalkeeper saves less often, so a match scores like
  real football (about 2.5 goals) instead of staying at 0-0.

`src/game/engineMatch.ts` connects the engine to the game: it builds the teams
from the career squad and tactics, runs the simulation, turns the events into
Turkish commentary, and packs the player and ball positions for the pitch view.
