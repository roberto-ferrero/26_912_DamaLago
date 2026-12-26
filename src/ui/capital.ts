import { random, smooth } from '../random'
import { FLOWER, drawEmblem } from './emblem'

/**
 * The great S that opens the text, as the illuminators drew them: a Roman letter in gold relief, and a plant that
 * grows out of it. It is born as a scroll of gilded leaves, and comes to life as it leaves the letter: there it is a
 * wild rose, like the one over the water in the painting. Everything is given on a sheet of 640 x 710, with y downwards.
 */
export const CAPITAL = { width: 640, height: 710 }

type Point = readonly [x: number, y: number, corner?: 1]
/** `at`, along the stem from 0 to 1; `side`, 1 to its right and -1 to its left; how much it turns, in radians; its breadth. */
type Sprout = readonly [at: number, side: 1 | -1, length: number, turn: number, breadth: number, kind?: 'tendril' | 'leaf' | 'bud']
interface Stem { points: readonly Point[]; breadth: number; start: number; time: number; sprouts?: readonly Sprout[]; rose?: number; /** Where along it the gold turns green. */ alive?: readonly [number, number]; /** It grows from its end. */ back?: true }

const LETTER: readonly Point[] = [
  [533, 4, 1], [527, 110], [523, 218, 1], [494, 148], [436, 82], [350, 47], [272, 50], [220, 88], [207, 146], [232, 206], [302, 256],
  [402, 302], [496, 366], [562, 448], [580, 536], [553, 622], [478, 686], [362, 708], [262, 692], [186, 668], [148, 672], [124, 700, 1],
  [114, 640], [111, 456, 1], [124, 466], [152, 548], [212, 618], [292, 656], [372, 658], [440, 630], [480, 576], [478, 506], [438, 448],
  [358, 398], [258, 352], [170, 290], [122, 212], [115, 138], [152, 64], [230, 16], [322, 2], [404, 16], [462, 38], [498, 36], [533, 4, 1]
]
/** The way of the brush along it, and half of what it covers at each point. */
const BRUSH: readonly (readonly [number, number, number])[] = [
  [528, 110, 125], [470, 70, 90], [390, 30, 62], [290, 24, 62], [200, 62, 66], [160, 140, 66], [190, 230, 72], [280, 304, 74], [390, 352, 74], [478, 410, 74],
  [530, 500, 72], [520, 590, 72], [450, 660, 66], [350, 684, 62], [240, 660, 78], [170, 620, 100], [118, 580, 135]
]
/** The middle of the gold. */
const SPINE: readonly Point[] = [
  [512, 150], [470, 84], [400, 36], [310, 24], [222, 48], [166, 104], [160, 176], [206, 254], [296, 312], [396, 356], [480, 418], [530, 500], [518, 590], [450, 656], [350, 684], [250, 672], [180, 632], [132, 560]
]

const PLANT: readonly Stem[] = [
  // Between the foot of the lower bowl and the first rose. The rose was there before, as the flower of the button, and the stem comes down from it.
  { points: [[318, 662], [312, 590], [290, 520], [246, 446], [176, 388], [104, 336], [44, 270], [12, 196], [14, 120], [22, 62]], breadth: 11, start: 0.7, time: 2.6, back: true, rose: 82, alive: [0.34, 0.6], sprouts: [
    [0.07, -1, 128, 4.2, 15, 'tendril'], [0.17, -1, 168, 2.9, 31], [0.24, 1, 92, 1.5, 20], [0.36, 1, 60, 1.6, 16], [0.42, -1, 58, 1.8, 15], [0.5, 1, 62, 1.9, 17],
    [0.62, 1, 86, 0.5, 48, 'leaf'], [0.61, -1, 112, -0.5, 58, 'leaf'], [0.74, -1, 104, 0.7, 54, 'leaf'], [0.78, 1, 92, 0.5, 50, 'leaf'], [0.7, -1, 74, -1.1, 30, 'bud']
  ] },
  { points: [[328, 662], [334, 604], [352, 552], [392, 512], [438, 500]], breadth: 10, start: 2.4, time: 1.5, sprouts: [
    [0.16, 1, 170, 4.7, 14, 'tendril'], [0.42, -1, 74, 1.5, 19], [0.62, 1, 92, 2.2, 24], [0.74, -1, 62, 1.8, 17], [0.95, 1, 40, 1.6, 14]
  ] },
  // A branch goes down to the second rose.
  { points: [[176, 388], [110, 392], [52, 430], [26, 492], [34, 560], [66, 622]], breadth: 10, start: 1.9, time: 1.6, rose: 88, alive: [-0.2, 0.3], sprouts: [
    [0.2, -1, 84, -0.6, 46, 'leaf'], [0.42, 1, 108, 0.4, 56, 'leaf'], [0.55, -1, 86, 0.8, 46, 'leaf'], [0.7, 1, 102, 0.7, 54, 'leaf'], [0.84, 1, 88, -0.9, 28, 'bud']
  ] },
  // In the upper bowl.
  { points: [[398, 300], [388, 246], [376, 186], [362, 130], [330, 92]], breadth: 10, start: 0.9, time: 1.7, sprouts: [
    [0.12, -1, 236, 5.6, 14, 'tendril'], [0.2, 1, 86, 2.6, 19], [0.42, 1, 112, 2.6, 24], [0.5, -1, 116, 2.6, 25], [0.68, 1, 74, 1.8, 18], [0.8, -1, 62, 1.9, 17], [0.97, 1, 46, 1.6, 14]
  ] },
  // On the right, from the lower corner.
  { points: [[500, 660], [586, 664], [622, 602], [628, 522], [616, 444], [588, 374], [552, 312], [512, 276]], breadth: 10, start: 2.2, time: 2.1, sprouts: [
    [0.08, -1, 104, 4.4, 13, 'tendril'], [0.12, 1, 58, 1.4, 16], [0.3, 1, 42, 1.4, 13], [0.48, 1, 50, 1.2, 15], [0.6, 1, 62, 1.7, 17], [0.72, 1, 122, 1.3, 26], [0.8, -1, 44, 1.4, 14], [0.9, 1, 66, 1.5, 18], [0.97, -1, 62, 1.9, 17]
  ] },
  // In the upper corner, from the serif.
  { points: [[526, 176], [562, 200], [606, 182], [626, 132], [614, 70]], breadth: 8, start: 0.6, time: 1.6, rose: 58, alive: [0.2, 0.6], sprouts: [[0.3, 1, 74, -0.5, 40, 'leaf'], [0.58, 1, 64, 0.5, 36, 'leaf'], [0.44, -1, 52, 2.2, 15]] }
]

/** Seconds from the first touch of the brush to the last petal. */
const PAINT = 2.6, UNFURL = 1.15, OPEN = 1.5
export const GROWN = Math.max(...PLANT.map(p => p.start + p.time + (p.rose ? OPEN : UNFURL * 0.9)))

const GILT = [232, 216, 170], GREEN = [122, 146, 78]
const LEAF = { light: '#738e4a', dark: '#44602f', rib: '#b3c084' }
const PAINTS = { petal: '#efe7d3', fold: '#cfc1a2', heart: '#e2a42c', deep: '#8a5715', bud: '#e8b199', sepal: '#6f8b47' }

/** Points of a curve, evenly spread, and the direction it has at each. */
interface Way { x: number[]; y: number[]; heading: number[] }

const ways = PLANT.map(({ points }) => way(points, 48))
/** Where the first rose is. */
export const ROSE = { x: 22, y: 62 }
const spine = way(SPINE, 150)
const brush = way(BRUSH.map(([x, y]) => [x, y] as const), 90)

/** Something that can let go of the plant: a leaf, by its place among the sprouts of a stem, or the rose at its end. */
interface Piece { stem: number; sprout?: number }
const PIECES: Piece[] = PLANT.flatMap((stem, k) => [...(stem.sprouts ?? []).flatMap((s, j) => (s[5] === 'leaf' ? [{ stem: k, sprout: j }] : [])), ...(stem.rose ? [{ stem: k }] : [])])
const nameOf = ({ stem, sprout }: Piece) => `${stem}.${sprout ?? 'rose'}`
/** Seconds that a place stays bare, and that the new leaf or rose takes to grow, slower than the first one. */
const BARE = 1.6, REGROW = 3.4

/** Seconds in which the button comes apart, and where its four sprigs go. */
const MORPH = 1.7, GROWS = [[30, 200], [610, 80], [50, 520], [320, 590]] as const

export class Capital {
  /** When each piece that fell comes out again. */
  private again = new Map<string, number>()
  private last: string[] = []
  /** The whole letter in gold, and the sheet on which the brush uncovers it. */
  private gold = document.createElement('canvas')
  private sheet = document.createElement('canvas')
  private made = ''
  /** The clock by which what fell grows again. It never goes back. */
  now = 0
  /** The button that it comes from, on the same sheet. */
  home = { x: 22, y: 62, half: 150 }

  /** Draws it as it is some seconds after the brush first touched the paper. With `flat` everything goes in one colour, `more` broader. */
  draw(c: CanvasRenderingContext2D, time: number, warm = 0, flat?: string, more = 0) {
    c.save()
    c.globalAlpha = smooth(-0.9, 0, time)
    c.lineCap = c.lineJoin = 'round'
    const age = (k: number, j: number | 'rose', first: number) => {
      const again = this.again.get(`${k}.${j}`)
      return again === undefined ? first : (this.now - again) / REGROW
    }
    PLANT.forEach((stem, k) => grow(c, stem, ways[k], time, (j, first) => age(k, j, first), flat, more))
    if (flat) {
      // The shadow comes up under the letter while it is being painted.
      c.globalAlpha *= smooth(0.1, 1, time / PAINT)
      c.fillStyle = c.strokeStyle = flat
      c.lineWidth = more
      outline(c)
      c.fill()
      c.stroke()
    } else if (time > 0) {
      c.save()
      c.globalAlpha *= smooth(0, 0.3, time)
      this.letter(c, time / PAINT)
      c.restore()
    }
    this.button(c, time, warm, flat, more)
    PLANT.forEach((stem, k) => {
      const { x, y, heading } = ways[k], last = x.length - 1
      if (stem.rose && (k || this.again.has('0.rose'))) rose(c, x[last], y[last], heading[last], stem.rose, age(k, 'rose', (time - stem.start - stem.time * 0.85) / OPEN), flat, more)
    })
    c.restore()
  }

  /** The button, and its flower as it goes to its place and turns into the first rose. */
  private button(c: CanvasRenderingContext2D, time: number, warm: number, flat: string | undefined, more: number) {
    const { x, y, heading } = ways[0], last = x.length - 1, size = PLANT[0].rose!, fifth = Math.PI * 0.4
    const { home } = this, go = smooth(0, MORPH, time), end = heading[last] + 0.35
    // The petal that points up goes to the nearest one of the rose, and a whole turn of the flower more.
    const up = -Math.PI / 2, begin = up + Math.round((end - up) / fifth) * fifth - 2 * fifth, angle = begin + (end - begin) * go
    const half = home.half * (1 + 0.07 * warm), pose = { x: home.x + (x[last] - home.x) * go, y: home.y + (y[last] - home.y) * go, half, angle: angle - up + warm * 0.25 * (1 - go), flower: half * FLOWER + (size - half * FLOWER) * go }
    if (go < 1) drawEmblem(c, { ...home, half }, pose, Math.max(0, time) / MORPH, 1 - smooth(0.7, 0.95, go), GROWS, flat)
    if (go === 0 || this.again.has('0.rose')) return
    c.save()
    c.globalAlpha *= smooth(0.3, 0.75, go)
    rose(c, pose.x, pose.y, angle - 0.35, pose.flower, 1, flat, more, size)
    c.restore()
  }

  /** Begins from nothing. */
  clear() {
    this.again.clear()
  }

  /** Whether anything is growing. */
  stirs(time: number) {
    for (const [name, from] of this.again) if (this.now > from + REGROW + 0.1) this.again.delete(name)
    return time < GROWN || this.again.size > 0
  }

  /** Lets go of a leaf or a rose, and draws it by itself. It returns where its middle was and the side of the picture, on the sheet of the capital. */
  shed(chance: number, picture: HTMLCanvasElement) {
    const roses = chance < 0.35, all = PIECES.filter(p => (p.sprout === undefined) === roses && !this.last.includes(nameOf(p)) && !this.again.has(nameOf(p)))
    if (!all.length) return
    const piece = all[Math.floor(((chance * 97) % 1) * all.length)], stem = PLANT[piece.stem], way = ways[piece.stem], end = way.x.length - 1
    let x = way.x[end], y = way.y[end], side = (stem.rose ?? 0) * 2.3, draw = (c: CanvasRenderingContext2D) => rose(c, x, y, way.heading[end], stem.rose!, 1, undefined, 0)
    if (piece.sprout !== undefined) {
      const sprout = stem.sprouts![piece.sprout], at = shoot(sprout, way, 1)
      x = (Math.min(...at.x) + Math.max(...at.x)) / 2
      y = (Math.min(...at.y) + Math.max(...at.y)) / 2
      side = sprout[2] * 1.25
      draw = c => blade(c, at.x, at.y, sprout[4], undefined, 0)
    }
    const c = picture.getContext('2d')!, k = picture.width / side
    c.resetTransform()
    c.clearRect(0, 0, picture.width, picture.height)
    c.setTransform(k, 0, 0, k, -(x - side / 2) * k, -(y - side / 2) * k)
    c.lineCap = c.lineJoin = 'round'
    draw(c)
    this.again.set(nameOf(piece), this.now + BARE)
    // None of the last few falls again.
    this.last = [...this.last, nameOf(piece)].slice(-5)
    return { x, y, side, leaf: piece.sprout !== undefined }
  }

  /** The gold is laid along the letter, so that it seems to be painted and not uncovered. */
  private letter(c: CanvasRenderingContext2D, done: number) {
    const at = c.getTransform(), look = [c.canvas.width, c.canvas.height, at.a, at.e, at.f].join(), { gold, sheet } = this
    if (look !== this.made) {
      this.made = look
      for (const canvas of [gold, sheet]) {
        canvas.width = c.canvas.width
        canvas.height = c.canvas.height
      }
      const g = gold.getContext('2d')!
      g.setTransform(at)
      gild(g)
    }
    c.save()
    if (done < 1) {
      const s = sheet.getContext('2d')!, last = brush.x.length - 1, to = done * last
      s.resetTransform()
      s.globalCompositeOperation = 'source-over'
      s.clearRect(0, 0, sheet.width, sheet.height)
      s.setTransform(at)
      for (let i = 0; i <= to; i++) {
        const k = (i / last) * (BRUSH.length - 1), a = Math.min(BRUSH.length - 2, Math.floor(k))
        dot(s, brush.x[i], brush.y[i], (BRUSH[a][2] + (BRUSH[a + 1][2] - BRUSH[a][2]) * (k - a)) * Math.min(1, 0.35 + (to - i) / 5))
      }
      s.globalCompositeOperation = 'source-in'
      s.resetTransform()
      s.drawImage(gold, 0, 0)
    }
    c.resetTransform()
    c.drawImage(done < 1 ? sheet : gold, 0, 0)
    c.restore()
  }
}

/** Gold in relief: two slopes that meet in a ridge along the middle, lit from above on the left, and laid with visible touches. */
function gild(c: CanvasRenderingContext2D) {
  const r = random(41), last = spine.x.length - 1
  c.save()
  c.lineCap = c.lineJoin = 'round'
  outline(c)
  c.clip()
  const base = c.createLinearGradient(110, 0, 520, 710)
  ;[[0, '#d9b257'], [0.5, '#c4963b'], [1, '#a87626']].forEach(([at, colour]) => base.addColorStop(at as number, colour as string))
  c.fillStyle = base
  c.fillRect(-20, -20, CAPITAL.width + 40, CAPITAL.height + 40)
  // The two slopes: the edges that look to the light, and the ones that turn away from it.
  for (const [colour, shift, broad] of [['#6d4713aa', -9, 30], ['#8a5c1c88', -5, 14], ['#f3d98799', 9, 22], ['#fff0b8bb', 4, 7]] as const) {
    c.save()
    c.translate(shift, shift)
    c.strokeStyle = colour
    c.lineWidth = broad
    outline(c)
    c.stroke()
    c.restore()
  }
  for (let k = 0; k < 420; k++) {
    const i = Math.floor(r.next() * last), a = spine.heading[i], off = r.spread(1), side = off * 46, long = r.range(10, 34)
    const x = spine.x[i] - Math.sin(a) * side, y = spine.y[i] + Math.cos(a) * side, turn = a + r.spread(0.25)
    // Lighter touches gather on the ridge.
    c.strokeStyle = Math.abs(off) < 0.28 ? r.pick(['#fbe7a4', '#f0cf74', '#fff3c4']) : r.pick(['#e0b955', '#b98a34', '#94661f', '#d5a946'])
    c.globalAlpha = r.range(0.2, 0.6)
    c.lineWidth = r.range(3, 9)
    c.beginPath()
    c.moveTo(x - Math.cos(turn) * long * 0.5, y - Math.sin(turn) * long * 0.5)
    c.lineTo(x + Math.cos(turn) * long * 0.5, y + Math.sin(turn) * long * 0.5)
    c.stroke()
  }
  c.globalAlpha = 0.75
  c.strokeStyle = '#ffe9a6'
  c.lineWidth = 3
  outline(c)
  c.stroke()
  c.restore()
}

function outline(c: CanvasRenderingContext2D) {
  c.beginPath()
  c.moveTo(LETTER[0][0], LETTER[0][1])
  spans(LETTER, (_a, b, m, n, d) => c.bezierCurveTo(b[0] + m[0] / 3, b[1] + m[1] / 3, d[0] - n[0] / 3, d[1] - n[1] / 3, d[0], d[1]))
  c.closePath()
}

/** Goes over a curve that passes by some points: for each span, where it starts, with what speed it leaves and arrives, and where it ends. */
function spans(points: readonly Point[], visit: (i: number, from: Point, leave: number[], arrive: number[], to: Point) => void) {
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i], d = points[i + 1], a = i === 0 || b[2] ? b : points[i - 1], e = i + 2 >= points.length || d[2] ? d : points[i + 2]
    visit(i, b, [(d[0] - a[0]) / 2, (d[1] - a[1]) / 2], [(e[0] - b[0]) / 2, (e[1] - b[1]) / 2], d)
  }
}

function way(points: readonly Point[], count: number): Way {
  const x: number[] = [], y: number[] = []
  spans(points, (_i, b, m, n, d) => {
    for (let s = 0; s < 24; s++) {
      const t = s / 24, at = (k: 0 | 1) => {
        const u = d[k] - b[k]
        return b[k] + t * (m[k] + t * (3 * u - 2 * m[k] - n[k] + t * (m[k] + n[k] - 2 * u)))
      }
      x.push(at(0))
      y.push(at(1))
    }
  })
  x.push(points[points.length - 1][0])
  y.push(points[points.length - 1][1])
  const gone = [0]
  for (let i = 1; i < x.length; i++) gone.push(gone[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]))
  const even: Way = { x: [], y: [], heading: [] }
  for (let k = 0, i = 1; k <= count; k++) {
    const want = (gone[gone.length - 1] * k) / count
    while (i < gone.length - 1 && gone[i] < want) i++
    const t = (want - gone[i - 1]) / (gone[i] - gone[i - 1] || 1)
    even.x.push(x[i - 1] + (x[i] - x[i - 1]) * t)
    even.y.push(y[i - 1] + (y[i] - y[i - 1]) * t)
    even.heading.push(Math.atan2(y[i] - y[i - 1], x[i] - x[i - 1]))
  }
  return even
}

/** A stem with all that sprouts from it, each thing when the tip has gone past its place. */
function grow(c: CanvasRenderingContext2D, stem: Stem, { x, y, heading }: Way, time: number, ageOf: (sprout: number, first: number) => number, flat: string | undefined, more: number) {
  const age = (time - stem.start) / stem.time, last = x.length - 1
  if (age <= 0) return
  const reach = 1 - (1 - Math.min(1, age)) ** 1.6, tip = reach * last, end = Math.floor(tip)
  const lx = stem.back ? x.slice().reverse() : x, ly = stem.back ? y.slice().reverse() : y, px = lx.slice(0, end + 1), py = ly.slice(0, end + 1)
  if (end < last) {
    px.push(lx[end] + (lx[end + 1] - lx[end]) * (tip - end))
    py.push(ly[end] + (ly[end + 1] - ly[end]) * (tip - end))
  }
  const [from, to] = stem.alive ?? [2, 3], colour = (at: number) => `rgb(${GILT.map((v, k) => Math.round(v + (GREEN[k] - v) * smooth(from, to, at))).join()})`
  if (flat) c.fillStyle = flat
  else {
    const g = c.createLinearGradient(x[0], y[0], x[last], y[last])
    for (let k = 0; k <= 4; k++) g.addColorStop(k / 4, colour(k / 4))
    c.fillStyle = g
  }
  ribbon(c, px, py, i => stem.breadth * (1 - (0.5 * (stem.back ? last - i : i)) / last) * Math.min(1, 0.25 + (tip - i) / 7) * (0.55 + 0.45 * reach) + more)
  stem.sprouts?.forEach((sprout, j) => {
    const [at, , , , breadth, kind] = sprout, born = stem.start + stem.time * (1 - (1 - (stem.back ? 1 - at : at)) ** (1 / 1.6)), young = Math.min(1, ageOf(j, (time - born) / UNFURL))
    if (young <= 0) return
    const g = 1 - (1 - young) ** 2.4, { x: lx, y: ly, heading: a } = shoot(sprout, { x, y, heading }, g), steps = lx.length - 1, sx = lx[steps], sy = ly[steps]
    c.fillStyle = flat ?? colour(at)
    if (kind === 'tendril') {
      ribbon(c, lx, ly, s => breadth * (0.75 - 0.35 * (s / steps)) * g + more)
      dot(c, sx, sy, breadth * 0.72 * g + more / 2)
    } else if (kind === 'leaf') blade(c, lx, ly, breadth * (0.2 + 0.8 * g), flat, more)
    else if (kind === 'bud') bud(c, lx, ly, a, breadth * g, flat, more)
    else ribbon(c, lx, ly, s => breadth * scroll(s / steps) * (0.3 + 0.7 * g) + more)
  })
}

/** The way that a sprout takes when it has grown so much, from 0 to 1, and its direction at the end. */
function shoot([at, side, length, turn, , kind]: Sprout, way: Way, g: number) {
  const i = Math.round(at * (way.x.length - 1)), steps = 22, step = (length * g) / steps, living = kind === 'leaf' || kind === 'bud'
  // It comes out rolled up, and opens as it grows.
  const curl = side * (living ? turn + 1.6 * (1 - g) : turn * (1.9 - 0.9 * g)), x = [way.x[i]], y = [way.y[i]]
  let heading = way.heading[i] + side * (living ? 0.9 : 0.35)
  for (let s = 1; s <= steps; s++) {
    heading += (curl / steps) * (kind ? 0.6 + 0.8 * (s / steps) : 0.35 + 1.3 * (s / steps))
    x.push(x[s - 1] + Math.cos(heading) * step)
    y.push(y[s - 1] + Math.sin(heading) * step)
  }
  return { x, y, heading }
}

/** Breadth of a gilded leaf from its foot to its end: a thin stalk, a full belly beyond the middle, and a rounded tip. */
const scroll = (u: number) => 0.2 + 0.8 * smooth(0, 0.62, u) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.62) / 0.38) ** 2.2))
/** And of a leaf of the rose: a stalk, and then an oval with a point. */
const oval = (u: number) => u < 0.16 ? 0 : Math.sin(Math.PI * ((u - 0.16) / 0.84) ** 0.72) ** 0.85

/** A living leaf: one half in the light and the other in shadow, with its rib and veins. */
function blade(c: CanvasRenderingContext2D, x: number[], y: number[], breadth: number, flat: string | undefined, more: number) {
  const last = x.length - 1
  if (flat) return ribbon(c, x, y, i => breadth * oval(i / last) + 4 + more)
  ribbon(c, x, y, () => 4)
  for (const side of [-1, 1]) {
    c.fillStyle = side < 0 ? LEAF.light : LEAF.dark
    c.beginPath()
    x.forEach((px, i) => c.lineTo(px, y[i]))
    for (let i = last; i >= 0; i--) {
      const p = Math.max(0, i - 1), q = Math.min(last, i + 1), dx = x[q] - x[p], dy = y[q] - y[p], long = Math.hypot(dx, dy) || 1
      // The edge has small teeth.
      const b = (breadth / 2) * oval(i / last) * (i % 3 ? 1 : 0.93)
      c.lineTo(x[i] - side * (dy / long) * b, y[i] + side * (dx / long) * b)
    }
    c.fill()
  }
  c.strokeStyle = LEAF.rib
  c.lineWidth = 2.6
  c.beginPath()
  x.forEach((px, i) => i < last - 1 && c.lineTo(px, y[i]))
  c.stroke()
  c.globalAlpha *= 0.45
  c.lineWidth = 1.8
  c.beginPath()
  for (let i = 6; i < last - 4; i += 4) for (const side of [-1, 1]) {
    const dx = x[i + 1] - x[i - 1], dy = y[i + 1] - y[i - 1], long = Math.hypot(dx, dy) || 1, b = breadth * 0.36 * oval(i / last), on = b * 0.8
    c.moveTo(x[i], y[i])
    c.lineTo(x[i] + (dx / long) * on - side * (dy / long) * b, y[i] + (dy / long) * on + side * (dx / long) * b)
  }
  c.stroke()
  c.globalAlpha /= 0.45
}

function bud(c: CanvasRenderingContext2D, x: number[], y: number[], heading: number, size: number, flat: string | undefined, more: number) {
  const last = x.length - 1, ex = x[last], ey = y[last], ux = Math.cos(heading), uy = Math.sin(heading)
  const drop = (colour: string, turn: number, long: number, broad: number) => {
    const vx = Math.cos(heading + turn), vy = Math.sin(heading + turn), px: number[] = [], py: number[] = []
    for (let s = 0; s <= 10; s++) {
      px.push(ex + vx * long * (s / 10))
      py.push(ey + vy * long * (s / 10))
    }
    c.fillStyle = flat ?? colour
    ribbon(c, px, py, s => broad * Math.sin(Math.PI * (0.1 + 0.88 * (s / 10) ** 0.8)) + more)
  }
  ribbon(c, x, y, () => 5 + more)
  drop(PAINTS.bud, 0, size * 1.6, size)
  drop(PAINTS.petal, 0.12, size * 1.35, size * 0.45)
  for (const turn of [-0.55, 0.5, 0]) drop(PAINTS.sepal, turn, size * 1.05, size * 0.36)
  dot(c, ex + ux * 2, ey + uy * 2, size * 0.3 + more / 2)
}

/** A wild rose: five broad petals that part from a bud, and the yellow heart. */
function rose(c: CanvasRenderingContext2D, x: number, y: number, heading: number, size: number, open: number, flat: string | undefined, more: number, seed = size) {
  if (open <= 0) return
  const g = 1 - (1 - Math.min(1, open)) ** 2.4, r = random(Math.round(seed))
  c.save()
  c.translate(x, y)
  c.rotate(heading + 0.35)
  for (const k of [0, 2, 4, 1, 3]) {
    const long = size * (0.94 + r.spread(0.1)) * g, broad = size * (0.6 + r.spread(0.05)) * g * (0.45 + 0.55 * g), notch = 0.9 + r.spread(0.05)
    c.save()
    c.rotate((k - 2) * 1.2566 * (0.15 + 0.85 * g) + r.spread(0.12))
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(long * 0.25, -broad * 0.75, long * 0.92, -broad * 0.95, long, -broad * 0.28)
    c.quadraticCurveTo(long * 1.01, -broad * 0.06, long * notch, 0)
    c.quadraticCurveTo(long * 1.03, broad * 0.08, long * 0.98, broad * 0.32)
    c.bezierCurveTo(long * 0.88, broad * 0.95, long * 0.25, broad * 0.72, 0, 0)
    if (flat) {
      c.fillStyle = c.strokeStyle = flat
      c.lineWidth = more
      c.fill()
      c.stroke()
    } else {
      const shade = c.createRadialGradient(0, 0, size * 0.1, 0, 0, Math.max(size * 0.2, long))
      ;[[0, '#c9b780'], [0.35, PAINTS.fold], [0.62, PAINTS.petal], [1, '#f8f2e4']].forEach(([at, colour]) => shade.addColorStop(at as number, colour as string))
      c.fillStyle = shade
      c.fill()
      c.strokeStyle = '#8f805c88'
      c.lineWidth = 2.6
      c.stroke()
      c.globalAlpha *= 0.4
      c.lineWidth = 1.8
      c.beginPath()
      for (const v of [-0.3, 0.02, 0.32]) {
        c.moveTo(long * 0.3, broad * v * 0.5)
        c.quadraticCurveTo(long * 0.6, broad * v * 1.1, long * 0.82, broad * v * 1.2)
      }
      c.stroke()
    }
    c.restore()
  }
  if (!flat) {
    c.fillStyle = PAINTS.heart
    dot(c, 0, 0, size * 0.24 * g)
    for (let k = 0; k < 16; k++) {
      const a = k * 0.3927 + r.spread(0.2), far = size * r.range(0.24, 0.36) * g
      c.strokeStyle = c.fillStyle = k % 3 ? '#f2c14e' : PAINTS.heart
      c.lineWidth = 2
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(Math.cos(a) * far, Math.sin(a) * far)
      c.stroke()
      dot(c, Math.cos(a) * far, Math.sin(a) * far, size * 0.036 * g)
    }
    c.fillStyle = PAINTS.deep
    dot(c, 0, 0, size * 0.075 * g)
  }
  c.restore()
}

function dot(c: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  c.beginPath()
  c.arc(x, y, radius, 0, 7)
  c.fill()
}

/** A band of changing breadth along some points. */
function ribbon(c: CanvasRenderingContext2D, x: number[], y: number[], breadth: (i: number) => number) {
  const last = x.length - 1
  if (last < 1) return
  const left: number[][] = [], right: number[][] = []
  for (let i = 0; i <= last; i++) {
    const p = Math.max(0, i - 1), q = Math.min(last, i + 1), dx = x[q] - x[p], dy = y[q] - y[p], long = Math.hypot(dx, dy) || 1, b = breadth(i) / 2
    left.push([x[i] + (dy / long) * b, y[i] - (dx / long) * b])
    right.push([x[i] - (dy / long) * b, y[i] + (dx / long) * b])
  }
  c.beginPath()
  for (const [px, py] of left) c.lineTo(px, py)
  for (const [px, py] of right.reverse()) c.lineTo(px, py)
  c.closePath()
  c.fill()
  dot(c, x[last], y[last], breadth(last) / 2)
}
