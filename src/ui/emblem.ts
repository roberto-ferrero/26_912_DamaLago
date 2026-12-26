import { random, smooth } from '../random'

type Point = readonly [x: number, y: number, corner?: 1]

/** Drawn on a square of 2 x 2 units with the flower in the middle, y downwards. */
const GOLD = '#dfbd74'
export const GROUND = '#120c03'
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

/** Parchment gold, with grains: a square of it takes so much `room` of the drawing. */
let grain: HTMLCanvasElement | undefined
export function gold(c: CanvasRenderingContext2D, room = 1) {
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
  pattern.setTransform(new DOMMatrix().scale(room / 96))
  return pattern
}

/** The flower, with its five petals opening one after another. `cut` takes the slits out instead of painting them dark. */
export function drawFlower(c: CanvasRenderingContext2D, x: number, y: number, radius: number, angle: number, open = 1, cut = false) {
  if (open <= 0) return
  const paint = gold(c)
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(radius / FLOWER, radius / FLOWER)
  const dark = () => {
    if (cut) c.globalCompositeOperation = 'destination-out'
    c.fillStyle = GROUND
  }
  for (let k = 0; k < 5; k++) {
    const g = 1 - (1 - Math.min(1, Math.max(0, open * 1.6 - k * 0.15))) ** 2.4
    c.save()
    c.rotate(Math.PI * 0.4 * k)
    c.scale(g * (0.4 + 0.6 * g), g)
    c.fillStyle = paint
    if (g > 0) fill(c, PETAL)
    dark()
    if (g > 0) fill(c, SLIT)
    c.restore()
  }
  const heart = Math.min(1, open * 2)
  dark()
  disc(c, RING * heart)
  c.globalCompositeOperation = 'source-over'
  c.fillStyle = paint
  disc(c, HEART * heart)
  c.restore()
}

export interface Pose { x: number; y: number; angle: number; radius: number }
interface Square { x: number; y: number; half: number }

/** The square of the button as it opens, until it takes the whole sheet of the capital. */
export function opened({ x, y, half }: Square, sheet: { width: number; height: number }, apart: number) {
  const wide = smooth(0, 0.62, apart), to = (a: number, b: number) => a + (b - a) * wide
  return { left: to(x - half, 0), top: to(y - half, 0), right: to(x + half, sheet.width), bottom: to(y + half, sheet.height) }
}

/**
 * The button, `apart` from 0, whole, to 1, when nothing of it is left but its flower, which goes with `pose`. When its square
 * has opened, its frame comes undone, and the sprigs melt into the scrolls.
 */
export function drawEmblem(c: CanvasRenderingContext2D, home: Square, sheet: { width: number; height: number }, pose: Pose, apart: number) {
  const { half } = home, alpha = c.globalAlpha, { left, top, right, bottom } = opened(home, sheet, apart)
  c.save()
  if (apart < 1) {
    c.globalAlpha = alpha * 0.9 * (1 - smooth(0.05, 0.6, apart))
    c.fillStyle = GROUND
    c.fillRect(left, top, right - left, bottom - top)
    // The frame comes undone from the far corner, and its two ends run to the one by the flower.
    const rest = 1 - smooth(0.4, 1, apart), inset = (1 - FRAME) * half, round = 2 * (right - left + bottom - top - 4 * inset)
    c.strokeStyle = gold(c, half)
    c.globalAlpha = alpha * Math.min(1, rest * 4)
    c.lineWidth = 0.026 * half
    c.lineJoin = 'miter'
    if (rest < 1) {
      c.setLineDash([round * rest, round])
      c.lineDashOffset = -(round * (1 - rest)) / 2
    }
    c.beginPath()
    c.moveTo(right - inset, bottom - inset)
    for (const [px, py] of [[left + inset, bottom - inset], [left + inset, top + inset], [right - inset, top + inset], [right - inset, bottom - inset]]) c.lineTo(px, py)
    if (rest === 1) c.closePath()
    c.stroke()
    c.setLineDash([])
    // The sprigs keep to their corners.
    c.globalAlpha = alpha * (1 - smooth(0.45, 0.95, apart))
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      c.save()
      c.translate(sx > 0 ? left + half : right - half, sy > 0 ? top + half : bottom - half)
      c.scale(sx * half, sy * half)
      c.fillStyle = c.strokeStyle = gold(c)
      for (const leaf of SPRIG) fill(c, leaf)
      c.lineWidth = 0.02
      c.lineCap = 'round'
      trace(c, CURL)
      c.stroke()
      c.translate(CURL[0][0], CURL[0][1])
      disc(c, 0.016)
      c.translate(-CURL[0][0], -CURL[0][1])
      c.fillStyle = GROUND
      fill(c, CUT)
      c.restore()
    }
    c.globalAlpha = alpha
  }
  drawFlower(c, pose.x, pose.y, pose.radius, pose.angle)
  c.restore()
}

function disc(c: CanvasRenderingContext2D, radius: number) {
  c.beginPath()
  c.arc(0, 0, radius, 0, 7)
  c.fill()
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
