import { smooth } from '../random'
import { CAPITAL, Capital, GROWN } from './capital'
import { write, type Row, type Stroke } from './hand'

/** The queen tells of the death of Ophelia: Hamlet, act IV, scene VII. The S that opens it is the great capital. */
const LINES = [
  'us vestidos se extendieron',
  'y, semejante a una sirena,',
  'la mantuvieron a flote durante un tiempo,',
  'mientras cantaba fragmentos de antiguos himnos,',
  'como si fuera incapaz de comprender su propia desgracia.'
]
/** Rows that stand beside the capital. */
const BESIDE = 2

/** Edited live from the control panel. */
export const script = { on: true, speed: 1, size: 1, ink: '#fbf6ea', shadow: 0.6 }

/** In seconds: before the capital, and between its last petal and the first word. */
const BEFORE = 1.2, BREATH = 0.1
/** Speed of the pen, in heights of an x per second, and what it takes to lift it and carry it elsewhere. */
const PEN = 32, LIFT = 0.03, CARRY = 0.014, LONGEST_CARRY = 0.3
/** Ink that a dip of the quill holds, in the same heights. It comes out thick, and thins little by little. */
const DIP = 46
/** Distance between rows, height of the capital, and gap between it and its rows, in the same heights. */
const LEADING = 3, TALL = 7.7, GAP = 0.55
/** The shadow behind the ink is drawn this much smaller, as a line a little broader than the stroke, and then blurred: both in the same heights. */
const SMALL = 1 / 4, REACH = 0.42, BLUR = 0.34, DARK = '#000'

interface Move { stroke: Stroke; x: number; y: number; start: number; times: number[]; ink: number }

/** The text over the scene: first a capital that is painted while its plant grows, and then the lines, written with a quill. All of it stays. */
export class Writing {
  private paper = document.createElement('canvas')
  private shade = document.createElement('canvas')
  private initial = document.createElement('canvas')
  private under = document.createElement('canvas')
  private capital = new Capital()
  private rows?: Row[]
  private moves: Move[] = []
  private time = -BEFORE
  /** Movement and point that the pen has reached. */
  private move = 0
  private point = 0
  private unit = 0
  private look = ''
  /** The capital is whole and needs no more drawing. */
  private grown = false

  constructor(private stage: HTMLElement) {
    for (const canvas of [this.under, this.shade, this.initial, this.paper]) {
      canvas.className = 'writing'
      stage.append(canvas)
    }
    this.paper.classList.add('ink')
    this.paper.setAttribute('role', 'img')
    this.paper.setAttribute('aria-label', `S${LINES.join(' ')}`)
    this.paper.lang = 'es'
  }

  /** Seconds that it takes in all. */
  get length() {
    const last = this.moves[this.moves.length - 1]
    return last.start + last.times[last.times.length - 1]
  }

  /** Begins again. */
  restart() {
    script.on = true
    this.time = -0.3
    this.look = ''
  }

  step(delta: number) {
    for (const canvas of [this.paper, this.shade, this.initial, this.under]) canvas.hidden = !script.on
    if (!script.on) return
    this.time += delta * (this.time > 0 ? script.speed : 1)
    this.draw()
  }

  /** For checking: how it is some seconds after it was begun. */
  still(time: number) {
    this.restart()
    this.time = time
    this.draw()
    return this.length
  }

  private draw() {
    const { clientWidth: w, clientHeight: h } = this.stage, look = [w, h, devicePixelRatio, script.size, script.ink].join()
    if (look !== this.look) {
      this.look = look
      this.lay(w, h)
    }
    this.shade.style.opacity = this.under.style.opacity = String(script.shadow)
    if (!this.grown) {
      this.grown = this.time >= GROWN
      for (const canvas of [this.initial, this.under]) {
        const c = canvas.getContext('2d')!
        c.save()
        c.resetTransform()
        c.clearRect(0, 0, canvas.width, canvas.height)
        c.restore()
        if (canvas === this.under) this.capital.draw(c, this.time, DARK, (REACH * CAPITAL.height) / TALL)
        else this.capital.draw(c, this.time)
      }
    }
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
    const rows = (this.rows ??= LINES.map((line, i) => write(line, 7 + i * 13, i === LINES.length - 1)))
    const upright = w < h, longest = Math.max(...rows.map(row => row.width))
    // On a wide screen it takes the dark bank on the left, clear of the face of Ophelia and of the flowers on the right.
    const unit = Math.min((w * (upright ? 0.84 : 0.43)) / longest, h * 0.0245) * script.size
    const left = upright ? w * 0.075 : Math.max(w * 0.04, 3 * unit), top = h * (upright ? 0.05 : 0.075)
    const scale = (TALL * unit) / CAPITAL.height, beside = CAPITAL.width * scale + GAP * unit
    // The capital stands on the line of the last of its rows.
    const first = top + TALL * unit - (BESIDE - 1) * LEADING * unit
    this.unit = unit
    this.moves = []
    this.move = this.point = 0
    this.grown = false
    let clock = GROWN + BREATH, spent = 0, px = left, py = first
    rows.forEach((row, i) => {
      const x = left + (i < BESIDE ? beside : 0), y = first + i * LEADING * unit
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
    const fine = Math.min(2, devicePixelRatio), tall = Math.ceil(Math.min(h, first + (LINES.length - 1) * LEADING * unit + 3 * unit))
    this.shade.style.filter = this.under.style.filter = `blur(${(BLUR * unit).toFixed(1)}px)`
    // The leaves go out of the square of the capital on every side.
    const spare = 0.3 * CAPITAL.width * scale, side = Math.ceil(CAPITAL.width * scale + 2 * spare), high = Math.ceil(CAPITAL.height * scale + 2 * spare)
    for (const [canvas, k] of [[this.paper, fine], [this.shade, SMALL]] as const) size(canvas, 0, 0, w, tall, k)
    for (const [canvas, k] of [[this.initial, fine], [this.under, SMALL]] as const) {
      const c = size(canvas, left - spare, top - spare, side, high, k)
      c.translate(spare, spare)
      c.scale(scale, scale)
    }
  }

  private trace(m: Move, from: number, to: number) {
    const { stroke, x, y } = m, { unit } = this, ink = this.paper.getContext('2d')!, shade = this.shade.getContext('2d')!
    shade.strokeStyle = DARK
    ink.strokeStyle = script.ink
    for (let i = from + 1; i <= to; i++) {
      const spent = (((m.ink + (stroke.length * i) / stroke.x.length) % DIP) / DIP), full = 1.22 - 0.3 * spent ** 0.6
      ink.lineWidth = Math.max(1.1, stroke.width[i] * full * unit)
      shade.lineWidth = ink.lineWidth + REACH * unit
      for (const c of [shade, ink]) {
        c.beginPath()
        c.moveTo(x + stroke.x[i - 1] * unit, y - stroke.y[i - 1] * unit)
        c.lineTo(x + stroke.x[i] * unit, y - stroke.y[i] * unit)
        c.stroke()
      }
    }
  }
}

/** Places a canvas on the stage with so many of its pixels for each one of the page. Setting the size also wipes it clean. */
function size(canvas: HTMLCanvasElement, left: number, top: number, w: number, h: number, k: number) {
  canvas.width = Math.ceil(w * k)
  canvas.height = Math.ceil(h * k)
  Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` })
  const c = canvas.getContext('2d')!
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
  c.lineCap = 'round'
  return c
}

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
