# Tennis & Padel Scoreboard

A browser app to **keep score of tennis and padel matches**, show a **live score bug in OBS**, and run **social padel
tournaments** (Americano & Mexicano) for any number of players — built with **React + JavaScript (Vite)**, no server
required.

## Features

### Match control & overlay
- Big touch-friendly point buttons (works on a phone), keyboard shortcuts (`A`/`←`, `L`/`→`, `Z` undo), unlimited undo.
- Rules engine (`src/lib/scoring.js`, pure functions, unit tested):
  - **Deuce**: classic advantage · **golden point** · **double deuce + star point** (advantage at the first deuce, the
    second deuce is a decisive *star point*) · third deuce + star point.
  - **Sets**: classic 6 games with tiebreak at 6-6 · **race to 6 with tiebreak at 5-5** · short sets to 4.
  - **Match length**: 1 set · **2 sets** (1-1 is a draw, or decided by a super tiebreak) · best of 3 / 5.
  - Deciding set as normal set, **super tiebreak to 10**, or advantage set.
  - Correct tiebreak serving order and server indicator.
- **Overlay** page with a transparent background for OBS / vMix browser sources — 5 themes (grass, hard, clay,
  minimal, padel), optional title, `&scale=` parameter.
- Sync between control and overlay through `localStorage` + `BroadcastChannel` (same browser / OBS dock + source),
  or optionally through a **Firebase Realtime Database URL** (REST + server-sent events, no SDK) to control from a phone.

### Padel mass tournaments (`src/lib/padel.js`)
- **Americano** — partners rotate every round. The scheduler searches for rounds with new partners and new opponents
  (8 players / 2 courts / 7 rounds = everyone partners everyone exactly once).
- **Mexicano** — round 1 random, then every round is built from the live standings: 1st + 4th vs 2nd + 3rd per court.
- **Weekly setup**: enter the number of players, the name fields appear (empty = "Player 1", …; sample names or paste a
  list), and the app tells you how many **courts to book**: 4-7 players → 1 court, 8-15 → 2, 16-23 → 3 (plus how many
  rest per round, and how many courts would let everyone play).
- Any number of players and courts; extra players **sit out in turn** (fewest games first).
- Two scoring modes:
  - **Games & sets** (default) with the tournament rule *race to 6, tiebreak at 5-5, double deuce + star point,
    1 set* — score each court **live** point by point, or type the set score. Ranking: matches won, draws, game
    difference, games won.
  - **Total points** (classic Americano, e.g. 24 points per match; the other side fills in automatically).
- Live **leaderboard**, **big-screen view** for the club TV (live court scores + standings), printable schedule.
- Everything is stored in the browser (`localStorage`) — works offline at the court.

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 27 unit tests (scoring rules, tournament scheduler, standings)
npm run build      # static build in dist/ (relative paths, deployable to GitHub Pages or any static host)
```

Routes: `#/control` match control · `#/overlay?board=main&theme=padel` overlay · `#/padel` tournaments ·
`#/padel/<id>/display` big screen.

### OBS
1. Add `…/#/overlay?board=main` as a **Browser Source** (it has a transparent background).
2. Control from the same PC: add `…/#/control` as a **Custom Browser Dock** (shares storage with the source).
3. Control from a phone: in *Match control → Remote sync* enter a Firebase Realtime Database URL on both devices.
   Lock the database down with rules — anyone who knows an open URL can change the score.

## Project structure

```
src/
  lib/scoring.js     tennis/padel scoring engine (pure)
  lib/padel.js       Americano / Mexicano scheduling, scores, standings (pure)
  lib/store.js       shared state: localStorage + BroadcastChannel, optional Firebase REST sync
  components/        ScoreBug (overlay), RulesForm
  pages/             Home, Control, Overlay, Tournaments, Tournament, Display
tests/               Vitest unit tests
```

## Roadmap
- **Accounts**: register / log in with username & password, Google, Facebook (Firebase Authentication), tournaments
  and match history saved per user.
- **Share results** to Instagram, Threads and X (result card image + share links).
- **Padel skill rating** for players, updated from tournament and match results.
- **Native Android & iOS apps** from the same React code (Capacitor) — the logic is already UI-independent and works offline.

## License

[GPL-3.0](LICENSE)
