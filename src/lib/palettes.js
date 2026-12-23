// Ready-made colour palettes for city brands (2.73.0). A brand with colors.palette = '<id>' gets the whole palette: the app
// (CSS variables, set in App.jsx), the team match board and big screen (by the match's brand, see TeamBoard.jsx), the
// results poster (teamPoster.js) and the score card (scorePost.js). Without a palette only the three brand colours apply.

export const PALETTES = {
  // "Vintage": rosewood, vintage blue, muted terracotta, dusty sage and warm cream (Startomic, owner's choice 2026-12-22)
  vintage: {
    label: 'Vintage (rosewood, blue, terracotta, sage, cream)',
    colors: { primary: '#2f6e68', accent: '#e8d3b0', nav: '#7a2a1e' },
    css: {
      '--navy': '#7a2a1e', '--teal': '#2f6e68', '--orange': '#b0533a', '--yellow': '#d9b88a',
      '--teal-soft': '#e6ecdf', '--teal-soft-2': '#e6ecdf', '--teal-line': '#c3d0b6',
      '--bg': '#f4eadb', '--panel': '#fffbf5', '--surface': '#fffbf5', '--surface-2': '#f7efe3', '--line': '#e4d6c2',
      '--ink': '#2a1a14', '--muted': '#6f5c50', '--on-dark-muted': '#ead9c2', '--focus': '#2f6e68',
      '--tag-bg': '#f1e3cb', '--tag-ink': '#5a1d14', '--hint-bg': '#f6ecd9', '--hint-line': '#e2c99e', '--sage': '#8da27e',
    },
    // results poster (teamPoster.js)
    poster: { bg: '#f4eadb', navy: '#7a2a1e', teal: '#2f6e68', gold: '#d9b88a', orange: '#b0533a', ink: '#2a1a14', muted: '#6f5c50',
      line: '#e4d6c2', soft: '#e6ecdf', top: '#f1e3cb', live: '#f7e4dc', white: '#fffbf5', dim: '#ead9c2', winName: '#e8d3b0',
      ring: 'rgba(232,211,176,.4)', head: '#f7efe3' },
    // score card for Instagram (scorePost.js)
    post: { navy: '#7a2a1e', deep: '#4a160f', top: '#8f3826', teal: '#2f6e68', gold: '#e8d3b0', crown: '#e8d3b0',
      dim: '#ead9c2', white: '#fff', shade: '74,22,15',
      paper: '#f4eadb', quiet: '#7d6657', mark: '#b0533a', onMark: '#f4eadb', ring: '#b0533a' },
  },
}

/** The palette of a brand (or null: the brand's three colours on the Viborix palette). */
export const paletteOf = (brand) => (brand && PALETTES[brand.colors?.palette]) || null

/** CSS variables of a palette as a React style object (empty without one). */
export function paletteStyle(p) {
  if (!p) return undefined
  return { ...p.css, '--accent': p.colors.primary, '--lime': p.colors.accent, '--nav': p.colors.nav }
}

/** Class for the few rules a palette needs beyond its variables (styles.css: .pal-<id>). */
export const paletteClass = (brand) => (paletteOf(brand) ? `pal-${brand.colors.palette}` : '')
