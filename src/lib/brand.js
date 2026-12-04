// Default name of the team mode (no city brand). A city brand (Admin panel → Brands, e.g. Startomic in Surabaya) shows its own name.
export const MODE_NAME = 'Ranked Team'
export const FORMAT_NAMES = { 2: 'Duo', 3: 'Trio', 4: 'Quatro', 6: 'Sextet' }
/** e.g. "Ranked Team Trio", "Ranked Team 5 vs 5". */
export const formatName = (n) => `${MODE_NAME} ${FORMAT_NAMES[n] || `${n} vs ${n}`}`
/** Short name of a size: Duo, Trio, Quatro, Sextet, or "5 vs 5". */
export const sizeName = (n) => FORMAT_NAMES[n] || `${n} vs ${n}`
