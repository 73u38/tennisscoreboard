// Newest first. The first version must equal "version" in package.json (checked by tests/changelog.test.js).
export const CHANGELOG = [
  { version: '2.96.0', date: '2027-01-01', title: 'Your own rules without a tiebreak', changes: [
    ['new', 'Custom rules: play without a tiebreak. In a race to 4 games, 3-3 is simply decided by the next game. Custom race rules start this way; a tiebreak can be switched on'],
    ['new', 'Custom rules: a classic set can go on until somebody leads by 2 games, and an even number of games can end in a tie'],
    ['fixed', 'The rules list: Custom can now be chosen'],
    ['fixed', 'Rules: changing a match with a super tiebreak to 1 set now plays a real set instead of only the super tiebreak'],
  ] },
  { version: '2.95.0', date: '2027-01-01', title: 'Players who join later', changes: [
    ['better', 'Americano and Mexicano: a player who is added after some rounds plays from the next round and then sits out in turn like everybody else, instead of playing every round to catch up. Rounds with a score stay as they are'],
  ] },
  { version: '2.94.0', date: '2027-01-01', title: 'Next rounds in one tap', changes: [
    ['new', 'Americano: when all rounds are played, one tap makes as many new rounds as you set up, for example 7 more after the first 7. Partners and opponents keep changing as much as possible'],
    ['better', 'One extra round is still possible. Mexicano makes one round at a time, because the next one depends on the standings'],
  ] },
  { version: '2.93.0', date: '2026-12-27', title: 'Casual play with a link', changes: [
    ['new', 'Casual: invite players with a link. They see where and when, type their name and say yes, without an account. The names go straight into the Americano or Mexicano'],
    ['new', 'Casual: an organiser link lets somebody else help with the scores and the settings, also without an account. It works for 7 days and you can stop it at any time'],
    ['better', 'Casual play still never counts for levels or history. Ranked, team matches and registered tournaments need an account as before'],
  ] },
  { version: '2.92.0', date: '2026-12-26', title: 'Getting a new design ready', changes: [
    ['new', 'Viborix is testing a new look for Home and Match control. You keep the design you know until it is turned on for everybody'],
    ['new', 'Administrators: Admin panel → Features → Trials turns the new design on or off for everybody, without an update from the store'],
  ] },
  { version: '2.91.1', date: '2026-12-24', title: 'Right names on the Live page', changes: [
    ['fixed', 'Live tournaments: a tournament with groups and bracket, a team match and a ranked match no longer say Mexicano'],
    ['better', 'Live tournaments: a tournament with groups and bracket shows its pairs and how many matches are played'],
  ] },
  { version: '2.91.0', date: '2026-12-24', title: 'Register for tournaments', changes: [
    ['new', 'Tournament: instead of typing the pairs, the organiser can open a registration in Viborix with a closing time, places and level limits per category, a waiting list and a fee that is paid to the organiser'],
    ['new', 'Players enter with their own account and choose a partner, who accepts in the app. If a pair cancels, the first one on the waiting list moves up'],
    ['new', 'The organiser decides per tournament whether calibrating players may enter, and whether the results count for the rating'],
    ['new', 'After the registration closes, the registered pairs go straight into the draw and the schedule. A pair that cannot come can be replaced until its first score'],
  ] },
  { version: '2.90.0', date: '2026-12-24', title: 'Tournament rules per round', changes: [
    ['new', 'Tournament with groups and bracket: one default for the match rules, and other rules for the group stage, the rounds before the quarter-finals, the quarter-finals, the semi-finals and the final where you want them'],
    ['new', 'Match rules can also be changed after the tournament is created; matches that have started keep their rules'],
    ['new', 'Schedule: the minutes per match can differ per round, so short group matches take less court time'],
    ['better', 'New tournaments start with the full FIP rules: best of 3 with a normal third set'],
  ] },
  { version: '2.89.0', date: '2026-12-24', title: 'Match history per match', changes: [
    ['better', 'Profile: a team match is one card in the match history, with the score of every set, the result of the match and the total change of your level. The way the level is calculated stays the same'],
    ['better', 'The level chart, the number of matches, the win rate and the last 5 results count whole matches, no longer every set'],
  ] },
  { version: '2.88.0', date: '2026-12-24', title: 'Team answers show at once', changes: [
    ['better', 'Joining or declining a team invitation changes the screen at once instead of after a full update of all data'],
    ['better', 'The same for creating, changing and leaving a team, vice-captains, sending and answering a challenge, and saving or locking a lineup: no more waiting for the full update'],
    ['fixed', 'A change made while the app was just updating could stay invisible for up to two minutes'],
  ] },
  { version: '2.86.0', date: '2026-12-24', title: 'Tiers in the ratings list', changes: [
    ['new', 'Ratings: the tier (Rookie, Beginner, Bronze, Silver, Gold, Platinum, World Player) stands under the name, next to the level number'],
    ['new', 'Lineup of a team match: the level number of every player has the colour of the tier. A private player shows no number and no colour'],
  ] },
  { version: '2.85.0', date: '2026-12-24', title: 'Level numbers only', changes: [
    ['better', 'Words such as Intermediate, Advanced and Semi-pro are gone: players show their level number only. At registration every starting level still has a short description of how you play'],
    ['better', 'Phone: the rating number stands right next to the name in the ratings list'],
  ] },
  { version: '2.84.0', date: '2026-12-24', title: 'Fairer level after a long break', changes: [
    ['better', 'After a break of a month or more, your first matches back move your level a little faster, and more the longer you were away, so it fits how you play now. The break itself never lowers your level'],
    ['better', 'Profile: the level reliability is no longer shown'],
  ] },
  { version: '2.83.0', date: '2026-12-24', title: 'Tiers removed', changes: [
    ['better', 'The tiers are gone: the app shows the level number again, as before'],
    ['better', 'Private profile: other players see your name and photo, not your rating. A team with a private player shows no average level'],
    ['better', 'New accounts still choose a starting level up to 3.5; a higher one is approved by a Viborix administrator'],
  ] },
  { version: '2.82.0', date: '2026-12-24', title: 'Tiers on the challenge screens', changes: [
    ['new', 'Ranked Team / Startomic: the tier (Bronze, Silver …) stands next to the level of teams and players when you search a team, answer a challenge, look for an opponent, pick a lineup and in Upcoming matches, Teams and Ranking'],
    ['new', 'The tier also shows when you pick players for a ranked match'],
    ['better', 'Private profile: other players see your name, photo and tier, no longer your rating number. City and text stay hidden. A team with a private player shows the tier of its average only'],
  ] },
  { version: '2.81.0', date: '2026-12-24', title: 'Complete profile before a match', changes: [
    ['new', 'Ranked and team matches need a complete profile: photo, city and About you. The app shows what is still missing. Casual play works without it'],
    ['better', 'Account: the public profile is always open, no longer folded away'],
    ['new', 'Website: casual play and Match control also work without an account (during testing)'],
    ['better', 'Without an account only the current casual tournament is kept. Create an account to keep your history. Tournaments already on your device stay'],
    ['fixed', 'Account no longer says for minutes that there is no internet after a short break of the connection: it tries again by itself'],
  ] },
  { version: '2.80.0', date: '2026-12-24', title: 'Seven tiers to climb', changes: [
    ['new', 'Your level now has a tier: Rookie, Beginner, Bronze (from 2.0), Silver (3.0), Gold (4.0), Platinum (5.0) and World Player (6.0). The way your rating is calculated stays the same'],
    ['new', 'Profile: see all tiers and how much you need for the next one'],
    ['better', 'New accounts choose a starting level up to Silver (3.5). Gold and above is earned in ranked matches, or approved by a Viborix administrator'],
    ['better', 'Find players: filter by tier'],
    ['new', 'Viborix administrators get a phone notification when a new player asks for Gold or above'],
  ] },
  { version: '2.79.1', date: '2026-12-24', title: 'Phone notifications can be turned on', changes: [
    ['fixed', 'Android: the switch for notifications on this phone did not appear, so no phone received a message. Turn it on under Notifications'],
  ] },
  { version: '2.79.0', date: '2026-12-23', title: 'Fairer starting levels', changes: [
    ['new', 'New accounts choose a starting level up to 4.0. Choose a higher one and you start at 4.0 until a Viborix administrator approves it'],
    ['new', 'Admin panel → Players: approve or decline starting levels above 4.0'],
    ['better', 'Admin panel: the smurf check also flags accounts whose level falls a full level within 5 matches (registered far too high)'],
  ] },
  { version: '2.78.1', date: '2026-12-23', title: 'Vice-captains in Edit team', changes: [
    ['better', 'Edit team: tick Vice-captain under a player. An invited player shows that he can become vice-captain after accepting the invitation'],
  ] },
  { version: '2.78.0', date: '2026-12-23', title: 'Vice-captains', changes: [
    ['new', 'Ranked Team / Startomic: the captain can make members vice-captain, as many as he likes, under Teams. A vice-captain prepares matches like the captain: book a court, challenge or accept, pick and lock the lineup, reveal and enter the scores'],
    ['better', 'Vice-captains get the same reminders and phone messages about matches as the captain. Name, players and vice-captains of the team stay with the captain'],
  ] },
  { version: '2.77.0', date: '2026-12-23', title: 'Duo score card with the players only', changes: [
    ['better', 'Score card of a Duo match: the team name above the players is gone, and the names of the players are larger'],
  ] },
  { version: '2.76.0', date: '2026-12-23', title: 'Cleaner score card', changes: [
    ['better', 'Score card of a team match: the date and time stand above the score box, and the bar at the bottom is gone, so more of the photo is visible'],
    ['better', 'Score card with a brand logo, for example Startomic: the venue is no longer written, the logo already shows it'],
  ] },
  { version: '2.75.0', date: '2026-12-23', title: 'The top bar stays in view', changes: [
    ['better', 'The bar at the top (logo, notifications, menu) stays in view while you scroll, on every page. On a phone held on its side it still scrolls away, to keep room for the page'],
  ] },
  { version: '2.74.0', date: '2026-12-23', title: 'Winning sets circled on the score card', changes: [
    ['better', 'Score card of a team match: both teams stand on one background and the score of every set won is circled. Larger teams: the number of sets of the winner is circled'],
    ['better', 'The score card of a brand in the Vintage colours, for example Startomic, has a cream score box'],
  ] },
  { version: '2.73.0', date: '2026-12-22', title: 'Startomic in the Vintage colours', changes: [
    ['new', 'Startomic has its own colours: rosewood, vintage blue, terracotta, dusty sage and warm cream, in the app, on the team match board, the big screen / TV, the result card and the results poster'],
    ['new', 'Admin panel → Brands: a city brand can use a ready-made colour palette instead of three own colours'],
  ] },
  { version: '2.72.0', date: '2026-12-22', title: 'Duo is best of 3', changes: [
    ['new', 'Duo (2 vs 2) is best of 3: the match ends as soon as a pair has won 2 sets, and set 3 is only played at 1-1. Matches made before this version keep their 3 sets'],
    ['better', 'After a 2-0 win the scoreboard, big screen, result card and poster show two sets, without an empty third one'],
  ] },
  { version: '2.71.0', date: '2026-12-22', title: 'Duo results poster with every set', changes: [
    ['better', 'Duo: the results poster to download shows the score of every set in large numbers, with the winning pair in its own box; no totals, MVP or standings'],
    ['new', 'The results poster of a city brand match, for example Startomic, shows the logo of the brand next to the Viborix logo'],
    ['fixed', 'Big screen of a team match on a phone, a tablet or an upright screen: long player names no longer break into single letters, and the tables fit the width'],
  ] },
  { version: '2.70.0', date: '2026-12-22', title: 'One score card for the whole team match', changes: [
    ['fixed', 'Team matches: the Result card button under a set opens the new score card with every set, not the old card with one set'],
    ['new', 'The score card of a city brand match, for example Startomic, shows the logo of the brand next to the Viborix logo'],
  ] },
  { version: '2.69.0', date: '2026-12-22', title: 'Score card for Instagram', changes: [
    ['new', 'Team matches: the result card is a score card for Instagram, as a feed post or a story. Add a photo of the match, or keep the profile photos of the players; the winners wear a crown'],
    ['new', 'Duo shows the score of every set. Larger teams show sets and games, and "Every set" lists all the scores'],
    ['fixed', 'The result card of a team match no longer lists the players as in a Mexicano'],
    ['better', 'The result card of a ranked match shows the score of the match, and team matches have a result card on their shared page'],
    ['better', 'A player with a private profile is shown with initials, never with the photo'],
  ] },
  { version: '2.68.0', date: '2026-12-22', title: 'New Duo scoreboard', changes: [
    ['new', 'Duo (2 vs 2): the scoreboard on the TV and in the app shows the score of every set next to each pair, large and without totals or standings. The winner gets a green box with a trophy'],
    ['better', 'New Duo matches are won by the team with the most sets. All 3 sets are played. Results of earlier matches stay as they are'],
  ] },
  { version: '2.67.0', date: '2026-12-22', title: 'Move a match, name the courts', changes: [
    ['new', 'Venue panel: move a booking to another free court, also while the match is being played (leaking roof, broken light). Time, lineups and scores stay as they are, and the old court can be closed at once'],
    ['new', 'Players of both teams get a message on their phone when the venue changes their court'],
    ['new', 'Venue panel → Venue: give every court its own name instead of Court 1, 2, 3. Players see it in their bookings, on the score page and on the TV'],
    ['better', 'Bookings and challenges now show the court'],
  ] },
  { version: '2.66.0', date: '2026-12-22', title: 'Match posters', changes: [
    ['new', 'Posters of upcoming team matches on the main Startomic / Ranked Team page: swipe through them, tap one to see it large, save it or share it. A poster disappears by itself after the match'],
    ['new', 'Venue admins (Venue panel → Posters) and Viborix administrators (Admin panel → Posters) upload the finished poster of a match, replace it or remove it'],
    ['new', 'Big screen on a TV: a Full screen button hides the address bar of the browser. After typing the screen code the TV goes to full screen by itself'],
  ] },
  { version: '2.65.0', date: '2026-12-22', title: 'See matches that wait for confirmation', changes: [
    ['new', 'Your level page shows ranked and team matches right after they are played: the score, who still has to confirm, and the level change to expect'],
    ['new', 'Team matches count by themselves 24 hours after the score was entered, unless a player disputes it. Confirming earlier still changes the levels at once'],
    ['new', 'Confirm all sets of a team match with one tap; a wrong set can still be rejected on its own'],
    ['fixed', 'The last set of a team match could miss from the results to confirm when the venue admin or the other captain entered it and finished the match. Recent matches are completed when the player who started them opens the app'],
    ['fixed', 'The player who started the match is also asked to confirm scores somebody else entered'],
  ] },
  { version: '2.61.0', date: '2026-12-22', title: 'Team matches fill the TV', changes: [
    ['better', 'The big screen of a team match always fits the TV without scrolling, from 2 vs 2 to 6 vs 6, also with the address bar of the TV browser or another zoom'],
    ['better', 'Quatro and Sextet: both names of a pair on one line, more room for the sets per court, and the set being played stands out'],
  ] },
  { version: '2.60.0', date: '2026-12-22', title: 'Duo is played over 3 sets', changes: [
    ['better', 'Duo (2 vs 2) team matches have 3 sets instead of 4. The team with the most games still wins'],
    ['better', 'Duo matches that were already planned show 3 sets too, and get their winner, MVP and poster after set 3. Duo matches already played over 4 sets keep their result'],
  ] },
  { version: '2.58.0', date: '2026-12-22', title: 'Notifications on your phone', changes: [
    ['new', 'Players: a message on your phone for team invitations, challenges, new, confirmed or cancelled matches, revealed lineups, tournaments you are added to and results to confirm. Tap it to open the right screen'],
    ['new', 'Venue admins: a message for every new court booking and every booking the captain withdraws'],
    ['new', 'Viborix administrators: a message for new bookings, venue registrations and reports'],
    ['new', 'Turn them on or off under Notifications in the menu; sounds and kinds can be chosen in the phone settings (Android app)'],
  ] },
  { version: '2.57.0', date: '2026-12-22', title: 'Prepared for phone notifications', changes: [
    ['better', 'Viborix is ready for messages on your phone: new matches, team invitations, court bookings and results to confirm. They are switched on in a later update; nothing changes until then'],
  ] },
  { version: '2.56.0', date: '2026-12-22', title: 'Approve tournament admins', changes: [
    ['new', 'Run a tournament with several people: whoever opens your invitation link logs in and asks for access, and you approve or decline each person under Organisers. A leaked link alone gives no access'],
    ['new', 'Requests waiting for you show up in the notifications and as a number on the Organisers button'],
    ['better', 'The person who asked sees on the same page whether the request is waiting, approved or declined'],
  ] },
  { version: '2.55.0', date: '2026-12-22', title: 'Tournament categories and a live draw', changes: [
    ['new', 'Tournament: several categories in one tournament (for example Men Rookie, Men Bronze Open, Men Gold Open), with names you type yourself. Each has its own pairs, groups, bracket and champion'],
    ['new', 'One schedule for all categories on the same courts. A player in two categories is never planned on two courts at once and gets the rest time in between'],
    ['new', 'Live draw for the technical meeting: full screen, the names roll, stop at a pair and it takes its place in the group. Draw one by one or let it run; it goes on where it was after a break'],
    ['new', 'Seeded pairs: the top pairs of the list are kept apart, the others are drawn'],
    ['better', 'Schedule, courts, groups and bracket can be shown per category for organisers, players and guests; the big screen shows the categories in turn'],
    ['fixed', 'The time field in the tournament schedule is wide enough for times with AM / PM'],
  ] },
  { version: '2.53.0', date: '2026-12-22', title: 'League table on the TV', changes: [
    ['new', 'League table on the big screen: open League → Remote screen and type the code on the TV. From a team match the same code switches the TV between the scoreboard and the league table'],
    ['fixed', 'Older smart TVs (about 2022 and 2023) showed the first score and then stopped following; they now stay live'],
    ['fixed', 'Remote screen of a team match only offers what the TV can show'],
  ] },
  { version: '2.51.0', date: '2026-12-22', title: 'Venue admins enter the scores', changes: [
    ['new', 'Venue panel → Scores: venue admins open every team match on their courts and enter the scores themselves, set by set or live, without an invitation link from the captains'],
    ['better', 'The match appears there once both captains have revealed their lineups. Captains can still enter scores too, and the players still confirm every score before levels change'],
  ] },
  { version: '2.50.0', date: '2026-12-22', title: 'Tournament ready in four steps', changes: [
    ['new', 'Tournament: create it in four steps (create, add the pairs, draw the groups, make the schedule). The draft stays on your phone until you create it'],
    ['new', 'Draw: see the groups before you confirm, draw again as often as you like, or tap two pairs to swap them'],
    ['new', 'Schedule: set opening hours and the rest time between two matches of a pair. The app shows when it ends and the longest break; what does not fit goes on the next day'],
    ['new', 'Courts tab: a board with every match per time and court. Organisers also see overlaps and other mistakes in the schedule'],
    ['new', 'Organisers and players now have their own view: players and guests see what is played now, what is next, the schedule and results, and can find their own matches by name. Organisers can look at the player view too'],
    ['better', 'The tournament list is grouped in today, coming up and past, with the progress of each tournament'],
    ['fixed', 'Changing the date of a tournament now moves its matches to the new date too'],
  ] },
  { version: '2.49.0', date: '2026-12-22', title: 'Getting ready, step by step', changes: [
    ['new', 'Startomic / Ranked Team: a Getting ready card shows how many steps are left until you can play (log in, team, players, court, opponent, lineup). Steps tick themselves off, and the next one has a button to the right screen'],
    ['new', 'Tournament: the same card leads the organiser from the name and venue to the pairs, creating it, sharing it and the first score'],
    ['better', 'Players who are not the captain see what the captain still has to do and when it is their turn; the card can be hidden and shown again'],
  ] },
  { version: '2.48.0', date: '2026-12-21', title: 'Live team board and results poster', changes: [
    ['new', 'Team matches have a new board in the Viborix colours: total games and sets like a scoreboard, the MVP, every set per court and the pair standings (P, W, GD, Pts), all updated live while sets are scored'],
    ['new', 'Live for everyone: the same board on the match screen, on the website link for spectators (Live) and on the big screen / TV, with the running sets marked LIVE and the MVP and standings marked so far'],
    ['new', 'Download poster: when a team match is over, download or share a results poster (feed 4:5 or story 9:16) with the date, score, match MVP, sets and pair standings'],
    ['better', 'The results view of team matches no longer uses the old champion and MVP boxes'],
  ] },
  { version: '2.47.0', date: '2026-12-21', title: 'Flexible teams, upcoming matches', changes: [
    ['better', 'No limit on team size: invite as many players as you like'],
    ['better', 'Teams are flexible: create one team (for example "PCR") with as many players as you like, without choosing a format. The format (Duo, Trio, Quatro or Six) is chosen per booking, and the captain picks that many players for the lineup'],
    ['better', 'No team rating any more: a team is as strong as the average level of its players (of the lineup once it is known), and every set still moves the levels of the players who played it'],
    ['better', 'My teams are one list again, no longer grouped per format; the ranking lists every team by the average level of its players'],
    ['new', 'Upcoming matches: every accepted team match shows who plays whom, when and where, with the lineups once they are revealed, and can be copied as text for a poster'],
  ] },
  { version: '2.46.0', date: '2026-12-21', title: 'Feature switches', changes: [
    ['new', 'Admin panel → Features: Viborix can turn Match control, Overlay, Ranked, Ranked Team / Startomic, Casual, Tournament, Live, My level and Ratings off for everybody, and on again at any time'],
    ['better', 'A feature that is off disappears from the menu and Home; a link to it shows that it is not available right now (data stays)'],
  ] },
  { version: '2.45.0', date: '2026-12-21', title: 'MVP and the new Quatro schedule', changes: [
    ['new', 'Startomic MVP: in every team match the pair of each team with the most games won gets the MVP badge (then game difference, then sets won); the MVP pair of the winning team is the match MVP'],
    ['new', 'Team match results like a results poster: champion, match MVP and the pairs of both teams with sets played, sets won, game difference and games won, plus a results text to share'],
    ['better', 'Quatro follows the new schedule: 1 and 3 play left, 2 and 4 right, every pair is one left and one right player; sets 1-2 are 1-2 and 3-4, then 1-4 and 3-2 against the same numbers, sets 3 and 4 swap the opponents'],
    ['better', 'Quatro: after one deuce the next deuce is a Star Point; lineup places show left or right'],
  ] },
  { version: '2.44.0', date: '2026-12-14', title: 'Auto calibration of levels', changes: [
    ['new', 'Auto calibration: the starting level you choose is only a first guess. Until your results confirm it the level is provisional (calibrating) and moves faster; a result far from the expectation moves it more, one that fits the level settles it sooner (usually after 3 to 5 matches)'],
    ['better', 'Every level has a reliability from its uncertainty: large for a new account, smaller with every result that fits the level, larger again after a surprising one'],
    ['better', 'Ratings list: players still calibrating are listed after the official levels, without a place and with their provisional level'],
    ['new', 'Admin panel: a smurf check flags accounts whose level climbs a full level within 5 matches, or that win big 3 times in a row against much stronger pairs; flagged and calibrating accounts are kept out of level-limited events'],
    ['better', 'All levels are worked out again from every confirmed match; levels after calibration change as before'],
  ] },
  { version: '2.43.2', date: '2026-12-13', title: 'Security fixes', changes: [
    ['fixed', 'Team matches: the captain of the other team joins the match by himself, without an invitation link that other players could see'],
    ['fixed', 'Map links of partner venues must be web links (https://); anything else is no longer shown as a link'],
    ['fixed', 'Online features work only with a Google account or a confirmed e-mail account'],
    ['fixed', 'The fees of a city brand can no longer be saved in its public information'],
  ] },
  { version: '2.43.1', date: '2026-12-13', title: 'Team matches at exclusive venues', changes: [
    ['better', 'Team matches are booked only at exclusive partner venues: the booking form and the list of partner courts no longer show other venues'],
  ] },
  { version: '2.43.0', date: '2026-12-13', title: 'Startomic in screens', changes: [
    ['better', 'Startomic / Ranked Team opens on a short overview: tap Teams, Challenges, Booking, Ranking, League or Matches and that part opens on its own screen instead of scrolling down one long page'],
    ['better', 'The overview shows what waits in each part (invitations, challenges waiting for you, coming bookings); on a screen the row at the top switches parts, and the back button returns to the overview'],
    ['better', 'Notifications about challenges and lineups open the Challenges screen directly'],
    ['better', 'Team matches are only shown in cities with an exclusive partner venue (today Surabaya): elsewhere the menu, Home and notifications no longer show them. Your home city in Account decides it'],
  ] },
  { version: '2.42.1', date: '2026-12-11', title: 'Private brand fees', changes: [
    ['fixed', 'The fees venues of a city brand pay are now stored privately: only Viborix administrators can read them, the public brand information no longer contains them'],
    ['better', 'Admin panel → Brands: a button moves the fees of older brands to the private place'],
  ] },
  { version: '2.42.0', date: '2026-12-11', title: 'Fairer level changes', changes: [
    ['better', 'Your level now counts the games you win as well as the result: half for winning or losing, half for your share of the games (points in Americano)'],
    ['better', 'A narrow win moves your level less than a clear one, and a close loss against a much stronger pair can even raise it a little; a win never lowers it'],
    ['better', 'Your level never gets stuck: every win or loss moves it by at least 0.01, and players who keep improving climb faster'],
    ['better', 'All levels are worked out again from every confirmed match with the new formula'],
  ] },
  { version: '2.41.1', date: '2026-12-11', title: 'Real buttons everywhere', changes: [
    ['better', 'Actions that looked like plain text (Delete team, Cancel, edit, Close, Sample names, …) are now framed buttons, so they are easier to see and harder to miss; deleting stays red'],
    ['better', 'Ask to confirm (WhatsApp) and the venue panel link in Admin → Venues look like buttons too'],
  ] },
  { version: '2.41.0', date: '2026-12-11', title: 'A shorter Startomic page', changes: [
    ['better', 'Ranked Team / Startomic is less than half as long: each match is one line that opens on a tap (the one that waits for you is already open), your teams are one row each, and booking a court, the monthly numbers and past matches fold away'],
    ['better', 'Quick links at the top jump to Teams, Challenges, Booking, Ranking, League and Matches; the rules of team matches and of the team rating open on a tap'],
    ['better', 'Coming court bookings first, three at a time; lineup places take one line each'],
  ] },
  { version: '2.40.0', date: '2026-12-11', title: 'Announcements', changes: [
    ['new', 'Announcements when the app opens: a big full-screen poster (picture or drawing, countdown, one button) or a small card at the bottom. “Later” hides one for a day, “Don’t show this again” for good'],
    ['new', 'Admin → Announcements: write, schedule, order and preview announcements in Bahasa Indonesia and English, with your own picture or one of three drawings'],
  ] },
  { version: '2.39.0', date: '2026-12-11', title: 'Bahasa Indonesia and English', changes: [
    ['new', 'Viborix now speaks Bahasa Indonesia and English. Bahasa Indonesia is the default; switch in the menu, on the About page or (on a computer) at the top right'],
  ] },
  { version: '2.38.0', date: '2026-12-11', title: 'Clear lineup lock, notifications and new icons', changes: [
    ['better', 'Ranked Team / Startomic: every match shows the lineup lock clearly: the deadline with the time left, which team has locked, the four steps (pick, “I play”, lock, reveal) with the step you are on, and “How does the lineup lock work?”'],
    ['better', 'Captains see who still has to tap “I play”, why Lock lineup is not possible yet, and a clear “Lineup locked” box; unlocking asks first'],
    ['new', 'Notifications: the bell in the menu bar (and Needs you on Home) lists results to confirm, team invitations, challenges to answer and lineups to lock, the most urgent first'],
    ['better', 'Menu and Home use one set of clear line icons instead of emoji'],
    ['better', 'Calmer animations (no more bounce) and a cleaner underline on tabs'],
  ] },
  { version: '2.37.0', date: '2026-12-08', title: 'Lock lineups until the start, or enter a played match afterwards', changes: [
    ['better', 'Ranked Team / Startomic: captains can now lock their lineup until the match starts (before: at the latest 2 hours before). Only a lineup that is still not locked at the start time loses by walkover'],
    ['new', 'Ranked Team / Startomic: played on the confirmed court but forgot to lock the lineups? Up to 48 hours after the start both captains can still lock them, reveal and enter the scores; every player confirms the scores as usual before ratings change'],
  ] },
  { version: '2.36.1', date: '2026-12-07', title: 'Simpler Match control and tournaments', changes: [
    ['better', 'Tournaments and matches no longer have a Print button; use Result card or Share link to pass on results'],
    ['better', 'Match control no longer has the Remote sync panel (own Firebase database address); Share link, Big screen and screen codes keep working as before'],
  ] },
  { version: '2.36.0', date: '2026-12-07', title: 'One format per team', changes: [
    ['new', 'Ranked Team: every team plays one format (Duo, Trio, Quatro, Sextet), chosen when the team is created, and has one team rating'],
    ['better', 'Your teams are grouped by format: open a format to see its teams or create a new team for it'],
    ['better', 'Challenges, Find an opponent and court bookings only offer teams and formats that match your team; the team ranking lists each format\'s own teams'],
    ['better', 'Teams created before this version: the captain chooses the format once under Edit team'],
  ] },
  { version: '2.35.0', date: '2026-12-07', title: 'Startomic courts in Surabaya', changes: [
    ['better', 'Startomic (players with Surabaya as their city): Book a partner court only lists the partner courts in Surabaya, no longer courts in other cities'],
    ['better', 'Book a partner court is always on the team page: without a team of your own it lists the partner courts and explains that the captain of a team books'],
  ] },
  { version: '2.34.0', date: '2026-12-07', title: 'Quatro pairs', changes: [
    ['better', 'Quatro (4 vs 4, ABCD vs EFGH): rounds 1 and 3 are AB vs EF and CD vs GH, rounds 2 and 4 are now AC vs EH and BD vs FG'],
  ] },
  { version: '2.32.0', date: '2026-12-07', title: 'Pick registered players by search', changes: [
    ['new', 'Ranked play, Ranked Team rosters and rated tournaments: type part of a name and pick the player from the list (e.g. "adi" finds Adi, Adinda and Rahadi)'],
    ['better', 'Only players with their own Viborix account can be picked; a name that is not an account is marked until you choose someone from the list'],
  ] },
  { version: '2.31.0', date: '2026-12-07', title: 'Website: log in to play', changes: [
    ['new', 'On the website, visitors without an account can watch live tournaments and log in or create an account; Match control, Ranked, Ranked Team, Casual, Tournament, My level and Ratings ask them to log in first'],
    ['better', 'A locked page explains why and has Log in and Create account buttons; the Android and iOS app are not changed'],
  ] },
  { version: '2.30.0', date: '2026-12-07', title: 'Faster start', changes: [
    ['better', 'Viborix opens faster: pages most players rarely use (Admin, Venue panel, Ranked Team, TV, Live, About, What\'s new) load only when you open them'],
    ['better', 'The Viborix logo is a smaller file, and ratings are worked out once instead of on every tap'],
  ] },
  { version: '2.29.9', date: '2026-12-07', title: 'Tidier tables and tabs', changes: [
    ['better', 'Wide tables (ratings, standings, league, venue recap and courts) now scroll sideways on a phone instead of making the whole page wider'],
    ['better', 'Tabs work with the arrow keys and screen readers, and loading screens look the same everywhere'],
    ['better', 'Short confirmations such as "Photo saved" pop up at the bottom of the screen'],
  ] },
  { version: '2.29.8', date: '2026-12-07', title: 'Your photo, easier', changes: [
    ['better', 'Add or change your profile photo by tapping your picture on Account or on My level (the camera button)'],
    ['better', 'Your photo now also shows in the menu next to your name'],
    ['better', 'A new photo shows everywhere in the app right away'],
  ] },
  { version: '2.29.7', date: '2026-12-07', title: 'Clearer questions before deleting', changes: [
    ['better', 'Questions like "Delete this match?" now open in a Viborix window with clear buttons (a red one for deleting) instead of the plain browser box; on phones it slides up from the bottom'],
    ['better', 'Escape, the back button or a tap outside answers No, so nothing is deleted by accident'],
  ] },
  { version: '2.29.6', date: '2026-12-07', title: 'Easier to tap and to use with a keyboard', changes: [
    ['better', 'On phones and tablets every button and field is at least 44 px high, so it is easier to hit with a finger'],
    ['better', 'With a keyboard you now always see a clear ring around the button or link you are on'],
  ] },
  { version: '2.29.4', date: '2026-12-06', title: 'No more blank screens', changes: [
    ['fixed', 'When a page fails to load, Viborix now shows a message with Try again and Home instead of a blank screen; the menu stays usable and your data on the device is kept'],
    ['fixed', 'The OBS overlay stays transparent and the big screen / TV quietly tries again after 30 seconds if something goes wrong'],
  ] },
  { version: '2.29.3', date: '2026-12-06', title: 'Safer remote sync', changes: [
    ['fixed', 'Remote sync of Match control and the OBS overlay accepts only a Firebase Realtime Database address and only sends the score; players, matches and tournaments never go there'],
    ['fixed', 'A database address in an overlay link now only counts for that overlay and is no longer saved on the device'],
    ['better', 'Match control → Remote sync shows the connected database and has a Disconnect button'],
  ] },
  { version: '2.29.2', date: '2026-12-05', title: 'City brand logo everywhere', changes: [
    ['fixed', 'The logo of your city brand now also shows on its Home tile, in the menu and on the team mode page (it was only in the top bar)'],
  ] },
  { version: '2.29.1', date: '2026-12-05', title: 'New web address', changes: [
    ['better', 'Viborix on the web now lives at viborix.kakatoa.my.id; shared links, the share card and the legal pages use it (the old address keeps working)'],
  ] },
  { version: '2.29.0', date: '2026-12-05', title: 'Privacy and safety', changes: [
    ['fixed', 'A private profile now really keeps your city and text to yourself: they are stored only in your own copy, other players cannot read them'],
    ['better', 'Teams: nobody is added without saying yes. The captain invites, the player joins or declines under Team invitations'],
    ['better', 'Block now also works for teams: teams with you or a blocked player as captain cannot challenge each other or take each other\'s open match, and blocked players are not offered for rosters and ranked matches'],
    ['better', 'Venue requests that are still waiting for approval are only visible to the requester and Viborix'],
    ['better', 'Creating an account now shows that you agree to the terms of service and the privacy policy'],
    ['fixed', 'Deleting an account also removes the block list and takes the player out of their teams'],
  ] },
  { version: '2.28.1', date: '2026-12-05', title: 'Menu above the ad', changes: [
    ['fixed', 'The ad banner at the bottom no longer covers the last items of the menu and other windows'],
  ] },
  { version: '2.28.0', date: '2026-12-05', title: 'Ranked Team 2vs2 to 10vs10', changes: [
    ['new', 'Ranked Team without a city brand offers every size from 2vs2 to 10vs10, picked from a dropdown in the team ranking and when booking a court'],
    ['better', 'Formats are named 2vs2 … 10vs10 (city brands keep their own names, such as Duo or Trio)'],
    ['better', 'Partner courts can register for any size from 2vs2 to 10vs10'],
  ] },
  { version: '2.27.0', date: '2026-12-04', title: 'Brand league', changes: [
    ['new', 'League table of your city brand on the Ranked Team page: points for a win and a loss per month, quarter or year, set by the brand'],
    ['new', 'A brand can count only the first matches between the same two teams in a month for its league'],
  ] },
  { version: '2.26.0', date: '2026-12-04', title: 'Ban accounts', changes: [
    ['new', 'Admin panel → Players: Viborix administrators can ban an account (it can no longer read or change anything online) and lift the ban; the player sees why'],
    ['better', 'Cancelling a stuck online tournament moved to Admin panel → Tournaments; public pages no longer show admin buttons'],
    ['fixed', 'Challenges in the new brand formats (5 and 7 to 10 a side) could not be sent, and lineups of more than 6 players were not checked completely'],
  ] },
  { version: '2.25.0', date: '2026-12-04', title: 'Own formats for city brands', changes: [
    ['new', 'A city brand can play its own Ranked Team formats: its own names, 2 to 10 players a side (5 and 7 to 10 are new), one or two rounds, and whether most games or most sets win'],
    ['better', 'Booking, challenges and team matches use the format rules of the brand of the venue’s city; one round books about half the court time'],
    ['better', 'Team rankings and team ratings show the formats of your city'],
  ] },
  { version: '2.24.0', date: '2026-12-04', title: 'Update screen', changes: [
    ['new', 'When a newer version is available the app shows it at once, with a button straight to Google Play (the website reloads to the new version)'],
    ['new', 'After an update the app shows what is new in this version'],
    ['new', 'Viborix administrators can cancel a stuck online tournament or ranked match from the list of online tournaments'],
  ] },
  { version: '2.23.0', date: '2026-12-04', title: 'Register your venue', changes: [
    ['new', 'Owners and staff of padel venues register their venue in the app (Account → Register your venue) and become its venue admin; the venue can be booked once Viborix approves it'],
    ['new', 'Admin panel: registrations waiting for approval, with Approve and Reject'],
    ['better', 'Ranked play: choose the venue from the list of partner venues (or type another one) and the court'],
    ['better', 'Ranked Team: a team now holds up to 10 players; a city brand can set a smaller limit (Startomic: 8)'],
    ['better', 'City as a dropdown: in your profile (it also picks the city brand) and in Find players, which lists the cities with players; the ratings list shows the city'],
    ['new', 'Match control: hide the overlay or delete the match, so the stream overlay is empty again'],
  ] },
  { version: '2.22.0', date: '2026-12-04', title: 'City brands (beta)', changes: [
    ['new', 'Admin panel → Brands: Viborix administrators create city brands ("<name> powered by Viborix") with logo, colours, cities, formats, league and fee settings'],
    ['new', 'A brand can make a partner venue exclusive in its city and can be shown with its logo on the big screen of a tournament'],
    ['new', 'Players whose profile city belongs to a live brand see its logo, colours and name; beta brands are only shown to administrators, who can also preview any brand on their device'],
    ['better', 'The team mode is now called Ranked Team; Startomic becomes the brand of Surabaya'],
    ['fixed', 'Saving a partner venue in the Admin panel failed with an error'],
  ] },
  { version: '2.21.0', date: '2026-12-03', title: 'Control panels', changes: [
    ['new', 'Admin panel for Viborix administrators: overview of the month, partner venues and exclusive cities, bookings of every venue, teams, players, reports, pilot metrics and test tools in one place'],
    ['better', 'The Venue panel is now the Venue panel for court admins, with tabs for bookings, court hours, metrics and invoice, and the venue details'],
  ] },
  { version: '2.20.0', date: '2026-12-03', title: 'Groundwork for Premium', changes: [
    ['better', 'Preparation for optional Viborix Premium subscriptions (not available yet); everything in the app stays free'],
  ] },
  { version: '2.19.0', date: '2026-12-03', title: 'Pilot metrics', changes: [
    ['new', 'Pilot metrics for Viborix administrators and venue admins: Startomic matches per week, unique players, players with 2 or more matches a month and matches by format'],
    ['new', 'The monthly fee for the venue (Rp2.500 per player, both teams count) from the bookings marked as played'],
    ['new', 'Export to CSV: a monthly summary for the invoice and the list of played matches behind it'],
  ] },
  { version: '2.18.0', date: '2026-12-03', title: 'Free with ads', changes: [
    ['new', 'The free Android and iOS app shows a small Google AdMob banner at the bottom of the screen; scoring screens, tournament pages, the big screen, the overlay and the website stay without ads'],
    ['new', 'Where the law asks for it (EEA, UK, Switzerland), the app first asks whether ads may be personalised; change your choice any time in About → Ad privacy choices'],
    ['better', 'New privacy policy in English and Bahasa Indonesia: what Google AdMob collects, your choices and rights, and the contact e-mail viborix@kakatoa.my.id'],
  ] },
  { version: '2.17.0', date: '2026-12-03', title: 'Exclusive cities', changes: [
    ['new', 'A partner venue can be exclusive in its city: there Startomic can only be booked at the exclusive venue; in other cities every partner venue can be booked'],
    ['better', 'A Startomic team now has at most 8 players (Sextet plus 2 substitutes); larger teams keep playing but the captain has to remove players before changing the team'],
  ] },
  { version: '2.16.0', date: '2026-12-03', title: 'Player profiles', changes: [
    ['new', 'Public profile: add a photo, your city and a short text about you; your profile also shows your Startomic teams'],
    ['new', 'Private profile: other players only see your name and level, and you do not appear in search or the ratings list'],
    ['new', 'Find players by name, city and level (any level, near my level or a level range) on the Ratings page'],
    ['new', 'Report a player or a team to the Viborix team, and block a player: they disappear from your search, ratings list and profile view'],
  ] },
  { version: '2.15.0', date: '2026-12-03', title: 'Startomic matchmaking', changes: [
    ['new', 'Challenge a team: search it by name, choose the format, court, day and time; the other captain accepts, declines or proposes another time within 48 hours'],
    ['new', 'Find an opponent: post an open match that any team can take; teams with a similar rating see it first'],
    ['new', 'A warning when the team ratings are more than 0.5 apart; the match is still allowed'],
    ['new', 'Every captain picks his own lineup by hand. It stays hidden from the other team until both lineups are locked, at the latest 2 hours before the start'],
    ['new', 'Picked players confirm with “I play”; a player in both teams can only play for one side'],
    ['new', 'Once both lineups are locked they are revealed and the team match is created; the other captain runs it together with the host'],
  ] },
  { version: '2.14.0', date: '2026-12-03', title: 'Partner courts', changes: [
    ['new', 'Startomic is played at partner courts: the home captain books a court in the app, chooses the format and a free start time; the app takes the courts and hours the format needs (Duo 1 court 2 h, Trio 1 court 3 h, Quatro 2 courts 2 h, Sextet 3 courts 2 h)'],
    ['new', 'Payment goes directly to the venue: send the booking code with one tap via WhatsApp; the venue confirms the booking in the app'],
    ['new', 'Venue panel for venue admins: confirm or reject bookings, mark played or no-show, close court hours and see the monthly recap'],
    ['better', 'A Startomic match now starts from a confirmed booking, which sets the format, court and time'],
    ['better', 'An unconfirmed booking lapses after 12 hours (at the latest 3 hours before the start) and frees the courts'],
  ] },
  { version: '2.13.0', date: '2026-12-03', title: 'Startomic', changes: [
    ['new', 'Ranked Team is now called Startomic and is played in four fixed formats: Duo 2 vs 2 (4 sets, 1 court), Trio 3 vs 3 (6 sets, 1 court), Quatro 4 vs 4 (8 sets, 2 courts) and Sextet 6 vs 6 (12 sets, 3 courts)'],
    ['new', 'Every format has its own team rating and its own team ranking'],
    ['new', 'Startomic per month: how many team matches were played, by court, team and player'],
    ['better', 'A player can be in several teams; when a player is in both teams, they play for one side only'],
    ['fixed', 'New team match: the opponent list is no longer empty when the other teams load after the page opened'],
  ] },
  { version: '2.12.1', date: '2026-12-03', title: 'Overlay fixes', changes: [
    ['better', 'The overlay opened in a normal browser explains why it is empty when no match is running, with a link to Match control (in OBS it stays transparent)'],
    ['better', 'With remote sync set, the overlay URL from Match control carries the database, so an OBS Browser Source shows the score without a control dock'],
  ] },
  { version: '2.12.0', date: '2026-12-03', title: 'Ranked Team', changes: [
    ['new', 'Ranked Team: create a team of up to 10 players (you are the captain) and play team matches of 3 vs 3 up to 10 vs 10'],
    ['new', 'Pairs 1-2, 2-3 … last-1 each play one official FIP set (race to 6, 7-5, tiebreak 6-6, Star Point) against the pair with the same numbers, twice; sets without a shared player run at the same time on several courts'],
    ['new', 'The team with the most games wins, then the most sets, then a super tie-break to 10'],
    ['new', 'Team rating and team ranking: starts at the average level of the roster and moves with every confirmed team result'],
    ['better', 'Every set of a team match changes the players’ own level by half a ranked match, calculated from the levels before the team match; a team match counts as one calibration step'],
  ] },
  { version: '2.11.0', date: '2026-12-03', title: 'Confirm your e-mail', changes: [
    ['new', 'A new account with e-mail and password gets a confirmation link by e-mail; ranked play, sync and confirming results start once the address is confirmed'],
    ['new', 'Send the confirmation e-mail again from the account page; the app notices by itself when you come back after opening the link'],
    ['better', 'Accounts made with Google are confirmed right away'],
  ] },
  { version: '2.10.1', date: '2026-12-03', title: 'One rating per account', changes: [
    ['better', 'A rating now belongs to one Viborix account only: players can no longer be registered on a device, so nobody keeps ratings for other people'],
    ['better', 'Ranked play needs a login and four players with their own account; the ratings list only shows accounts'],
  ] },
  { version: '2.10.0', date: '2026-12-03', title: 'My level', changes: [
    ['new', 'My level: your own menu with a big level card and level reliability, level progression (last 5, 10 or all results), match cards showing every player’s level, statistics with win percentage and the people you play most with'],
    ['better', 'Player pages of other players use the same profile design; the ratings list shows initials'],
  ] },
  { version: '2.9.0', date: '2026-12-02', title: 'Remote big screen', changes: [
    ['new', 'Remote screen: the organiser chooses from the phone what the TV shows — automatic, courts & live score, standings, group tables, bracket, schedule or podium'],
    ['new', 'TV pairing with a 6-character code: open …/#/tv on the TV browser and type the code from the app; no account needed on the TV'],
    ['new', 'Full-screen schedule of the next matches on the big screen'],
  ] },
  { version: '2.8.1', date: '2026-12-02', title: 'New logo & app start', changes: [
    ['new', 'New Viborix logo and colours (navy, teal, orange, yellow) in the app, icons, splash screen and big screen'],
    ['new', 'The app opens with a short logo screen, then a welcome page to log in or create an account (or continue without one)'],
    ['better', 'On phones the menu opens as a window with big buttons instead of a row of links at the top'],
    ['better', 'In the Android and iOS app you stay logged in until you log out'],
    ['better', 'About page with the app description; the home page shows the logo in the middle'],
  ] },
  { version: '2.8.0', date: '2026-12-02', title: 'Ranked, Casual & Tournament', changes: [
    ['new', 'Ranked play: a match of 4 registered players with the official FIP rules (best of 3, tiebreak 6-6, Star Point); only ranked matches change the level'],
    ['new', 'Tournament: group stage and knockout bracket (round of 32 / 16, quarter-finals, semi-finals, final, 3rd place) with fixed pairs or pairs drawn from single players'],
    ['new', 'Tournament schedule: venue, address (Google Maps), date, automatic match times and courts, every time and court can be changed'],
    ['new', 'Big screen for tournaments: courts now and next, group tables and bracket in turn, upcoming matches, champions podium'],
    ['better', 'Casual play (Americano / Mexicano) no longer changes ratings; earlier rated tournaments stay in the history'],
  ] },
  { version: '2.7.0', date: '2026-12-02', title: 'Big screen & motion', changes: [
    ['new', 'New big screen for the club TV: large courts with live points and serve, leaderboard with rank movement, round progress, clock and a champions podium when the tournament is finished'],
    ['better', 'Smooth animations: pages, cards, score changes and standings that slide to their new place'],
    ['better', 'On phones dialogs open as a sheet from the bottom, like a native app'],
  ] },
  { version: '2.6.1', date: '2026-12-02', title: 'Finish a tournament', changes: [
    ['new', 'Finish tournament: afterwards scores, rounds and settings are locked on every phone; the owner can open it again'],
    ['better', 'Android updates install over the previous version (from 2.6.0 on, every APK has the same signature)'],
  ] },
  { version: '2.6.0', date: '2026-12-02', title: 'Organisers', changes: [
    ['new', 'Co-organisers: an invitation link lets more people run a tournament, each from their own phone'],
    ['new', 'Scores entered on several phones are merged court by court and appear everywhere at once'],
    ['new', 'Fair standings: players with fewer matches get their own average for every missing match (can be switched off)'],
    ['new', 'Log in with Google in the Android and iOS apps'],
  ] },
  { version: '2.5.0', date: '2026-11-30', title: 'Confirmed results', changes: [
    ['new', 'Rated online results count only after all four players confirm the same score; anybody can dispute it'],
    ['new', 'Live page: everybody can watch online tournaments without an account'],
    ['new', 'Result cards with your own photo for Instagram, Threads, WhatsApp, X and Facebook'],
    ['new', 'Log in with Google on the web'],
  ] },
  { version: '2.4.0', date: '2026-11-30', title: 'Accounts', changes: [
    ['new', 'Online accounts: ratings, match history and tournaments on every device'],
    ['new', 'Share links for tournaments and single matches: live scores without an account, ready for WhatsApp'],
    ['new', 'Tournaments you play in appear in your list, live and read only'],
  ] },
  { version: '2.3.0', date: '2026-11-30', title: 'Player ratings', changes: [
    ['new', 'Player ratings from 0.5 to 7.0 with calibration, rating chart and match history'],
    ['new', 'Rated tournaments: results move the ratings of registered players'],
    ['new', 'Edit tournament settings, also while it is running: name, rules, rounds, courts, players'],
    ['new', 'Change log in the app'],
    ['better', 'Clearer deuce options: golden point straight at 40-40, 1× deuce then golden point, Star Point, advantage'],
    ['fixed', 'Score boxes no longer show the score of the previous round'],
  ] },
  { version: '2.2.0', date: '2026-11-30', title: 'Viborix', changes: [
    ['new', 'New name: Viborix, by Kakatoa Network'],
    ['new', 'Android and iOS apps: vibration, screen stays on, back button, share sheet'],
    ['new', 'Web version online'],
  ] },
  { version: '2.1.0', date: '2026-11-28', title: 'FIP rules', changes: [
    ['new', 'Star Point, FIP tiebreak and super tiebreak, change-of-ends reminders'],
    ['new', 'Set formats: race to N, classic N games, total N games'],
    ['new', 'Weekly setup: number of players, name fields and court advice'],
  ] },
  { version: '2.0.0', date: '2026-11-28', title: 'Rewrite', changes: [
    ['new', 'Rewritten in React: tennis and padel scoreboard with overlay for streaming'],
    ['new', 'Padel tournaments: Americano and Mexicano with live scoring and big screen'],
  ] },
]
export const VERSION = CHANGELOG[0].version
