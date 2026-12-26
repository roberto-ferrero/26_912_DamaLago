import { random, smooth, type Random } from '../random'

/** A thread of ink adrift: its points one after another as x, y, half its breadth there, and when the water takes each. */
interface Thread { at: Float32Array; half: Float32Array; since: Float32Array; rest: number; age: number; life: number; phase: number; faint: number; ink: string }

/** What is given to the water: a stroke in pixels, with its colour. */
export interface Loose { x: number[]; y: number[]; width: number[]; ink: string }

/** Points of a thread, and hairs into which each stroke frays, in heights of an x. */
const STEP = 0.12, SHORTEST = 1.1, LONGEST = 4.6
/** Drift of the water, in heights of an x per second, and the time that it needs to take hold of the ink. */
const DRIFT = 9.5, HOLD = 2
/** The water reaches the end of the line this much later than its beginning, in seconds. */
const SWEEP = 0.9
/** How readily the curls of the letters straighten out in the water, per second. */
const EASE = 5
/** How the water combs a thread, per second: it draws it out along the stream and gathers it across. */
const DRAWN = 0.4, GATHERED = 0.75
/** Eddies: strength, size across and along the current, and pace. The large ones carry the threads and the small ones curl them. */
const EDDIES = [[2.2, 0.13, 0.22, 0.6], [2, 0.36, 0.42, -0.9], [0.9, 0.72, 0.95, 1.3], [0.22, 1.4, 2, -2.2]] as const

/** Written ink coming undone into threads that the current of the river carries away to the right. */
export class Current {
  private threads: Thread[] = []
  private unit = 1
  private clock = 0
  private seed = 1

  /** The threads go on one canvas, and the light behind them, as wide as `reach`, on a smaller one. */
  constructor(private canvas: HTMLCanvasElement, private halo: HTMLCanvasElement, private light: string, private reach: number) {}

  get running() { return this.threads.length > 0 }

  /** Frays the strokes. They stay where they were written until the water reaches them. */
  take(strokes: readonly Loose[], unit: number, left: number, right: number) {
    const r = random(this.seed++)
    this.unit = unit
    for (const stroke of strokes) {
      const kept: number[] = []
      let gone = STEP * unit
      for (let i = 0; i < stroke.x.length; i++) {
        if (i) gone += Math.hypot(stroke.x[i] - stroke.x[i - 1], stroke.y[i] - stroke.y[i - 1])
        if (gone < STEP * unit && i < stroke.x.length - 1) continue
        kept.push(i)
        gone = 0
      }
      if (kept.length < 2) continue
      // Two hairs side by side make up the breadth of the stroke, and each one breaks where it will.
      for (const side of [-1, 1]) this.fray(stroke, kept, side, r, left, right)
    }
  }

  private fray(stroke: Loose, kept: number[], side: number, r: Random, left: number, right: number) {
    const { unit } = this
    for (let from = 0; from < kept.length - 1;) {
      const to = Math.min(kept.length - 1, from + Math.max(2, Math.round(r.range(SHORTEST, LONGEST) / STEP))), n = to - from + 1
      const at = new Float32Array(n * 2), half = new Float32Array(n), since = new Float32Array(n)
      const lag = r.range(0, 0.55), pull = r.range(-0.15, 0.6)
      for (let k = 0; k < n; k++) {
        const i = kept[from + k], p = kept[Math.max(0, from + k - 1)], q = kept[Math.min(kept.length - 1, from + k + 1)]
        const dx = stroke.x[q] - stroke.x[p], dy = stroke.y[q] - stroke.y[p], long = Math.hypot(dx, dy) || 1, w = Math.max(1, stroke.width[i])
        at[k * 2] = stroke.x[i] - (dy / long) * side * w * 0.24
        at[k * 2 + 1] = stroke.y[i] + (dx / long) * side * w * 0.24
        half[k] = w * 0.29
        if (kept.length === 2) {
          // A dot is as round as the quill, more than it is long.
          at[k * 2] += (k ? 0.4 : -0.4) * (dx / long) * w
          at[k * 2 + 1] += (k ? 0.4 : -0.4) * (dy / long) * w
        }
        // The end that is further down the river goes first, and draws the rest of the thread after it.
        const ahead = (stroke.x[i] - stroke.x[kept[from]]) / (LONGEST * unit)
        since[k] = -(SWEEP * ((stroke.x[i] - left) / (right - left)) + lag - pull * ahead + 0.12 * Math.sin(k * 0.5 + from))
      }
      this.threads.push({ at, half, since, rest: length(at), age: 0, life: r.range(4.6, 8.4), phase: r.spread(0.42) + side * 0.14, faint: r.range(0.34, 1), ink: stroke.ink })
      from = to
    }
  }

  clear() {
    this.threads = []
    wipe(this.canvas)
    wipe(this.halo)
  }

  step(delta: number, width: number) {
    if (!this.running) return
    this.clock += delta
    // Long frames are walked in short steps, or the eddies would fling the threads.
    const steps = Math.ceil(delta / 0.034), dt = delta / steps
    for (let s = 0; s < steps; s++) for (const thread of this.threads) this.carry(thread, dt)
    this.threads = this.threads.filter(t => t.age < t.life && t.at[0] < width + 4 * this.unit)
    wipe(this.canvas)
    wipe(this.halo)
    const c = this.canvas.getContext('2d')!, halo = this.halo.getContext('2d')!
    halo.strokeStyle = this.light
    halo.lineCap = halo.lineJoin = 'round'
    for (const thread of this.threads) {
      this.draw(c, thread)
      this.shine(halo, thread)
    }
  }

  private carry(thread: Thread, dt: number) {
    const { at, since, phase } = thread, { unit, clock } = this
    thread.age += dt
    let cx = 0, cy = 0
    for (let i = 0; i < at.length; i += 2) {
      cx += at[i]
      cy += at[i + 1]
    }
    cx /= since.length
    cy /= since.length
    for (let k = 0; k < since.length; k++) {
      const taken = (since[k] += dt)
      if (taken <= 0) continue
      const grip = smooth(0, HOLD, taken), x = at[k * 2] / unit, y = at[k * 2 + 1] / unit
      let u = 0, v = 0
      // Each eddy turns without gathering or thinning out the water, as a real one does.
      for (const [force, along, across, pace] of EDDIES) {
        const a = x * along - clock * pace + phase, b = y * across + clock * pace * 0.4 + phase * 1.7
        u += force * Math.sin(a) * Math.cos(b)
        v -= ((force * along) / across) * Math.cos(a) * Math.sin(b) * 1.5
      }
      at[k * 2] += (DRIFT * (1 + 0.35 * phase) + u * 1.5) * grip * unit * dt + (at[k * 2] - cx) * DRAWN * grip * dt
      at[k * 2 + 1] += v * 1.9 * grip * unit * dt - (at[k * 2 + 1] - cy) * GATHERED * grip * dt
      if (k === 0 || k === since.length - 1) continue
      // Out of the hand that wrote it, a thread forgets its letter little by little.
      const eased = Math.min(0.45, EASE * grip * 6 * dt)
      for (const i of [k * 2, k * 2 + 1]) at[i] += ((at[i - 2] + at[i + 2]) / 2 - at[i]) * eased
    }
  }

  /** Light around a thread. It narrows as the thread wears out. */
  private shine(c: CanvasRenderingContext2D, { at, since, half, age, life, faint }: Thread) {
    const worn = smooth(0.4 * life, life, age), n = since.length, loose = smooth(0, 1.6, Math.max(since[0], since[n - 1]))
    c.globalAlpha = (1 - worn) * (1 - loose * (1 - 0.45 * faint))
    c.lineWidth = Math.max(5, half[n >> 1] * 2 + this.reach * this.unit) * (1 - 0.35 * loose)
    c.beginPath()
    c.moveTo(at[0], at[1])
    for (let k = 1; k < n; k++) c.lineTo(at[k * 2], at[k * 2 + 1])
    c.stroke()
  }

  private draw(c: CanvasRenderingContext2D, { at, half, rest, age, life, faint, ink, since }: Thread) {
    const n = half.length, worn = smooth(0.4 * life, life, age)
    // Ink that is drawn out grows thin.
    const thin = Math.min(1, ((rest * 1.05) / length(at)) ** 0.38) * (1 - 0.5 * worn), loose = smooth(0, 1.1, Math.max(since[0], since[n - 1]))
    c.globalAlpha = (1 - worn) * (1 - loose * (1 - faint))
    c.fillStyle = ink
    c.beginPath()
    for (let pass = 0; pass < 2; pass++) for (let j = 0; j < n; j++) {
      const k = pass ? n - 1 - j : j, p = Math.max(0, k - 1), q = Math.min(n - 1, k + 1)
      const dx = at[q * 2] - at[p * 2], dy = at[q * 2 + 1] - at[p * 2 + 1], long = Math.hypot(dx, dy) || 1
      // Whole at first, it tapers towards both ends as it comes loose.
      const taper = 1 - loose * (1 - Math.sin((Math.PI * (k + 0.5)) / n) ** 0.7), w = Math.max(0.4, half[k] * thin * taper) * (pass ? -1 : 1)
      const x = at[k * 2] - (dy / long) * w, y = at[k * 2 + 1] + (dx / long) * w
      pass || j ? c.lineTo(x, y) : c.moveTo(x, y)
    }
    c.fill()
  }
}

/** Clears a canvas, whatever the scale it is drawn at. */
export function wipe(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!
  c.save()
  c.resetTransform()
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.restore()
}

function length(at: Float32Array) {
  let sum = 0.001
  for (let i = 2; i < at.length; i += 2) sum += Math.hypot(at[i] - at[i - 2], at[i + 1] - at[i - 1])
  return sum
}
