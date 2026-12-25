import { CanvasTexture, RepeatWrapping } from 'three/webgpu'
import { random } from '../random'

const WIDTH = 1024, HEIGHT = 512

/** Tileable drawing of acanthus scrolls, stitched in thread on dark cloth. */
export function embroideryTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const g = canvas.getContext('2d')!, r = random(61)
  g.fillStyle = '#000'
  g.fillRect(0, 0, WIDTH, HEIGHT)
  g.lineCap = 'round'

  const leaflet = (x: number, y: number, angle: number, length: number) => {
    const tx = x + Math.cos(angle) * length, ty = y + Math.sin(angle) * length
    const bx = Math.cos(angle + 1.57) * length * 0.42, by = Math.sin(angle + 1.57) * length * 0.42
    const mx = (x + tx) / 2, my = (y + ty) / 2
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(mx + bx, my + by, tx, ty)
    g.quadraticCurveTo(mx - bx, my - by, x, y)
    g.fill()
  }
  /** Stem that curls into a spiral, with leaflets along its outer side. */
  const scroll = (x: number, y: number, angle: number, size: number, hand: number) => {
    let a = angle
    const steps = 46
    for (let i = 0; i < steps; i++) {
      const t = i / steps, step = size * 0.11 * (1 - 0.72 * t)
      const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step
      g.lineWidth = size * (0.1 - 0.05 * t)
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(nx, ny)
      g.stroke()
      if (i % 5 === 2 && t < 0.75) leaflet(nx, ny, a - hand * (0.6 + 0.4 * ((i % 4) / 3)), size * (0.4 + 0.2 * ((i % 3) / 2)) * (1 - 0.6 * t))
      x = nx
      y = ny
      a += hand * (0.03 + 0.24 * t)
    }
    g.beginPath()
    g.arc(x, y, size * 0.08, 0, 7)
    g.fill()
  }

  const columns = 9, rows = 5
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const x = ((i + 0.5 + r.spread(0.3)) / columns) * WIDTH, y = ((j + 0.5 + r.spread(0.3)) / rows) * HEIGHT
    const angle = r.range(0, 6.3), size = r.range(38, 56), hand = r.next() < 0.5 ? -1 : 1
    const tone = Math.round(r.range(150, 255))
    g.fillStyle = g.strokeStyle = `rgb(${tone},${tone},${tone})`
    // Each scroll is drawn on every side it crosses, so that the pattern repeats.
    for (const ox of [-WIDTH, 0, WIDTH]) for (const oy of [-HEIGHT, 0, HEIGHT]) {
      if (Math.abs(x + ox - WIDTH / 2) < WIDTH / 2 + 130 && Math.abs(y + oy - HEIGHT / 2) < HEIGHT / 2 + 130) {
        scroll(x + ox, y + oy, angle, size, hand)
        scroll(x + ox, y + oy, angle + 2.6, size * 0.8, -hand)
      }
    }
  }
  const map = new CanvasTexture(canvas)
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 8
  return map
}
