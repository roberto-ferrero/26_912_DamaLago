import { Group, MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { PAINTING, REST, restCamera } from './painting'

export const view = { free: false, locked: false, yaw: 10, up: 6, down: 3, softness: 1.6 }

/** Soft centre and eased ends, as in Storm over the Black Sea. */
const shape = (v: number) => {
  const t = MathUtils.clamp((Math.abs(v) - 0.08) / 0.92, 0, 1)
  return Math.sign(v) * t * t * t * (4 - 3 * t)
}

/**
 * The camera orbits a pivot by Ophelia. With no rotation it stands exactly
 * where the painting was seen from.
 */
export class CameraRig {
  readonly root = new Group()
  readonly camera: PerspectiveCamera = restCamera()
  /** Where the camera is heading: it follows the pointer, and the camera follows it. */
  private lead = { yaw: 0, pitch: 0 }
  private x = 0
  private y = 0
  private yaw = 0
  private pitch = 0

  constructor() {
    const pivot = new Vector3(0.05, 0.05, -0.1)
    this.root.position.copy(pivot)
    this.root.rotation.order = 'YXZ'
    this.camera.position.sub(pivot)
    this.root.add(this.camera)
  }

  /** Pointer position over the scene, both axes from -1 to 1. */
  aim(x: number, y: number) {
    this.x = shape(MathUtils.clamp(x, -1, 1))
    this.y = shape(MathUtils.clamp(y, -1, 1))
  }

  set(yaw: number, pitch: number) {
    this.lead = { yaw, pitch }
    this.yaw = yaw
    this.pitch = pitch
    this.apply()
  }

  step(delta: number) {
    const x = view.locked ? 0 : this.x, y = view.locked ? 0 : this.y
    // Damped twice, so that it neither starts nor stops at once. The exact solution of both
    // steps does not depend on the frame rate.
    const k = 2 / view.softness, e = Math.exp(-k * delta), { lead } = this
    const ease = (axis: 'yaw' | 'pitch', aim: number) => {
      const near = lead[axis] - aim, off = this[axis] - aim
      lead[axis] = aim + near * e
      this[axis] = aim + (off + near * k * delta) * e
      if (aim === 0 && Math.abs(this[axis]) < 1e-4 && Math.abs(lead[axis]) < 1e-4) this[axis] = lead[axis] = 0
    }
    ease('yaw', x * view.yaw)
    ease('pitch', y * (y > 0 ? view.up : view.down))
    this.apply()
  }

  private apply() {
    this.root.rotation.set(-MathUtils.degToRad(this.pitch), MathUtils.degToRad(this.yaw), 0)
  }

  /** Keeps the whole painting in view: it fills the height, or the width on narrow screens. */
  resize(aspect: number) {
    const half = Math.tan(MathUtils.degToRad(REST.fov / 2)) * Math.max(1, PAINTING.aspect / aspect)
    this.camera.fov = MathUtils.radToDeg(2 * Math.atan(half))
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }
}

/** Camera that leaves the painter's viewpoint to walk around the set, and comes back to it. */
export class FreeCamera {
  readonly camera = new PerspectiveCamera(30, 1, 0.02, 60)
  private controls: OrbitControls
  private from = new Vector3()
  private turned = new Quaternion()
  /** What remains of the way back, from 1 to 0. */
  private back = 0

  constructor(private rig: CameraRig, canvas: HTMLCanvasElement) {
    this.controls = new OrbitControls(this.camera, canvas)
    Object.assign(this.controls, { enabled: false, enableDamping: true, dampingFactor: 0.08, zoomToCursor: true, minDistance: 0.08, maxDistance: 9, rotateSpeed: 0.7, zoomSpeed: 0.8 })
  }

  /** It starts from the current view, turning around Ophelia. */
  enter() {
    const { camera } = this.rig
    view.free = true
    this.resize()
    if (!this.back) camera.matrixWorld.decompose(this.camera.position, this.camera.quaternion, this.camera.scale)
    this.back = 0
    const ahead = this.camera.getWorldDirection(new Vector3())
    this.controls.target.copy(this.camera.position).addScaledVector(ahead, this.camera.position.distanceTo(this.rig.root.position))
    this.controls.enabled = true
    this.controls.update()
    this.rig.aim(0, 0)
  }

  leave() {
    view.free = false
    this.controls.enabled = false
    this.from.copy(this.camera.position)
    this.turned.copy(this.camera.quaternion)
    this.back = 1
  }

  resize() {
    const { fov, aspect } = this.rig.camera
    Object.assign(this.camera, { fov, aspect })
    this.camera.updateProjectionMatrix()
  }

  /** Camera to draw this frame with. */
  step(delta: number) {
    if (view.free) {
      this.controls.update(delta)
      return this.camera
    }
    this.back = Math.max(0, this.back - delta / 1.3)
    if (!this.back) return this.rig.camera
    const home = new Vector3(), facing = new Quaternion(), t = MathUtils.smootherstep(this.back, 0, 1)
    this.rig.root.updateWorldMatrix(true, true)
    this.rig.camera.matrixWorld.decompose(home, facing, new Vector3())
    this.camera.position.lerpVectors(home, this.from, t)
    this.camera.quaternion.slerpQuaternions(facing, this.turned, t)
    return this.camera
  }
}
