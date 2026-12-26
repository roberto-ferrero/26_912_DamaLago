import { Color, Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { atDepth, onWater } from '../painting'
import { random, smooth } from '../random'
import { settings } from '../settings'
import { build } from './geometry'
import { painted } from './materials'
import { touch } from './ripples'

const PETALS = 26, SPECKS = 90
const LEFT = -3.2, RIGHT = 3.2

/** Small cupped petal lying on the xz plane, 1 unit long. */
const petal = () => build(
  [0, 0, -0.5, -0.32, 0.1, -0.12, 0.32, 0.1, -0.12, 0, 0.02, 0, -0.36, 0.14, 0.24, 0.36, 0.14, 0.24, 0, 0.1, 0.5],
  [0, 1, 3, 0, 3, 2, 1, 4, 3, 3, 5, 2, 4, 6, 3, 3, 6, 5]
)

interface Petal { from: Vector3; lane: number; fall: number; period: number; offset: number; size: number; spin: number; aloft?: boolean }
interface Speck { x: number; lane: number; pace: number; size: number; turn: number }

/** Things that stand in the way of the current: the leaf rosettes of the foreground, x, z and radius. */
const ROCKS = ([[245, 1330, 0.12], [430, 1335, 0.12], [570, 1315, 0.14]] as const).map(([x, y, radius]) => ({ at: onWater(x, y), radius }))

/** The current keeps clear of Ophelia and of the plants: lanes bend around them. */
export function around(x: number, z: number) {
  const beside = smooth(-1.35, -0.85, x) * smooth(1.6, 1.15, x)
  const limit = z > 0.1 ? 0.68 : -0.66
  if (z <= 0.1) return z + Math.min(0, limit - z) * beside
  // The irises fill the near left side up to here.
  const irises = 0.62 * smooth(-0.45, -0.75, x)
  let lane = Math.max(z + Math.max(0, limit - z) * beside, irises)
  for (const { at, radius } of ROCKS) {
    const reach = Math.sqrt(Math.max(0, radius ** 2 - (x - at.x) ** 2)), off = lane - at.z
    if (Math.abs(off) < reach) lane = at.z + (off < 0 ? -reach : reach)
  }
  return lane
}

/** Petals that drop from the roses and, with small debris, show the current. */
export class Drifters {
  private petals: Petal[] = []
  private specks: Speck[] = []
  readonly mesh: InstancedMesh
  private m = new Matrix4()
  private p = new Vector3()
  private q = new Quaternion()
  private e = new Euler()
  private s = new Vector3()
  private travelled = 0
  private before = 0

  constructor() {
    const r = random(77), c = new Color()
    this.mesh = new InstancedMesh(petal(), painted({ contrast: 0.25 }), PETALS + SPECKS)
    this.mesh.frustumCulled = false
    for (let i = 0; i < PETALS; i++) {
      this.petals.push({
        from: atDepth(r.range(1100, 1560), r.range(90, 560), -0.78 + r.spread(0.06)),
        lane: r.next() < 0.65 ? r.range(-0.74, -0.62) : r.range(0.62, 0.95),
        fall: r.range(3.2, 5.4), period: r.range(20, 34), offset: r.range(0, 34), size: r.range(0.014, 0.021), spin: r.range(0.4, 1.5)
      })
      this.mesh.setColorAt(i, c.set('#ead9cc').multiplyScalar(r.range(0.85, 1.08)))
    }
    for (let i = 0; i < SPECKS; i++) {
      const back = r.next() < 0.45
      this.specks.push({ x: r.range(LEFT, RIGHT), lane: back ? r.range(-1.0, -0.62) : r.range(0.62, 1.35), pace: r.range(0.8, 1.15), size: r.range(0.004, 0.012), turn: r.range(0, 6) })
      this.mesh.setColorAt(PETALS + i, c.set(r.pick(['#b8a878', '#8a7a4a', '#6f7a3a', '#d8d2bc', '#7a5a34'])).multiplyScalar(r.range(0.7, 1.1)))
    }
  }

  update(time: number) {
    // Integrated, so that moving the slider never makes the debris jump.
    this.travelled += Math.max(0, time - this.before) * settings.water.flow.value
    this.before = time
    const life = settings.life.value, amount = settings.petals.value
    this.petals.forEach((f, i) => {
      const t = (time + f.offset) % f.period
      const down = Math.min(1, t / f.fall), afloat = Math.max(0, t - f.fall)
      const flutter = Math.sin(t * 2.3 + f.offset) * 0.05 * down * (1 - down) * 4
      const x = f.from.x + 0.16 * down + flutter + afloat * settings.water.flow.value
      const z = f.from.z + (f.lane - f.from.z) * smooth(0, 1, down)
      const y = Math.max(0.006, f.from.y * (1 - down ** 1.35))
      this.p.set(x, y + (afloat ? 0.002 * Math.sin(time * 2 + i) : 0), afloat ? around(x, z) : z)
      const tumble = (1 - down) * 1.3
      this.q.setFromEuler(this.e.set(tumble * Math.sin(t * 3.1), t * f.spin * (afloat ? 0.25 : 1) + i, tumble * Math.cos(t * 2.6)))
      const shown = i < amount * PETALS ? smooth(0, 0.5, t) * smooth(f.period, f.period - 1.5, t) * life : 0
      // The last one to land makes its rings, smaller than those of a leaf.
      if (f.aloft && down === 1 && shown) touch(x, this.p.z, 0.45)
      f.aloft = down < 1
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.setScalar(f.size * shown)))
    })
    this.specks.forEach((f, i) => {
      const span = RIGHT - LEFT, x = LEFT + ((((f.x - LEFT + this.travelled * f.pace) % span) + span) % span)
      this.p.set(x, 0.003, around(x, f.lane + 0.03 * Math.sin(x * 2.1 + f.turn)))
      this.q.setFromEuler(this.e.set(0, f.turn + x * 0.9, 0))
      const shown = smooth(LEFT, LEFT + 0.4, x) * smooth(RIGHT, RIGHT - 0.4, x) * life
      this.mesh.setMatrixAt(PETALS + i, this.m.compose(this.p, this.q, this.s.setScalar(f.size * shown)))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
