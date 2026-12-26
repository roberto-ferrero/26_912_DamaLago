import { random, smooth } from '../random'

type Point = readonly [x: number, y: number, corner?: 1]

/** Drawn on a square of 2 x 2 units with the flower in the middle, y downwards. */
const GOLD = '#dfbd74', GROUND = '#120c03'
/** Radius of the flower, of its heart and of the ring around it. */
export const FLOWER = 0.72
const HEART = 0.105, RING = 0.145
const PETAL: readonly Point[] = [[0, -0.655, 1], [0.03, -0.668], [0.092, -0.72], [0.25, -0.655], [0.317, -0.515], [0.26, -0.36], [0.135, -0.24], [0.082, -0.1, 1], [-0.082, -0.1, 1], [-0.135, -0.24], [-0.26, -0.36], [-0.317, -0.515], [-0.25, -0.655], [-0.092, -0.72], [-0.03, -0.668], [0, -0.655, 1]]
const SLIT: readonly Point[] = [[0, -0.56, 1], [0.019, -0.36], [0, -0.19, 1], [-0.019, -0.36], [0, -0.56, 1]]

/** The sprig of a corner, from the picture of the first one; the others are its reflections. */
const at = (x: number, y: number): readonly [number, number] => [(x - 627) / 597, (y - 627) / 597]
const shape = (list: readonly Point[]) => list.map(([x, y, corner]) => [...at(x, y), corner] as Point)
const SPRIG = [
  shape([[150, 200, 1], [158, 150], [132, 106], [78, 78, 1], [92, 112], [98, 146], [122, 174], [150, 200, 1]]),
  shape([[150, 205, 1], [166, 152], [186, 112], [218, 84], [252, 78], [284, 95, 1], [250, 104], [218, 136], [180, 156], [150, 205, 1]]),
  shape([[148, 212, 1], [162, 180], [188, 168], [214, 180], [223, 200], [214, 225, 1], [204, 204], [182, 197], [148, 212, 1]])
]
const CUT = shape([[115, 118, 1], [134, 140], [144, 174, 1], [126, 150], [115, 118, 1]])
const CURL = shape([[100, 236], [88, 224], [74, 238], [82, 262], [108, 264], [134, 240], [150, 194]])
const FRAME = 0.965

/** Parchment gold, with grains. */
let grain: HTMLCanvasElement | undefined
function gold(c: CanvasRenderingContext2D) {
  if (!grain) {
    grain = document.createElement('canvas')
    grain.width = grain.height = 96
    const g = grain.getContext('2d')!, r = random(8)
    g.fillStyle = GOLD
    g.fillRect(0, 0, 96, 96)
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = r.pick(['#c79f55', '#f0d596', '#b58d48', '#e8c983', '#8d6b34'])
      g.globalAlpha = r.range(0.08, 0.4)
      g.fillRect(r.range(0, 96), r.range(0, 96), r.range(0.8, 2.4), r.range(0.8, 2.4))
    }
  }
  const pattern = c.createPattern(grain, 'repeat')!
  pattern.setTransform(new DOMMatrix().scale(1 / 96))
  return pattern
}

export interface Pose { x: number; y: number; half: number; angle: number; flower: number }

/**
 * The button, `apart` from 0, whole, to 1, when nothing of it is left. The flower goes with `pose`, which takes it to its
 * place on the capital, and the sprigs fly to where the plant is going to grow. With `flat`, only the shadow.
 */
export function drawEmblem(c: CanvasRenderingContext2D, home: { x: number; y: number; half: number }, pose: Pose, apart: number, fade: number, places: readonly (readonly [number, number])[], flat?: string) {
  const { x, y, half } = home, alpha = c.globalAlpha, ground = 1 - smooth(0, 0.45, apart)
  c.save()
  if (ground > 0) {
    c.globalAlpha = alpha * ground * (flat ? 1 : 0.9)
    c.fillStyle = flat ?? GROUND
    c.fillRect(x - half, y - half, 2 * half, 2 * half)
  }
  if (flat) return c.restore()
  const paint = c.fillStyle = c.strokeStyle = gold(c)
  // The frame comes undone from the far corner, and its two ends run to the one by the flower.
  const left = 1 - smooth(0, 0.75, apart)
  if (left > 0) {
    c.save()
    c.translate(x, y)
    c.scale(half, half)
    const round = 8 * FRAME
    c.globalAlpha = alpha * Math.min(1, left * 4)
    c.lineWidth = 0.026
    c.lineJoin = 'miter'
    if (left < 1) {
      c.setLineDash([round * left, round])
      c.lineDashOffset = -(round * (1 - left)) / 2
    }
    c.beginPath()
    c.moveTo(FRAME, FRAME)
    for (const [px, py] of [[-FRAME, FRAME], [-FRAME, -FRAME], [FRAME, -FRAME], [FRAME, FRAME]]) c.lineTo(px, py)
    if (left === 1) c.closePath()
    c.stroke()
    c.restore()
  }
  ;[[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sy], k) => {
    // One after another, along a curve, each opening as it gets near.
    const t = smooth(0.06 * k, 0.8 + 0.06 * k, apart), away = 1 - smooth(0.6, 1, t)
    if (away <= 0) return
    const middle = at(160, 170), hx = x + sx * middle[0] * half, hy = y + sy * middle[1] * half, [px, py] = places[k], bow = 0.25 * Math.sin(Math.PI * t)
    c.save()
    c.globalAlpha = alpha * away
    c.translate(hx + (px - hx) * t - (py - hy) * bow, hy + (py - hy) * t + (px - hx) * bow)
    c.rotate(sx * sy * t * 1.6)
    c.scale(sx * half * (1 + 0.5 * t), sy * half * (1 + 0.5 * t))
    c.translate(-middle[0], -middle[1])
    c.fillStyle = c.strokeStyle = paint
    for (const leaf of SPRIG) fill(c, leaf)
    c.lineWidth = 0.02
    c.lineCap = 'round'
    trace(c, CURL)
    c.stroke()
    c.beginPath()
    c.arc(CURL[0][0], CURL[0][1], 0.016, 0, 7)
    c.fill()
    c.fillStyle = GROUND
    fill(c, CUT)
    c.restore()
  })
  if (fade > 0) {
    c.globalAlpha = alpha * fade
    c.translate(pose.x, pose.y)
    c.rotate(pose.angle)
    c.scale(pose.flower / FLOWER, pose.flower / FLOWER)
    for (let k = 0; k < 5; k++) {
      c.fillStyle = paint
      fill(c, PETAL)
      c.fillStyle = GROUND
      fill(c, SLIT)
      c.rotate(Math.PI * 0.4)
    }
    for (const [radius, colour] of [[RING, GROUND], [HEART, paint]] as const) {
      c.fillStyle = colour
      c.beginPath()
      c.arc(0, 0, radius, 0, 7)
      c.fill()
    }
  }
  c.restore()
}

function fill(c: CanvasRenderingContext2D, points: readonly Point[]) {
  trace(c, points)
  c.closePath()
  c.fill()
}

function trace(c: CanvasRenderingContext2D, points: readonly Point[]) {
  c.beginPath()
  c.moveTo(points[0][0], points[0][1])
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i], d = points[i + 1], a = i === 0 || b[2] ? b : points[i - 1], e = i + 2 >= points.length || d[2] ? d : points[i + 2]
    c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1])
  }
}
