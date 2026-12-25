import { Color, Float32BufferAttribute, Mesh, Vector3, type BufferGeometry } from 'three/webgpu'
import { attribute, positionLocal, sin, vec3 } from 'three/tsl'
import data from '../assets/head.json'
import shapes from '../assets/hands.json'
import { atRange, clampTo, inside, onWater, pick, pixelSize, REST, toPixel, type Outline } from '../painting'
import { random, smooth } from '../random'
import { settings } from '../settings'
import { build, merge, path, tube } from './geometry'
import { wet, type N } from './materials'

const bytes = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0))

/** Range of the plane z = 0 of the sculpture, and its scale. The waterline touches the lower cheek. */
const WATERLINE = toPixel(onWater(508, 872)).depth
const UNIT = pixelSize(onWater(508, 872))
/** Sculpture space (painting pixels, z away from the viewer) to world. */
export const place = (x: number, y: number, z: number) => atRange(x, y, WATERLINE + (z - data.centre[2]) * UNIT)

const skinLike = (c: Color) => smooth(0.1, 0.22, c.r) * smooth(1.25, 1.7, c.r / (c.b + 0.01))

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

/** Where the skin gives way to the hair, and the silhouettes of neck and right hand, in painting pixels. */
const HAIRLINE: Outline = [[502, 773], [478, 776], [455, 784], [441, 800], [435, 822], [440, 842], [452, 862], [476, 873], [494, 876]]
const CROWN: Outline = [[506, 770], [478, 768], [446, 776], [426, 798], [418, 826], [421, 852], [434, 872], [462, 884], [490, 886]]
const SCALP: Outline = [...HAIRLINE, [494, 940], [360, 940], [360, 720], [502, 720]]
const NECK: Outline = [[530, 800], [596, 822], [612, 832], [640, 840], [662, 836], [664, 846], [640, 858], [618, 868], [600, 880], [584, 890], [540, 880], [515, 868]]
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

/** The sculpted head: rings of radii around the axis of the face. */
export function headGeometry() {
  const radius = new Uint16Array(bytes(data.radius).buffer), tint = bytes(data.colour)
  const [right, up, forward] = [data.right, data.up, data.forward].map(v => new Vector3(...(v as [number, number, number])))
  const centre = new Vector3(...(data.centre as [number, number, number]))
  const position: number[] = [], colors: number[] = [], index: number[] = [], share: number[] = []
  const eye = new Vector3(0, REST.height, REST.distance), core = place(centre.x, centre.y, centre.z), look = eye.clone().sub(core).normalize()
  const d = new Vector3(), c = new Color()
  const { rings, sides, peak } = data
  for (let j = 0; j <= rings; j++) for (let i = 0; i < sides; i++) {
    const t = j / rings, a = Math.PI * (0.55 * t + 0.45 * t ** 2.4), b = (i / sides) * Math.PI * 2, k = j * sides + i
    d.copy(centre)
    const r = (radius[k] / 65535) * peak
    d.addScaledVector(right, Math.sin(a) * Math.cos(b) * r).addScaledVector(up, Math.sin(a) * Math.sin(b) * r).addScaledVector(forward, Math.cos(a) * r)
    const w = place(d.x, d.y, d.z)
    position.push(w.x, w.y, w.z)
    const facing = w.clone().sub(core).normalize().dot(look), q = toPixel(w)
    share.push(smooth(-0.05, 0.16, facing))
    c.setRGB(tint[k * 3] / 255, tint[k * 3 + 1] / 255, tint[k * 3 + 2] / 255, 'srgb')
    if (facing < -0.02 || inside(SCALP, q.x, q.y)) c.set('#3a2010')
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
  // Sculpture space: x, y, z and radius, from under the jaw to the collar.
  const line = path(([[548, 838, 34], [580, 850, 30], [612, 866, 28], [650, 880, 30]] as const).map(([x, y, z]) => place(x, y, z)), 24)
  const radii = [44, 41, 41, 46]
  const at = (t: number) => { const f = t * 3, k = Math.min(2, Math.floor(f)); return radii[k] + (radii[k + 1] - radii[k]) * (f - k) }
  return trimmed(tube(line, t => at(t) * UNIT, () => skin, 40), NECK)
}

/** Hair combed back from the hairline, lying on the head. */
export function scalp(head: BufferGeometry) {
  const r = random(71), parts: BufferGeometry[] = [], c = new Color(), v = new Vector3()
  const front: { x: number; y: number; depth: number }[] = [], p = head.getAttribute('position'), n = head.getAttribute('normal')
  const eye = new Vector3(0, REST.height, REST.distance), m = new Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    if (m.fromBufferAttribute(n, i).dot(eye.clone().sub(v)) < 0) continue
    const q = toPixel(v)
    if (q.x < 520) front.push(q)
  }
  /** Point over the skin seen at a pixel: the depth of the nearest points of the head. */
  const over = (x: number, y: number, lift: number) => {
    let sum = 0, weight = 0
    for (const q of front) {
      const w = 1 / ((q.x - x) ** 2 + (q.y - y) ** 2 + 0.5) ** 2
      sum += q.depth * w
      weight += w
    }
    return atRange(x, y, sum / weight - lift)
  }
  const along = (line: Outline, t: number): [number, number] => {
    const f = Math.max(0, Math.min(0.9999, t)) * (line.length - 1), k = Math.floor(f), s = f - k
    return [line[k][0] + (line[k + 1][0] - line[k][0]) * s, line[k][1] + (line[k + 1][1] - line[k][1]) * s]
  }
  for (let i = 0; i < 620; i++) {
    const u = r.range(-0.03, 1), sweep = r.range(0.1, 0.3), start = r.range(-0.12, 0.5), rise = r.range(0.75, 1.12)
    const points = [0, 0.25, 0.5, 0.75, 1].map(t => {
      const s = u + sweep * t, a = along(HAIRLINE, s), b = along(CROWN, s), k = start + (rise - start) * Math.sin(t * 1.5)
      return over(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0.0008 + 0.0025 * r.next())
    })
    const base = r.range(0.35, 0.95) * pixelSize(points[0]), tone = r.range(0.7, 1.25)
    parts.push(tube(path(points, 14), t => base * Math.min(1, 0.15 + 4 * t) * (1 - 0.7 * t), q => {
      const at = toPixel(q)
      pick(at.x, at.y, c)
      // Skin colours do not belong in the hair.
      if (c.r > 0.32) c.set('#5a3216')
      return c.lerp(new Color('#4a2912'), 0.35).multiplyScalar(tone)
    }, 4))
  }
  return new Mesh(merge(parts), wet(attribute('color', 'vec3') as N))
}

type Lock = [x: number, y: number][]
/** Main currents of the hair, traced over the painting. */
const LOCKS: Lock[] = [
  [[470, 785], [540, 768], [640, 762], [740, 770], [840, 778]],
  [[500, 780], [600, 772], [700, 782], [800, 800], [860, 830]],
  [[560, 790], [640, 790], [740, 792], [850, 815], [905, 850]],
  [[600, 800], [660, 806], [740, 800], [800, 812]],
  [[436, 800], [420, 840], [425, 880], [470, 905], [540, 915]],
  [[430, 830], [408, 870], [420, 915], [500, 935], [585, 940]],
  [[440, 870], [400, 900], [395, 930], [450, 950], [540, 950]],
  [[470, 890], [440, 915], [470, 940], [560, 965]],
  [[500, 890], [530, 915], [570, 925], [590, 960]],
  [[455, 885], [400, 890], [370, 920], [410, 960], [500, 975]]
]

export function hair() {
  const r = random(51), parts: BufferGeometry[] = [], c = new Color(), own = new Color()
  for (const lock of LOCKS) for (let i = 0; i < 110; i++) {
    const shift = r.spread(16), rise = r.range(-0.03, 0.006), z = r.spread(9), end = r.range(0.35, 1.05), sway = r.spread(7), curl = r.range(0, 6)
    const points = lock.map(([x, y], k) => onWater(x + r.spread(9) + shift * 0.5 + (k / 4) * r.spread(18), y + shift * 0.7 + z * (k / 4) + sway * Math.sin(k * 1.7 + curl), k ? rise * (0.4 + 0.3 * k) : -0.004))
    const line = path(points, 22).slice(0, Math.max(6, Math.round(22 * end)))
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
  return new Mesh(merge(parts), wet(attribute('color', 'vec3') as N, q.add(vec3(0, wave.mul(0.35), wave))))
}
