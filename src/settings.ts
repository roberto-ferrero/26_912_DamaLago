import { uniform } from 'three/tsl'

/** Values shared by the materials. The control panel edits them live. */
export const settings = {
  time: uniform(0),
  /** 0 while the painting blends in, 1 once the scene is alive. */
  life: uniform(1),
  wind: uniform(0.5),
  water: {
    foam: uniform(0.6),
    transparency: uniform(0.6),
    flow: uniform(0.16),
    ripples: uniform(0.5),
    refraction: uniform(0.5),
    reflection: uniform(0.7),
    glints: uniform(0.45),
    caustics: uniform(0.5)
  },
  petals: uniform(0.6),
  ophelia: { texture: uniform(0.75), float: uniform(0.5) }
}
