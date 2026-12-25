import { Color, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, DoubleSide, Vector3 } from 'three/webgpu'
import { attribute, mix, normalWorld, positionLocal, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl'
import { atDepth, onWater, pick, pixelSize, toPixel } from '../painting'
import { random, smooth } from '../random'
import { build } from './geometry'
import { light, noise, submerged, sway, type N } from './materials'

/** Blades traced over the painting: base, tip and width in pixels. */
type Blade = [baseX: number, baseY: number, tipX: number, tipY: number, width: number]
const PAINTED: Blade[] = [
  [170, 1215, 78, 590, 27], [185, 1225, 110, 600, 30], [200, 1215, 190, 610, 24], [215, 1200, 205, 770, 26], [190, 1230, 135, 820, 28],
  [160, 1200, 0, 830, 28], [150, 1190, 5, 1000, 22], [230, 1200, 300, 640, 23], [250, 1190, 408, 612, 25], [265, 1180, 330, 800, 24],
  [330, 1170, 262, 690, 26], [340, 1175, 300, 700, 22], [350, 1180, 345, 830, 27], [345, 1185, 384, 705, 24], [358, 1180, 374, 950, 18],
  [360, 1185, 335, 960, 22], [150, 1180, 60, 710, 14], [140, 1170, 125, 740, 20], [110, 1150, 40, 900, 20], [60, 1130, 95, 780, 18],
  [30, 1120, 70, 800, 18], [215, 1210, 260, 840, 26], [240, 1200, 275, 930, 22], [280, 1185, 300, 900, 19], [205, 1220, 165, 930, 28],
  [225, 1210, 235, 960, 24], [320, 1175, 370, 760, 20]
]

/**
 * Every blade with the point where it leaves the water. The clump keeps clear of the floating
 * weed, and the blades next to Ophelia stand far enough back not to sweep over her face.
 */
const SPROUTS = (() => {
  const r = random(17), all = PAINTED.slice()
  // Irises grow in flat fans: the middle blades are the tallest.
  for (let i = 0; i < 30; i++) {
    const x = i < 12 ? r.range(100, 345) : i < 18 ? r.range(-110, 95) : r.range(-900, -110), y = r.range(1120, 1225), lean = r.spread(45), tall = r.range(610, 860), blades = 4 + Math.floor(r.next() * 3)
    for (let k = 0; k < blades; k++) {
      const side = (k / (blades - 1)) * 2 - 1
      const tip = x + lean + side * r.range(45, 85)
      all.push([x + side * 9 + r.spread(4), y + r.spread(12), tip > 380 ? 380 - r.range(0, 24) : tip, tall + 210 * Math.abs(side) ** 1.5 + r.range(0, 120), r.range(15, 28)])
    }
  }
  return all.map(blade => ({ blade, foot: onWater(blade[0], Math.max(blade[0], blade[2]) > 330 ? 1036 + r.spread(14) : 1100 + r.spread(45)) }))
})()
export const nearIris = (p: Vector3, gap: number) => SPROUTS.some(({ foot }) => (foot.x - p.x) ** 2 + (foot.z - p.z) ** 2 < gap * gap)

const ROWS = 30, ACROSS = [-1, -0.55, 0, 0.55, 1]

/** Sword-shaped leaves: keeled, twisted along their length, some of them bent over or withered. */
export function irises() {
  const r = random(19)
  const position: number[] = [], colors: number[] = [], index: number[] = [], uvs: number[] = [], seeds: number[] = []
  const c = new Color(), own = new Color(), near = new Color(), sheath = new Color('#6d6a38'), low = new Color('#1c3410'), high = new Color('#456b22'), tipTone = new Color('#7b9440'), straw = new Color('#94713a')
  const spine = new Vector3(), v = new Vector3()
  SPROUTS.forEach(({ blade: [bx, by, tx, ty, width], foot }, n) => {
    const z = foot.z, base = atDepth(bx, by, z), tip = atDepth(tx, ty, z), size = width * pixelSize(base) * 0.5
    const tone = r.range(0.66, 1.12), seed = r.next(), start = position.length / 3
    const turn = r.spread(0.75), twist = r.spread(1.1), bow = r.spread(0.045), toward = r.spread(0.1)
    const painted = n < PAINTED.length
    const fold = !painted && r.next() < 0.08 ? r.range(0.68, 0.84) : 2, over = Math.sign(tx - bx || 1)
    const dry = !painted && r.next() < 0.06 ? 1 : 0, scorched = r.next() < 0.3 ? r.range(0.8, 0.94) : 2
    const length = tip.distanceTo(base)
    for (let i = 0; i <= ROWS; i++) {
      const t = i / ROWS, bend = Math.sin(t * Math.PI)
      const at = (f: number) => spine.set(base.x + (tip.x - base.x) * (0.5 * f + 0.5 * f * f) + bow * Math.sin(f * Math.PI), base.y + (tip.y - base.y) * f, z + toward * bend * 0.4)
      if (t <= fold) at(t)
      else {
        at(fold)
        const past = (t - fold) * length, a = Math.min(2.5, past / length * 11)
        spine.x += over * past * Math.sin(Math.min(1.4, a)) * 0.85
        spine.y -= past * (0.25 + 0.75 * Math.min(1, a / 2)) * 0.8
      }
      const w = size * (0.72 + 0.28 * Math.min(1, t * 3)) * Math.min(1, (1 - t) * 3) ** 0.8
      const angle = turn + twist * (t - 0.4), cos = Math.cos(angle), sin = Math.sin(angle)
      const q = toPixel(spine)
      near.setRGB(0, 0, 0)
      for (let k = 0; k < 5; k++) near.add(pick(q.x + (k - 2) * 5, q.y + (k % 2) * 9, own))
      near.multiplyScalar(0.2)
      c.copy(sheath).lerp(low, smooth(0.04, 0.2, t)).lerp(high, smooth(0.15, 0.7, t)).lerp(tipTone, smooth(0.72, 1, t) * 0.6)
      if (near.g > near.r * 1.05) c.lerp(near, 0.35)
      c.lerp(straw, Math.max(dry * 0.8, smooth(scorched, scorched + 0.06, t) * 0.85))
      c.multiplyScalar(tone * (0.5 + 0.62 * smooth(0.1, 0.75, t)))
      for (const s of ACROSS) {
        const keel = w * 0.42 * (1 - Math.abs(s))
        v.set(spine.x + s * w * cos - keel * sin, spine.y, spine.z + s * w * sin + keel * cos)
        position.push(v.x, v.y, v.z)
        colors.push(c.r, c.g, c.b)
        uvs.push(s, t)
        seeds.push(seed)
      }
      if (i < ROWS) for (let k = 0; k < ACROSS.length - 1; k++) {
        const a = start + i * ACROSS.length + k, b = a + ACROSS.length
        index.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  })
  const g = build(position, index, colors, undefined, uvs)
  g.setAttribute('seed', new Float32BufferAttribute(seeds, 1))

  const across = uv().x.abs(), seed = attribute('seed', 'float') as N
  // Parallel veins, a paler keel and thin light margins.
  const veins: N = texture(noise, vec2(uv().y.mul(0.35).add(seed), uv().x.mul(0.16).add(seed.mul(7.3)))).a
  const mottle: N = texture(noise, vec2(uv().y.mul(2.2).add(seed.mul(3)), uv().x.mul(0.2).add(seed))).b
  const facing: N = normalWorld.dot(light)
  const shade: N = facing.abs().mul(0.5).add(0.42)
  const through = smoothstep(0, 0.7, facing.negate()).mul(0.22)
  const body: N = (attribute('color', 'vec3') as N).mul(shade).mul(veins.mul(0.9).add(0.55)).mul(mottle.mul(0.5).add(0.75))
  const lit: N = body.mul(vec3(1.25, 1.2, 0.7).mul(through).add(1))
  const margin = smoothstep(0.86, 1, across).mul(0.16).add(smoothstep(0.12, 0.02, across).mul(0.09))
  const material = new MeshBasicNodeMaterial({ side: DoubleSide })
  material.colorNode = submerged((mix as N)(lit, vec3(0.36, 0.42, 0.13), margin.mul(smoothstep(0.1, 0.5, uv().y))))
  material.positionNode = sway(0.035, smoothstep(0, 0.6, positionLocal.y))
  return new Mesh(g, material)
}
