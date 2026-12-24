// Texts of the push messages, per language of the phone (devices/{token}.lang). {name} is filled from the values.
export const TEXTS = {
  id: {
    'team.invite': ['Undangan tim', '{team} mengundang kamu bergabung. Buka untuk menerima atau menolak.'],
    'team.joined': ['Pemain baru di {team}', '{player} menerima undangan kamu.'],
    'challenge.sent': ['{a} menantang {b}', '{when} di {venue}. Terima atau tolak dalam 48 jam.'],
    'challenge.accepted': ['Match baru: {a} vs {b}', '{when} di {venue}.'],
    'challenge.declined': ['Tantangan ditolak', '{b} tidak bisa bermain {when}.'],
    'challenge.cancelled': ['Match dibatalkan: {a} vs {b}', 'Match {when} di {venue} tidak jadi dimainkan.'],
    'challenge.lock': ['Lineup lawan sudah dikunci', '{a} vs {b}, {when}. Kunci lineup kamu sebelum match dimulai.'],
    'challenge.ready': ['Kedua lineup terkunci', '{a} vs {b}, {when}. Buka lineup dan mulai match.'],
    'challenge.revealed': ['Lineup dibuka: {a} vs {b}', 'Lihat siapa melawan siapa.'],
    'booking.new': ['Booking baru: {venue}', '{team}, {when}, {courts}. Konfirmasi sebelum {until}.'],
    'booking.withdrawn': ['Booking dibatalkan kapten: {venue}', '{team}, {when}, {courts}.'],
    'booking.confirmed': ['Lapangan dikonfirmasi', '{venue}, {when}, {courts}.'],
    'booking.rejected': ['Booking ditolak', '{venue}, {when}. {reason}'],
    'booking.cancelled': ['Booking dibatalkan venue', '{venue}, {when}. {reason}'],
    'booking.moved': ['Pindah lapangan: {venue}', '{team}, {when}: sekarang di {courts} (sebelumnya {old}).'],
    'venue.request': ['Pendaftaran venue baru', '{venue} ({city}) menunggu persetujuan.'],
    'venue.approved': ['Venue kamu disetujui', '{venue} sekarang venue mitra Viborix.'],
    'report.new': ['Laporan baru', 'Ada laporan pemain atau tim untuk ditinjau.'],
    'level.wish': ['Permintaan level {level}', '{player} minta mulai dari level {level}. Setujui atau tolak.'],
    'match.confirm': ['Hasil untuk dikonfirmasi', '{event}: {score}. Cek skornya, rating berubah setelah semua pemain konfirmasi.'],
    'match.confirm24': ['Hasil untuk dikonfirmasi', '{event}: {score}. Salah? Tolak dalam 24 jam. Setelah itu rating berubah otomatis.'],
    'tournament.added': ['Match baru', 'Kamu terdaftar di {name}.'],
    'entry.invite': ['Undangan pasangan', '{player} mengajak kamu berpasangan di {event}. Buka untuk setuju atau menolak.'],
    'entry.accepted': ['Pasangan lengkap', '{player} setuju bermain bersama kamu di {event}.'],
    'entry.declined': ['Pasangan menolak', '{player} tidak bisa ikut {event}. Pilih pasangan lain.'],
    'entry.ask': ['Pendaftar baru: {event}', '{pair} menunggu persetujuan kamu.'],
    'entry.approved': ['Pendaftaran diterima', 'Kalian diterima di {event}.'],
    'entry.added': ['Kamu didaftarkan', 'Penyelenggara mendaftarkan kamu dan pasangan di {event}.'],
    'entry.cancelled': ['Pendaftaran dibatalkan', 'Pasangan kamu membatalkan pendaftaran di {event}.'],
    'entry.removed': ['Pendaftaran dihapus', 'Penyelenggara menghapus pendaftaran kalian di {event}.'],
    'entry.up': ['Kalian dapat tempat', 'Ada pasangan yang batal di {event}. Kalian naik dari daftar cadangan.'],
  },
  en: {
    'team.invite': ['Team invitation', '{team} invited you to join. Open to accept or decline.'],
    'team.joined': ['New player in {team}', '{player} accepted your invitation.'],
    'challenge.sent': ['{a} challenged {b}', '{when} at {venue}. Accept or decline within 48 hours.'],
    'challenge.accepted': ['New match: {a} vs {b}', '{when} at {venue}.'],
    'challenge.declined': ['Challenge declined', '{b} cannot play {when}.'],
    'challenge.cancelled': ['Match cancelled: {a} vs {b}', 'The match {when} at {venue} is off.'],
    'challenge.lock': ['Your opponent locked the lineup', '{a} vs {b}, {when}. Lock yours before the match starts.'],
    'challenge.ready': ['Both lineups are locked', '{a} vs {b}, {when}. Reveal the lineups and start the match.'],
    'challenge.revealed': ['Lineups revealed: {a} vs {b}', 'See who plays whom.'],
    'booking.new': ['New booking: {venue}', '{team}, {when}, {courts}. Confirm before {until}.'],
    'booking.withdrawn': ['Booking cancelled by the captain: {venue}', '{team}, {when}, {courts}.'],
    'booking.confirmed': ['Court confirmed', '{venue}, {when}, {courts}.'],
    'booking.rejected': ['Booking rejected', '{venue}, {when}. {reason}'],
    'booking.cancelled': ['Booking cancelled by the venue', '{venue}, {when}. {reason}'],
    'booking.moved': ['Court changed: {venue}', '{team}, {when}: now on {courts} (was {old}).'],
    'venue.request': ['New venue registration', '{venue} ({city}) is waiting for approval.'],
    'venue.approved': ['Your venue is approved', '{venue} is now a Viborix partner venue.'],
    'report.new': ['New report', 'A player or team was reported and needs a review.'],
    'level.wish': ['Level {level} requested', '{player} asks to start at level {level}. Approve or decline.'],
    'match.confirm': ['Result to confirm', '{event}: {score}. Check the score, ratings change once every player confirmed.'],
    'match.confirm24': ['Result to confirm', '{event}: {score}. Wrong? Dispute it within 24 hours. After that ratings change by themselves.'],
    'tournament.added': ['New match', 'You are playing in {name}.'],
    'entry.invite': ['Partner invitation', '{player} asks you to play {event} together. Open to accept or decline.'],
    'entry.accepted': ['Your pair is complete', '{player} plays {event} with you.'],
    'entry.declined': ['Partner declined', '{player} cannot play {event}. Choose another partner.'],
    'entry.ask': ['New registration: {event}', '{pair} are waiting for your approval.'],
    'entry.approved': ['Registration accepted', 'You are in: {event}.'],
    'entry.added': ['You were registered', 'The organiser registered you and your partner for {event}.'],
    'entry.cancelled': ['Registration cancelled', 'Your partner cancelled your registration for {event}.'],
    'entry.removed': ['Registration removed', 'The organiser removed your registration for {event}.'],
    'entry.up': ['You have a place', 'A pair cancelled at {event}. You moved up from the waiting list.'],
  },
}

const pad = (n) => String(n).padStart(2, '0')
// written out here: the short names of toLocaleDateString differ between Node and Cloudflare versions
const DAYS = { id: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] }
const MONTHS = { id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] }
/** 'YYYY-MM-DD' + 'HH:MM' (both local time at the venue) as "Sab, 26 Des 19:00". */
export function dayTime({ date, time }, lang) {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return `${date} ${time}`
  return `${DAYS[lang][d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[lang][d.getUTCMonth()]} ${time}`
}
/** A moment (ms) as { date, time } on the clock of a venue with UTC offset tz (hours). */
export function atVenue(ms, tz) {
  const d = new Date(ms + (Number(tz) || 0) * 3600000)
  return { date: d.toISOString().slice(0, 10), time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` }
}

/** The courts of a booking: 'lapangan 1, 2', or with the names the venue gave them 'Center, lapangan 2'. */
export function courtText({ courts, names = [] }, lang) {
  const word = lang === 'en' ? 'court' : 'lapangan'
  if (!courts.some((n) => names[n - 1])) return `${word} ${courts.join(', ')}`
  return courts.map((n) => names[n - 1] || `${word} ${n}`).join(', ')
}

/** { title, body } of a message; values that are { date, time } or { courts, names } are written in the language. */
export function render(key, values = {}, lang = 'id') {
  const [title, body] = (TEXTS[lang] || TEXTS.id)[key]
  const fill = (s) => s.replace(/\{(\w+)\}/g, (m, k) => {
    const v = values[k]
    return v == null ? '' : typeof v === 'object' ? (v.courts ? courtText(v, lang) : dayTime(v, lang)) : String(v)
  }).trim()
  return { title: fill(title), body: fill(body) }
}
