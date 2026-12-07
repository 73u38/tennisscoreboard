// Website without an account: only live tournaments and the login page are open (the Android/iOS app is not limited).

/** Pages a visitor without an account may open on the website. */
export function guestAllowed(path) {
  return path === '/live' || path === '/account' || path === '/welcome'
    || /^\/live\/[A-Za-z0-9]+$/.test(path)                          // one live scoreboard
    || /^\/view\/[A-Za-z0-9]+(?:\/\d+\/\d+)?$/.test(path)            // one online tournament (and its matches)
    || /^\/organise\/[A-Za-z0-9]+\/[a-f0-9]{32}$/.test(path)         // organiser link shared by the owner of a tournament
}

/** True when this visitor must log in first: website only, no confirmed account, page not open to guests. */
export function guestLocked({ native, user, path }) {
  return !native && !user && !guestAllowed(path)
}
