import { Color, Euler, Group, Mesh, PlaneGeometry, Quaternion, Vector3 } from 'three/webgpu'
import { archTop, atDepth, onWater, pick, pixelSize, toPixel } from '../painting'
import { curve, random, smooth } from '../random'
import { bush, leafColour } from './bush'
import { irises } from './irises'
import { build, instances, leaf, merge, path, tube, type Placement } from './geometry'
import { flutter, painted } from './materials'
import { bundle } from './crowds'
import { above, halfSunk, mirrored, smoothSphere } from './river'
import { project, textured } from './ophelia'

/** Far waterline, authored as painting pixels: [x, y]. */
const WATERLINE = ([[-900, 640], [-300, 632], [60, 628], [300, 655], [420, 690], [560, 650], [700, 625], [900, 655], [1060, 672], [1180, 730], [1320, 770], [1480, 772], [1700, 765], [1850, 745], [2100, 740], [2900, 745]] as const)
  .map(([x, y]) => onWater(x, y)).map(p => [p.x, p.z] as [number, number]).sort((a, b) => a[0] - b[0])
export const bankEdge = (x: number) => curve(WATERLINE, x)

export const bankHeight = (x: number, z: number) => {
  const d = bankEdge(x) - z
  return d < 0 ? -0.5 * smooth(0, 0.4, -d) : 0.34 * smooth(0, 0.35, d) + 0.2 * smooth(0.2, 1.6, d) + 0.03 * Math.sin(x * 9 + z * 5) * smooth(0, 0.2, d)
}

/** Earth and moss stay dark even where the painting has flowers or light leaves. */
const calm = (c: Color) => {
  const luma = c.r * 0.3 + c.g * 0.6 + c.b * 0.1
  return luma > 0.13 ? c.multiplyScalar(0.13 / luma) : c
}

/** Mossy stones and grass that hide the line where the bank meets the river. */
function fringe() {
  const r = random(43), stones: Placement[] = [], grass: Placement[] = [], c = new Color()
  const turn = (x: number, y: number, z: number) => new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ'))
  /** Both ends of the banks, which only the widest turns of the camera show, go last. */
  const along = (i: number, middle: number) => i < middle ? r.range(-3.8, 3.8) : (i % 2 ? 1 : -1) * r.range(3.8, 6.8)
  for (let i = 0; i < 390; i++) {
    const x = along(i, 260), z = bankEdge(x) + r.range(-0.22, 0.05), size = 0.02 + 0.09 * r.next() ** 2.4
    c.set(r.pick(['#3a3020', '#4a3a28', '#2f3318', '#55452f'])).multiplyScalar(r.range(0.7, 1.2))
    stones.push({ position: new Vector3(x, Math.max(-0.01, bankHeight(x, z)) + size * 0.15, z), rotation: turn(r.spread(0.3), r.range(0, 6.3), r.spread(0.3)), scale: new Vector3(size * 1.3, size * 0.7, size), color: c.clone() })
  }
  for (let i = 0; i < 14000; i++) {
    const x = along(i, 9000), z = bankEdge(x) - 0.55 * r.next() ** 1.6 + 0.03, position = new Vector3(x, Math.max(-0.01, bankHeight(x, z)), z)
    const q = toPixel(position)
    // The fallen trunk stays clear.
    if (q.x > 330 && q.x < 1130) continue
    calm(pick(q.x + r.spread(30), q.y - r.range(0, 60), c)).lerp(new Color(r.pick(['#33481a', '#4a5a20', '#5a4a22'])), 0.5).multiplyScalar(r.range(0.7, 1.7))
    grass.push({ position, rotation: turn(r.spread(0.5), r.spread(1.2), r.spread(0.9)), scale: r.range(0.035, 0.12), color: c.clone() })
  }
  const rock = smoothSphere(2), p = rock.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + 0.14 * Math.sin(x * 3.1 + z * 2) + 0.12 * Math.sin(y * 3.7 + x)
    p.setXYZ(i, x * d, y * d, z * d)
  }
  rock.computeVertexNormals()
  const group = new Group()
  group.add(instances(rock, painted({ contrast: 0.7, grain: 0.8 }), stones), instances(leaf(0.16, 0.35, 0.2), painted({ position: flutter(0.008, 0.25), contrast: 0.3 }), grass, 'grass'))
  return group
}

function ground() {
  const g = new PlaneGeometry(14.4, 4, 330, 90)
  g.rotateX(-Math.PI / 2)
  g.translate(0, 0, -2.55)
  const p = g.getAttribute('position'), colors: number[] = [], v = new Vector3(), c = new Color()
  const r = random(3)
  for (let i = 0; i < p.count; i++) {
    p.setY(i, bankHeight(p.getX(i), p.getZ(i)))
    v.fromBufferAttribute(p, i)
    const q = toPixel(v)
    calm(pick(q.x + r.spread(14), Math.min(q.y, 760) + r.spread(8), c)).multiplyScalar(0.72)
    colors.push(c.r, c.g, c.b)
  }
  const mesh = build(Array.from(p.array), Array.from(g.getIndex()!.array), colors)
  const material = painted({ contrast: 0.2, grain: 1.1 })
  material.vertexColors = true
  return new Mesh(mesh, material)
}

/** Soft backdrop that closes the view behind the leaves. */
function backdrop() {
  const cols = 138, rows = 44, position: number[] = [], colors: number[] = [], index: number[] = []
  const c = new Color(), sum = new Color()
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const px = -2987 + (7974 * i) / cols, py = -900 + (1560 * j) / rows
    const v = atDepth(px, py, -4.4)
    position.push(v.x, v.y, v.z)
    sum.setRGB(0, 0, 0)
    for (let k = 0; k < 9; k++) sum.add(pick(px + ((k % 3) - 1) * 30, Math.min(600, py + (Math.floor(k / 3) - 1) * 24), c))
    sum.multiplyScalar(0.085)
    colors.push(sum.r, sum.g, sum.b)
    if (i < cols && j < rows) {
      const a = j * (cols + 1) + i
      index.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2)
    }
  }
  const material = painted({ contrast: 0 })
  material.vertexColors = true
  return new Mesh(build(position, index, colors), material)
}

const bump = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2)

/** Lower limit of the leaves at each column of the painting. */
export const SKIRT = [[-1200, 620], [60, 620], [300, 520], [430, 470], [620, 430], [700, 400], [1000, 520], [1050, 660], [1180, 740], [1300, 765], [1450, 775], [1520, 750], [1650, 740], [1780, 640], [1860, 560], [2000, 600], [3200, 640]] as const

/** How far forward the foliage comes: the rose bush on the right bulges over the water, the willow side stays back. */
export const foliageFront = (px: number, py: number) => -1.95 + 1.05 * bump(px, py, 1330, 480, 330, 420) + 0.85 * bump(px, py, 1850, 420, 500, 420) + 0.5 * bump(px, py, 120, 300, 420, 420)

/** Willow leaves. The rose bush grows in its own module. */
function leaves() {
  const r = random(11)
  const slender: Placement[] = [], broad: Placement[] = []
  const c = new Color()
  // The willow, and then both ends of the thicket, which only the widest turns of the camera show.
  for (let i = 0; i < 90000; i++) {
    const end = i < 50000 ? 0 : i % 2 ? 1 : -1
    const px = end ? (end > 0 ? r.range(2850, 4400) : r.range(-2500, -990)) : r.range(-1000, 1180), py = r.range(-760, curve(SKIRT, px))
    if (!end && px > 1010 && py > 110) continue
    const position = atDepth(px, py, foliageFront(px, py) - 1.5 * r.next() ** 1.7), edge = bankEdge(position.x)
    if (end) {
      // Here the thicket stands on the bank, wherever the river leaves it.
      position.z = Math.min(position.z, edge - r.range(0.1, 1))
      position.y = Math.max(position.y, bankHeight(position.x, position.z) + 0.6 * r.next())
    }
    if (position.z < edge - 0.12 && position.y < bankHeight(position.x, position.z)) continue
    if (position.z >= edge && position.y < 0.01) continue
    end > 0 ? leafColour(r.range(1350, 1980), py, c) : pick(px, py, c)
    // The mirrored flowers of the painting would be lights hanging in the willow.
    if (end < 0) { const luma = c.r * 0.3 + c.g * 0.6 + c.b * 0.1; if (luma > 0.16) c.lerp(new Color('#3b4a1c'), 0.6).multiplyScalar(Math.min(1, 0.2 / luma)) }
    if (py < archTop(px)) c.multiplyScalar(0.9)
    ;(end > 0 ? broad : slender).push({
      position,
      rotation: new Quaternion().setFromEuler(new Euler(r.spread(0.9), r.spread(1), r.range(-2.7, 2.7), 'YXZ')),
      scale: pixelSize(position) * r.range(20, 46) * (1 + 0.5 * smooth(-1.6, -3.2, position.z)) * (end > 0 ? 0.85 : end ? 1.2 : 1),
      color: c.multiplyScalar(r.range(0.8, 1.28)).clone()
    })
  }
  const material = () => painted({ position: flutter(0.014, 0.4), contrast: 0.28 }), group = new Group()
  // One leaf out of five, a little larger, is enough for the river to mirror.
  group.add(instances(leaf(0.2, 0.4, 0.14), material(), slender, 'willow'), instances(leaf(0.5, 0.42, 0.16), material(), broad, 'thicket'), mirrored(instances(leaf(0.26, 0.4, 0.14), material(), [...slender, ...broad].filter((_, i) => i % 5 === 0).map(p => ({ ...p, scale: (p.scale as number) * 1.7 }))), true))
  return group
}

type Stroke = [z: number, radius: number, taper: number, ...points: [number, number][]]

/** Willow stump, fallen trunk and main boughs, traced over the painting (radius in px). */
const BOUGHS: Stroke[] = [
  [-1.62, 118, 0.42, [360, 560], [520, 545], [700, 520], [880, 560], [1010, 612], [1120, 655]],
  [-1.72, 92, 0.7, [430, 690], [450, 560], [470, 430], [500, 330], [560, 200]],
  [-1.5, 40, 0.75, [395, 400], [375, 290], [345, 190], [318, 80], [300, -60], [285, -260]],
  [-1.45, 17, 0.6, [418, 390], [415, 280], [385, 150], [362, 40], [350, -120]],
  [-1.7, 26, 0.7, [440, 330], [455, 210], [500, 120], [520, 20], [530, -150]],
  [-1.75, 24, 0.7, [520, 300], [560, 180], [610, 60], [660, -40], [720, -200]],
  [-1.4, 15, 0.5, [640, 268], [720, 262], [790, 225], [822, 140], [900, 85], [1010, 55]],
  [-1.42, 10, 0.4, [600, 150], [700, 158], [820, 120], [910, 75]],
  [-1.35, 7, 0.4, [660, 300], [800, 352], [920, 330], [1040, 292], [1110, 285]],
  [-1.3, 13, 0.4, [400, 385], [280, 340], [180, 380], [80, 430], [-60, 448], [-260, 430]],
  [-1.3, 9, 0.4, [350, 360], [250, 320], [150, 270], [40, 215], [-80, 190]],
  [-1.34, 6, 0.4, [250, 320], [240, 200], [258, 110], [280, 20]],
  [-1.28, 6, 0.5, [250, 330], [235, 440], [190, 560], [160, 640]],
  [-1.25, 6, 0.4, [500, 480], [620, 470], [740, 465], [860, 480], [960, 500]],
  [-1.2, 5, 0.4, [420, 590], [520, 545], [620, 510], [690, 560], [740, 608]],
  [-1.32, 7, 0.5, [560, 340], [520, 250], [540, 130], [600, 30]]
]

function boughs() {
  const r = random(5)
  const parts = []
  const c = new Color()
  const tint = (p: Vector3) => {
    const q = toPixel(p)
    return pick(q.x, q.y, c)
  }
  for (const [z, radius, taper, ...points] of BOUGHS) {
    const line = path(points.map(([x, y], i) => atDepth(x, y, z + 0.03 * Math.sin(i * 1.9))), radius > 60 ? 90 : 26)
    const base = radius * pixelSize(line[0])
    parts.push(tube(line, t => base * (1 - (1 - taper) * t) * (1 + 0.06 * Math.sin(t * 31 + radius)), tint, radius > 60 ? 44 : 9))
  }
  const wood = project(merge(parts.splice(0)))
  // Tangle of twigs on the willow side, continued beyond the frame.
  for (let i = 0; i < 520; i++) {
    const x = i % 3 ? r.range(-60, 640) : r.range(-1000, 60), y = r.range(-250, 640)
    if (x > 300 && y > 560) continue
    const a = r.range(-0.6, 3.8), length = r.range(90, 330), z = r.range(-1.75, -1.15), droop = r.range(10, 90)
    const line = path([0, 0.33, 0.66, 1].map(t => atDepth(x + Math.cos(a) * length * t + r.spread(14), y - Math.sin(a) * length * t + droop * t * t + r.spread(14), z + 0.1 * t)), 9)
    const base = r.range(1.4, 4.2) * pixelSize(line[0])
    parts.push(tube(line, t => base * (1 - 0.75 * t), (p, t) => tint(p).lerp(new Color('#a08a58'), 0.25 + 0.15 * t), 4))
  }
  const material = painted({ contrast: 0.45, grain: 1.2 })
  material.vertexColors = true
  const group = new Group()
  group.add(new Mesh(wood, textured(undefined, 0.3)), bundle('twigs', new Mesh(merge(parts), material)))
  return group
}

export function banks() {
  const group = new Group()
  const parts = {
    irises: halfSunk(mirrored(irises()), 0), bush: above(bush(), 0.2), leaves: above(leaves(), 0.3), boughs: halfSunk(mirrored(boughs()), 0.4),
    fringe: halfSunk(fringe(), 0.5), ground: halfSunk(mirrored(ground()), 0.6), backdrop: above(mirrored(backdrop()), 1)
  }
  for (const [name, part] of Object.entries(parts)) {
    part.name = name
    group.add(part)
  }
  return group
}
