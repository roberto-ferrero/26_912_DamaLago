import { Color, Float32BufferAttribute, Vector3 } from 'three/webgpu'
import { PAINTING, atDepth, onWater, toPixel } from '../painting'
import { curve, smooth } from '../random'
import { build } from './geometry'

type Line = readonly (readonly [number, number])[]
/** Upper silhouette of the body, near waterline (painting pixels) and half width (metres) along it. */
const TOP: Line = [[552, 930], [560, 916], [567, 902], [577, 892], [592, 883], [612, 870], [630, 859], [648, 845], [662, 833], [690, 824], [720, 816], [745, 815], [785, 822], [822, 846], [850, 878], [900, 897], [960, 910], [1010, 950]]
const NEAR: Line = [[552, 930], [562, 940], [588, 950], [640, 962], [705, 966], [785, 975], [850, 996], [960, 1000], [1010, 985]]
const HALF: Line = [[552, 0.02], [560, 0.04], [580, 0.068], [610, 0.105], [640, 0.148], [680, 0.196], [720, 0.215], [785, 0.2], [860, 0.165], [1010, 0.12]]
const BASE = -0.02

/** Ellipse of the body at a column of the painting: its top touches the painted silhouette. */
function section(px: number) {
  const near = onWater(px, curve(NEAR, px), BASE), half = curve(HALF, px), z = near.z - half, top = curve(TOP, px)
  const at = (angle: number, height: number) => {
    const depth = z + half * Math.cos(angle)
    // The column is a plane through the painter's eye, so that the silhouette stays where it is.
    const flat = atDepth(px, 900, depth)
    return new Vector3(flat.x, BASE + (angle < 0 || angle > Math.PI ? 0.16 : height) * Math.sin(angle), depth)
  }
  const highest = (height: number) => {
    let best = Infinity
    for (let a = 0.2; a < 3; a += 0.05) best = Math.min(best, toPixel(at(a, height)).y)
    return best
  }
  let low = 0.004, high = 0.3
  for (let i = 0; i < 18; i++) {
    const middle = (low + high) / 2
    highest(middle) > top ? (low = middle) : (high = middle)
  }
  return { at: (angle: number) => at(angle, low), near: near.z, far: near.z - 2 * half, x: near.x }
}

/** Where the body crosses the surface: [x, z near, z far] in metres. */
export const torsoSpan = () => Array.from({ length: 24 }, (_, i) => section(556 + i * 19)).map(s => [s.x, s.near, s.far] as const)

/** Chest and waist as a closed volume. Its far side, never painted, repeats the cloth of the near one. */
export function torsoGeometry(color: Color) {
  const columns = 96, turns = 56, from = -0.45, to = Math.PI + 0.45
  const position: number[] = [], colors: number[] = [], uv: number[] = [], share: number[] = [], shown: number[] = [], index: number[] = []
  for (let i = 0; i <= columns; i++) {
    const px = 552 + (458 * i) / columns, s = section(px)
    let row = 0, last = 0, rate = 0
    for (let j = 0; j <= turns; j++) {
      const angle = from + ((to - from) * j) / turns, p = s.at(angle), y = toPixel(p).y
      // Close to the silhouette the painted cloth would be stretched: from there it runs back.
      if (j === 0) row = y
      else if (rate === 0 && last - y < 1.1 && angle > 0.5) rate = 2.4
      if (rate > 0) row += rate
      else row = y
      last = y
      position.push(p.x, p.y, p.z)
      colors.push(color.r, color.g, color.b)
      // Only cloth may tint it, not the neck above the collar nor the water below: it runs back and forth in between.
      const across = Math.max(px, 572), low = curve(TOP, across) + 9, high = Math.max(low + 12, Math.min(curve(NEAR, across) - 8, across < 800 ? 940 : 2000))
      const lap = Math.abs((((row - low) % (2 * (high - low))) + 2 * (high - low)) % (2 * (high - low)) - (high - low))
      uv.push(across / PAINTING.width, 1 - (high - lap) / PAINTING.height)
      share.push(1)
      shown.push(smooth(1005, 930, px))
      if (i < columns && j < turns) {
        const a = i * (turns + 1) + j
        index.push(a, a + turns + 1, a + 1, a + 1, a + turns + 1, a + turns + 2)
      }
    }
  }
  const g = build(position, index, colors, undefined, uv)
  g.setAttribute('coverage', new Float32BufferAttribute(share, 1))
  g.setAttribute('shown', new Float32BufferAttribute(shown, 1))
  return g
}

/** How far inside the body's silhouette a pixel lies, in pixels. */
export const underCloth = (x: number, y: number) => (x < 552 ? -1 : y - curve(TOP, x))

/** Point of the cloth seen at a pixel of the painting. */
export function onCloth(x: number, y: number) {
  const s = section(Math.max(556, x))
  let angle = 0
  while (angle < Math.PI / 2 + 0.4 && toPixel(s.at(angle)).y > y) angle += 0.02
  return s.at(angle)
}
