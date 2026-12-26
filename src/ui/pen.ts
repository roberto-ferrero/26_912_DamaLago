import { smooth } from '../random'
import type { Row, Stroke } from './hand'

/** The green of the title, with more light. */
const INK = '#c5d297'
/** Of all that is written, chosen by Roberto. */
const PACE = 2.2
/** Speed of the pen, in heights of an x per second, and what it takes to lift it and carry it elsewhere. */
const SPEED = 32, LIFT = 0.03, CARRY = 0.014, LONGEST_CARRY = 0.3
/** Ink that a dip of the quill holds, in the same heights. It comes out thick, and thins little by little. */
const DIP = 46
/** Distance between rows, and room around the text for the breadth of the strokes. */
const LEADING = 3, ROOM = 0.3

/** A stroke in its place on the sheet: when it starts, when the pen passes each point, and the ink spent before it. */
interface Move { stroke: Stroke; x: number; y: number; start: number; times: number[]; spent: number }
/** All that the pen does, and the sheet that it needs, in heights of an x. */
export interface Plan { moves: Move[]; width: number; height: number }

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
    times.push(times[i - 1] + (long / SPEED) * (1 + 1.1 * bend) / ends)
  }
  return times
}

/** Every movement of the pen over the rows, one after another. */
export function plan(rows: readonly Row[]): Plan {
  const placed = rows.flatMap((row, i) => row.strokes.map(stroke => ({ stroke, line: i * LEADING })))
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const { stroke, line } of placed) {
    left = Math.min(left, ...stroke.x)
    right = Math.max(right, ...stroke.x)
    top = Math.min(top, line - Math.max(...stroke.y))
    bottom = Math.max(bottom, line - Math.min(...stroke.y))
  }
  let clock = 0, spent = 0, px = 0, py = 0
  const moves = placed.map(({ stroke, line }, i): Move => {
    const x = ROOM - left, y = line + ROOM - top, last = stroke.x.length - 1
    if (i) clock += LIFT + Math.min(LONGEST_CARRY, Math.hypot(x + stroke.x[0] - px, y - stroke.y[0] - py) * CARRY)
    const move = { stroke, x, y, start: clock, times: pace(stroke), spent }
    clock += move.times[last]
    spent += stroke.length
    px = x + stroke.x[last]
    py = y - stroke.y[last]
    return move
  })
  return { moves, width: right - left + 2 * ROOM, height: bottom - top + 2 * ROOM }
}

type Sheet = HTMLCanvasElement | OffscreenCanvas
type Ink = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Writes a plan on a canvas, in time. It runs in a worker, so it cannot touch the page. */
export class Pen {
  /** What is written and dry. The stroke that is being made is drawn over it anew each time, so that its edges stay soft. */
  private dry: Sheet
  private wet: Ink
  private done = 0
  private time: number

  /** `wait`: seconds before the first stroke; without them, all of it is there from the start. */
  constructor(private plan: Plan, private sheet: Sheet, wait: number | undefined) {
    this.time = wait === undefined ? Infinity : -wait * PACE
    this.dry = typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(1, 1)
    this.wet = sheet.getContext('2d') as Ink
  }

  size(width: number, height: number) {
    if (width === this.sheet.width && height === this.sheet.height) return
    for (const sheet of [this.sheet, this.dry]) {
      sheet.width = width
      sheet.height = height
    }
    this.done = 0
    this.draw()
  }

  /** Whether there is more to write. */
  step(delta: number) {
    this.time += delta * PACE
    this.draw()
    return this.done < this.plan.moves.length
  }

  private draw() {
    const { moves } = this.plan, dry = this.dry.getContext('2d') as Ink, { wet } = this, scale = this.sheet.width / this.plan.width
    dry.setTransform(scale, 0, 0, scale, 0, 0)
    for (; this.done < moves.length; this.done++) {
      const { start, times } = moves[this.done]
      if (start + times[times.length - 1] > this.time) break
      this.fill(dry, moves[this.done], times.length - 1)
    }
    wet.resetTransform()
    wet.clearRect(0, 0, this.sheet.width, this.sheet.height)
    wet.drawImage(this.dry, 0, 0)
    const now = moves[this.done]
    if (!now || now.start > this.time) return
    wet.setTransform(scale, 0, 0, scale, 0, 0)
    let to = 0
    while (now.start + now.times[to + 1] <= this.time) to++
    this.fill(wet, now, to)
  }

  /** A stroke up to one of its points, as a single shape: made of pieces, the soft edges of each would add up to a hard one. */
  private fill(c: Ink, { stroke, x, y, spent }: Move, to: number) {
    const shape = new Path2D()
    let ax = 0, ay = 0, a = 0
    for (let i = 0; i <= to; i++) {
      const gone = ((spent + (stroke.length * i) / stroke.x.length) % DIP) / DIP, b = (stroke.width[i] * (1.22 - 0.3 * gone ** 0.6)) / 2
      const bx = x + stroke.x[i], by = y - stroke.y[i]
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
    }
    c.fillStyle = INK
    c.fill(shape)
  }
}

/** Writes until it is finished. A long pause of the machine holds the pen, and does not make it jump. */
export function run(pen: Pen) {
  let last = performance.now()
  const next = (now: number) => {
    const more = pen.step(Math.min(0.1, Math.max(0, now - last) / 1000))
    last = now
    if (more) requestAnimationFrame(next)
  }
  requestAnimationFrame(next)
}
