import { random } from '../random'

/**
 * English secretary hand, as Shakespeare and the clerks of his time wrote it. Every letter is the path of the pen,
 * in the order in which its strokes were made: the shaft of a long s before its head, the upright of a c before
 * its top, the lower curve of an e before the upper one, the bowl of a d before the stem that leans back over it.
 *
 * Units: 1 is the height of an x and the line is at 0, with y upwards. A third value of 1 marks a sharp turn.
 */
type Point = readonly [x: number, y: number, corner?: 1]
type Path = readonly Point[]
interface Letter {
  width: number
  strokes: readonly Path[]
  /** The pen arrives from the letter before, or goes on to the next one, without leaving the paper. */
  from?: true
  to?: true
  /** Dots, set when the word is finished. */
  late?: Path
}

const DOT: Path = [[0.36, 1.5], [0.42, 1.42], [0.46, 1.4]]
const LETTERS: Record<string, Letter> = {
  a: { width: 0.96, from: true, to: true, strokes: [[[0, 0.62], [0.34, 0.98], [0.66, 0.96, 1], [0.36, 0.95], [0.1, 0.56], [0.1, 0.14], [0.28, 0.02], [0.5, 0.34], [0.67, 0.98, 1], [0.61, 0.3], [0.71, 0.03], [0.98, 0.34]]] },
  // With the spur to the left that gives away the hand of Sir Thomas More.
  A: { width: 0.94, to: true, strokes: [[[0.66, 1.02], [0.36, 0.88], [-0.2, 0.52, 1], [0.1, 0.5], [0.06, 0.14], [0.26, 0.02], [0.5, 0.36], [0.68, 1, 1], [0.62, 0.3], [0.72, 0.03], [0.98, 0.34]]] },
  b: { width: 0.82, from: true, strokes: [[[0.08, 0.7], [0.42, 1.7], [0.44, 2.2], [0.24, 2.22], [0.1, 1.5], [0.06, 0.4], [0.26, 0.02], [0.58, 0.24], [0.6, 0.76], [0.36, 0.94], [0.2, 0.72]]] },
  c: { width: 0.66, to: true, strokes: [[[0.2, 0.98], [0.08, 0.6], [0.12, 0.12], [0.3, 0.02], [0.46, 0.12]], [[0.14, 0.86], [0.38, 1], [0.7, 0.92]]] },
  d: { width: 0.86, strokes: [[[0.56, 0.9], [0.28, 0.94], [0.06, 0.5], [0.16, 0.05], [0.46, 0.08], [0.72, 0.56], [0.62, 1.14], [0.16, 1.74], [-0.34, 2.14], [-0.5, 2.1]]] },
  // The same with a loop that comes back over the letter to reach the next one.
  D: { width: 0.9, strokes: [[[0.56, 0.9], [0.28, 0.94], [0.06, 0.5], [0.16, 0.05], [0.46, 0.08], [0.7, 0.6], [0.6, 1.3], [0.22, 1.86], [-0.1, 1.84], [0, 1.54], [0.44, 1.36], [0.92, 1.42]]] },
  e: { width: 0.7, to: true, strokes: [[[0.24, 0.9], [0.07, 0.5], [0.14, 0.08], [0.32, 0.02], [0.5, 0.14]], [[0.2, 0.82], [0.4, 1.06], [0.56, 0.94], [0.44, 0.66], [0.14, 0.54, 1], [0.46, 0.56], [0.78, 0.66]]] },
  // At the end of a word it leaves with a flourish.
  E: { width: 0.8, strokes: [[[0.24, 0.9], [0.07, 0.5], [0.14, 0.08], [0.32, 0.02], [0.5, 0.14]], [[0.2, 0.82], [0.4, 1.06], [0.56, 0.94], [0.44, 0.66], [0.14, 0.54, 1], [0.56, 0.58], [0.88, 0.76], [1.16, 0.8]]] },
  f: { width: 0.56, to: true, strokes: [[[0.32, 1.7], [0.2, 0.8], [0.02, -0.3], [-0.2, -1.2]], [[0.31, 1.6], [0.5, 2.12], [0.74, 2.2], [0.9, 1.98]], [[-0.08, 0.92], [0.3, 0.98], [0.64, 0.94]]] },
  g: { width: 0.88, to: true, strokes: [[[0.14, 0.94], [0.06, 0.5], [0.16, 0.12], [0.4, 0.2], [0.62, 0.92, 1], [0.6, 0.1], [0.42, -0.66], [0.02, -1.02], [-0.36, -0.86], [-0.22, -0.56], [0.1, -0.44]], [[0, 0.94], [0.4, 1], [0.92, 0.95]]] },
  // Its arch has shrunk to a bend, and the limb swings below the line and up again to the next letter.
  h: { width: 0.86, from: true, to: true, strokes: [[[0.1, 0.92], [0.44, 1.5], [0.42, 1.92], [0.2, 1.86], [0.1, 1.3], [0.08, 0.5], [0.26, 0.42], [0.44, 0.24], [0.3, -0.22], [-0.2, -0.66], [-0.3, -1.06], [0.04, -1.2], [0.46, -0.78], [0.72, 0.1], [0.94, 0.7]]] },
  i: { width: 0.42, from: true, to: true, strokes: [[[0, 0.72], [0.17, 1, 1], [0.11, 0.24], [0.24, 0.02], [0.5, 0.36]]], late: DOT },
  j: { width: 0.44, from: true, strokes: [[[0, 0.72], [0.2, 1, 1], [0.2, 0.1], [0.04, -0.62], [-0.34, -1.04], [-0.62, -0.88]]], late: DOT },
  l: { width: 0.46, from: true, to: true, strokes: [[[0, 0.5], [0.34, 1.4], [0.46, 2.1], [0.3, 2.28], [0.16, 1.8], [0.08, 0.5], [0.22, 0.02], [0.52, 0.36]]] },
  m: { width: 1.36, from: true, to: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.08, 0.04, 1], [0.24, 0.6], [0.56, 1, 1], [0.5, 0.04, 1], [0.66, 0.6], [0.98, 1, 1], [0.94, 0.24], [1.08, 0.02], [1.4, 0.36]]] },
  n: { width: 0.94, from: true, to: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.08, 0.04, 1], [0.24, 0.6], [0.56, 1, 1], [0.52, 0.24], [0.66, 0.02], [0.98, 0.36]]] },
  // At the end of a word, its last limb turns under the line.
  N: { width: 0.9, from: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.08, 0.04, 1], [0.24, 0.6], [0.56, 1, 1], [0.6, 0.3], [0.44, -0.34], [0.12, -0.56]]] },
  o: { width: 0.72, strokes: [[[0.38, 1], [0.1, 0.72], [0.08, 0.22], [0.28, 0.02], [0.54, 0.3], [0.56, 0.8], [0.36, 1.02], [0.28, 0.9]]] },
  p: { width: 0.86, from: true, strokes: [[[-0.06, 0.7], [0.14, 1.04, 1], [0.08, 0.2], [-0.08, -0.6], [-0.22, -1.1]], [[0.1, 0.62], [0.36, 1.02], [0.64, 0.84], [0.62, 0.3], [0.36, 0.02], [0.08, 0.16]]] },
  r: { width: 0.68, from: true, to: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.1, 0.03, 1], [0.24, 0.62], [0.46, 1], [0.72, 0.9]]] },
  // The long s of the beginning and the middle of words.
  s: { width: 0.44, strokes: [[[0.34, 1.7], [0.2, 0.7], [0.02, -0.4], [-0.18, -1.2]], [[0.33, 1.6], [0.5, 2.14], [0.74, 2.24], [0.88, 2]]] },
  z: { width: 0.7, strokes: [[[0.04, 0.92], [0.3, 1.04], [0.56, 0.94, 1], [0.2, 0.44, 1], [0.48, 0.42], [0.56, 0.02], [0.3, -0.5], [-0.14, -0.72], [-0.34, -0.52]]] },
  t: { width: 0.58, to: true, strokes: [[[0.26, 1.56], [0.16, 0.9], [0.12, 0.2], [0.28, 0.02], [0.46, 0.14]], [[-0.1, 0.94], [0.24, 1], [0.62, 0.94]]] },
  u: { width: 0.98, from: true, to: true, strokes: [[[0, 0.7], [0.16, 1, 1], [0.08, 0.3], [0.2, 0.03], [0.42, 0.34], [0.6, 1, 1], [0.54, 0.24], [0.68, 0.02], [1, 0.36]]] },
  v: { width: 0.78, from: true, strokes: [[[0, 0.74], [0.16, 1.04, 1], [0.12, 0.4], [0.22, 0.02], [0.52, 0.2], [0.64, 0.7], [0.46, 1.02], [0.3, 0.84]]] },
  x: { width: 0.8, strokes: [[[0, 0.82], [0.2, 1], [0.36, 0.6], [0.5, 0.08], [0.68, 0.06], [0.8, 0.24]], [[0.74, 1], [0.44, 0.6], [0.02, -0.1], [-0.3, -0.62]]] },
  y: { width: 0.86, strokes: [[[0, 0.8], [0.16, 1.02], [0.16, 0.44], [0.3, 0.22], [0.5, 0.46], [0.66, 1.02, 1], [0.62, 0.2], [0.36, -0.56], [-0.16, -1.1], [-0.6, -1.02], [-0.5, -0.66], [0.1, -0.4], [0.7, -0.3]]] },
  // The curve of the capital wraps itself in its own tail.
  S: { width: 1.5, strokes: [[[1.24, 1.66], [1.16, 2.04], [0.76, 2.12], [0.46, 1.76], [0.64, 1.32], [1.06, 0.92], [1.08, 0.32], [0.64, -0.06], [0.08, 0.14], [-0.22, 0.82], [0, 1.7], [0.56, 2.42], [1.3, 2.6]]] },
  ',': { width: 0.3, strokes: [[[0.1, 0.1], [0.16, 0.02], [0.1, -0.2], [-0.06, -0.42]]] },
  '.': { width: 0.3, strokes: [[[0.08, 0.1], [0.14, 0.04], [0.17, 0.03]]] },
  // The small s that ends words, closed below and with its head flying off.
  σ: { width: 0.74, strokes: [[[0.3, 0.74], [0.08, 0.5], [0.1, 0.12], [0.34, 0], [0.56, 0.24], [0.46, 0.6], [0.22, 0.86], [0.34, 1.2], [0.7, 1.34], [0.94, 1.24]]] }
}

/** The long stroke with which the pen flies in from below at the start of some words. */
const APPROACH: Path = [[-1.02, -1.16], [-0.84, -0.5], [-0.44, 0.3]]
const FLOWN = 'mvn'

/** Which form of the letter goes in each place. */
function shape(word: string, i: number) {
  const c = word[i], last = !/[a-zS]/.test(word[i + 1] ?? ''), first = i === 0
  if (c === 's' && last) return 'σ'
  if (c === 'e' && last && word.length > 1) return 'E'
  if (c === 'n' && last) return 'N'
  if (c === 'a' && first) return 'A'
  if (c === 'd' && !first && !last) return 'D'
  return c
}

/** One movement of the pen on the paper: points a small distance apart, and how wide the ink is at each. */
export interface Stroke { x: number[]; y: number[]; width: number[]; length: number }
export interface Row { strokes: Stroke[]; width: number }

const SLANT = 0.2, SPACE = 0.74, FINE = 0.03
/** The quill is cut broad and held askew: up to the right it draws hairlines, and down to the right its whole width. */
const NIB = Math.PI * 0.24, THIN = 0.04, BROAD = 0.175

function draw(points: readonly Point[]): Stroke {
  const stroke: Stroke = { x: [], y: [], width: [], length: 0 }, { x, y, width } = stroke
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i], c = points[i + 1]
    // At a corner the curve forgets where it came from.
    const a = i === 0 || b[2] ? b : points[i - 1], d = i + 2 >= points.length || c[2] ? c : points[i + 2]
    const steps = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / FINE))
    for (let s = i ? 1 : 0; s <= steps; s++) {
      const t = s / steps, at = (k: 0 | 1) => {
        const m = (c[k] - a[k]) * 0.5, n = (d[k] - b[k]) * 0.5, u = c[k] - b[k]
        return b[k] + t * (m + t * (3 * u - 2 * m - n + t * (m + n - 2 * u)))
      }
      x.push(at(0)); y.push(at(1))
    }
  }
  const raw = x.map((_, i) => {
    const p = Math.max(0, i - 1), q = Math.min(x.length - 1, i + 1), dx = x[q] - x[p], dy = y[q] - y[p], long = Math.hypot(dx, dy) || 1
    const across = Math.abs(Math.sin(Math.atan2(dy, dx) - NIB)), press = 0.85 + 0.3 * Math.max(0, -dy / long)
    return (THIN + (BROAD - THIN) * across ** 1.3) * press
  })
  let gone = 0
  for (let i = 1; i < x.length; i++) stroke.length += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1])
  for (let i = 0; i < x.length; i++) {
    if (i) gone += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1])
    let sum = 0, count = 0
    for (let k = Math.max(0, i - 3); k <= Math.min(x.length - 1, i + 3); k++, count++) sum += raw[k]
    // It lands with a touch of ink, and leaves as a hair.
    const left = stroke.length - gone, end = stroke.length < 0.4 ? 1 : Math.min(1, 0.3 + left / 0.35)
    width.push((sum / count) * end * (1 + 0.25 * Math.exp(-gone / 0.06)))
  }
  return stroke
}

/** A line of text as the movements of the pen that write it, from first to last. */
export function write(text: string, seed: number): Row {
  const r = random(seed), strokes: Stroke[] = []
  let x = 0
  for (const word of text.split(' ')) {
    const late: Point[][] = []
    let pen: Point[] = []
    const lift = () => {
      if (pen.length > 1) strokes.push(draw(pen))
      pen = []
    }
    let open = false
    for (let i = 0; i < word.length; i++) {
      const letter = LETTERS[shape(word, i)]
      if (!letter) throw new Error(`The hand has no "${word[i]}"`)
      // No letter is ever made twice alike.
      const size = 1 + r.spread(0.075), lean = SLANT + r.spread(0.045), rise = r.spread(0.05), wide = 1 + r.spread(0.06)
      const place = (path: Path): Point[] => path.map(([px, py, corner]) => {
        const h = py * size + rise + r.spread(0.026)
        return [x + px * size * wide + h * lean + r.spread(0.026), h, corner]
      })
      letter.strokes.forEach((path, k) => {
        const placed = place(path)
        if (k === 0 && open && letter.from) pen.push(...placed.slice(1))
        else {
          lift()
          pen = k === 0 && i === 0 && word.length > 3 && FLOWN.includes(word[0]) ? [...place(APPROACH), ...placed.slice(1)] : placed
        }
      })
      if (letter.late) late.push(place(letter.late))
      open = !!letter.to
      x += letter.width * wide * size * 1.05
    }
    lift()
    for (const dot of late) strokes.push(draw(dot))
    x += SPACE + r.spread(0.06)
  }
  return { strokes, width: x - SPACE }
}
