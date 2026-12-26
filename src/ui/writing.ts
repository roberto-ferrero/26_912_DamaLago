import { smooth } from '../random'
import { Current, wipe } from './current'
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
export const script = { on: true, speed: 1, size: 1, height: 0.62, ink: '#080604', glow: 0.85 }

/** In seconds: before the first line, a line at rest once written, and the start that the water has over the next one. */
const BEFORE = 2.2, REST = 1.9, AHEAD = 3.2
/** Speed of the pen, in heights of an x per second, and what it takes to lift it and carry it elsewhere. */
const PEN = 27, LIFT = 0.035, CARRY = 0.018, LONGEST_CARRY = 0.22
/** Top of her head: below the middle of the screen, in widths of the painting. */
const HEAD = 0.0175
/** Room under the last row for tails and flourishes. */
const TAILS = 2.4
/** Ink that a dip of the quill holds, in the same heights: it goes pale little by little. */
const DIP = 62
/** Dark ink needs a little more body than a light one to look the same. */
const BODY = 1.12
/** Heights of an x between two rows, when a line does not fit in one. */
const LEADING = 3.9
/** The glow behind the ink is drawn this much smaller, as a line a little broader than the stroke, and then blurred: both in the same heights. */
const SMALL = 1 / 5, REACH = 0.3, BLUR = 0.23, LIGHT = '#fffaf0'

interface Move { stroke: Stroke; x: number; y: number; start: number; times: number[]; ink: number }

/** Lines written with a quill over the scene, one after another. The river carries each away, and leaves room for the next. */
export class Writing {
  private paper = document.createElement('canvas')
  private glow = document.createElement('canvas')
  private halo = document.createElement('canvas')
  private water = document.createElement('canvas')
  private current = new Current(this.water, this.halo, LIGHT, REACH)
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
  private pool = ''
  /** The line has been given to the river. */
  private gone = false
  private done = false

  constructor(private stage: HTMLElement) {
    for (const [canvas, name] of [[this.halo, 'halo'], [this.glow, 'glow'], [this.water, 'water'], [this.paper, 'ink']] as const) {
      canvas.className = `writing ${name}`
      stage.append(canvas)
    }
    this.paper.setAttribute('role', 'img')
    this.paper.lang = 'es'
  }

  /** Begins again, from the first line or from another. */
  restart(line = 0) {
    script.on = true
    this.line = line
    this.time = -0.4
    this.gone = this.done = false
    this.look = ''
    this.current.clear()
  }

  step(delta: number) {
    const shown = script.on && !this.done
    this.paper.hidden = this.glow.hidden = this.water.hidden = this.halo.hidden = !shown
    if (!shown) return
    this.time += delta * (this.time > 0 && this.time < this.length ? script.speed : 1)
    const last = this.line === LINES.length - 1
    if (this.gone && !last && this.time > this.length + REST + AHEAD) {
      this.line++
      this.time = 0
      this.gone = false
      this.look = ''
    }
    if (this.gone && last && !this.current.running) {
      this.done = true
      return
    }
    this.draw()
    this.current.step(delta, this.stage.clientWidth)
  }

  /** For checking: a line as it is some seconds after it was begun. */
  still(line: number, time: number) {
    this.restart(line)
    this.time = 0
    this.draw()
    const { length } = this
    for (let t = 0; t < time; t += 1 / 60) this.step(1 / 60)
    return length
  }

  private draw() {
    const { clientWidth: w, clientHeight: h } = this.stage, look = [w, h, devicePixelRatio, this.line, script.size, script.height, script.ink].join()
    if (look !== this.look) {
      this.look = look
      this.lay(w, h)
    }
    const loose = this.time - this.length - REST
    if (loose > 0 && !this.gone) this.release()
    this.glow.style.opacity = this.halo.style.opacity = String(script.glow)
    if (this.gone) return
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

  /** Lifts the line from the paper, stroke by stroke, and gives it to the river. */
  private release() {
    this.gone = true
    const { unit, moves } = this
    // The water works in the pixels of the screen, and the pen in those of its sheet.
    const down = this.paper.offsetTop - this.water.offsetTop
    const strokes = moves.map(({ stroke, x, y, ink }) => ({
      x: stroke.x.map(v => x + v * unit), y: stroke.y.map(v => y + down - v * unit), width: stroke.width.map(v => v * BODY * unit), ink: this.tint(ink + stroke.length / 2)
    }))
    const ends = strokes.flatMap(s => [s.x[0], s.x[s.x.length - 1]])
    this.current.take(strokes, unit, Math.min(...ends), Math.max(...ends))
    for (const canvas of [this.paper, this.glow]) wipe(canvas)
  }

  /** The colour of the ink once the quill has written so much since the start. */
  private tint(spent: number) {
    return mixed(script.ink, 0.2 * ((spent % DIP) / DIP) ** 1.6)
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
    this.glow.style.filter = this.halo.style.filter = `blur(${(BLUR * unit).toFixed(1)}px)`
    for (const [canvas, k] of [[this.paper, scale], [this.glow, SMALL]] as const) {
      // Setting the size also wipes it clean.
      canvas.width = Math.ceil(w * k)
      canvas.height = Math.ceil(tall * k)
      canvas.style.top = `${Math.round(line - tall + TAILS * unit)}px`
      canvas.style.height = `${tall}px`
      const c = canvas.getContext('2d')!
      c.setTransform(canvas.width / w, 0, 0, canvas.height / tall, 0, 0)
      c.lineCap = 'round'
    }
    // The water spreads wider than the line. Resizing it would also lose what it still carries from the last one.
    const from = w < h ? 0 : Math.max(0, Math.round(line - 9 * unit)), deep = Math.min(h - from, w < h ? h : Math.ceil(21 * unit)), size = [w, h, scale, deep, from].join()
    if (size !== this.pool) {
      this.pool = size
      this.current.clear()
      for (const [canvas, k] of [[this.water, scale], [this.halo, SMALL]] as const) {
        canvas.width = Math.ceil(w * k)
        canvas.height = Math.ceil(deep * k)
        canvas.style.top = `${from}px`
        canvas.style.height = `${deep}px`
        canvas.getContext('2d')!.setTransform(canvas.width / w, 0, 0, canvas.height / deep, 0, 0)
      }
    }
  }

  private trace(m: Move, from: number, to: number) {
    const { stroke, x, y } = m, { unit } = this, ink = this.paper.getContext('2d')!, glow = this.glow.getContext('2d')!
    glow.strokeStyle = LIGHT
    for (let i = from + 1; i <= to; i++) {
      const ax = x + stroke.x[i - 1] * unit, ay = y - stroke.y[i - 1] * unit, bx = x + stroke.x[i] * unit, by = y - stroke.y[i] * unit
      ink.strokeStyle = this.tint(m.ink + (stroke.length * i) / stroke.x.length)
      ink.lineWidth = Math.max(1.4, stroke.width[i] * BODY * unit)
      glow.lineWidth = Math.max(5, stroke.width[i] * unit + REACH * unit)
      for (const c of [glow, ink]) {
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

/** Iron-gall ink turns brown where it is thin. */
const THINNED = [104, 78, 52]
const mixed = (hex: string, k: number) => `rgb(${[1, 3, 5].map((at, i) => Math.round(parseInt(hex.slice(at, at + 2), 16) * (1 - k) + THINNED[i] * k)).join()})`
