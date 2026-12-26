import { CanvasTexture, DoubleSide, Euler, Group, MathUtils, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { texture, uniform } from 'three/tsl'
import { random, smooth } from '../random'
import { settings } from '../settings'
import { around } from './drifters'
import type { N } from './materials'

/** How many can be on their way at once, and pixels of the picture of each one. */
const MOST = 12, PICTURE = 256
/** Where they leave the river, and seconds that any of them lasts. */
const END = 3.2, LONGEST = 60
/** Afloat it leans a little towards the painter, who would hardly see it otherwise. */
const LEAN = 0.35

interface One { mesh: Mesh<PlaneGeometry, MeshBasicNodeMaterial>; map: CanvasTexture; gain: { value: number }; from: Vector3; facing: Quaternion; lane: number; size: number; fall: number; age: number; afloat: number; phase: number; turn: number; free: boolean }

/** Leaves and roses that let go of the great capital: they fall from where they were seen to the river, which takes them away. */
export class Fallen {
  readonly group = new Group()
  private ones: One[] = []
  private r = random(2024)
  private q = new Quaternion()
  private e = new Euler()

  constructor() {
    // A little cupped, as a leaf that floats.
    const sheet = new PlaneGeometry(1, 1, 8, 8), p = sheet.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.32 * (p.getX(i) ** 2 + p.getY(i) ** 2))
    for (let i = 0; i < MOST; i++) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = PICTURE
      const map = new CanvasTexture(canvas), material = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false })
      map.colorSpace = SRGBColorSpace
      const seen: N = texture(map), gain = uniform(1)
      material.colorNode = seen.rgb.mul(gain)
      material.opacityNode = seen.a
      const mesh = new Mesh(sheet, material)
      // It is always there, but as nothing: so the first one to fall does not wait for its shader.
      mesh.frustumCulled = false
      // After everything that is solid, which would cover it: its soft edge does not write depth.
      mesh.renderOrder = 1
      mesh.scale.setScalar(1e-5)
      this.group.add(mesh)
      this.ones.push({ mesh, map, gain, from: new Vector3(), facing: new Quaternion(), lane: 0, size: 0, fall: 1, age: 0, afloat: 0, phase: 0, turn: 0, free: true })
    }
  }

  /** Lets one go. `x` and `y` are its place on the screen, from -1 to 1 and upwards, and `size` the part that it takes of the height. */
  drop(picture: HTMLCanvasElement, leaf: boolean, x: number, y: number, size: number, camera: PerspectiveCamera) {
    const one = this.ones.find(o => o.free), { r } = this
    if (!one) return
    const c = (one.map.image as HTMLCanvasElement).getContext('2d')!
    c.clearRect(0, 0, PICTURE, PICTURE)
    c.drawImage(picture, 0, 0, PICTURE, PICTURE)
    one.map.needsUpdate = true
    // The last pass over the picture darkens it, greens above all, and nothing does that to the capital.
    one.gain.value = leaf ? 1.7 : 1.3
    // Some go behind her, and others pass before the irises.
    const near = r.next() < 0.6, depth = near ? 0.5 : -0.66
    camera.updateWorldMatrix(true, false)
    const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld), way = new Vector3(x, y, 0.5).unproject(camera).sub(eye)
    one.from.copy(eye).addScaledVector(way, (depth - eye.z) / way.z)
    camera.getWorldQuaternion(one.facing)
    const far = one.from.clone().applyMatrix4(camera.matrixWorldInverse).z
    one.size = (size * 2 * -far) / camera.projectionMatrix.elements[5]
    one.lane = near ? r.range(0.66, 0.9) : r.range(-0.7, -0.66)
    one.fall = 2.3 + 1.5 * Math.sqrt(Math.max(0, one.from.y)) + r.range(0, 0.7)
    one.age = one.afloat = 0
    one.phase = r.range(0, 6.3)
    one.turn = r.spread(1)
    one.free = false
    this.place(one)
  }

  update(delta: number) {
    for (const one of this.ones) {
      if (one.free) continue
      one.age += delta
      one.afloat += delta * settings.water.flow.value * smooth(0, 1.6, one.age - one.fall)
      this.place(one)
    }
  }

  private place(one: One) {
    const { mesh, from } = one, t = Math.min(1, one.age / one.fall), down = t ** 1.55, loose = smooth(0, 0.3, t), swing = loose * (1 - smooth(0.82, 1, t))
    // It rocks from side to side as it comes down, a little higher at each end.
    const rock = one.age * 2.6 + one.phase, x = from.x + 0.14 * down + swing * 0.07 * (Math.sin(rock) - Math.sin(one.phase)) + one.afloat
    // Its lower edge just touches the water.
    const rest = 0.006 + one.size * 0.75 * Math.sin(LEAN)
    const z = from.z + (one.lane - from.z) * smooth(0, 1, down), bob = 0.002 * Math.sin(one.age * 2 + one.phase)
    const y = Math.max(rest, rest + (from.y - rest) * (1 - down) + swing * 0.018 * Math.cos(rock * 2))
    mesh.position.set(x, t < 1 ? y : rest + bob, t < 1 ? z : around(x, z))
    const spin = one.turn * (loose * Math.min(one.age, one.fall) * 0.9 + one.afloat * 1.6)
    this.q.setFromEuler(this.e.set(-Math.PI / 2 + LEAN, 0, spin))
    // It shows its face while it falls, and lies down when it reaches the water.
    mesh.quaternion.slerpQuaternions(one.facing, this.q, smooth(0.5, 1, t)).multiply(this.q.setFromEuler(this.e.set(swing * 0.5 * Math.cos(rock * 1.3), swing * 0.75 * Math.cos(rock), swing * one.turn * 0.8 * one.age)))
    const gone = Math.min(smooth(END, END - 0.5, x), smooth(LONGEST, LONGEST - 3, one.age))
    mesh.scale.setScalar(Math.max(1e-5, one.size * MathUtils.lerp(1, 1.5, down) * gone))
    one.free = gone === 0
  }
}
