// Names shown in the app for the team mode. Change MODE_NAME (and the format names) here to rename it everywhere.
export const MODE_NAME = 'Startomic'
export const FORMAT_NAMES = { 2: 'Duo', 3: 'Trio', 4: 'Quatro', 6: 'Sextet' }
/** e.g. "Startomic Trio"; sizes from before the formats were fixed show as "5 vs 5". */
export const formatName = (n) => (FORMAT_NAMES[n] ? `${MODE_NAME} ${FORMAT_NAMES[n]}` : `${n} vs ${n}`)
