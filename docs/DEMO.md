# Demo database (try Startomic without touching real data)

`npm run demo` starts the Firebase emulators on your own computer (project `demo-viborix`, nothing goes to the real
Viborix database), fills them with demo data and opens the app at http://localhost:5173. Stop it with Ctrl+C; the demo
data is created fresh every time.

## Once: what you need

- Node.js 20 or newer (https://nodejs.org)
- Java 11 or newer on the PATH (for the Firestore emulator). On Windows with Temurin JDK 21:
  `$env:Path += ";C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot\bin"` in the same PowerShell window
- In the repository folder: `npm install`

## Run

```
npm run demo
```

## Accounts (password `demo1234` for all)

| Account | What it is |
|---|---|
| kamu@demo.test | You: captain of several teams (teams have no format since 2.46.0): **Surabaya Smash** (Sextet, 7 players), **Smash Quatro**, **Smash Trio**, **Smash Duo**, Viborix admin, confirmed bookings for Duo, Trio, Quatro (2×) and Sextet. To try the lineup lock and the notifications (bell): Smash Trio vs Rungkut Rally waits for Eko’s “I play” before Kamu can lock (log in as eko@demo.test to tap it), Surabaya Smash vs Bot Tigers is locked and ready to reveal, Darmo Drop challenged Smash Quatro, and Kenjeran Kings invited Kamu |
| lapangan@demo.test | Admin of **Demo Padel Surabaya** and **Demo Padel Jakarta**; one booking waits for confirmation |
| gilang@demo.test | Captain of Kenjeran Kings (6) |
| maya@demo.test | Captain of Darmo Drop (4) |
| rudi@demo.test | Captain of Rungkut Rally (3) |
| umar@demo.test | Captain of Galaxy Duo (2) |
| wawan@demo.test | Captain of Pakuwon Padel (7, shares Andi, Budi and Hana with other teams) |
| bot01 … bot12@demo.test | Bot players of the opponent teams Bot Tigers (6), Bot Sharks (4), Bot Trio (3) and Bot Duo (2), levels 2.0 to 4.8 |
| andi, budi, citra, … @demo.test | The other players. All have a complete profile with Surabaya as city, except budi: he has an empty profile, so Startomic is hidden for him and a ranked match with him is refused until it is filled in |

Eight team matches in November and December 2026 are already played and confirmed, so team records, player
levels and the monthly Startomic recap have data.

## Trying a team match

1. Log in as kamu@demo.test and open **Startomic**. The first screen is an overview; tap **Challenges** to answer the
   challenges waiting for you or, as captain, send one under **Challenge a team** with a confirmed booking (made under
   **Booking**). Then lock the line-ups.
2. Enter the set scores. Normally every player confirms their sets before the ratings move. In the demo, run
   `npm run demo:confirm` in a second window: all players (also the bots) confirm at once. Reopen the app to see the new
   ratings.
3. Log in as lapangan@demo.test to confirm or reject bookings in the partner panel.
