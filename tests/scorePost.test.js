import { describe, expect, it } from 'vitest'
import { drawScorePost } from '../src/lib/scorePost.js'
import { PALETTES } from '../src/lib/palettes.js'

// a canvas that only remembers the fills, the texts and the circles it was asked to draw
function draw(d, options) {
  const fills = []
  const rings = []
  const texts = []
  let arc = null
  const ctx = new Proxy({}, {
    get(o, k) {
      if (k in o) return o[k]
      if (k === 'measureText') return (s) => ({ width: String(s).length * 10 })
      if (k === 'createLinearGradient') return () => ({ addColorStop() {} })
      if (k === 'arc') return (x, y, r) => { arc = { x, y, r } }
      if (k === 'stroke') return () => { if (arc) rings.push({ ...arc, color: o.strokeStyle }) }
      if (k === 'fillText') return (s) => texts.push(s)
      if (k === 'fillRect') return () => fills.push(o.fillStyle)
      return () => { if (k === 'beginPath') arc = null }
    },
  })
  drawScorePost({ getContext: () => ctx }, d, { photo: { width: 1080, height: 1350 }, ...options })
  return { fills, texts, circles: (color) => rings.filter((r) => r.color === color) }
}

const duo = { duo: true, teams: ['Reds', 'Blues'], players: [['A1', 'A2'], ['B1', 'B2']], lineups: ['A1, A2', 'B1, B2'], tag: 'Duo', when: '22 December 2026',
  sets: [{ score: [6, 2] }, { score: [5, 7] }, { score: [5, 7] }], won: [1, 2], games: [16, 16], winner: 1 }
const RING = '#b14a21'

describe('score card', () => {
  it('Duo: circles the winning score of every set, in the row of the team that won it', () => {
    const c = draw(duo).circles(RING)
    expect(c).toHaveLength(3)
    expect(c.filter((r) => r.y === Math.min(...c.map((x) => x.y)))).toHaveLength(1)
  })
  it('larger teams: circles only the number of sets of the winner', () => {
    expect(draw({ ...duo, duo: false, won: [6, 2], games: [44, 45], winner: 0 }).circles(RING)).toHaveLength(1)
  })
  it('no circles while the match is not over', () => {
    expect(draw({ ...duo, winner: null }).circles(RING)).toHaveLength(0)
  })
  it('the venue is written only on a card without a brand logo', () => {
    const d = { ...duo, venue: 'Court One' }
    expect(draw(d).texts).toContain('22 DECEMBER 2026 · COURT ONE')
    const branded = draw(d, { brandLogo: { width: 100, height: 100 } }).texts
    expect(branded).toContain('22 DECEMBER 2026')
    expect(branded.join()).not.toContain('COURT ONE')
  })
  it('Duo names the players, larger teams the team', () => {
    const pair = draw(duo).texts
    expect(pair).toEqual(expect.arrayContaining(['A1', 'A2', 'B1', 'B2']))
    expect(pair.join().toUpperCase()).not.toContain('REDS')
    expect(draw({ ...duo, duo: false }).texts).toContain('REDS')
  })
  it('Vintage has a cream box, Viborix a white one', () => {
    const { paper } = PALETTES.vintage.post
    expect(draw(duo, { palette: PALETTES.vintage }).fills.filter((f) => f === paper)).toHaveLength(2)
    expect(draw(duo).fills).not.toContain(paper)
  })
})
