import { Vector4 } from 'three/webgpu'
import { exp, sin, uniform, vec3 } from 'three/tsl'
import { smooth } from '../random'
import { settings } from '../settings'
import type { N } from './materials'

/** Rings at once, seconds that they last, metres per second that they open, and distance between two crests. */
const MOST = 5, LAST = 4.2, SPEED = 0.085, WAVE = 0.034

/** Where each one began, x and z; how far it has opened; and its strength now. */
const rings = Array.from({ length: MOST }, () => ({ now: uniform(new Vector4(0, 0, 0, 0)), age: LAST, strength: 0 }))

/** Something touches the water. */
export function touch(x: number, z: number, strength: number) {
  const ring = rings.reduce((a, b) => (b.age > a.age ? b : a))
  ring.age = 0
  ring.strength = strength
  ring.now.value.set(x, z, 0, 0)
}

/** They open and die out, and the current takes them along. */
export function widen(delta: number) {
  for (const ring of rings) {
    if (ring.age >= LAST) continue
    ring.age += delta
    const left = Math.max(0, 1 - ring.age / LAST), { value } = ring.now
    // At the same pace as what fell, which takes a while to get going.
    value.x += delta * settings.water.flow.value * smooth(0, 1.6, ring.age)
    value.z = ring.age * SPEED
    value.w = ring.strength * left * left * Math.min(1, ring.age * 6)
  }
}

/** At a place of the surface: the slope of all the rings, and how high the water stands. */
export function ripples(place: N): { slope: N; height: N } {
  let sum: N = vec3(0)
  for (const { now } of rings) {
    const ring = now as N, off: N = place.sub(ring.xy), far: N = off.length().max(0.001), behind: N = far.sub(ring.z)
    // A few crests, close behind the first one.
    const crest: N = sin(behind.mul((2 * Math.PI) / WAVE)).mul(exp(behind.add(WAVE * 1.1).div(WAVE * 1.5).pow(2).negate())).mul(ring.w)
    sum = sum.add(vec3(off.div(far), 1).mul(crest))
  }
  sum = sum.toVar()
  return { slope: sum.xy, height: sum.z }
}
