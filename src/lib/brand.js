// Default name of the team mode (no city brand). A city brand (Admin panel → Brands, e.g. Startomic in Surabaya) shows its own name.
export const MODE_NAME = 'Ranked Team'
export const FORMAT_NAMES = { 2: 'Duo', 3: 'Trio', 4: 'Quatro', 6: 'Sextet' }
/** e.g. "Startomic Trio"; sizes from before the formats were fixed show as "5 vs 5". */
export const formatName = (n) => (FORMAT_NAMES[n] ? `${MODE_NAME} ${FORMAT_NAMES[n]}` : `${n} vs ${n}`)
