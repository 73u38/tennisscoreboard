# Viborix — Tennis & Padel Scoreboard

A browser app to **keep score of tennis and padel matches**, show a **live score bug in OBS**, and run **social padel
tournaments** (Americano & Mexicano) for any number of players — built with **React + JavaScript (Vite)**. It works offline without an account; online features (accounts, ratings, Ranked
Team, partner-court booking) use Firebase Authentication and Firestore.

## Features

### Match control & overlay
- Big touch-friendly point buttons (works on a phone), keyboard shortcuts (`A`/`←`, `L`/`→`, `Z` undo), unlimited undo.
- Rules engine (`src/lib/scoring.js`, pure functions, unit tested):
  - **Deuce**: classic advantage · **golden point** · **FIP Star Point (2026)** — advantage is played at most twice,
    the third deuce is a single decisive point (the receiving pair chooses the side; the app shows a reminder).
  - **Set formats** with your own N: **race to N** (tiebreak at N-1 all, e.g. race to 6 → 6-5) · **classic** N games
    with a 2-game lead (tiebreak at N all, FIP mini set = 4) · **total N games** (e.g. total 5 → 3-2, 4-1, 5-0; an even
    total that ends level is decided by a tiebreak).
  - **Match length**: 1 set · **2 sets** (1-1 is a draw, or decided by a super tiebreak) · best of 3 / 5.
  - Deciding set as a normal set, **super tiebreak** (to 10 by default) or an advantage set.
  - **FIP tiebreak procedure**: first to 7 (super tiebreak: 10) with a 2-point lead, serve 1-2-2, **change ends every
    6 points**, the side that served first in the tiebreak receives first in the next set.
  - **Change of ends** reminders after the 1st, 3rd, 5th… game and at the end of a set with an odd number of games.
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
- **Edit anytime** (⚙ Settings): name, rules, rounds, courts, format, rename / add / remove players — results already
  played are kept, players who leave stay in the standings.
- Any number of players and courts; extra players **sit out in turn** (fewest games first).
- Two scoring modes:
  - **Games & sets** (default) with the tournament rule *race to 6, tiebreak at 5-5, Star Point, 1 set*
    (or any set format above) — score each court **live** point by point, or type the set score. Ranking: matches won, draws, game
    difference, games won.
  - **Total points** (classic Americano, e.g. 24 points per match; the other side fills in automatically).
- **Fair standings**: players who played fewer matches (sat out more often, joined later) get their own average for every
  missing match; can be switched off per tournament.
- **Co-organisers**: an invitation link (7 days) lets more people run an online tournament from their own phones; scores
  entered on several phones are merged court by court and appear everywhere live.
- **Remote screen** (🎮): open `#/tv` on the TV browser, type the 6-character code from the app, then choose on the phone what the
  TV shows (automatic, courts, standings, groups, bracket, schedule, podium). Works for online tournaments; offline it controls a
  big screen window on the same device.
- **Finish tournament**: locks scores, rounds and settings for everybody (checked by the security rules); the owner can
  open it again.
- Three ways to play: **Ranked** (4 registered players, official FIP rules, changes the level), **Casual** (Americano /
  Mexicano) and **Tournament** (group stage + knockout bracket: round of 32 / 16, quarter-finals, semi-finals, final, 3rd place;
  fixed pairs or pairs drawn from single players; venue, address, automatic schedule with editable times and courts).
- Live **leaderboard**, **big-screen view** for the club TV (live courts, moving standings, group tables and bracket, champions
  podium), smooth animations and bottom sheets on phones.
- Everything is stored in the browser (`localStorage`) — works offline at the court.

**Use it online:** https://viborix.kakatoa.my.id/ (Firebase Hosting; https://viborix.kakatoa.my.id/ also works)

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 92 unit tests (scoring rules, tournament scheduler, groups & bracket, standings, ratings)
npm run build      # static build in dist/ (relative paths, deployed to Firebase Hosting, works on any static host)
```

Routes: `#/control` match control · `#/overlay?board=main&theme=padel` overlay · `#/padel` tournaments ·
`#/padel/<id>/display` big screen.

### OBS
1. Add `…/#/overlay?board=main` as a **Browser Source** (it has a transparent background).
2. Control from the same PC: add `…/#/control` as a **Custom Browser Dock** (shares storage with the source).

## Player ratings (`src/lib/rating.js`)
- Skill rating from **0.5 (first steps) to 7.0 (professional)**; players register with a self-assessed level.
- **Auto calibration** (2.44.0): the self-assessed level is only a first guess. Every player has an **uncertainty**
  (1.0 at registration, at least 0.15) that shrinks with every result that fits the level and grows again after a
  surprising one (games share far from the expected share). While calibrating, K goes from 0.6 down to 0.2 with the
  uncertainty and is multiplied by up to 3 for a surprising result, so a strong player who registers too low reaches the
  real level in 2 to 3 matches. Calibration ends when the uncertainty is at most 0.4 after at least 3 matches (always after
  10); until then the level is provisional and listed after the official levels. After calibration K is 0.2, as before.
- **Long break** (2.84.0): from 30 days without a counted match the next matches move the level more, gradually: a sixth of
  the way to the calibration K after 30 days, half after 90, all of it from 180. It fades in 1 to 3 normal results. The
  rating itself never drops from a break. This is internal: no page shows the uncertainty or the `comeback` weight.
- **Smurf check** (admins only, Admin panel → Players): an account is flagged when its level climbs a full level within
  5 matches, or after 3 big wins in a row (games share ≥ 60%) against a pair it had at most a 25% chance to beat. A flag
  stays for 10 matches. `levelEligible()` keeps calibrating and flagged accounts out of level-limited events.
- Wins move it up and losses down, by how strong the opponents were and how clear the score was; draws count too.
- **Rating chart**, best rating, win rate, last five results and full **match history** per player.
- Rated tournaments only accept registered players. Ratings are replayed from all matches, so a corrected score corrects
  every rating. Without an account the profiles stay on the device.

## Accounts & share links (`src/lib/cloud.js`, `firestore.rules`)
- E-mail and Google accounts (web, Android and iOS) with Firebase Authentication; profiles, tournaments and rated matches in Firestore. Everything is saved locally
  first and uploaded when there is a connection; without an account the app stays fully local.
- E-mail accounts must confirm their address (link by e-mail, can be sent again) before they can use anything online; the security
  rules check it too. Google accounts are confirmed already; other ways to log in (anonymous, phone, …) are refused by the
  rules (2.43.2).
- Unique player names, incremental download, account deletion, no e-mail addresses in the database.
- **Online tournaments are public** (Live page and share links, no account needed); Match control can share a live score.
- **Confirmed results**: a rated online match counts only after all four players confirmed exactly this score.
- **Result cards** (1080 × 1350) with an optional photo for social media.
- Deploying never touches the data. An administrator (document `admins/{uid}` added in the Firebase console) uses the
  **Admin panel** (`#/admin`): venues, brands, bookings, teams, players (ban), reports, metrics and, under System, backup and reset.
  Venue staff use the **Venue panel** (`#/partner`).
- **Ranked Team** (`#/team`): flexible teams (players join by invitation; format and lineup chosen per match, team strength = average player level), upcoming matches (who vs who), challenges and a "Find an opponent" board,
  played on partner courts booked in the app (`src/lib/team.js`, `challenge.js`, `booking.js`). `#/team` is an overview;
  each part opens on its own screen: `#/team/teams`, `/challenges`, `/booking`, `/ranking`, `/league`, `/matches` (2.43.0).
  Only shown when the player's home city has an active exclusive partner venue (`teamModeOpen()` in `booking.js`,
  `useTeamMode()` in `venues.js`); administrators always see it. One city has one brand. Team courts are booked only at
  active exclusive partner venues (`teamVenues()` in `booking.js`, 2.43.1). After the lineups are revealed the other captain
  joins the team match as co-organiser without an invitation link (2.43.2).
- **Privacy**: private profiles keep city and bio in an owner-only document; blocking also stops challenges between the captains.
- Security rules are published automatically from `main` (`.github/workflows/firestore-rules.yml`) after their tests pass.
- Security rules are tested against the emulator: `npm run test:rules` (JDK 21+). Local development with emulators:
  `npm run emulators` and `VITE_FIREBASE_EMULATOR=1 npm run dev`.

## Android & iOS apps

The same React code runs as native apps with [Capacitor](https://capacitorjs.com) (`android/`, `ios/`): vibration on every
point, the screen stays on while scoring, Android back button, notch-safe layout, share sheet for the standings, and a
copy of the data in native storage. Tournaments work fully offline.

- **Every push builds the Android app** on GitHub Actions (`.github/workflows/mobile.yml`): an installable debug APK, and
  on main the signed bundle that goes to Play internal testing. To save Actions minutes, the unsigned iOS simulator app
  and the launch checks on an emulator / simulator (with screenshots) run only on a manual run with "smoke" ticked.
- **Android locally**: JDK 21 + Android SDK 36, then `npm run android` (opens Android Studio).
- **iOS locally**: a Mac with Xcode, then `npm run ios`. Running on a real iPhone or publishing needs an Apple Developer
  account to sign the app.

## Working on the project

Step-by-step guide (Indonesian) for continuing from another PC or from a phone (GitHub Codespaces, github.dev, APK
downloads, Firestore rules, Google login keys): [docs/PANDUAN_PENGEMBANGAN.md](docs/PANDUAN_PENGEMBANGAN.md).

## Project structure

```
src/
  lib/scoring.js     tennis/padel scoring engine (pure)
  lib/padel.js       Americano / Mexicano scheduling, scores, standings (pure)
  lib/cup.js         group stage + knockout bracket (pure)
  lib/rating.js      player and team ratings (pure)
  lib/team.js, challenge.js, booking.js, venues.js, brands.js, league.js   Ranked Team, matchmaking, partner courts, city brands
  lib/social.js      profile, player search, report, block (pure)
  lib/ads.js, premium.js   AdMob banner + consent, Play Billing (hidden until launch)
  lib/cloud.js       every Firebase call (Auth, Firestore)
  lib/native.js      Android/iOS features with web fallbacks
  lib/store.js       shared state: localStorage + BroadcastChannel, optional Firebase REST sync
  components/        ScoreBug (overlay), RulesForm, AdminPanel, VenueAdmin, BrandAdmin, …
  pages/             Home, Control, Ranked, RankedTeam, Players, Profile, Account, Admin, Partner, Metrics, …
tests/               Vitest unit tests
rules/               Firestore security rules tests (emulator)
```
Agent and contributor rules: [AGENTS.md](AGENTS.md).

## Roadmap
- **Facebook login** (prepared in the code, needs a Meta app), Sign in with Apple, store releases.

## Developer

Developed by **Kakatoa Network**. Privacy policy: https://viborix.kakatoa.my.id/privacy (source: [PRIVACY.md](PRIVACY.md)) · Delete an account: https://viborix.kakatoa.my.id/delete-account

## License

[GPL-3.0](LICENSE)
