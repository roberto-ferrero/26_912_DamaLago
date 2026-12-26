import { random, smooth } from '../random'
import { Capital } from './capital'
import { write, type Row, type Stroke } from './hand'
import { H, S, SHEET, type Initial } from './initials'

/** The queen tells of the death of Ophelia: Hamlet, act IV, scene VII. The first letter is the great capital. Each seed gives other forms to the letters of its line: these are easy to read. */
interface Speech { initial: Initial; lines: readonly string[]; seeds: readonly number[] }
const SPEECHES = {
  en: {
    initial: H, seeds: [9, 31, 36, 52],
    lines: [
      'er clothes spread wide,',
      'And mermaid-like awhile they bore her up,',
      'Which time she chanted snatches of old lauds,',
      'As one incapable of her own distress…'
    ]
  },
  es: {
    initial: S, seeds: [7, 20, 33, 46, 62],
    lines: [
      'us vestidos se extendieron',
      'y, semejante a una sirena,',
      'la mantuvieron a flote durante un tiempo,',
      'mientras cantaba fragmentos de antiguos himnos,',
      'como si fuera incapaz de comprender su propia desgracia.'
    ]
  }
} satisfies Record<string, Speech>
export type Language = keyof typeof SPEECHES
/** Rows that stand beside the capital. */
const BESIDE = 2

/** Edited live from the control panel. `speed` is the pace of all that is written, and `back` that of all that is undone. */
export const script = { on: true, speed: 2.2, back: 4, size: 1, ink: '#fbf6ea', shadow: 0.6, falls: 1 }

/** In seconds: before the button shows, from the click to the first word, and what the whole text stays. */
const BEFORE = 1.8, WORDS = 1.5, HOLD = 30
/** How many times faster the longest of the lines is unwritten, all of them at once; the seconds that the capital takes to gather; and how long it overlaps with the last words. */
const BACK = 1.1, GATHER = 5, OVERLAP = 1.2
/** Side of the button, in heights of an x, and the least it may have in pixels. A finger always has some more. */
const BUTTON = 3.45, LEAST = 34.5, FINGER = 44
/** Seconds from the last petal to the first leaf that falls, and from one to the next. */
const FIRST = 7, NEXT = [7, 14] as const, LAST = 7
/** Room around the text, in the same heights, where the pointer keeps it from folding. */
const NEAR = 1.6
/** Speed of the pen, in heights of an x per second, and what it takes to lift it and carry it elsewhere. */
const PEN = 32, LIFT = 0.03, CARRY = 0.014, LONGEST_CARRY = 0.3
/** Ink that a dip of the quill holds, in the same heights. It comes out thick, and thins little by little. */
const DIP = 46
/** Distance between rows, height of the capital, and gap between it and its rows, in the same heights. */
const LEADING = 3, TALL = 7.7, GAP = 0.55
/** The shadow behind the ink is drawn this much smaller, as a line a little broader than the stroke, and then blurred: both in the same heights. */
const SMALL = 1 / 4, REACH = 0.42, BLUR = 0.34, DARK = '#000'

/** `to` is the point up to which it can be seen now, and `box` the room that its points take: left, top, right and bottom. */
interface Move { stroke: Stroke; x: number; y: number; start: number; times: number[]; ink: number; to: number; box: [number, number, number, number]; shapes: Partial<Record<'ink' | 'shade', Path2D>> }

const end = ({ start, times }: Move) => start + times[times.length - 1]
const whole = ({ to, times }: Move) => to === times.length - 1

/**
 * The text over the scene. It waits folded in a button with a flower. When it is pressed, the flower becomes a rose of the great
 * capital, whose plant grows while the lines are written with a quill. After a while all of it is undone, back to the button.
 */
export class Writing {
  private paper = document.createElement('canvas')
  private shade = document.createElement('canvas')
  private initial = document.createElement('canvas')
  private under = document.createElement('canvas')
  /** The stroke that is being made. */
  private wet = document.createElement('canvas')
  private picture = document.createElement('canvas')
  private speech: Speech
  private capital: Capital
  private rows?: Row[]
  private moves: Move[] = []
  /** The same ones, line by line. */
  private lines: Move[][] = []
  private time = -BEFORE
  /** Seconds that the whole text has stayed, with the pointer away from it. */
  private stayed = 0
  /** The whole text on the stage, left, top, right and bottom, and whether the pointer is near. */
  private area = [0, 0, 0, 0]
  private near = false
  /** Seconds since it began to fold. */
  private away = 0
  /** Folded in the button; being written, or whole; or on its way back. */
  private state: 'folded' | 'open' | 'folding' = 'folded'
  private button = document.createElement('button')
  /** From 0 to 1, how much the button feels the pointer. */
  private warm = 0
  /** Movement that the pen has reached. */
  private move = 0
  private unit = 0
  private look = ''
  /** The capital has been drawn as it is, and nothing in it grows. */
  private settled = false
  /** Seconds to the next leaf that falls. */
  private wait = FIRST
  private chance = random(Date.now())
  private square = { left: 0, top: 0, scale: 1 }
  /** Places of the button on the stage, left, top, width and height: folded, and over the capital. */
  private places = { emblem: [0, 0, 0, 0], capital: [0, 0, 0, 0] }

  /** `fall` takes what lets go of the capital: its picture, and the middle and the side of it on the stage. */
  constructor(private stage: HTMLElement, language: Language, private fall?: (picture: HTMLCanvasElement, leaf: boolean, x: number, y: number, side: number) => void) {
    this.speech = SPEECHES[language]
    this.capital = new Capital(this.speech.initial)
    this.picture.width = this.picture.height = 256
    for (const canvas of this.sheets) {
      canvas.className = 'writing'
      stage.append(canvas)
    }
    this.initial.classList.add('initial')
    this.paper.classList.add('ink')
    this.paper.setAttribute('role', 'img')
    this.paper.setAttribute('aria-label', `${this.speech.initial.letter}${this.speech.lines.join(' ')}`)
    this.paper.lang = language
    this.button.type = 'button'
    this.button.id = 'unfold'
    this.button.onclick = () => (this.state === 'folded' ? this.open() : this.fold())
    stage.append(this.button)
    // A finger does not stay over the page, so only a mouse or a pen holds the text.
    addEventListener('pointermove', e => {
      const { left, top } = stage.getBoundingClientRect(), x = e.clientX - left, y = e.clientY - top, room = NEAR * this.unit, [a, b, c, d] = this.area
      this.near = e.pointerType !== 'touch' && x > a - room && x < c + room && y > b - room && y < d + room
    })
    document.documentElement.addEventListener('pointerleave', () => (this.near = false))
  }

  private get sheets() { return [this.under, this.shade, this.initial, this.paper, this.wet] }

  /** Seconds that it takes in all. */
  get length() {
    return end(this.moves[this.moves.length - 1])
  }

  /** Seconds in which the lines are unwritten. */
  private get undoing() {
    return Math.max(...this.lines.map(line => end(line[line.length - 1]) - line[0].start)) / BACK
  }

  /** Begins again. */
  restart() {
    script.on = true
    this.look = ''
    this.open()
  }

  private open() {
    this.state = 'open'
    this.time = 0
    this.wait = FIRST
    this.stayed = 0
    this.capital.clear()
    this.settled = false
  }

  private fold() {
    this.state = 'folding'
    this.away = 0
  }

  /** The button is the emblem while all is folded, and the capital once the text is whole. */
  private offer() {
    const folded = this.state === 'folded', ready = folded || (this.state === 'open' && this.time > this.length)
    this.button.hidden = !ready
    const [left, top, width, height] = this.places[folded ? 'emblem' : 'capital'], title = folded ? 'What the queen said of Ophelia' : 'Put the text away'
    Object.assign(this.button.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` })
    if (this.button.title !== title) {
      this.button.title = title
      this.button.setAttribute('aria-label', title)
    }
    this.initial.classList.toggle('lit', ready && !folded && this.pointed)
  }

  private get pointed() { return this.button.matches(':hover, :focus-visible') }

  step(delta: number) {
    for (const canvas of this.sheets) canvas.hidden = !script.on
    this.paper.ariaHidden = String(this.state === 'folded')
    if (!script.on) {
      this.button.hidden = true
      return
    }
    // What fell grows again at the pace of all the rest, so that nothing is missing when the capital gathers.
    this.capital.now += delta * (this.state === 'folding' ? script.back : 1)
    if (this.state === 'folded') {
      const warm = this.pointed ? 1 : 0
      if (this.time < 0 || Math.abs(this.warm - warm) > 0.002) this.settled = false
      this.time = Math.min(0, this.time + delta)
      this.warm += (warm - this.warm) * (1 - Math.exp(-delta * 9))
    } else if (this.state === 'open') {
      const { length } = this
      this.time += delta * (this.time < length ? script.speed : 1)
      if (this.time > length && !this.near && !this.pointed && (this.stayed += delta) > HOLD) this.fold()
    } else {
      this.away += delta * script.back
      // The plant gathers fast at first, and comes to rest little by little in the button.
      const left = 1 - Math.min(1, Math.max(0, this.away - this.undoing + OVERLAP) / GATHER)
      // By now what fell has grown again.
      if (left < 1) this.capital.clear()
      this.time = this.capital.grown * left ** 1.7
      if (left === 0) {
        this.state = 'folded'
        this.warm = this.move = 0
        this.settled = false
      }
    }
    if (this.state === 'open' && this.time > this.capital.grown && this.stayed < HOLD - LAST && (this.wait -= delta * script.falls) < 0) {
      this.wait = this.chance.range(...NEXT)
      this.shed(this.chance.next())
    }
    this.draw()
    this.offer()
  }

  /** Something lets go of the capital. */
  shed(chance: number) {
    const gone = this.capital.shed(chance, this.picture), { left, top, scale } = this.square
    if (!gone) return
    this.settled = false
    this.fall?.(this.picture, gone.leaf, left + gone.x * scale, top + gone.y * scale, gone.side * scale)
  }

  /** For checking: how it is some seconds after it was begun. */
  still(time: number) {
    this.restart()
    this.warm = 0
    this.time = time
    this.draw()
    this.offer()
    return this.length
  }

  private draw() {
    const { clientWidth: w, clientHeight: h } = this.stage, look = [w, h, devicePixelRatio, script.size, script.ink].join()
    if (look !== this.look) {
      this.look = look
      this.lay(w, h)
    }
    this.shade.style.opacity = this.under.style.opacity = String(script.shadow)
    const stirs = this.capital.stirs(this.time)
    if (!this.settled || stirs) {
      this.settled = !stirs
      for (const canvas of [this.initial, this.under]) {
        const c = canvas.getContext('2d')!
        c.save()
        c.resetTransform()
        c.clearRect(0, 0, canvas.width, canvas.height)
        c.restore()
        if (canvas === this.under) this.capital.draw(c, this.time, this.warm, DARK, (REACH * SHEET.height) / TALL)
        else this.capital.draw(c, this.time, this.warm)
      }
    }
    if (this.state === 'folding') this.unwrite()
    else this.write()
  }

  /** Takes the pen to where it is at this time. */
  private write() {
    for (; this.move < this.moves.length; this.move++) {
      const m = this.moves[this.move], to = reached(m, this.time)
      if (to > m.to) {
        const wet = this.wet.getContext('2d')!
        m.to = to
        wet.clearRect(...this.room(m, 0))
        this.fill(this.shade.getContext('2d')!, m, REACH * this.unit)
        this.fill(whole(m) ? this.paper.getContext('2d')! : wet, m, 0)
      }
      if (!whole(m)) return
    }
  }

  /** Five pens go back at once, one on each line, over the strokes that they made and from the last one to the first. */
  private unwrite() {
    const paper = this.paper.getContext('2d')!, shade = this.shade.getContext('2d')!, wet = this.wet.getContext('2d')!, more = REACH * this.unit
    const left = Math.max(0, 1 - this.away / this.undoing), dried: Move[] = [], less: Move[] = []
    for (const line of this.lines) {
      const from = line[0].start, now = from + (end(line[line.length - 1]) - from) * left
      for (const m of line) {
        const to = left ? reached(m, now) : 0
        if (to === m.to) continue
        // It is wet again: it leaves the paper.
        if (whole(m)) dried.push(m)
        if (to < m.to) less.push(m)
        else {
          // The size of the screen has changed, and all of it has to be made again.
          m.to = to
          this.fill(shade, m, more)
          if (whole(m)) this.fill(paper, m, 0)
        }
        m.to = to
      }
    }
    for (const m of dried) this.clear(paper, m, 0, whole)
    for (const m of less) this.clear(shade, m, more, o => o.to > 0)
    wet.save()
    wet.resetTransform()
    wet.clearRect(0, 0, this.wet.width, this.wet.height)
    wet.restore()
    for (const m of this.moves) if (m.to > 0 && !whole(m)) this.fill(wet, m, 0)
  }

  /** Empties the room of a stroke, and makes again what is `left` in it. */
  private clear(c: CanvasRenderingContext2D, m: Move, more: number, left: (m: Move) => boolean) {
    const [x, y, w, h] = this.room(m, more)
    c.save()
    c.beginPath()
    c.rect(x, y, w, h)
    c.clip()
    c.clearRect(x, y, w, h)
    for (const o of this.moves) {
      if (!left(o)) continue
      const [a, b, e, f] = this.room(o, more)
      if (a < x + w && a + e > x && b < y + h && b + f > y) this.fill(c, o, more)
    }
    c.restore()
  }

  /** The place, width and height that a stroke takes, drawn so much broader. */
  private room({ box: [left, top, right, bottom] }: Move, more: number): [number, number, number, number] {
    const room = 0.35 * this.unit + more / 2
    return [left - room, top - room, right - left + 2 * room, bottom - top + 2 * room]
  }

  /** Chooses the size for the screen, and plans every movement of the pen. */
  private lay(w: number, h: number) {
    const { lines, seeds } = this.speech, rows = (this.rows ??= lines.map((line, i) => write(line, seeds[i], i === lines.length - 1)))
    const upright = w < h, longest = Math.max(...rows.map((row, i) => row.width + (i < BESIDE ? (SHEET.width / SHEET.height) * TALL + GAP : 0)))
    // On a wide screen it takes the dark bank on the left, clear of the face of Ophelia and of the flowers on the right.
    const unit = Math.min((w * (upright ? 0.84 : 0.43)) / longest, h * 0.0245) * 0.95 * script.size
    const left = upright ? w * 0.075 : Math.max(w * 0.04, 3 * unit), top = h * (upright ? 0.035 : 0.05)
    const scale = (TALL * unit) / SHEET.height, beside = SHEET.width * scale + GAP * unit
    // The capital stands on the line of the last of its rows.
    const first = top + TALL * unit - (BESIDE - 1) * LEADING * unit
    this.unit = unit
    this.square = { left, top, scale }
    this.moves = []
    this.lines = rows.map(() => [])
    this.move = 0
    this.settled = false
    let clock = WORDS, spent = 0, px = left, py = first
    rows.forEach((row, i) => {
      const x = left + (i < BESIDE ? beside : 0), y = first + i * LEADING * unit
      for (const stroke of row.strokes) {
        const sx = x + stroke.x[0] * unit, sy = y - stroke.y[0] * unit
        if (this.moves.length) clock += LIFT + Math.min(LONGEST_CARRY, (Math.hypot(sx - px, sy - py) / unit) * CARRY)
        const times = pace(stroke), last = stroke.x.length - 1
        const box: Move['box'] = [x + Math.min(...stroke.x) * unit, y - Math.max(...stroke.y) * unit, x + Math.max(...stroke.x) * unit, y - Math.min(...stroke.y) * unit]
        const move = { stroke, x, y, start: clock, times, ink: spent, to: 0, box, shapes: {} }
        this.moves.push(move)
        this.lines[i].push(move)
        clock += times[last]
        spent += stroke.length
        px = x + stroke.x[last] * unit
        py = y - stroke.y[last] * unit
      }
    })
    // The button stands where its flower is going to be.
    const half = Math.max(LEAST, BUTTON * unit) / 2, bx = Math.max(left + this.capital.rose.x * scale, half + 0.6 * unit), by = Math.max(top + this.capital.rose.y * scale, half + 0.6 * unit)
    this.capital.home = { x: (bx - left) / scale, y: (by - top) / scale, half: half / scale }
    const reach = Math.max(half, FINGER / 2)
    this.places = { emblem: [bx - reach, by - reach, 2 * reach, 2 * reach], capital: [left, top, SHEET.width * scale, SHEET.height * scale] }
    this.area = [left, top, Math.max(...this.moves.map(m => m.box[2])), Math.max(...this.moves.map(m => m.box[3]))]
    // Twice as fine as the screen, so that the edges of the ink are soft.
    const fine = devicePixelRatio < 2 ? Math.min(3, 2 * devicePixelRatio) : Math.min(3, devicePixelRatio), tall = Math.ceil(Math.min(h, first + (lines.length - 1) * LEADING * unit + 3 * unit))
    this.shade.style.filter = this.under.style.filter = `blur(${(BLUR * unit).toFixed(1)}px)`
    // The leaves go out of the square of the capital on every side.
    const spare = 0.55 * SHEET.width * scale, side = Math.ceil(SHEET.width * scale + 2 * spare), high = Math.ceil(SHEET.height * scale + 2 * spare)
    for (const [canvas, k] of [[this.paper, fine], [this.wet, fine], [this.shade, SMALL]] as const) size(canvas, 0, 0, w, tall, k)
    for (const [canvas, k] of [[this.initial, fine], [this.under, SMALL]] as const) {
      const c = size(canvas, left - spare, top - spare, side, high, k)
      c.translate(spare, spare)
      c.scale(scale, scale)
    }
  }

  /** What there is of a stroke goes as one shape: made of pieces, the soft edges of each would add up to a hard one. */
  private fill(c: CanvasRenderingContext2D, m: Move, more: number) {
    const { stroke, x, y, to } = m, { unit } = this
    c.fillStyle = more ? DARK : script.ink
    const kind = more ? 'shade' : 'ink', kept = whole(m) ? m.shapes[kind] : undefined
    if (kept) {
      c.fill(kept)
      return
    }
    // The shadow is small and blurred, and does not need every point.
    const shape = new Path2D(), step = more ? 4 : 1
    let ax = 0, ay = 0, a = 0
    for (let i = 0; ; i = Math.min(to, i + step)) {
      const spent = ((m.ink + (stroke.length * i) / stroke.x.length) % DIP) / DIP, b = Math.max(0.55, (stroke.width[i] * (1.22 - 0.3 * spent ** 0.6) * unit) / 2) + more / 2
      const bx = x + stroke.x[i] * unit, by = y - stroke.y[i] * unit
      shape.moveTo(bx + b, by)
      shape.arc(bx, by, b, 0, Math.PI * 2)
      if (i) {
        const long = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / long, ny = (ax - bx) / long
        shape.moveTo(ax + nx * a, ay + ny * a)
        shape.lineTo(bx + nx * b, by + ny * b)
        shape.lineTo(bx - nx * b, by - ny * b)
        shape.lineTo(ax - nx * a, ay - ny * a)
        shape.closePath()
      }
      ax = bx
      ay = by
      a = b
      if (i === to) break
    }
    if (whole(m)) m.shapes[kind] = shape
    c.fill(shape)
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

/** The last point of a movement that the pen has passed at this time. */
function reached({ start, times }: Move, time: number) {
  let low = 0, high = times.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (start + times[middle] <= time) low = middle
    else high = middle - 1
  }
  return low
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
