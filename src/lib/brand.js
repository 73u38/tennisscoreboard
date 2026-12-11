import { _t } from './i18n.js'
// Default name of the team mode (no city brand). A city brand (Admin panel → Brands, e.g. Startomic in Surabaya) shows its own name.
export const MODE_NAME = _t('Ranked Team')
export const FORMAT_NAMES = { 2: _t('Duo'), 3: _t('Trio'), 4: _t('Quatro'), 6: _t('Sextet') }
/** Default (no city brand) name of a format: "Ranked Team 2vs2" … "Ranked Team 10vs10". */
export const formatName = (n) => `${MODE_NAME} ${n}vs${n}`
/** Default short name of a size: "2vs2" … "10vs10". */
export const sizeName = (n) => `${n}vs${n}`
/** Short name of a size under a city brand without its own name for it: Duo, Trio, Quatro, Sextet, or "5vs5". */
export const brandSizeName = (n) => FORMAT_NAMES[n] || sizeName(n)
