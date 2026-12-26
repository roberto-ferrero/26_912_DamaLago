import { Color, Group, Matrix4, Mesh, Quaternion, Vector3 } from 'three/webgpu'
import { cameraPosition, max, normalWorld, positionWorld, pow, reflect, smoothstep, uv, vec3 } from 'three/tsl'
import { atDepth, pick, pixelSize, toPixel } from '../painting'
import { curve, random, smooth } from '../random'
import { bankEdge, bankHeight, foliageFront, SKIRT } from './banks'
import { bundle } from './crowds'
import { mirrored } from './river'
import { build, instances, leaf, merge, path, tube, type Placement } from './geometry'
import { breeze, flutter, light, painted, type N } from './materials'

/** Dog roses of the painting, in pixels. */
const ROSES: [number, number][] = [
  [1411, 40], [1343, 107], [1355, 137], [1306, 142], [1397, 132], [1418, 130], [1272, 160], [1222, 163], [1196, 170], [1221, 188], [1240, 197], [1270, 188], [1319, 205], [1370, 218], [1470, 188], [1498, 200], [1169, 204], [1322, 234], [1305, 266], [1324, 264], [1368, 270], [1408, 264], [1426, 240], [1453, 270], [1504, 240], [1187, 262], [1205, 287], [1226, 305], [1244, 302], [1251, 328], [1113, 348], [1299, 374], [1210, 383], [1110, 392], [1137, 394], [1156, 388], [1251, 422], [1203, 432], [1419, 439], [1272, 470], [1106, 506], [1126, 519], [1269, 515], [1050, 560], [1243, 547], [1421, 560], [1183, 629], [1314, 676], [1197, 695], [1293, 716], [1331, 725], [1376, 722], [1378, 740], [1299, 703]
]
/** Purple loosestrife: top of the spike and its length, in pixels. */
export const LOOSESTRIFE: [number, number, number][] = [[1928, 215, 70], [1944, 262, 60], [1982, 240, 55], [1966, 300, 45], [1868, 252, 38], [1950, 445, 30], [1994, 380, 40], [2070, 250, 70], [2140, 320, 60], [2230, 230, 80]]
export const loosestrifeDepth = (x: number, y: number) => foliageFront(x, y) + 0.1

let heads: Vector3[]
/** Where the roses open; the bush sends a stalk to each of them. */
export function roseHeads() {
  if (heads) return heads
  const r = random(31)
  heads = ROSES.map(([x, y]) => atDepth(x, y, foliageFront(x, y) + r.range(0.03, 0.09)))
  for (let i = 0; i < 26; i++) {
    const x = r.range(1100, 1560), y = r.range(-420, 0)
    heads.push(atDepth(x, y, foliageFront(x, y) + r.range(0.03, 0.09)))
  }
  return heads
}

/** Leaflet along +y, 1 unit long: folded along the midrib and bent backwards. */
function leaflet() {
  const rows = 3, across = [-1, 0, 1], position: number[] = [], at: number[] = [], index: number[] = []
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, half = 0.32 * Math.sin(Math.PI * Math.min(1, 0.03 + 0.97 * t ** 0.78)) ** 0.8
    across.forEach(u => {
      const x = u * half, fold = Math.abs(x) * 0.55 - x * x * 1.1
      // The edge runs ahead of the midrib, as the veins do.
      position.push(x, t + 0.05 * Math.abs(u) * Math.sin(Math.PI * t), fold - 0.2 * t * t + 0.02 * u * Math.sin(t * 9))
      at.push(u, t)
    })
    if (j < rows) for (let k = 0; k < 2; k++) {
      const a = j * 3 + k
      index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
    }
  }
  return build(position, index, undefined, undefined, at)
}

/** Points of the wood, in cells, to find the closest one to any leaf. */
class Wood {
  private cells = new Map<string, Vector3[]>()
  private key = (x: number, y: number, z: number) => `${x},${y},${z}`
  constructor(private size = 0.16) {}

  add(p: Vector3) {
    const k = this.key(...this.cell(p)), list = this.cells.get(k)
    list ? list.push(p) : this.cells.set(k, [p])
  }

  private cell = (p: Vector3) => [p.x, p.y, p.z].map(v => Math.floor(v / this.size)) as [number, number, number]

  nearest(p: Vector3) {
    const [x, y, z] = this.cell(p)
    let best: Vector3 | undefined, least = Infinity
    for (let ring = 0; ring < 14 && !(best && least < ((ring - 1) * this.size) ** 2); ring++)
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) for (let k = -ring; k <= ring; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== ring) continue
        for (const q of this.cells.get(this.key(x + i, y + j, z + k)) ?? []) {
          // Shoots climb: wood from below is preferred.
          const d = q.distanceToSquared(p) * (q.y > p.y ? 1.8 : 1)
          if (d < least) { least = d; best = q }
        }
      }
    return best!
  }
}

/** Flat colours of the petals would turn leaves into shards of flowers. */
export function leafColour(x: number, y: number, c: Color) {
  for (let i = 0; i < 5; i++) {
    pick(x + i * 17 * (i % 2 ? 1 : -1), y + i * 9, c)
    const pale = c.r > 0.25 && c.b > c.g * 0.62, purple = c.b > c.g * 1.05
    if (pale || purple) continue
    const luma = c.r * 0.3 + c.g * 0.6 + c.b * 0.1
    return luma > 0.3 ? c.multiplyScalar(0.3 / luma) : c
  }
  return c.set('#2f4a1e')
}

/** The rose bush: canes rooted in the bank, branches, and sprigs of leaflets that hang from them. */
export function bush() {
  const r = random(83), wood = new Wood(), parts: ReturnType<typeof tube>[] = [], c = new Color()
  const bark = (p: Vector3, t: number) => {
    const q = toPixel(p)
    return pick(q.x, q.y, c).lerp(new Color(t > 0.6 ? '#4c5a26' : '#4a3320'), 0.65).multiplyScalar(0.8)
  }
  const grow = (points: Vector3[], steps: number, thick: number, thin: number, sides: number, keep = true) => {
    const line = path(points, steps)
    parts.push(tube(line, t => thick + (thin - thick) * t, bark, sides))
    if (keep) line.slice(1).forEach(p => wood.add(p))
  }

  for (let i = 0; i < 130; i++) {
    const px = i < 90 ? r.range(1060, 2150) : r.range(2150, 3050), low = curve(SKIRT, px), py = r.range(-520, low - 160)
    const tip = atDepth(px, py, foliageFront(px, py) - r.range(0.06, 0.5))
    const x = tip.x + r.spread(0.45), z = Math.min(bankEdge(x) - r.range(0.1, 0.9), tip.z + 0.1), foot = new Vector3(x, bankHeight(x, z) - 0.03, z)
    // It rises steeply, then its own weight bends it towards the river.
    const knee = foot.clone().lerp(tip, 0.5).add(new Vector3(r.spread(0.08), 0.16 + 0.12 * r.next(), -0.12))
    grow([foot, foot.clone().lerp(knee, 0.5).add(new Vector3(r.spread(0.05), 0.05, 0)), knee, tip], 26, r.range(0.006, 0.011), 0.0025, 6)
  }

  type Sprig = { at: Vector3; near: boolean; depth: number }
  const sprigs: Sprig[] = []
  for (let i = 0; i < 15500; i++) {
    const px = r.range(1000, 3000), py = r.range(-760, curve(SKIRT, px))
    if (px < 1180 && py < 110) continue
    const back = r.next() ** 1.7, front = foliageFront(px, py)
    let at = atDepth(px, py, front - 1.5 * back)
    if (py > 430) {
      // The lowest growth hangs over the waterline.
      const z = bankEdge(at.x) + 0.1 - r.range(0, 0.3) - 0.5 * smooth(560, 430, py) * r.next()
      if (at.z < z) at = atDepth(px, py, z)
    }
    if (at.z < bankEdge(at.x) - 0.12 ? at.y < bankHeight(at.x, at.z) : at.y < 0.02) continue
    sprigs.push({ at, near: px < 2150 && at.z > front - 0.42, depth: smooth(front, front - 1.3, at.z) })
  }

  // Leaves gather around each rose.
  for (const head of roseHeads()) for (let i = 0; i < 2; i++) sprigs.unshift({ at: head.clone().add(new Vector3(r.spread(0.05), -r.range(0.03, 0.07), -r.range(0.03, 0.07))), near: true, depth: 0 })

  // Branches reach for one sprig out of nine, the closest to the wood first.
  const goals = sprigs.filter((_, i) => i % 9 === 0).map(s => ({ s, d: wood.nearest(s.at).distanceTo(s.at) })).sort((a, b) => a.d - b.d)
  for (const { s } of goals) {
    const from = wood.nearest(s.at), span = from.distanceTo(s.at)
    if (span < 0.05) continue
    const middle = from.clone().lerp(s.at, 0.5).add(new Vector3(r.spread(0.12) * span, 0.16 * span, r.spread(0.12) * span))
    grow([from, middle, s.at], Math.max(4, Math.ceil(span / 0.05)), 0.0022 + 0.004 * Math.min(0.5, span), 0.0012, 4)
  }

  const fine: Placement[] = [], plain: Placement[] = [], narrow: Placement[] = [], basis = new Matrix4()
  const along = new Vector3(), side = new Vector3(), face = new Vector3(), tip = new Vector3()
  const add = (list: Placement[], position: Vector3, direction: Vector3, normal: Vector3, scale: number, shade: number) => {
    const q = toPixel(position), y = direction.clone().normalize(), z = normal.clone().addScaledVector(y, -normal.dot(y)).normalize()
    list.push({ position: position.clone(), rotation: new Quaternion().setFromRotationMatrix(basis.makeBasis(new Vector3().crossVectors(y, z), y, z)), scale, color: leafColour(q.x, q.y, c).multiplyScalar(shade).clone() })
  }
  for (const { at, near, depth } of sprigs) {
    const from = wood.nearest(at), px = pixelSize(at), size = px * r.range(14, 27) * (1 + 0.5 * smooth(-1.6, -3.2, at.z)), length = size * 1.9
    along.subVectors(at, from).normalize().multiplyScalar(0.7).add(new Vector3(r.spread(0.9), r.spread(0.6) - 0.15, 0.35 + r.spread(0.5))).normalize()
    const start = at.clone().addScaledVector(along, -length * 0.5)
    face.set(r.spread(0.7), 0.65 + r.spread(0.5), 0.75).addScaledVector(along, -face.dot(along)).normalize()
    side.crossVectors(along, face).normalize()
    tip.copy(start).addScaledVector(along, length).y -= length * 0.12
    // Stalk of the sprig, from the wood to its last leaflet.
    const line = path([from, start, start.clone().lerp(tip, 0.55), tip], near ? 5 : 3)
    parts.push(tube(line, t => 0.0013 - 0.0008 * t, bark, 3))
    const list = near ? fine : plain, shade = r.range(0.86, 1.2) * (1.08 - 0.34 * depth), pairs = near ? 3 : 2
    for (let k = 0; k < pairs; k++) {
      const t = (k + 0.35) / pairs, node = start.clone().lerp(tip, t * 0.92)
      for (const s of [-1, 1]) add(list, node, along.clone().multiplyScalar(0.5 + r.spread(0.25)).addScaledVector(side, s).addScaledVector(face, r.spread(0.45)), face.clone().addScaledVector(side, r.spread(0.5)), size * r.range(0.72, 1.02), shade * r.range(0.9, 1.12))
    }
    add(list, tip, along, face, size * 1.12, shade)
  }

  for (const head of roseHeads()) {
    const from = wood.nearest(head), behind = head.clone().add(new Vector3(0, -0.006, -0.012))
    parts.push(tube(path([from, from.clone().lerp(behind, 0.6).add(new Vector3(0, 0.02, 0)), behind, head], 9), t => (t > 0.88 ? 0.0032 : 0.0013), (_, t) => c.set(t > 0.8 ? '#5d7030' : '#4c5a26'), 5))
  }
  for (const [x, y, length] of LOOSESTRIFE) {
    // Straight stems with leaves in pairs under the flowers.
    const z = loosestrifeDepth(x, y), end = y + length + 230, stem = path([[0, -4], [6, length], [9, length + 90], [2, length + 230]].map(([dx, dy]) => atDepth(x + dx, y + dy, z - 0.1 * smooth(length, length + 200, dy))), 24)
    parts.push(tube(stem, t => 0.0012 + 0.0016 * t, () => c.set('#5c3a34'), 5))
    for (let py = y + length + 6; py < end; py += 11) {
      const node = stem[Math.min(24, Math.round(((py - y) / (end - y)) * 24))], s = Math.round(py) % 2 ? 1 : 0.3
      for (const way of [-1, 1]) {
        add(narrow, node, new Vector3(way * s, 0.55, way * (1 - s)), new Vector3(0, 0.7, 0.6), pixelSize(node) * r.range(22, 32), 1)
        narrow[narrow.length - 1].color.set('#4a6a2c').multiplyScalar(r.range(0.55, 0.95))
      }
    }
  }

  const stalks = painted({ position: breeze(0.014), contrast: 0.45, grain: 0.5 })
  stalks.vertexColors = true
  // Midrib, side veins that run to the teeth, and the shine of a young leaf.
  const at = uv(), out: N = at.x.abs()
  const rib = smoothstep(0.09, 0.02, out), vein = smoothstep(0.2, 0.05, at.y.mul(7).sub(out.mul(1.5)).fract().sub(0.5).abs())
  const shine = pow(max(reflect(positionWorld.sub(cameraPosition).normalize(), normalWorld).dot(light), 0), 14)
  const tint = vec3(1).mul(rib.mul(0.38).add(vein.mul(0.16)).sub(smoothstep(0.6, 1, out).mul(0.12)).add(at.y.mul(0.14)).add(0.88)).add(vec3(0.5, 0.6, 0.45).mul(shine).mul(0.35))
  const group = new Group()
  const move = flutter(0.014, 0.4)
  group.add(bundle('stalks', new Mesh(merge(parts), stalks)), instances(leaflet(), painted({ position: move, contrast: 0.42, tint }), fine, 'leaflets'), instances(leaf(0.55, 0.42, 0.16), painted({ position: move, contrast: 0.3 }), plain, 'plain'), instances(leaf(0.2, 0.3, 0.12), painted({ position: move, contrast: 0.3 }), narrow))
  // One leaf out of five is enough for the river to mirror.
  const reflection = instances(leaf(0.62, 0.42, 0.16), painted({ position: move, contrast: 0.3 }), [...fine, ...plain].filter((_, i) => i % 5 === 0).map(p => ({ ...p, scale: (p.scale as number) * 1.8 })))
  group.add(mirrored(reflection, true))
  return group
}
