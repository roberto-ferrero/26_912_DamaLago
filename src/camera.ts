import { Group, MathUtils, PerspectiveCamera, Vector3 } from 'three/webgpu'
import { PAINTING, REST, restCamera } from './painting'

export const view = { locked: false, yaw: 10, up: 6, down: 3 }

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
    this.yaw = yaw
    this.pitch = pitch
    this.apply()
  }

  step(delta: number) {
    const x = view.locked ? 0 : this.x, y = view.locked ? 0 : this.y
    this.yaw = MathUtils.damp(this.yaw, x * view.yaw, 2.4, delta)
    this.pitch = MathUtils.damp(this.pitch, y * (y > 0 ? view.up : view.down), 2.4, delta)
    if (Math.abs(this.yaw) < 1e-4 && x === 0) this.yaw = 0
    if (Math.abs(this.pitch) < 1e-4 && y === 0) this.pitch = 0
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
