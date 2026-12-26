import { smooth } from '../random'
import { write, type Row, type Stroke } from './hand'

/** The queen tells of the death of Ophelia: Hamlet, act IV, scene VII. */
const LINES = [
  'Sus vestidos se extendieron',
  'y, semejante a una sirena,',
  'la mantuvieron a flote durante un tiempo,',
  'mientras cantaba fragmentos de antiguos himnos,',
  'como si fuera incapaz de comprender su propia desgracia.'
]

/** Edited live from the control panel. `height` goes from the head of Ophelia, at 0, to the upper edge, at 1. */
export const script = { on: true, speed: 1, size: 1, height: 0.62, ink: '#f4ecd6' }

/** In seconds: before the first line, a line at rest once written, its fading, and until the next one. */
const BEFORE = 2.2, REST = 1.9, FADE = 1.7, BETWEEN = 0.45
/** Speed of the pen, in heights of an x per second, and what it takes to lift it and carry it elsewhere. */
const PEN = 27, LIFT = 0.035, CARRY = 0.018, LONGEST_CARRY = 0.22
/** Top of her head: below the middle of the screen, in widths of the painting. */
const HEAD = 0.0175
/** How far a line rises while it fades, to leave its place to the next one, in the same heights. */
const RISE = 2.6
/** Room under the last row for tails and flourishes. */
const TAILS = 2.4
/** Ink that a dip of the quill holds, in the same heights: it goes pale little by little. */
const DIP = 62
/** Heights of an x between two rows, when a line does not fit in one. */
const LEADING = 3.9
/** The shade under the ink is drawn this much smaller; enlarged, it comes out soft. */
const SHADE = 1 / 7

interface Move { stroke: Stroke; x: number; y: number; start: number; times: number[]; ink: number }

/** Lines written with a quill over the scene, one after another. Each one fades before the next is begun. */
export class Writing {
  private paper = document.createElement('canvas')
  private shade = document.createElement('canvas')
  private moves: Move[] = []
  private line = 0
  private time = -BEFORE
  private length = 0
  private longest = 0
  private unit = 0
  /** Movement and point that the pen has reached. */
  private move = 0
  private point = 0
  private look = ''
  private done = false

  constructor(private stage: HTMLElement) {
    for (const [canvas, name] of [[this.shade, 'shade'], [this.paper, 'ink']] as const) {
      canvas.className = `writing ${name}`
      stage.append(canvas)
    }
    this.paper.setAttribute('role', 'img')
    this.paper.lang = 'es'
  }

  /** Begins again from the first line. */
  restart() {
    script.on = true
    this.line = 0
    this.time = -0.4
    this.done = false
    this.look = ''
  }

  step(delta: number) {
    const shown = script.on && !this.done
    this.paper.hidden = this.shade.hidden = !shown
    if (!shown) return
    this.time += delta * (this.time > 0 && this.time < this.length ? script.speed : 1)
    if (this.time > this.length + REST + FADE + BETWEEN) {
      this.time = 0
      this.look = ''
      if (++this.line === LINES.length) {
        this.done = true
        return
      }
    }
    this.draw()
  }

  /** For checking: a line as it is at a given second. */
  still(line: number, time: number) {
    this.line = line
    this.time = time
    this.look = ''
    this.draw()
    return this.length
  }

  private draw() {
    const { clientWidth: w, clientHeight: h } = this.stage, look = [w, h, devicePixelRatio, this.line, script.size, script.height, script.ink].join()
    if (look !== this.look) {
      this.look = look
      this.lay(w, h)
    }
    const faded = 1 - smooth(this.length + REST, this.length + REST + FADE, this.time)
    const risen = this.length + REST - 0.25, up = smooth(risen, risen + FADE * 1.25, this.time) * RISE * this.unit
    this.paper.style.transform = this.shade.style.transform = up ? `translateY(${-up.toFixed(2)}px)` : ''
    this.paper.style.opacity = String(faded)
    this.shade.style.opacity = String(faded * 0.62)
    while (this.move < this.moves.length) {
      const m = this.moves[this.move]
      if (this.time < m.start) return
      let to = this.point
      while (to < m.times.length - 1 && m.start + m.times[to + 1] <= this.time) to++
      if (to > this.point) this.trace(m, this.point, to)
      this.point = to
      if (to < m.times.length - 1) return
      this.move++
      this.point = 0
    }
  }

  /** Chooses the size for the screen, and plans every movement of the pen. */
  private lay(w: number, h: number) {
    const text = LINES[this.line], seed = seedOf(this.line)
    const room = w * (w < h ? 0.86 : 0.74), longest = (this.longest ||= Math.max(...LINES.map((line, i) => write(line, seedOf(i)).width)))
    const last = this.line === LINES.length - 1
    // All the lines are written at one size; on narrow screens the long ones take several rows.
    const unit = Math.max(room / longest, Math.min(17, h / 22)) * script.size, most = Math.max(room / unit, 12)
    const rows: Row[] = []
    let row = ''
    for (const word of write(text, seed).width <= most ? [text] : text.split(' ')) {
      const longer = row ? `${row} ${word}` : word
      if (row && write(longer, seed).width > most) {
        rows.push(write(row, seed + rows.length))
        row = word
      } else row = longer
    }
    rows.push(write(row, seed + rows.length, last))

    this.unit = unit
    this.moves = []
    this.move = this.point = 0
    const block = (rows.length - 1) * LEADING, tall = Math.ceil((block + 3.6 + TAILS) * unit), top = tall - TAILS * unit - (rows.length - 1) * LEADING * unit
    // Where the last row stands. On narrow screens the first one must still fit under the edge.
    const line = Math.max((h / 2 + HEAD * w) * (1 - script.height), (block + 3) * unit)
    let clock = 0, spent = 0, px = 0, py = 0
    rows.forEach((row, i) => {
      const x = (w - row.width * unit) / 2, y = top + i * LEADING * unit
      for (const stroke of row.strokes) {
        const sx = x + stroke.x[0] * unit, sy = y - stroke.y[0] * unit
        if (this.moves.length) clock += LIFT + Math.min(LONGEST_CARRY, (Math.hypot(sx - px, sy - py) / unit) * CARRY)
        const times = pace(stroke), last = stroke.x.length - 1
        this.moves.push({ stroke, x, y, start: clock, times, ink: spent })
        clock += times[last]
        spent += stroke.length
        px = x + stroke.x[last] * unit
        py = y - stroke.y[last] * unit
      }
    })
    this.length = clock
    this.paper.setAttribute('aria-label', text)
    const scale = Math.min(2, devicePixelRatio)
    for (const [canvas, k] of [[this.paper, scale], [this.shade, SHADE]] as const) {
      // Setting the size also wipes it clean.
      canvas.width = Math.ceil(w * k)
      canvas.height = Math.ceil(tall * k)
      canvas.style.top = `${Math.round(line - tall + TAILS * unit)}px`
      canvas.style.height = `${tall}px`
      const c = canvas.getContext('2d')!
      c.setTransform(canvas.width / w, 0, 0, canvas.height / tall, 0, 0)
      c.lineCap = 'round'
    }
  }

  private trace(m: Move, from: number, to: number) {
    const { stroke, x, y } = m, { unit } = this, ink = this.paper.getContext('2d')!, shade = this.shade.getContext('2d')!
    shade.strokeStyle = '#050703'
    for (let i = from + 1; i <= to; i++) {
      const ax = x + stroke.x[i - 1] * unit, ay = y - stroke.y[i - 1] * unit, bx = x + stroke.x[i] * unit, by = y - stroke.y[i] * unit
      const dry = ((m.ink + (stroke.length * i) / stroke.x.length) % DIP) / DIP
      ink.strokeStyle = tone(script.ink, 1 - 0.2 * dry ** 1.6)
      ink.lineWidth = Math.max(1, stroke.width[i] * unit)
      shade.lineWidth = Math.max(9, stroke.width[i] * unit + 0.5 * unit)
      for (const c of [shade, ink]) {
        c.beginPath()
        c.moveTo(ax, ay)
        c.lineTo(bx, by)
        c.stroke()
      }
    }
  }
}

const seedOf = (line: number) => 7 + line * 13

/** When the pen passes each point: it slows down at the bends, and as it sets off and stops. */
function pace({ x, y, length }: Stroke) {
  const times = [0]
  let gone = 0
  for (let i = 1; i < x.length; i++) {
    const p = Math.max(0, i - 3), q = Math.min(x.length - 1, i + 3)
    const before = Math.atan2(y[i] - y[p], x[i] - x[p]), after = i === q ? before : Math.atan2(y[q] - y[i], x[q] - x[i])
    const bend = Math.abs(Math.atan2(Math.sin(after - before), Math.cos(after - before))), long = Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1])
    gone += long
    const ends = 0.45 + 0.55 * smooth(0, 0.35, Math.min(gone, length - gone + 0.1))
    times.push(times[i - 1] + (long / PEN) * (1 + 1.1 * bend) / ends)
  }
  return times
}

const tone = (hex: string, k: number) => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).join()})`
