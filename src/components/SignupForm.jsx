import { _t } from '../lib/i18n.js'

const Toggle = ({ on, set, title, children }) => (
  <label className="check feature-row"><input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} />
    <span><b>{title}</b><br /><span className="muted">{children}</span></span></label>
)

/** Settings of a registration: closing time, fee, who may enter, limits per category. value: blankReg() fields; cats:
 *  [{ name, max, from, to }] as typed. Used when it is opened (wizard) and changed later. */
export default function SignupForm({ value: r, onChange, cats, onCats }) {
  const set = (k) => (v) => onChange({ ...r, [k]: v?.target ? v.target.value : v })
  const setCat = (i, k) => (e) => onCats(cats.map((c, j) => (j === i ? { ...c, [k]: e.target.value } : c)))
  return (
    <>
      <div className="su-two">
        <label>{_t('Registration closes on')}<input type="date" value={r.closeDate} onChange={set('closeDate')} /></label>
        <label>{_t('At')}<input type="time" value={r.closeTime} onChange={set('closeTime')} /></label>
      </div>
      <label>{_t('Fee per pair (optional)')}<input value={r.fee} maxLength={60} placeholder={_t('e.g. Rp300,000')} onChange={set('fee')} /></label>
      <label>{_t('How to pay')}<input value={r.pay} maxLength={200} placeholder={_t('e.g. bank transfer, send the receipt on WhatsApp')} onChange={set('pay')} /></label>
      <p className="muted">{_t('The players pay you directly. You mark every pair as paid; Viborix does not handle the money. Everybody with the link can read this.')}</p>
      <fieldset className="wz-categories su-set">
        <legend>{_t('Places and levels')}</legend>
        {cats.map((c, i) => (
          <div key={i} className="su-cat">
            {c.name && <b>{c.name}</b>}
            <div className="su-three">
              <label>{_t('Most pairs')}<input inputMode="numeric" value={c.max} onChange={setCat(i, 'max')} /></label>
              <label>{_t('Level from')}<input inputMode="decimal" value={c.from} placeholder={_t('Any')} onChange={setCat(i, 'from')} /></label>
              <label>{_t('Level to')}<input inputMode="decimal" value={c.to} placeholder={_t('Any')} onChange={setCat(i, 'to')} /></label>
            </div>
          </div>
        ))}
      </fieldset>
      <fieldset className="wz-categories su-set">
        <legend>{_t('Who may enter')}</legend>
        <Toggle on={r.calibrating} set={set('calibrating')} title={_t('Calibrating players may enter')}>{_t('Off: every player needs a settled level first. Calibrating players are marked in your list.')}</Toggle>
        <Toggle on={r.rated} set={set('rated')} title={_t('Results count for the rating')}>{_t('Every match from the groups to the final. A score counts once all four players confirmed it, or after 24 hours if nobody disputes it.')}</Toggle>
        <Toggle on={r.waitlist} set={set('waitlist')} title={_t('Waiting list')}>{_t('When a pair cancels, the first pair of the list moves up by itself.')}</Toggle>
        <Toggle on={r.approve} set={set('approve')} title={_t('I accept every pair myself')}>{_t('Off: a pair has its place as soon as the partner said yes.')}</Toggle>
      </fieldset>
    </>
  )
}
