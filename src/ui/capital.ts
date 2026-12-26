import { smooth } from '../random'
import { FLOWER, GROUND, drawEmblem, drawFlower, gold, opened } from './emblem'
import { SHEET, type Initial, type Point, type Sprout, type Stem } from './initials'

/** Seconds of the letter: its contour is drawn from one moment to another, then the gold fills it, and at last the line is cut along the middle. */
const CONTOUR = [0.45, 2.1] as const, FILL = [1.1, 3.1] as const, CUT = [2.5, 3.7] as const
/** Seconds that a scroll takes to unroll, and a flower to open. */
const UNFURL = 1.15, OPEN = 1.5
/** What a square of the grain of the gold takes on the sheet. */
const GRAIN = 130

/** Points of a curve, evenly spread, and the direction it has at each. */
interface Way { x: number[]; y: number[]; heading: number[] }

/** Something that can let go of the plant: a leaf, by its place among the sprouts of a stem, or the flower at its end. */
interface Piece { stem: number; sprout?: number }
const nameOf = ({ stem, sprout }: Piece) => `${stem}.${sprout ?? 'flower'}`
/** Seconds that a place stays bare, and that the new leaf or flower takes to grow, slower than the first one. */
const BARE = 1.6, REGROW = 3.4
/** There is always one that can fall: no more than these are kept out. */
const FEW = 3

/** Seconds in which the button comes apart. */
const MORPH = 1.7

/**
 * The great letter that opens the text, as the printers cut them: flat, in one gold, with a fine line along its middle, in a
 * block of scrolls. It comes out of the button: its square opens, its flower goes to a corner, the scrolls unroll from
 * there, and the letter is first a contour and then gold.
 */
export class Capital {
  /** Seconds from the first touch of the brush to the last petal. */
  readonly grown: number
  private ways: Way[]
  private pieces: Piece[]
  private spine: Way[]
  /** Length of the contour. */
  private round: number
  /** Points of the way of the brush, and half of what it covers at each. */
  private brush: { x: number[]; y: number[]; reach: number[] }
  /** When each piece that fell comes out again. */
  private again = new Map<string, number>()
  private last: string[] = []
  /** The sheet on which the brush uncovers the letter. */
  private sheet = document.createElement('canvas')
  /** The clock by which what fell grows again. It never goes back. */
  now = 0
  /** The button that it comes from, on the same sheet. */
  home = { x: 150, y: 150, half: 150 }

  constructor(private initial: Initial) {
    const { plant, brush, spine, outline } = initial
    this.grown = Math.max(CUT[1], ...plant.map(p => p.start + p.time + (p.flower ? OPEN : UNFURL * 0.9)))
    this.ways = plant.map(({ points }) => way(points, 48))
    this.pieces = plant.flatMap((stem, k) => [...(stem.sprouts ?? []).flatMap((s, j) => (s[5] === 'leaf' ? [{ stem: k, sprout: j }] : [])), ...(stem.flower ? [{ stem: k }] : [])])
    this.spine = spine.map(points => way(points, 160))
    this.round = long(way(outline, 400))
    this.brush = { x: [], y: [], reach: [] }
    for (const stroke of brush) {
      const count = Math.round(90 / brush.length), { x, y } = way(stroke.map(([x, y]) => [x, y] as const), count)
      this.brush.x.push(...x)
      this.brush.y.push(...y)
      for (let i = 0; i <= count; i++) {
        const k = (i / count) * (stroke.length - 1), a = Math.min(stroke.length - 2, Math.floor(k))
        this.brush.reach.push(stroke[a][2] + (stroke[a + 1][2] - stroke[a][2]) * (k - a))
      }
    }
  }

  /** Draws it as it is some seconds after the button was pressed. */
  draw(c: CanvasRenderingContext2D, time: number, warm = 0) {
    const { ways, initial: { plant } } = this, first = this.again.has('0.flower')
    c.save()
    c.globalAlpha = smooth(-0.9, 0, time)
    c.lineCap = c.lineJoin = 'round'
    const age = (k: number, j: number | 'flower', first: number) => {
      const again = this.again.get(`${k}.${j}`)
      return again === undefined ? first : (this.now - again) / REGROW
    }
    c.fillStyle = gold(c, GRAIN)
    plant.forEach((stem, k) => grow(c, stem, ways[k], time, (j, first) => age(k, j, first)))
    this.letter(c, time)
    if (time < MORPH || !first) drawEmblem(c, this.square(warm), SHEET, this.pose(time, warm), Math.max(0, time) / MORPH)
    plant.forEach((stem, k) => {
      const { x, y } = ways[k], last = x.length - 1
      if (stem.flower && (k || first)) drawFlower(c, x[last], y[last], stem.flower, tilt(k), age(k, 'flower', (time - stem.start - stem.time * 0.85) / OPEN))
    })
    c.restore()
  }

  /** The dark ground behind it, which was the one of the button. */
  ground(c: CanvasRenderingContext2D, time: number, warm: number) {
    const { left, top, right, bottom } = opened(this.square(warm), SHEET, Math.max(0, time) / MORPH)
    c.save()
    c.globalAlpha = smooth(-0.9, 0, time)
    c.fillStyle = '#000'
    c.fillRect(left, top, right - left, bottom - top)
    c.restore()
  }

  /** The button feels the pointer. */
  private square(warm: number) {
    return { ...this.home, half: this.home.half * (1 + 0.07 * warm) }
  }

  /** Its flower, as it goes to its corner. It makes almost a whole turn, to end as it began: its petals are all alike. */
  private pose(time: number, warm: number) {
    const { x, y } = this.ways[0], last = x.length - 1, { home } = this, go = smooth(0, MORPH, time), size = this.square(warm).half * FLOWER
    return { x: home.x + (x[last] - home.x) * go, y: home.y + (y[last] - home.y) * go, angle: (1 - go) * warm * 0.25 - go * Math.PI * 1.6, radius: size + (this.initial.plant[0].flower! - size) * go }
  }

  /** Begins from nothing. */
  clear() {
    this.again.clear()
  }

  /** Whether anything is growing. */
  stirs(time: number) {
    for (const [name, from] of this.again) if (this.now > from + REGROW + 0.1) this.again.delete(name)
    return time < this.grown || this.again.size > 0
  }

  /** Lets go of a leaf or a flower, and draws it by itself. It returns where its middle was and the side of the picture, on the sheet of the capital. */
  shed(chance: number, picture: HTMLCanvasElement) {
    const flowers = chance < 0.35, all = this.pieces.filter(p => (p.sprout === undefined) === flowers && !this.last.includes(nameOf(p)) && !this.again.has(nameOf(p)))
    if (!all.length) return
    const piece = all[Math.floor(((chance * 97) % 1) * all.length)], stem = this.initial.plant[piece.stem], way = this.ways[piece.stem], end = way.x.length - 1
    let x = way.x[end], y = way.y[end], side = (stem.flower ?? 0) * 2.15, draw = (c: CanvasRenderingContext2D) => drawFlower(c, x, y, stem.flower!, tilt(piece.stem), 1, true)
    if (piece.sprout !== undefined) {
      const sprout = stem.sprouts![piece.sprout], at = shoot(sprout, way, 1)
      x = (Math.min(...at.x) + Math.max(...at.x)) / 2
      y = (Math.min(...at.y) + Math.max(...at.y)) / 2
      side = sprout[2] * 1.25
      draw = c => {
        c.fillStyle = gold(c, GRAIN)
        blade(c, at.x, at.y, sprout[4], true)
      }
    }
    const c = picture.getContext('2d')!, k = picture.width / side
    c.resetTransform()
    c.clearRect(0, 0, picture.width, picture.height)
    c.setTransform(k, 0, 0, k, -(x - side / 2) * k, -(y - side / 2) * k)
    c.lineCap = c.lineJoin = 'round'
    draw(c)
    this.again.set(nameOf(piece), this.now + BARE)
    // None of the last few falls again.
    this.last = [...this.last, nameOf(piece)].slice(-(FEW - 1))
    return { x, y, side, leaf: piece.sprout !== undefined }
  }

  /** A fine contour goes round the letter; the gold comes in after it, along the strokes of a brush; and a line is cut in the middle. */
  private letter(c: CanvasRenderingContext2D, time: number) {
    const { sheet, brush, round, initial: { outline: edge } } = this, part = ([from, to]: readonly [number, number]) => smooth(from, to, time)
    const contour = part(CONTOUR), filled = part(FILL), cut = part(CUT)
    if (contour <= 0) return
    c.save()
    c.strokeStyle = gold(c, GRAIN)
    if (filled < 1) {
      c.lineWidth = 7
      c.setLineDash([round * contour, round])
      outline(c, edge)
      c.stroke()
      c.setLineDash([])
    }
    if (filled > 0) {
      const whole = (c: CanvasRenderingContext2D) => {
        c.fillStyle = gold(c, GRAIN)
        outline(c, edge)
        c.fill()
      }
      if (filled === 1) whole(c)
      else {
        const s = sheet.getContext('2d')!, last = brush.x.length - 1, to = filled * last
        if (sheet.width !== c.canvas.width || sheet.height !== c.canvas.height) {
          sheet.width = c.canvas.width
          sheet.height = c.canvas.height
        }
        s.resetTransform()
        s.globalCompositeOperation = 'source-over'
        s.clearRect(0, 0, sheet.width, sheet.height)
        s.setTransform(c.getTransform())
        for (let i = 0; i <= to; i++) dot(s, brush.x[i], brush.y[i], brush.reach[i] * Math.min(1, 0.35 + (to - i) / 5))
        s.globalCompositeOperation = 'source-in'
        whole(s)
        c.save()
        c.resetTransform()
        c.drawImage(sheet, 0, 0)
        c.restore()
      }
    }
    if (cut > 0) {
      c.strokeStyle = GROUND
      c.lineWidth = 6
      for (const { x, y } of this.spine) {
        const upTo = Math.max(1, Math.round(cut * (x.length - 1)))
        c.beginPath()
        for (let i = 0; i <= upTo; i++) c.lineTo(x[i], y[i])
        c.stroke()
      }
    }
    c.restore()
  }
}

/** Each flower is turned a little more than the one before. */
const tilt = (stem: number) => stem * 0.21

const long = ({ x, y }: Way) => x.reduce((all, _, i) => (i ? all + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]) : 0), 0)

function outline(c: CanvasRenderingContext2D, edge: readonly Point[]) {
  c.beginPath()
  c.moveTo(edge[0][0], edge[0][1])
  spans(edge, (_a, b, m, n, d) => c.bezierCurveTo(b[0] + m[0] / 3, b[1] + m[1] / 3, d[0] - n[0] / 3, d[1] - n[1] / 3, d[0], d[1]))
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
function grow(c: CanvasRenderingContext2D, stem: Stem, { x, y, heading }: Way, time: number, ageOf: (sprout: number, first: number) => number) {
  const age = (time - stem.start) / stem.time, last = x.length - 1
  if (age <= 0) return
  const reach = 1 - (1 - Math.min(1, age)) ** 1.6, tip = reach * last, end = Math.floor(tip)
  const lx = stem.back ? x.slice().reverse() : x, ly = stem.back ? y.slice().reverse() : y, px = lx.slice(0, end + 1), py = ly.slice(0, end + 1)
  if (end < last) {
    px.push(lx[end] + (lx[end + 1] - lx[end]) * (tip - end))
    py.push(ly[end] + (ly[end + 1] - ly[end]) * (tip - end))
  }
  ribbon(c, px, py, i => stem.breadth * (1 - (0.5 * (stem.back ? last - i : i)) / last) * Math.min(1, 0.25 + (tip - i) / 7) * (0.55 + 0.45 * reach))
  stem.sprouts?.forEach((sprout, j) => {
    const [at, , , , breadth, kind] = sprout, born = stem.start + stem.time * (1 - (1 - (stem.back ? 1 - at : at)) ** (1 / 1.6)), young = Math.min(1, ageOf(j, (time - born) / UNFURL))
    if (young <= 0) return
    const g = 1 - (1 - young) ** 2.4, { x: lx, y: ly } = shoot(sprout, { x, y, heading }, g), steps = lx.length - 1, sx = lx[steps], sy = ly[steps]
    if (kind === 'tendril') {
      ribbon(c, lx, ly, s => breadth * (0.75 - 0.35 * (s / steps)) * g)
      dot(c, sx, sy, breadth * 0.72 * g)
    } else if (kind === 'leaf') blade(c, lx, ly, breadth * (0.2 + 0.8 * g))
    else ribbon(c, lx, ly, s => breadth * scroll(s / steps) * (0.3 + 0.7 * g))
  })
}

/** The way that a sprout takes when it has grown so much, from 0 to 1, and its direction at the end. */
function shoot([at, side, length, turn, , kind]: Sprout, way: Way, g: number) {
  const i = Math.round(at * (way.x.length - 1)), steps = 22, step = (length * g) / steps, living = kind === 'leaf'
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
/** And of a pointed one: a stalk, and then an oval with a point. */
const oval = (u: number) => u < 0.16 ? 0 : Math.sin(Math.PI * ((u - 0.16) / 0.84) ** 0.72) ** 0.85

/** A pointed leaf with a slit along its middle, like those of the button: dark, or `cut` out. */
function blade(c: CanvasRenderingContext2D, x: number[], y: number[], breadth: number, cut = false) {
  const last = x.length - 1, paint = c.fillStyle
  ribbon(c, x, y, i => breadth * oval(i / last) + 7 * (1 - i / last))
  c.save()
  if (cut) c.globalCompositeOperation = 'destination-out'
  c.fillStyle = GROUND
  const from = Math.round(last * 0.34), to = Math.round(last * 0.8), n = to - from
  ribbon(c, x.slice(from, to + 1), y.slice(from, to + 1), i => breadth * 0.17 * Math.sin(Math.PI * (0.04 + (0.92 * i) / n)))
  c.restore()
  c.fillStyle = paint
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
