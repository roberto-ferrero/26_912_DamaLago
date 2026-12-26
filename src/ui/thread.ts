import { smooth } from '../random'

/**
 * All that the pen went over to write a line, as if it had been laying down a thread: the strokes and also the way
 * from each one to the next. In pixels, with the distance from the start to
 * each point and the height at which the current would carry it away.
 */
export interface Trail { x: number[]; y: number[]; width: number[]; gone: number[]; level: number[] }

/** In heights of an x: points of the loose thread, its breadth, and the stretch over which the letters open out into it. */
export const BREADTH = 0.085
const STEP = 0.14, OPENING = 5.5
/** How soon the thread heads for the line of the current, and how far from the paper the water has it all to itself. */
const TURN = 5, FREE = 16
/** Thread, in the same units, over which a bend spreads once it is loose, and seconds that it takes to go from the height of one row to the next. */
const BEND = 0.9, SHIFT = 0.45
/** The river in the thread: height and length of each wave in the same units, and its pace, in waves per second. */
const WAVES = [[1.25, 27, 0.55], [0.5, 11.5, 0.9], [0.14, 4.7, 1.5]] as const

/** The part of the thread that has come off the paper, from the point where it still holds to the far end or the edge of the screen. */
export class Thread {
  private x: number[] = []
  private y: number[] = []
  private width: number[] = []

  private level: number
  private clock = 0

  constructor(private trail: Trail, private unit: number, private edge: number) {
    this.level = trail.level[trail.level.length - 1]
  }

  get length() { return this.trail.gone[this.trail.gone.length - 1] }

  /** The last point still on the paper once so much thread has been pulled. */
  held(pulled: number) {
    const { gone } = this.trail, at = this.length - pulled
    let low = 0, high = gone.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      gone[middle] <= at ? (low = middle) : (high = middle - 1)
    }
    return low
  }

  /** Lays the loose part for this moment. It never stretches: every step along it is as long as it was on the paper. Says if any of it is still in sight. */
  pull(pulled: number, time: number, sway: number) {
    const { trail, unit } = this, from = this.held(pulled), step = STEP * unit, last = trail.x.length - 1
    // Once the start of the line has let go, the tail runs along the thread.
    const passed = Math.max(0, pulled - this.length), all = Math.min(pulled, this.length)
    this.level += (trail.level[from] - this.level) * Math.min(1, Math.max(0, time - this.clock) / SHIFT)
    this.clock = time
    // The end is taken straight to the right: only once there is enough thread out does it keep the bends of the letters.
    const opening = 0.4 + OPENING * smooth(2, 14, pulled / unit)
    let x = trail.x[from], y = trail.y[from], at = from, a = 0, u = 0, v = 0
    this.x = []
    this.y = []
    this.width = []
    if (!passed) this.add(x, y, trail.width[from])
    while (a < all + passed && x < this.edge) {
      a += step
      while (at < last && trail.gone[at] < this.length - all + a) at++
      // Where the current would have it at this distance.
      let to = this.level
      for (const [height, long, pace] of WAVES) to += height * unit * sway * smooth(0, FREE, (a + passed) / unit) * Math.sin((x / (long * unit) - time * pace) * Math.PI * 2 + long)
      const turn = Math.atan2(to - y, TURN * unit), open = smooth(0, opening, (a + passed) / unit)
      // Close to the paper it keeps the bends of the letters, and they open out as it goes.
      const p = Math.max(0, at - 1), dx = trail.x[at] - trail.x[p], dy = trail.y[at] - trail.y[p], long = Math.hypot(dx, dy) || 1
      const bend = a === step ? 1 : 1 - open * (1 - STEP / BEND)
      u += ((dx / long) * (1 - open) + Math.cos(turn) * open * 1.25 - u) * bend
      v += ((dy / long) * (1 - open) + Math.sin(turn) * open * 1.25 - v) * bend
      const size = Math.hypot(u, v) || 1
      x += (u / size) * step
      y += (v / size) * step
      if (a >= passed) this.add(x, y, trail.width[at] * (1 - open) + BREADTH * unit * open)
    }
    return this.x.length > 1
  }

  private add(x: number, y: number, width: number) {
    this.x.push(x)
    this.y.push(y)
    this.width.push(width)
  }

  /** Draws it, `more` pixels wider than it is. */
  draw(c: CanvasRenderingContext2D, colour: string, more: number, least: number) {
    const { x, y, width } = this
    c.strokeStyle = colour
    c.lineCap = c.lineJoin = 'round'
    let i = 1
    while (i < x.length) {
      // Stretches of one breadth go in a single stroke.
      const breadth = width[i]
      c.lineWidth = Math.max(least, breadth + more)
      c.beginPath()
      c.moveTo(x[i - 1], y[i - 1])
      do c.lineTo(x[i], y[i]); while (++i < x.length && Math.abs(width[i] - breadth) < 0.12)
      c.stroke()
    }
  }
}
