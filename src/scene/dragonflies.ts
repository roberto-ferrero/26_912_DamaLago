import { Color, DoubleSide, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu'
import { attribute, cameraPosition, cos, float, mix, normalWorld, positionGeometry, positionWorld, sin, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl'
import { atDepth, onWater } from '../painting'
import { settings } from '../settings'
import { build, merge, tube } from './geometry'
import { light, noise, type N } from './materials'

const { time, mood } = settings

/** Banded demoiselle, one unit long and facing +x: thin abdomen, thorax and head with big eyes. */
function body() {
  const line = (from: number, to: number, n: number, y = (_: number) => 0) => Array.from({ length: n }, (_, i) => new Vector3(MathUtils.lerp(from, to, i / (n - 1)), y(i / (n - 1)), 0))
  const blue = new Color('#0f5f7c'), green = new Color('#1f8a63'), dark = new Color('#071c22')
  const abdomen = tube(line(-0.78, 0.02, 40, t => -0.03 * (1 - t) ** 2), t => 0.0135 + 0.006 * Math.max(0, 1 - t / 0.12) + 0.006 * t ** 3 - 0.004 * (Math.cos(t * Math.PI * 18) > 0.93 ? 1 : 0), (_, t) => Math.cos(t * Math.PI * 18) > 0.9 ? dark : blue.clone().lerp(green, t), 8)
  const thorax = tube(line(-0.02, 0.15, 14, t => 0.012 * Math.sin(t * Math.PI)), t => 0.004 + 0.042 * Math.sin(Math.PI * (0.08 + 0.84 * t)) ** 0.7, () => green, 12)
  const head = tube(line(0.145, 0.205, 9), t => 0.002 + 0.03 * Math.sin(Math.PI * t) ** 0.6, () => blue, 10)
  const eyes = [-1, 1].map(side => tube(line(0.155, 0.2, 8).map(p => p.setZ(side * 0.034)), t => 0.001 + 0.018 * Math.sin(Math.PI * t) ** 0.6, () => dark, 8))
  const legs = [0.06, 0.1, 0.13].flatMap(x => [-1, 1].map(side => tube([new Vector3(x, -0.03, side * 0.015), new Vector3(x + 0.03, -0.055, side * 0.045), new Vector3(x + 0.01, -0.095, side * 0.03)], () => 0.0022, () => dark, 4)))
  return merge([abdomen, thorax, head, ...eyes, ...legs])
}

/** The four wings lie flat, with their side and pair written on them so that the shader can beat them. */
function wings() {
  const position: number[] = [], index: number[] = [], at: number[] = [], beat: number[] = []
  const STEPS = 14, ROWS = 4
  for (const pair of [0, 1]) for (const side of [-1, 1]) {
    const first = position.length / 3, root = pair ? 0.045 : 0.1, sweep = pair ? -0.16 : 0.02, span = pair ? 0.6 : 0.64
    for (let i = 0; i <= STEPS; i++) for (let j = 0; j <= ROWS; j++) {
      const t = i / STEPS, s = j / ROWS, chord = 0.2 * Math.sin(Math.PI * (0.04 + 0.9 * t ** 0.72)) ** 0.75
      position.push(root + sweep * t + chord * (0.38 - s), 0.03, side * (0.012 + span * t))
      at.push(t, s)
      beat.push(side, pair)
      if (i < STEPS && j < ROWS) {
        const a = first + i * (ROWS + 1) + j
        index.push(a, a + ROWS + 1, a + 1, a + 1, a + ROWS + 1, a + ROWS + 2)
      }
    }
  }
  const g = build(position, index, undefined, undefined, at)
  g.setAttribute('beat', new Float32BufferAttribute(beat, 2))
  return g
}

const metal = () => {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide })
  const view: N = cameraPosition.sub(positionWorld).normalize(), out: N = normalWorld, sun: N = light, facing: N = out.dot(view).abs()
  const lit: N = normalWorld.dot(light).mul(0.5).add(0.5), shine: N = out.dot(sun.add(view).normalize()).max(0).pow(26)
  const own: N = mix(attribute('color', 'vec3') as N, vec3(0.012, 0.05, 0.19), facing.oneMinus().mul(0.7))
  material.colorNode = own.mul(lit.mul(0.85).add(0.1)).add(vec3(0.55, 0.8, 0.7).mul(shine).mul(0.4))
  return material
}

/** Nine beats a second: a real one doubles that, which on a screen would only flicker. */
const membrane = (phase: number) => {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false })
  const beat: N = attribute('beat', 'vec2'), p: N = positionGeometry, reach: N = p.z.abs()
  const lag: N = cos(time.mul(56.5).add(phase).sub(beat.y.mul(1.3))), angle: N = sin(time.mul(56.5).add(phase).sub(beat.y.mul(1.3))).mul(0.85).add(0.32)
  material.positionNode = (vec3 as N)(p.x.sub(lag.mul(reach).mul(0.12)), p.y.add(sin(angle).mul(reach)), cos(angle).mul(reach).mul(beat.x))
  const t: N = uv().x, s: N = uv().y
  const band = smoothstep(0.34, 0.44, t).mul(smoothstep(0.9, 0.8, t))
  const veins: N = smoothstep(0.62, 0.95, (texture(noise, vec2(t.mul(1.6), s.mul(2.2))) as N).a.mul(1.45)).add(smoothstep(0.08, 0.02, s)).clamp(0, 1)
  material.colorNode = mix(vec3(0.42, 0.45, 0.36), vec3(0.006, 0.014, 0.05), band).add(vec3(0.008, 0.035, 0.085).mul(band).mul(normalWorld.y.abs()))
  material.opacityNode = mix((float(0.2) as N).add(veins.mul(0.3)), float(0.82), band)
  return material
}

/** Places where each of them stops in the air: one keeps to the left third of the picture and the other to the right
 * one, always on the far side of the river, behind Ophelia. */
const ROUTES = [
  [atDepth(330, 560, -0.1), atDepth(590, 640, -0.3), atDepth(150, 450, -0.15), atDepth(500, 480, -0.25), atDepth(585, 380, -0.45), atDepth(230, 610, -0.05)],
  [atDepth(1520, 640, -0.15), atDepth(1420, 470, -0.35), atDepth(1790, 700, -0.05), atDepth(1430, 720, -0.2), atDepth(1650, 380, -0.3), atDepth(1860, 540, -0.2)]
]
const AWAY = [onWater(-700, 500, 0.7), onWater(2700, 480, 0.8)]
const LENGTH = [0.088, 0.078], REST = 3.7, DART = 0.95

class Dragonfly {
  readonly root = new Group()
  constructor(private which: number) {
    const parts = [new Mesh(body(), metal()), new Mesh(wings(), membrane(which * 2))]
    for (const part of parts) part.frustumCulled = false
    // Clear wings go over whatever shows through them.
    parts[1].renderOrder = 1
    this.root.add(...parts)
    this.root.scale.setScalar(LENGTH[which])
    this.root.rotation.order = 'YZX'
  }

  private stop(k: number) {
    // Always another place, in an order that does not look like a round.
    const route = ROUTES[this.which], n = route.length
    return route[(((k * 5 + (k % 3 === 0 ? 1 : 0)) % n) + n) % n]
  }

  private heading(k: number) {
    const a = this.stop(k), b = this.stop(k + 1)
    return a === b ? 0 : Math.atan2(-(b.z - a.z), b.x - a.x)
  }

  /** The place depends on the time alone, so that it can be slowed down, stopped or doubled. */
  update(now: number, arrived: number) {
    const t = now / REST + this.which * 0.43 + 5, k = Math.floor(t), s = (t - k) * REST
    const from = this.stop(k), to = this.stop(k + 1), dart = MathUtils.smootherstep(s, 0, DART), speed = Math.sin(Math.PI * Math.min(1, s / DART))
    const p = this.root.position.lerpVectors(from, to, dart)
    p.y += 0.07 * speed * Math.sin(k * 2.1)
    // Afloat in the air: small corrections, larger with the wind.
    const loose = 0.35 + settings.wind.value * 0.65, a = now * 1.9 + this.which * 9
    p.x += loose * (0.022 * Math.sin(a) + 0.01 * Math.sin(a * 2.7))
    p.y += loose * (0.016 * Math.sin(a * 1.3 + 1) + 0.007 * Math.sin(a * 3.1))
    p.z += loose * 0.02 * Math.sin(a * 0.8 + 2)
    p.lerpVectors(AWAY[this.which], p.clone(), MathUtils.smoothstep(arrived, 0.35, 1))
    // While it hovers it turns towards the place where it will go next.
    const facing = this.heading(k), next = this.heading(k + 1)
    const turn = Math.atan2(Math.sin(next - facing), Math.cos(next - facing)) * MathUtils.smoothstep(s, REST - 1.3, REST - 0.3)
    this.root.rotation.set(0.12 * Math.sin(a * 1.1), facing + turn + 0.12 * Math.sin(a * 0.7) * (1 - speed), 0.14 - 0.3 * speed)
    this.root.visible = arrived > 0.3
  }
}

export function dragonflies() {
  const group = new Group(), all = [0, 1].map(i => new Dragonfly(i))
  group.name = 'dragonflies'
  group.add(...all.map(d => d.root))
  return { group, update: (now: number) => all.forEach(d => d.update(now, mood.value)) }
}
