import { CanvasTexture, CubicInterpolant, DoubleSide, Euler, Group, MathUtils, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { texture, uniform } from 'three/tsl'
import { onWater, type Outline } from '../painting'
import { random, smooth } from '../random'
import { settings } from '../settings'
import type { N } from './materials'
import { touch } from './ripples'

/** How many can be on their way at once, and pixels of the picture of each one. */
const MOST = 12, PICTURE = 256
/** Where they are gone, well out of the frame, and seconds that any of them lasts. */
const END = 3.9, LONGEST = 90
/** Size on the river of a leaf and of a flower, against the one that they had in the capital. */
const LEAF = 0.95, FLOWER = 0.8
/** The last pass over the picture darkens it, and nothing does that to the capital: light that the gold needs, and how much more when it catches the sun. */
const GLEAM = 1.35, GLINT = 0.9
/** Afloat it leans a little towards the painter, who would hardly see it otherwise. */
const LEAN = 0.35

/**
 * The two places where they land, as an ellipse, and the ways that the river takes them from there, always the same ones: Roberto
 * drew them, clear of everything that stands in the water. All in pixels of the painting. Each way is one, and then it opens in three.
 */
const WAYS: { land: [x: number, y: number, wide: number, high: number]; joined: number; way: Outline; ends: Outline[] }[] = [
  // Behind the irises and Ophelia, and out past the end of her skirt.
  {
    land: [-383, 751, 185, 78], joined: 550,
    way: [[-603, 754], [-383, 752], [-242, 749], [-66, 741], [110, 730], [286, 727], [462, 729], [638, 725], [814, 719], [989, 737], [1165, 756], [1341, 773], [1517, 803]],
    ends: [
      [[1693, 832], [1869, 859], [2133, 871], [2397, 875], [2626, 866]],
      [[1693, 844], [1904, 900], [2221, 936], [2573, 942]],
      [[1693, 849], [1869, 898], [2045, 956], [2221, 985], [2485, 992], [2626, 980]]
    ]
  },
  // Before all of them.
  {
    land: [-365, 1207, 185, 58], joined: 300,
    way: [[-603, 1204], [-383, 1204], [-242, 1202], [-66, 1209], [110, 1214], [286, 1197], [462, 1168], [638, 1149], [814, 1146], [989, 1163], [1165, 1195], [1341, 1224]],
    ends: [
      [[1517, 1202], [1693, 1222], [1869, 1226], [2045, 1195], [2221, 1161], [2397, 1149], [2749, 1146]],
      [[1517, 1248], [1693, 1270], [1869, 1293], [2045, 1293], [2221, 1265], [2397, 1251], [2749, 1253]],
      [[1517, 1270], [1693, 1339], [1869, 1387], [2045, 1416], [2221, 1431]]
    ]
  }
]

/** For each place, how far from the painter each of its ways goes, along x. */
const LANES = WAYS.map(({ land, joined, way, ends }) => ({
  land, joined: onWater(joined, land[1]).x,
  ways: ends.map(end => {
    const points = [...way, ...end].map(([x, y]) => onWater(x, y))
    return new CubicInterpolant(new Float32Array(points.map(p => p.x)), new Float32Array(points.map(p => p.z)), 1)
  })
}))

interface One { mesh: Mesh<PlaneGeometry, MeshBasicNodeMaterial>; map: CanvasTexture; gain: { value: number }; from: Vector3; to: Vector3; facing: Quaternion; way: CubicInterpolant; joined: number; size: number; left: number; fall: number; age: number; afloat: number; phase: number; turn: number; free: boolean }

/** Golden leaves and flowers that let go of the great capital: they fall from where they were seen to the river, which takes them away. */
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
      this.ones.push({ mesh, map, gain, from: new Vector3(), to: new Vector3(), facing: new Quaternion(), way: LANES[0].ways[0], joined: 0, size: 0, left: 1, fall: 1, age: 0, afloat: 0, phase: 0, turn: 0, free: true })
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
    one.left = leaf ? LEAF : FLOWER
    const { land: [middle, line, wide, high], joined, ways } = r.pick(LANES), turn = r.range(0, 2 * Math.PI), out = Math.sqrt(r.next())
    one.to.copy(onWater(middle + wide * out * Math.cos(turn), line + high * out * Math.sin(turn)))
    one.way = r.pick(ways)
    one.joined = joined
    camera.updateWorldMatrix(true, false)
    const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld), way = new Vector3(x, y, 0.5).unproject(camera).sub(eye)
    one.from.copy(eye).addScaledVector(way, (one.to.z - eye.z) / way.z)
    camera.getWorldQuaternion(one.facing)
    const far = one.from.clone().applyMatrix4(camera.matrixWorldInverse).z
    one.size = (size * 2 * -far) / camera.projectionMatrix.elements[5]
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
      const before = one.age, wet = one.fall * 0.97
      one.age += delta
      one.afloat += delta * settings.water.flow.value * smooth(0, 1.6, one.age - one.fall)
      this.place(one)
      if (before < wet && one.age >= wet) touch(one.mesh.position.x, one.mesh.position.z, 1)
    }
  }

  private place(one: One) {
    const { mesh, from, to } = one, t = Math.min(1, one.age / one.fall), down = t ** 1.55, loose = smooth(0, 0.3, t), swing = loose * (1 - smooth(0.82, 1, t))
    // It rocks from side to side as it comes down, a little higher at each end.
    const rock = one.age * 2.6 + one.phase, x = MathUtils.lerp(from.x, to.x, down) + swing * 0.07 * (Math.sin(rock) - Math.sin(one.phase)) + one.afloat
    // Its lower edge just touches the water.
    const rest = 0.006 + one.size * one.left * 0.75 * Math.sin(LEAN)
    // From where it fell, little by little into its way, though not all of them in single file.
    const z = one.way.evaluate(x)[0] + (to.z - one.way.evaluate(to.x)[0]) * (1 - 0.94 * smooth(to.x, one.joined, x)), bob = 0.002 * Math.sin(one.age * 2 + one.phase)
    const y = Math.max(rest, rest + (from.y - rest) * (1 - down) + swing * 0.018 * Math.cos(rock * 2))
    mesh.position.set(x, t < 1 ? y : rest + bob, t < 1 ? to.z : z)
    // It is metal: now and then, as it rocks, it flashes.
    one.gain.value = GLEAM + GLINT * Math.max(0, Math.sin(one.age * 1.3 + one.phase)) ** 14
    const spin = one.turn * (loose * Math.min(one.age, one.fall) * 0.9 + one.afloat * 1.6)
    this.q.setFromEuler(this.e.set(-Math.PI / 2 + LEAN, 0, spin))
    // It shows its face while it falls, and lies down when it reaches the water.
    mesh.quaternion.slerpQuaternions(one.facing, this.q, smooth(0.5, 1, t)).multiply(this.q.setFromEuler(this.e.set(swing * 0.5 * Math.cos(rock * 1.3), swing * 0.75 * Math.cos(rock), swing * one.turn * 0.8 * one.age)))
    const gone = Math.min(smooth(END, END - 0.5, x), smooth(LONGEST, LONGEST - 3, one.age))
    mesh.scale.setScalar(Math.max(1e-5, one.size * MathUtils.lerp(1, one.left, down) * gone))
    one.free = gone === 0
  }
}
