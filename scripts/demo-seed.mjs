// Fills the local Firebase emulators with a demo world to try Startomic: accounts, teams of every size, partner courts,
// played team matches (all formats, ratings and the monthly recap) and confirmed bookings for every format.
// Never touches the real project: it only talks to 127.0.0.1 (project demo-viborix). Run it with: npm run demo
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { Timestamp, doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { slotsOf, startAt } from '../src/lib/booking.js'
import { setSets } from '../src/lib/padel.js'
import { recordTournament, signature } from '../src/lib/rating.js'
import { newTeamMatch, teamStatus } from '../src/lib/team.js'

// a complete profile: needed before a ranked or team match (2.81.0); Budi has none, to try the message
const complete = { city: 'Surabaya', bio: 'Left side, plays in the evening', photo: true }
const PROJECT = 'demo-viborix'
const AUTH = 'http://127.0.0.1:9099'
export const PASSWORD = 'demo1234'

// ---------------------------------------------------------------- accounts
const people = [
  ['kamu', 'Kamu Demo', 3.4], ['lapangan', 'Admin Lapangan', 3],
  ['andi', 'Andi', 3.6], ['budi', 'Budi', 3.1], ['citra', 'Citra', 2.9], ['dewi', 'Dewi', 3.3], ['eko', 'Eko', 2.7], ['fajar', 'Fajar', 3.8],
  ['gilang', 'Gilang', 4.1], ['hana', 'Hana', 3.5], ['indra', 'Indra', 3.9], ['joko', 'Joko', 3.2], ['kiki', 'Kiki', 3.0], ['lina', 'Lina', 3.4],
  ['maya', 'Maya', 3.3], ['nanda', 'Nanda', 2.8], ['oka', 'Oka', 3.6], ['putri', 'Putri', 3.1],
  ['rudi', 'Rudi', 2.9], ['sari', 'Sari', 3.2], ['tono', 'Tono', 3.0],
  ['umar', 'Umar', 3.7], ['vina', 'Vina', 3.5],
  ['wawan', 'Wawan', 3.3], ['yudi', 'Yudi', 3.0], ['zahra', 'Zahra', 3.6], ['xena', 'Xena', 2.6],
  // bot players for the opponent teams you can play against, with spread levels
  ...Array.from({ length: 12 }, (_, i) => [`bot${String(i + 1).padStart(2, '0')}`, `Bot ${String(i + 1).padStart(2, '0')}`,
    [2.2, 4.6, 3.0, 3.9, 2.5, 4.2, 3.4, 2.8, 4.8, 3.1, 2.0, 3.7][i]]),
]
const uid = (k) => `demo-${k}`
const email = (k) => `${k}@demo.test`
const start = Object.fromEntries(people.map(([k, , s]) => [uid(k), s]))
const nameOf = Object.fromEntries(people.map(([k, n]) => [uid(k), n]))

async function createAccounts() {
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' })
  for (const [k, n] of people) {
    const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ localId: uid(k), email: email(k), password: PASSWORD, emailVerified: true, displayName: n }) })
    if (!r.ok) throw new Error(`Account ${k}: ${r.status} ${await r.text()}`)
  }
}

// ---------------------------------------------------------------- teams and courts
// teams are flexible (2.46.0): no format of their own, the format and the lineup are chosen per match
const teams = [
  { id: 'demo-smash', name: 'Surabaya Smash', owner: 'kamu', members: ['kamu', 'andi', 'budi', 'citra', 'dewi', 'eko', 'fajar'] },
  { id: 'demo-smash4', name: 'Smash Quatro', owner: 'kamu', members: ['kamu', 'andi', 'budi', 'citra', 'dewi'] },
  { id: 'demo-smash3', name: 'Smash Trio', owner: 'kamu', members: ['kamu', 'dewi', 'eko', 'fajar'] },
  { id: 'demo-smash2', name: 'Smash Duo', owner: 'kamu', members: ['kamu', 'fajar'] },
  { id: 'demo-kings', name: 'Kenjeran Kings', owner: 'gilang', members: ['gilang', 'hana', 'indra', 'joko', 'kiki', 'lina'] },
  { id: 'demo-darmo', name: 'Darmo Drop', owner: 'maya', members: ['maya', 'nanda', 'oka', 'putri'] },
  { id: 'demo-rungkut', name: 'Rungkut Rally', owner: 'rudi', members: ['rudi', 'sari', 'tono'] },
  { id: 'demo-galaxy', name: 'Galaxy Duo', owner: 'umar', members: ['umar', 'vina'] },
  // a player may be in several teams: Andi, Budi and Hana also play here
  { id: 'demo-pakuwon', name: 'Pakuwon Padel', owner: 'wawan', members: ['wawan', 'yudi', 'zahra', 'xena', 'andi', 'budi', 'hana'] },
  // bot teams: opponents for every format, from weak to strong
  { id: 'demo-bot-tigers', name: 'Bot Tigers', owner: 'bot01', members: ['bot01', 'bot02', 'bot03', 'bot04', 'bot05', 'bot06'] },
  { id: 'demo-bot-sharks', name: 'Bot Sharks', owner: 'bot07', members: ['bot07', 'bot08', 'bot09', 'bot10'] },
  { id: 'demo-bot-trio', name: 'Bot Trio', owner: 'bot11', members: ['bot11', 'bot12', 'bot03'] },
  { id: 'demo-bot-duo', name: 'Bot Duo', owner: 'bot09', members: ['bot09', 'bot06'] },
].map((t) => ({ ...t, owner: uid(t.owner), members: t.members.map(uid) }))
const team = Object.fromEntries(teams.map((t) => [t.id, t]))
const avg = (ids) => Math.round((ids.reduce((s, x) => s + start[x], 0) / ids.length) * 100) / 100

const ALL = ['duo', 'trio', 'quatro', 'sextet', 'n5']
const venues = [
  { id: 'demo-sby', name: 'Demo Padel Surabaya', city: 'Surabaya', address: 'Jl. Contoh No. 1, Surabaya', courts: 4, exclusive: true },
  { id: 'demo-jkt', name: 'Demo Padel Jakarta', city: 'Jakarta', address: 'Jl. Contoh No. 2, Jakarta', courts: 3, exclusive: false },
].map((v) => ({ ...v, maps: '', whatsapp: '081200000000', open: 7, close: 23, tz: 7, formats: ALL,
  priceNote: 'Demo: bayar langsung ke admin lapangan', admins: [uid('lapangan')], active: true }))

// ---------------------------------------------------------------- played team matches
const SCORES = [[6, 3], [4, 6], [7, 5], [6, 2], [5, 7], [7, 6], [6, 4], [3, 6], [6, 1], [6, 7], [7, 5], [2, 6]]
const played = [
  { home: 'demo-smash', away: 'demo-kings', n: 6, venue: 'demo-sby', date: '2026-11-14', hour: 16 },
  { home: 'demo-smash4', away: 'demo-darmo', n: 4, venue: 'demo-sby', date: '2026-11-21', hour: 8 },
  { home: 'demo-bot-trio', away: 'demo-rungkut', n: 3, venue: 'demo-sby', date: '2026-11-28', hour: 10 },
  { home: 'demo-galaxy', away: 'demo-smash2', n: 2, venue: 'demo-jkt', date: '2026-12-01', hour: 19 },
  { home: 'demo-kings', away: 'demo-pakuwon', n: 6, venue: 'demo-sby', date: '2026-12-02', hour: 18 },
  { home: 'demo-rungkut', away: 'demo-smash3', n: 3, venue: 'demo-sby', date: '2026-12-02', hour: 9 },
  { home: 'demo-bot-tigers', away: 'demo-kings', n: 6, venue: 'demo-jkt', date: '2026-11-20', hour: 18 },
  { home: 'demo-bot-sharks', away: 'demo-darmo', n: 4, venue: 'demo-sby', date: '2026-12-01', hour: 7 },
]

function teamMatch(g, i) {
  const [a, b] = [team[g.home], team[g.away]]
  const la = a.members.slice(0, g.n)
  const lb = b.members.filter((x) => !la.includes(x)).slice(0, g.n)
  const profiles = Object.fromEntries([...la, ...lb].map((x) => [nameOf[x], x]))
  let t = newTeamMatch({ teamA: a, teamB: b, lineupA: la.map((x) => nameOf[x]), lineupB: lb.map((x) => nameOf[x]), profiles,
    venue: venues.find((v) => v.id === g.venue).name, date: g.date, time: `${String(g.hour).padStart(2, '0')}:00`,
    brand: venues.find((v) => v.id === g.venue).city === 'Surabaya' ? 'startomic' : '' })
  t = { ...t, id: `demo-match-${i + 1}`, owner: a.owner, createdAt: `${g.date}T0${i}:00:00.000Z` }
  let k = i * 5
  t.rounds.forEach((r, ri) => r.matches.forEach((_, ci) => { t = setSets(t, ri, ci, [SCORES[k++ % SCORES.length]]) }))
  if (teamStatus(t).needsDecider) {                      // keep the demo simple: no super tie-break
    const ri = t.rounds.length - 1
    t = setSets(t, ri, 0, [[6, 0]])
  }
  return { ...t, finished: true }
}

// ---------------------------------------------------------------- upcoming bookings (confirmed, one per format)
const day = (plus) => new Date(Date.now() + 7 * 3600000 + plus * 86400000).toISOString().slice(0, 10)
const bookings = [
  { id: 'duo01-demo', format: 'duo', hours: 2, courts: [1], date: day(1), hour: 8, team: 'demo-smash2', opponent: 'demo-galaxy', status: 'confirmed' },
  { id: 'trio1-demo', format: 'trio', hours: 3, courts: [2], date: day(1), hour: 10, team: 'demo-smash3', opponent: 'demo-rungkut', status: 'confirmed' },
  { id: 'quat1-demo', format: 'quatro', hours: 2, courts: [1, 2], date: day(2), hour: 8, team: 'demo-smash4', opponent: 'demo-darmo', status: 'confirmed' },
  { id: 'sext1-demo', format: 'sextet', hours: 2, courts: [1, 2, 3], date: day(2), hour: 16, team: 'demo-smash', opponent: 'demo-bot-tigers', status: 'confirmed' },
  { id: 'quat2-demo', format: 'quatro', hours: 2, courts: [3, 4], date: day(1), hour: 8, team: 'demo-smash4', opponent: 'demo-bot-sharks', status: 'confirmed' },
  // Darmo Drop's own court: they challenged Smash Quatro with it (see challenges below)
  { id: 'quat3-demo', format: 'quatro', hours: 2, courts: [1, 2], date: day(3), hour: 10, team: 'demo-darmo', opponent: '', status: 'confirmed' },
  // waiting for the venue: log in as the venue admin to confirm it
  { id: 'wait1-demo', format: 'sextet', hours: 2, courts: [1, 2, 3], date: day(3), hour: 19, team: 'demo-kings', opponent: 'demo-pakuwon', status: 'pending' },
].map((b) => ({ ...b, venue: 'demo-sby', month: b.date.slice(0, 7), start: startAt(b.date, b.hour, 7), captain: team[b.team].owner }))

// ---------------------------------------------------------------- challenges (lineup lock and notifications to try)
// Smash Trio vs Rungkut Rally: accepted, Dewi said "I play", Eko not yet, so Kamu cannot lock yet; Rungkut already locked.
// Surabaya Smash vs Bot Tigers: both lineups locked on a confirmed court, ready to reveal.
// Darmo Drop challenged Smash Quatro: Kamu answers. Kenjeran Kings invited Kamu to the team.
const challengeTime = (b) => ({ date: b.date, time: `${String(b.hour).padStart(2, '0')}:00` })
const bookingOf = (id) => bookings.find((b) => b.id === id)
const challenges = [
  { id: 'demo-ch-trio', a: 'demo-smash3', b: 'demo-rungkut', n: 3, booking: 'trio1-demo', status: 'accepted', locks: [false, true],
    lineups: { a: [['kamu', 'dewi', 'eko'], false], b: [['rudi', 'sari', 'tono'], true] }, picks: { dewi: 'a', rudi: 'b', sari: 'b', tono: 'b' } },
  { id: 'demo-ch-sext', a: 'demo-smash', b: 'demo-bot-tigers', n: 6, booking: 'sext1-demo', status: 'accepted', locks: [true, true],
    lineups: { a: [['kamu', 'andi', 'budi', 'citra', 'dewi', 'eko'], true], b: [['bot01', 'bot02', 'bot03', 'bot04', 'bot05', 'bot06'], true] },
    picks: Object.fromEntries([...['kamu', 'andi', 'budi', 'citra', 'dewi', 'eko'].map((k) => [k, 'a']), ...['bot01', 'bot02', 'bot03', 'bot04', 'bot05', 'bot06'].map((k) => [k, 'b'])]) },
  { id: 'demo-ch-quat', a: 'demo-darmo', b: 'demo-smash4', n: 4, booking: 'quat3-demo', status: 'sent', locks: [false, false], lineups: {}, picks: {} },
]

// ---------------------------------------------------------------- write
async function seed() {
  await createAccounts()
  const env = await initializeTestEnvironment({ projectId: PROJECT,
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } })
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const put = (path, data) => setDoc(doc(db, path), data)
    for (const [k, n] of people) {
      await put(`users/${uid(k)}`, { name: n, key: n.toLowerCase(), start: start[uid(k)], ...(k === 'budi' ? {} : complete), updatedAt: serverTimestamp() })
      await put(`names/${n.toLowerCase()}`, { uid: uid(k) })
    }
    await put(`admins/${uid('kamu')}`, { demo: true })
    // announcements (Admin → Announcements): two posters and a small card
    const soon = Date.now() + 3 * 86400000 + 5 * 3600000
    await put('meta/announcements', { updatedAt: serverTimestamp(), items: [
      { id: 'demo-cup', variant: 'big', active: true, once: false, theme: 'court', image: '', start: 0, end: 0, countdown: soon,
        title: 'Startomic Cup Musim 2 dibuka!', body: 'Daftarkan timmu sebelum pendaftaran ditutup. 16 tim, hadiah total Rp10 juta, final di Kenjeran.',
        cta: 'Daftar sekarang', link: '#/team', titleEn: 'Startomic Cup season 2 is open!', bodyEn: 'Register your team before entries close. 16 teams, Rp10 million in prizes, final in Kenjeran.', ctaEn: 'Register now' },
      { id: 'demo-ranking', variant: 'big', active: true, once: false, theme: 'trophy', image: '', start: 0, end: 0, countdown: 0,
        title: 'Ranking bulanan sudah keluar', body: 'Lihat siapa juara November dan di mana posisimu sekarang.', cta: 'Lihat ranking', link: '#/players',
        titleEn: 'Monthly ranking is out', bodyEn: 'See who won November and where you stand now.', ctaEn: 'See the ranking' },
      { id: 'demo-lang', variant: 'small', active: true, once: false, theme: 'spark', image: '', start: 0, end: 0, countdown: 0,
        title: 'Viborix kini berbahasa Indonesia', body: 'Ganti ke English kapan saja di menu.', cta: 'Buka menu bahasa', link: '#/about',
        titleEn: 'Viborix now speaks Indonesian', bodyEn: 'Switch to Bahasa Indonesia any time in the menu.', ctaEn: 'Language settings' },
    ] })
    const created = Timestamp.fromMillis(Date.parse('2026-11-01T00:00:00Z'))
    for (const t of teams) {
      await put(`teams/${t.id}`, { owner: t.owner, name: t.name, members: t.members, start: avg(t.members), deleted: false, createdAt: created, updatedAt: serverTimestamp(),
        ...(t.id === 'demo-kings' ? { invites: [uid('kamu')] } : {}) })
    }
    for (const v of venues) {
      const { id, ...body } = v
      await put(`venues/${id}`, { ...body, updatedAt: serverTimestamp() })
    }
    // Surabaya is exclusive: only the exclusive demo venue takes bookings there (Jakarta stays open to every partner)
    await put('cities/surabaya', { venues: venues.filter((v) => v.exclusive).map((v) => v.id), updatedAt: serverTimestamp() })
    // city brands: Startomic is the brand of Surabaya (live); a beta brand for Jakarta that only administrators see.
    // Kamu Demo lives in Surabaya, so the app shows Startomic.
    const league = { pointsWin: 3, pointsLoss: 0, season: 'monthly' }
    const brandBase = { tagline: '', logo: '', tournaments: true, league, bookingRequired: true, confirmBy: 'venue', maxVsSameTeam: 0, updatedAt: serverTimestamp() }
    await put('brands/startomic', { ...brandBase, name: 'Startomic', poweredBy: false, status: 'live', cities: ['surabaya'], formats: ['duo', 'trio', 'quatro', 'sextet', 'n5'],
      formatRules: { n5: { name: 'Startomic Lima', legs: 1, winBy: 'sets' } },
      colors: { primary: '#2f6e68', accent: '#e8d3b0', nav: '#7a2a1e', palette: 'vintage' }, billing: { type: 'venue', perPlayer: 2500, exclusiveFee: 1500000, freeRankedPerMonth: 0, captainPremium: false } })
    await put('brands/jakarta-padel-league', { ...brandBase, name: 'Jakarta Padel League', poweredBy: true, status: 'beta', cities: ['jakarta'], formats: ['duo', 'quatro'],
      colors: { primary: '#7a2e8c', accent: '#f2b705', nav: '#2b1035' }, bookingRequired: false, confirmBy: 'captains', maxVsSameTeam: 2,
      billing: { type: 'premium', perPlayer: 0, exclusiveFee: 0, freeRankedPerMonth: 4, captainPremium: true } })
    await put(`users/${uid('kamu')}`, { name: 'Kamu Demo', key: 'kamu demo', start: start[uid('kamu')], ...complete, updatedAt: serverTimestamp() })
    for (const [i, g] of played.entries()) {
      const t = teamMatch(g, i)
      await put(`tournaments/${t.id}`, { owner: t.owner, name: t.name, members: Object.values(t.profiles), deleted: false, shared: false,
        finished: true, updatedAt: serverTimestamp(), json: JSON.stringify(t) })
      for (const m of recordTournament([], t, `${g.date}T${String(g.hour + 2).padStart(2, '0')}:00:00.000Z`)) {
        const players = [...m.a, ...m.b]
        await put(`matches/${m.id.replaceAll(':', '_')}`, { owner: t.owner, tournament: t.id, players, deleted: false, updatedAt: serverTimestamp(),
          json: JSON.stringify({ ...m, online: undefined, votes: undefined }), votes: Object.fromEntries(players.map((p) => [p, `ok:${signature(m)}`])) })
      }
    }
    for (const b of bookings) {
      const { id, ...body } = b
      const decided = b.status === 'confirmed'
      await put(`bookings/${id}`, { ...body, start: Timestamp.fromMillis(b.start),
        expiresAt: Timestamp.fromMillis(decided ? b.start - 3 * 3600000 : Math.min(Date.now() + 12 * 3600000, b.start - 3 * 3600000)),
        reason: '', decidedBy: decided ? uid('lapangan') : '', createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      for (const s of slotsOf(b)) {
        const [, , hh, court] = s.match(/^(.*)_(\d{4}-\d{2}-\d{2})_(\d{2})_(\d+)$/).slice(1)
        await put(`slots/${s}`, { venue: b.venue, date: b.date, hour: Number(hh), court: Number(court), booking: id, by: b.captain })
      }
    }
    for (const c of challenges) {
      const names = [team[c.a].name, team[c.b].name]
      await put(`challenges/${c.id}`, { a: c.a, b: c.b, names, n: c.n, booking: c.booking, venue: 'Demo Padel Surabaya', ...challengeTime(bookingOf(c.booking)),
        status: c.status, locks: c.locks, host: '', match: '', invite: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      for (const [side, [players, locked]] of Object.entries(c.lineups)) {
        await put(`challenges/${c.id}/lineups/${side}`, { players: players.map(uid), locked, updatedAt: serverTimestamp() })
      }
      for (const [k, side] of Object.entries(c.picks)) await put(`challenges/${c.id}/picks/${uid(k)}`, { side, updatedAt: serverTimestamp() })
    }
  })
  await env.cleanup()
  console.log(`
Demo data ready (local emulator only, project ${PROJECT}). Password for every account: ${PASSWORD}
  ${email('kamu')}       captain of Surabaya Smash (7 players), Viborix admin, 4 confirmed bookings (Duo, Trio, Quatro, Sextet),
                       a Trio lineup to lock, a Sextet ready to reveal, a challenge to answer and a team invitation
  ${email('lapangan')}   admin of Demo Padel Surabaya and Demo Padel Jakarta (1 booking waiting for confirmation)
  ${email('gilang')}     captain of Kenjeran Kings (6)   ${email('maya')}  Darmo Drop (4)   ${email('rudi')}  Rungkut Rally (3)
  ${email('umar')}       captain of Galaxy Duo (2)       ${email('wawan')} Pakuwon Padel (7, shares Andi, Budi, Hana)
  bot teams to play against: Bot Tigers (6), Bot Sharks (4), Bot Trio (3), Bot Duo (2); bot01@demo.test … bot12@demo.test
  other players: <name>@demo.test (andi, budi, citra, dewi, eko, fajar, hana, …)
`)
}

seed().catch((e) => { console.error(e); process.exit(1) })
