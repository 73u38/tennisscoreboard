// Website without an account: live tournaments, casual play and the login page are open (the Android/iOS app is not limited).

/** Casual play and Match control on the website without an account: open during testing only (owner 2026-12-24). Set to
 *  false to go back to "in the app only"; menu, home page and texts follow. */
export const GUEST_CASUAL = true

/** Pages a visitor without an account may open on the website. */
export function guestAllowed(path, casual = GUEST_CASUAL) {
  return path === '/live' || path === '/account' || path === '/welcome'
    || (casual && (path === '/padel' || path === '/control' || /^\/padel\/[A-Za-z0-9]+$/.test(path)))
    || /^\/live\/[A-Za-z0-9]+$/.test(path)                          // one live scoreboard
    || /^\/view\/[A-Za-z0-9]+(?:\/\d+\/\d+)?$/.test(path)            // one online tournament (and its matches)
    || /^\/signup\/[A-Za-z0-9]+$/.test(path)                        // registration of a tournament (entering needs an account)
    // links of an organiser for casual play (2.93.0): they open in the browser, so they also work when GUEST_CASUAL is off
    || /^\/join\/[A-Za-z0-9]+$/.test(path)                          // invitation for players
    || /^\/help\/[A-Za-z0-9]+\/[a-f0-9]{32}$/.test(path)             // help to run the tournament
    || /^\/organise\/[A-Za-z0-9]+\/[a-f0-9]{32}$/.test(path)         // organiser link shared by the owner of a tournament
}

/** True when this visitor must log in first: website only, no confirmed account, page not open to guests.
 *  helping: ids of the casual tournaments this visitor runs through an organiser link. */
export function guestLocked({ native, user, path, helping = [] }) {
  return !native && !user && !guestAllowed(path) && !helping.some((id) => path === `/padel/${id}`)
}
