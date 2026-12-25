import { Color, Float32BufferAttribute, Mesh, Vector3, type BufferGeometry } from 'three/webgpu'
import { attribute, positionLocal, sin, vec3 } from 'three/tsl'
import data from '../assets/head.json'
import shapes from '../assets/hands.json'
import { atRange, clampTo, onWater, pick, pixelSize, REST, toPixel, type Outline } from '../painting'
import { curve, random, smooth } from '../random'
import { settings } from '../settings'
import { build, merge, path, tube } from './geometry'
import { underCloth } from './torso'
import { swell, wet, type N } from './materials'

const bytes = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0))

/** Range of the plane z = 0 of the sculpture, and its scale. The waterline touches the lower cheek. */
const WATERLINE = toPixel(onWater(508, 872)).depth
const UNIT = pixelSize(onWater(508, 872))
/** Sculpture space (painting pixels, z away from the viewer) to world. */
export const place = (x: number, y: number, z: number) => atRange(x, y, WATERLINE + (z - data.centre[2]) * UNIT)

const skinLike = (c: Color) => smooth(0.1, 0.22, c.r) * smooth(1.4, 1.9, c.r / (c.b + 0.01))

/** Share of the painting's texture on a surface: none where it turned away from the painter. */
export function coverage(g: BufferGeometry, skin = false, from = 0.1, to = 0.38) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal')
  const eye = new Vector3(0, REST.height, REST.distance), v = new Vector3(), m = new Vector3(), c = new Color(), out: number[] = []
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(eye).normalize().negate()
    let share = smooth(from, to, m.fromBufferAttribute(n, i).dot(v))
    if (skin) {
      const q = toPixel(v.fromBufferAttribute(p, i))
      share *= skinLike(pick(q.x, q.y, c))
    }
    out.push(share)
  }
  return out
}

/**
 * Hairline on the head itself: angle from the axis of the face (degrees) for each turn around
 * it, from the far temple (0) over the forehead (90) to the near ear (180) and under the jaw.
 * The near side is measured on the painting; the far one mirrors it.
 */
const HAIRLINE = [[-90, 168], [-45, 146], [-15, 116], [-2, 100], [10, 84], [25, 69], [42, 57], [61, 50], [82, 47], [103, 53], [119, 64], [129, 75], [141, 91], [162, 101], [182, 104], [200, 120], [225, 144], [270, 168]] as const
const hairline = (turn: number) => curve(HAIRLINE, turn > 270 ? turn - 360 : turn)
/** Silhouette of the hand that lies by the flowers. */
const RIGHT_HAND: Outline = [[646, 996], [648, 976], [657, 958], [667, 953], [677, 959], [690, 958], [702, 964], [722, 966], [744, 974], [752, 988], [750, 998], [730, 1008], [706, 1014], [684, 1015], [662, 1010]]

/** Pulls whatever sticks out of a painted silhouette back to its edge, at the same distance. */
function trimmed(g: BufferGeometry, outline: Outline) {
  const p = g.getAttribute('position'), v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    const q = toPixel(v.fromBufferAttribute(p, i)), [x, y] = clampTo(outline, q.x, q.y)
    v.copy(atRange(x, y, q.depth))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

const radii = new Uint16Array(bytes(data.radius).buffer)
const [right, up, forward] = [data.right, data.up, data.forward].map(v => new Vector3(...(v as [number, number, number])))
const centre = new Vector3(...(data.centre as [number, number, number]))
const RAD = Math.PI / 180
const ringAngle = (j: number) => { const t = j / data.rings; return Math.PI * (0.55 * t + 0.45 * t ** 2.4) }

/** Point of the head at an angle from the axis of the face and a turn around it, lifted off the skin (degrees, metres). */
function onHead(angle: number, turn: number, lift: number) {
  const a = angle * RAD, b = turn * RAD, { rings, sides, peak } = data
  let j = 0
  while (j < rings - 1 && ringAngle(j + 1) < a) j++
  const f = Math.min(1, Math.max(0, (a - ringAngle(j)) / (ringAngle(j + 1) - ringAngle(j))))
  const column = ((((turn / 360) * sides) % sides) + sides) % sides, i = Math.floor(column), g = column - i
  const at = (row: number, side: number) => radii[row * sides + (side % sides)]
  const r = (((at(j, i) * (1 - g) + at(j, i + 1) * g) * (1 - f) + (at(j + 1, i) * (1 - g) + at(j + 1, i + 1) * g) * f) / 65535) * peak + lift / UNIT
  const d = centre.clone().addScaledVector(right, Math.sin(a) * Math.cos(b) * r).addScaledVector(up, Math.sin(a) * Math.sin(b) * r).addScaledVector(forward, Math.cos(a) * r)
  return place(d.x, d.y, d.z)
}

/** The sculpted head: rings of radii around the axis of the face. */
export function headGeometry() {
  const tint = bytes(data.colour)
  const position: number[] = [], colors: number[] = [], index: number[] = [], share: number[] = []
  const eye = new Vector3(0, REST.height, REST.distance), core = place(centre.x, centre.y, centre.z), look = eye.clone().sub(core).normalize()
  const d = new Vector3(), c = new Color(), brown = new Color('#3a2010')
  const { rings, sides, peak } = data
  for (let j = 0; j <= rings; j++) for (let i = 0; i < sides; i++) {
    const a = ringAngle(j), b = (i / sides) * Math.PI * 2, k = j * sides + i
    d.copy(centre)
    const r = (radii[k] / 65535) * peak
    d.addScaledVector(right, Math.sin(a) * Math.cos(b) * r).addScaledVector(up, Math.sin(a) * Math.sin(b) * r).addScaledVector(forward, Math.cos(a) * r)
    const w = place(d.x, d.y, d.z)
    position.push(w.x, w.y, w.z)
    share.push(smooth(0.02, 0.2, w.clone().sub(core).normalize().dot(look)))
    c.setRGB(tint[k * 3] / 255, tint[k * 3 + 1] / 255, tint[k * 3 + 2] / 255, 'srgb')
    // Tone of the painted skin, for the parts that the painting does not show.
    c.r *= 0.84
    c.g *= 1
    c.b *= 0.74
    const line = hairline(b / RAD)
    c.lerp(brown, smooth(line - 3, line + 7, a / RAD))
    colors.push(c.r, c.g, c.b)
    if (j < rings) {
      const next = j * sides + ((i + 1) % sides)
      index.push(k, k + sides, next, next, k + sides, next + sides)
    }
  }
  const g = build(position, index, colors)
  g.setAttribute('coverage', new Float32BufferAttribute(share, 1))
  return g
}

export function handGeometry(side: 'left' | 'right', skin: Color) {
  const { low, size, position: packed, index } = shapes[side]
  const q = new Uint16Array(bytes(packed).buffer), position: number[] = [], colors: number[] = []
  // Each hand crosses the surface at a pixel of its own.
  const contact = side === 'left' ? onWater(925, 812) : onWater(700, 1012)
  const range = toPixel(contact).depth, unit = pixelSize(contact)
  for (let i = 0; i < q.length; i += 3) {
    const [x, y, z] = [0, 1, 2].map(k => low[k] + (q[i + k] / 65535) * size[k])
    const w = atRange(x, y, range + z * unit)
    position.push(w.x, w.y, w.z)
    colors.push(skin.r, skin.g, skin.b)
  }
  const g = build(position, Array.from(new Uint16Array(bytes(index).buffer)), colors)
  return side === 'right' ? trimmed(g, RIGHT_HAND) : g
}

export function neckGeometry(skin: Color) {
  // Sculpture space: x, y, z and radius, from under the jaw to inside the collar.
  const line = path(([[538, 836, 36], [560, 842, 33], [584, 851, 30], [612, 861, 28], [640, 870, 27]] as const).map(([x, y, z]) => place(x, y, z)), 36)
  const widths = [36, 33, 30.5, 28.5, 30]
  const at = (t: number) => { const f = t * 4, k = Math.min(3, Math.floor(f)); return widths[k] + (widths[k + 1] - widths[k]) * (f - k) }
  const g = tube(line, t => at(t) * UNIT, () => skin, 48), p = g.getAttribute('position'), v = new Vector3()
  // Past the collar it goes on under the cloth.
  for (let i = 0; i < p.count; i++) {
    const q = toPixel(v.fromBufferAttribute(p, i)), below = underCloth(q.x, q.y)
    if (below <= 0) continue
    p.setY(i, p.getY(i) - 0.07 * smooth(-2, 26, below))
  }
  g.computeVertexNormals()
  return g
}

/** Hair combed back from the hairline all around the head, lying on it. */
export function scalp() {
  const r = random(71), parts: BufferGeometry[] = [], c = new Color()
  for (let i = 0; i < 1900; i++) {
    const turn = r.range(-25, 205), line = hairline(turn), start = line + (i % 3 ? r.range(-1, 13) : r.range(5, 70)), sweep = r.range(28, 62), drift = r.spread(16)
    const lift = r.range(0.0006, 0.0045), side = turn < 90 ? 1 : -1
    const points = [0, 0.25, 0.5, 0.75, 1].map(t => onHead(Math.min(172, start + sweep * t), turn - side * 10 * t * t + drift * t, lift * Math.sin(Math.min(1, t * 2 + 0.15) * 1.57)))
    const base = r.range(0.4, 1) * pixelSize(points[0]), tone = r.range(0.65, 1.3)
    parts.push(tube(path(points, 14), t => base * Math.min(1, 0.15 + 4 * t) * (1 - 0.7 * t), q => {
      const at = toPixel(q)
      pick(at.x, at.y, c)
      // Only the colours of painted hair belong here.
      if (c.r > 0.3 || c.r < c.g * 1.2) c.set('#4f2c14')
      return c.lerp(new Color('#4a2912'), 0.4).multiplyScalar(tone)
    }, 4))
  }
  return new Mesh(merge(parts), wet(attribute('color', 'vec3') as N, swell()))
}

/** A lock leaves the head around a turn (degrees) and floats along pixels of the painting. */
type Lock = [turn: number, spread: number, ...points: [number, number][]]
/** Main currents of the hair, traced over the painting. */
const LOCKS: Lock[] = [
  [40, 30, [540, 768], [640, 762], [740, 770], [840, 778]],
  [20, 30, [600, 772], [700, 782], [800, 800], [860, 830]],
  [5, 25, [600, 792], [660, 790], [740, 792], [850, 815], [905, 850]],
  [-5, 25, [610, 806], [670, 806], [740, 800], [800, 812]],
  [70, 25, [452, 782], [500, 766], [580, 758], [660, 757]],
  [100, 22, [414, 840], [420, 880], [470, 905], [540, 915]],
  [115, 25, [404, 870], [418, 915], [500, 935], [585, 940]],
  [140, 20, [408, 900], [398, 930], [450, 950], [540, 950]],
  [170, 20, [440, 915], [470, 940], [560, 965]],
  [185, 20, [525, 912], [565, 925], [590, 960]],
  [130, 25, [400, 890], [372, 920], [410, 960], [500, 975]]
]

export function hair() {
  const r = random(51), parts: BufferGeometry[] = [], c = new Color(), own = new Color()
  for (const [turn, spread, ...lock] of LOCKS) for (let i = 0; i < (turn < 60 ? 230 : 120); i++) {
    const shift = r.spread(16), rise = r.range(-0.03, 0.006), z = r.spread(9), end = r.range(0.35, 1.05), sway = r.spread(7), curl = r.range(0, 6)
    // It starts on the head, at the height where the water reaches it.
    const root = onHead(r.range(88, 125), turn + r.spread(spread), 0.002)
    root.y = Math.min(root.y, r.range(0.004, 0.035))
    const floating = lock.map(([x, y], k) => onWater(x + r.spread(9) + shift * 0.5 + (k / 4) * r.spread(18), y + shift * 0.7 + z * (k / 4) + sway * Math.sin(k * 1.7 + curl), rise * (0.7 + 0.3 * k)))
    const points = [root, root.clone().lerp(floating[0], 0.45).setY(-0.004), ...floating]
    const line = path(points, 28).slice(0, Math.max(9, Math.round(28 * end)))
    const base = r.range(0.6, 1.5) * pixelSize(points[0]), tone = r.range(0.6, 1.35)
    parts.push(tube(line, t => base * Math.min(1, 0.1 + 6 * t) * (1 - 0.92 * t), (p, t) => {
      const q = toPixel(p)
      pick(q.x, q.y, c)
      const brown = c.r > c.g * 1.25 && c.r < 0.3
      return own.copy(c).lerp(new Color('#4a2a12'), brown ? 0.5 - 0.25 * t : 1).multiplyScalar(tone)
    }, 3))
  }
  const q = positionLocal
  const wave = sin(q.x.mul(14).sub(settings.time.mul(1.5)).add(q.z.mul(9))).mul(0.007).mul(settings.life)
  return new Mesh(merge(parts), wet(attribute('color', 'vec3') as N, swell(q.add(vec3(0, wave.mul(0.35), wave)))))
}
