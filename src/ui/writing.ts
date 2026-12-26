import { random, smooth } from '../random'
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
export const script = { on: true, speed: 1, size: 1, ink: '#fbf6ea', shadow: 0.6, falls: 1 }

/** In seconds: before the capital, and between its last petal and the first word. */
const BEFORE = 1.2, BREATH = 0.1
/** Seconds from the last petal to the first leaf that falls, and from one to the next. */
const FIRST = 7, NEXT = [7, 14] as const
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
  /** The stroke that is being made. */
  private wet = document.createElement('canvas')
  private picture = document.createElement('canvas')
  private capital = new Capital()
  private rows?: Row[]
  private moves: Move[] = []
  private time = -BEFORE
  /** Movement and point that the pen has reached. */
  private move = 0
  private point = 0
  private unit = 0
  private look = ''
  /** The capital has been drawn as it is, and nothing in it grows. */
  private settled = false
  /** Seconds to the next leaf that falls. */
  private wait = FIRST
  private chance = random(Date.now())
  private square = { left: 0, top: 0, scale: 1 }

  /** `fall` takes what lets go of the capital: its picture, and the middle and the side of it on the stage. */
  constructor(private stage: HTMLElement, private fall?: (picture: HTMLCanvasElement, leaf: boolean, x: number, y: number, side: number) => void) {
    this.picture.width = this.picture.height = 256
    for (const canvas of this.sheets) {
      canvas.className = 'writing'
      stage.append(canvas)
    }
    this.paper.classList.add('ink')
    this.paper.setAttribute('role', 'img')
    this.paper.setAttribute('aria-label', `S${LINES.join(' ')}`)
    this.paper.lang = 'es'
  }

  private get sheets() { return [this.under, this.shade, this.initial, this.paper, this.wet] }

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
    this.wait = FIRST
    this.capital.clear()
  }

  step(delta: number) {
    for (const canvas of this.sheets) canvas.hidden = !script.on
    if (!script.on) return
    this.time += delta * (this.time > 0 ? script.speed : 1)
    if (this.time > GROWN && (this.wait -= delta * script.falls) < 0) {
      this.wait = this.chance.range(...NEXT)
      this.shed(this.chance.next())
    }
    this.draw()
  }

  /** Something lets go of the capital. */
  shed(chance: number) {
    const gone = this.capital.shed(this.time, chance, this.picture), { left, top, scale } = this.square
    if (!gone) return
    this.settled = false
    this.fall?.(this.picture, gone.leaf, left + gone.x * scale, top + gone.y * scale, gone.side * scale)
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
    if (!this.settled) {
      this.settled = !this.capital.stirs(this.time)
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
      if (to > this.point) this.trace(m, this.point, to, to === m.times.length - 1)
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
    const unit = Math.min((w * (upright ? 0.84 : 0.43)) / longest, h * 0.0245) * 0.95 * script.size
    const left = upright ? w * 0.075 : Math.max(w * 0.04, 3 * unit), top = h * (upright ? 0.035 : 0.05)
    const scale = (TALL * unit) / CAPITAL.height, beside = CAPITAL.width * scale + GAP * unit
    // The capital stands on the line of the last of its rows.
    const first = top + TALL * unit - (BESIDE - 1) * LEADING * unit
    this.unit = unit
    this.square = { left, top, scale }
    this.moves = []
    this.move = this.point = 0
    this.settled = false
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
    // Twice as fine as the screen, so that the edges of the ink are soft.
    const fine = devicePixelRatio < 2 ? Math.min(3, 2 * devicePixelRatio) : Math.min(3, devicePixelRatio), tall = Math.ceil(Math.min(h, first + (LINES.length - 1) * LEADING * unit + 3 * unit))
    this.shade.style.filter = this.under.style.filter = `blur(${(BLUR * unit).toFixed(1)}px)`
    // The leaves go out of the square of the capital on every side.
    const spare = 0.3 * CAPITAL.width * scale, side = Math.ceil(CAPITAL.width * scale + 2 * spare), high = Math.ceil(CAPITAL.height * scale + 2 * spare)
    for (const [canvas, k] of [[this.paper, fine], [this.wet, fine], [this.shade, SMALL]] as const) size(canvas, 0, 0, w, tall, k)
    for (const [canvas, k] of [[this.initial, fine], [this.under, SMALL]] as const) {
      const c = size(canvas, left - spare, top - spare, side, high, k)
      c.translate(spare, spare)
      c.scale(scale, scale)
    }
  }

  /** The stroke goes whole each time, as one shape: made of pieces, the soft edges of each would add up to a hard one. */
  private trace(m: Move, from: number, to: number, done: boolean) {
    const { stroke, x, y } = m, { unit } = this, shade = this.shade.getContext('2d')!, wet = this.wet.getContext('2d')!
    const px = (i: number) => x + stroke.x[i] * unit, py = (i: number) => y - stroke.y[i] * unit
    const half = (i: number) => {
      const spent = ((m.ink + (stroke.length * i) / stroke.x.length) % DIP) / DIP
      return Math.max(0.55, (stroke.width[i] * (1.22 - 0.3 * spent ** 0.6) * unit) / 2)
    }
    shade.strokeStyle = DARK
    for (let i = from + 1; i <= to; i++) {
      shade.lineWidth = 2 * half(i) + REACH * unit
      shade.beginPath()
      shade.moveTo(px(i - 1), py(i - 1))
      shade.lineTo(px(i), py(i))
      shade.stroke()
    }
    // Only the room of this stroke: the sheet is large.
    const left = Math.min(...stroke.x) - 0.5, right = Math.max(...stroke.x) + 0.5, low = Math.min(...stroke.y) - 0.5, high = Math.max(...stroke.y) + 0.5
    wet.clearRect(x + left * unit, y - high * unit, (right - left) * unit, (high - low) * unit)
    const c = done ? this.paper.getContext('2d')! : wet
    c.fillStyle = script.ink
    c.beginPath()
    for (let i = 0; i <= to; i++) {
      const bx = px(i), by = py(i), b = half(i)
      c.moveTo(bx + b, by)
      c.arc(bx, by, b, 0, Math.PI * 2)
      if (!i) continue
      const ax = px(i - 1), ay = py(i - 1), a = half(i - 1), long = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / long, ny = (ax - bx) / long
      c.moveTo(ax + nx * a, ay + ny * a)
      c.lineTo(bx + nx * b, by + ny * b)
      c.lineTo(bx - nx * b, by - ny * b)
      c.lineTo(ax - nx * a, ay - ny * a)
      c.closePath()
    }
    c.fill()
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
