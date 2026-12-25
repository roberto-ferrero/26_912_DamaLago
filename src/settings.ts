import { uniform } from 'three/tsl'

/** Values shared by the materials. The control panel edits them live. */
export const settings = {
  time: uniform(0),
  /** 0 while the painting blends in, 1 once the scene is alive. */
  life: uniform(1),
  /** 0 until the frame has opened; then light, pollen and dragonflies come in. */
  mood: uniform(0),
  wind: uniform(0.5),
  water: {
    foam: uniform(0.15),
    transparency: uniform(0.6),
    flow: uniform(0.16),
    ripples: uniform(0.5),
    refraction: uniform(0.5),
    reflection: uniform(0.7),
    glints: uniform(0.15),
    caustics: uniform(0)
  },
  petals: uniform(0.6),
  air: { rays: uniform(0.22), haze: uniform(0.54), pollen: uniform(0.06) },
  /** Brushwork: overall amount, size and relief, and share of each part of the picture. The water goes apart. */
  strokes: {
    amount: uniform(1), size: uniform(2), relief: uniform(0.8),
    irises: uniform(2), plants: uniform(1.09), flowers: uniform(1.93), ophelia: uniform(0.4),
    water: { amount: uniform(0.78), size: uniform(2), length: uniform(1.2), relief: uniform(1), variation: uniform(0.41) }
  },
  ophelia: { texture: uniform(1), float: uniform(0.5) },
  /** Last pass over the finished picture; 1 leaves it as it is. */
  grade: { brightness: uniform(0.6), contrast: uniform(1.37) }
}

/** How fast the scene lives: 1 is real time. The pointer and the camera keep their own pace. */
export const tempo = { speed: 1, now: 1 }
