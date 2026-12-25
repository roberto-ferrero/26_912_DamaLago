import { Color, Float32BufferAttribute, Mesh, Vector3, type BufferGeometry } from 'three/webgpu'
import { attribute, positionLocal, sin, vec3 } from 'three/tsl'
import data from '../assets/head.json'
import shapes from '../assets/hands.json'
import { atRange, onWater, pick, pixelSize, REST, toPixel } from '../painting'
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
    share.push(smooth(-0.05, 0.16, w.clone().sub(core).normalize().dot(look)))
    c.setRGB(tint[k * 3] / 255, tint[k * 3 + 1] / 255, tint[k * 3 + 2] / 255, 'srgb')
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
  return build(position, Array.from(new Uint16Array(bytes(index).buffer)), colors)
}

export function neckGeometry(skin: Color) {
  // Sculpture space: x, y, z and radius, from under the jaw to the collar.
  const line = path(([[548, 838, 34], [580, 850, 30], [612, 866, 28], [650, 880, 30]] as const).map(([x, y, z]) => place(x, y, z)), 24)
  const radii = [44, 41, 41, 46]
  const at = (t: number) => { const f = t * 3, k = Math.min(2, Math.floor(f)); return radii[k] + (radii[k + 1] - radii[k]) * (f - k) }
  return tube(line, t => at(t) * UNIT, () => skin, 40)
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
  for (const lock of LOCKS) for (let i = 0; i < 70; i++) {
    const shift = r.spread(16), rise = r.range(-0.03, 0.006), z = r.spread(9), end = r.range(0.7, 1.05)
    const points = lock.map(([x, y], k) => onWater(x + r.spread(5) + shift * 0.5 + (k / 4) * r.spread(18), y + shift * 0.7 + z * (k / 4), k ? rise * (0.4 + 0.3 * k) : 0.012))
    const line = path(points, 22).slice(0, Math.max(6, Math.round(22 * end)))
    const base = r.range(0.6, 1.5) * pixelSize(points[0]), tone = r.range(0.6, 1.35)
    parts.push(tube(line, t => base * (1 - 0.8 * t), (p, t) => {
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
