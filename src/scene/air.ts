import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu'
import { Fn, Loop as loop, attribute, cameraWorldMatrix, exp, float, fract, mix, positionGeometry, sin, smoothstep, step, texture, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { settings } from '../settings'
import { random } from '../random'
import { noise, type N } from './materials'

const { time, mood, air } = settings
const Loop = loop as N

/** Where the light breaks through the canopy: above the frame, left of the gap that the painting opens to the sky. */
const GAP = [-0.62, 2.15]
export const DAYLIGHT = vec3(1, 0.86, 0.56)

/** Way travelled by the air. It is accumulated, so that changing the wind never makes anything jump. */
const path: N = uniform(new Vector3())
/** Swing of the canopy, as an angle seen from the gap: heavy boughs, branches and twigs, each at its own pace. */
const sway: N = uniform(new Vector3())

/**
 * Light that the leaves let through to a point of the air. It fans out from the gap: broad shafts made of finer
 * ones, which lose their edges and their strength on the way down, as the shadow of a leaf does.
 */
export const lit: N = (Fn as N)(([p]: N[]) => {
  const sample = (u: N, v: N): N => (texture(noise, vec2(u, v)) as N).level(0).b
  const off: N = p.xy.sub(vec2(GAP[0], GAP[1])).toVar(), down: N = off.length().toVar(), fan: N = off.x.div(off.y.negate().max(0.08)).atan().toVar()
  // Three layers of canopy, one above the other. As each one swings by itself, the gaps between them open, close,
  // split and lean; and neighbouring branches do not swing all at once.
  const own: N = sin(fan.mul(9).add(time.mul(0.83))).mul(0.5).add(sin(fan.mul(17).sub(time.mul(1.37))).mul(0.3)).mul(settings.wind).toVar()
  const broad: N = smoothstep(0.38, 0.6, sample(fan.add(sway.x).add(own.mul(0.016)).mul(0.9).add(0.31), p.z.mul(0.05).add(time.mul(0.0045))))
  const middle: N = smoothstep(0.4, 0.62, sample(fan.add(sway.y).sub(own.mul(0.026)).mul(2.4), p.z.mul(0.07).add(0.43).add(time.mul(0.0035))))
  const fine: N = smoothstep(0.36, 0.64, sample(fan.add(sway.z).add(own.mul(0.022)).mul(6.5), p.z.mul(0.1).add(0.77).add(time.mul(0.008))))
  const soft: N = smoothstep(0.7, 2.3, down)
  const shafts: N = broad.mul(mix(middle, float(0.5), soft.mul(0.25)).mul(0.75).add(mix(fine, float(0.5), soft.mul(0.8)).mul(0.25)))
  return shafts.mul(exp(down.sub(0.8).max(0).mul(-0.85))).mul(smoothstep(1.05, 0.45, fan.abs())).mul(smoothstep(1.3, 0.5, p.z)).mul(1.9)
})

/** Light that the lit dust adds along a line of sight of a given length (`ray` is one metre deep). */
const SHEETS = 6, FAR = -0.95, CLOSE = -0.1
export const beams: N = (Fn as N)(([from, ray, reach]: N[]) => {
  const sum: N = float(0).toVar()
  Loop(SHEETS, ({ i }: N) => {
    const z: N = float(i).add(0.5).div(SHEETS).mul(CLOSE - FAR).add(FAR), t: N = z.sub(from.z).div(ray.z.min(-0.05)).toVar()
    const p: N = from.add(ray.mul(t)).toVar()
    const dust: N = (texture(noise, p.xy.mul(vec2(0.5, 0.8)).add(vec2(path.x.mul(-0.5).add(z), z.mul(0.7)))) as N).level(0).b
    // The dust thins out before it reaches things, so that nothing cuts a shaft with an edge.
    sum.addAssign(lit(p).mul(smoothstep(0, 0.45, reach.sub(t))).mul(smoothstep(0.3, 0.75, dust).mul(0.9).add(0.35)).mul(smoothstep(-0.05, 0.3, p.y)).mul(step(0.2, t)))
  })
  return sum.div(SHEETS)
})

/** Damp air that lies over the water and gathers towards the far bank. */
export function mist(p: N): N {
  const drifting: N = (texture(noise, p.xz.mul(vec2(0.28, 0.5)).sub(vec2(path.x.mul(0.28), time.mul(0.004)))) as N).level(0).b
  return exp(p.y.max(0).mul(-3.2)).mul(smoothstep(0.3, 0.68, drifting)).mul(smoothstep(1.1, -0.9, p.z).mul(0.85).add(0.15)) as N
}

let before = 0
export function blow(now: number) {
  const delta = Math.max(0, now - before), wind = settings.wind.value
  before = now
  const gust = 0.55 + 0.45 * Math.sin(now * 0.31) * Math.sin(now * 0.13 + 1) + 0.25 * Math.sin(now * 0.9)
  // A bough bends with the gust and swings back past its place; the lighter the branch, the quicker.
  const swing = (pace: number, phase: number) => Math.sin(now * pace + phase) + 0.45 * Math.sin(now * pace * 1.73 + phase * 2.1)
  ;(sway.value as Vector3).set(0.026 * swing(0.55, 0), 0.034 * swing(0.85, 1.9), 0.03 * swing(1.6, 4.2)).multiplyScalar(wind * (0.55 + 0.45 * gust))
  const at = path.value as Vector3
  at.x += delta * (0.012 + 0.2 * wind * gust)
  at.y += delta * (-0.006 + 0.03 * wind * Math.sin(now * 0.47))
  at.z += delta * 0.05 * wind * Math.sin(now * 0.23)
}

const GRAINS = 420, LOW = [-2, 0.015, -1.15], SIZE = [4, 1.35, 2.9]

/** Pollen and down afloat in the air, brighter where it crosses a beam. */
export function pollen() {
  const r = random(505), plane = new PlaneGeometry(1, 1), g = new InstancedBufferGeometry()
  g.index = plane.index
  g.setAttribute('position', plane.getAttribute('position'))
  g.setAttribute('uv', plane.getAttribute('uv'))
  g.setAttribute('seed', new InstancedBufferAttribute(Float32Array.from({ length: GRAINS * 4 }, () => r.next()), 4))
  g.instanceCount = GRAINS
  const world: N = cameraWorldMatrix, corner: N = positionGeometry
  const seed: N = attribute('seed', 'vec4'), own: N = seed.w, low: N = vec3(LOW[0], LOW[1], LOW[2]), size: N = vec3(SIZE[0], SIZE[1], SIZE[2])
  // Light grains are carried further than heavy ones. What leaves on one side comes back on the other.
  const share: N = fract(seed.xyz.add(path.mul(own.mul(0.7).add(0.5)).div(size)))
  const turn = own.mul(40), swirl = settings.wind.mul(0.7).add(0.3)
  const wobble: N = vec3(sin(time.mul(0.7).add(turn)), sin(time.mul(0.9).add(turn.mul(1.7))), sin(time.mul(0.6).add(turn.mul(2.3))))
  const centre: N = low.add((share.mul(size) as N).add(wobble.mul(vec3(0.03, 0.022, 0.03)).mul(swirl)))
  const edges: N = share.sub(0.5).abs().mul(2)
  const within = smoothstep(1, 0.86, edges.x).mul(smoothstep(1, 0.86, edges.y)).mul(smoothstep(1, 0.86, edges.z))
  const width = own.mul(own).mul(0.006).add(0.004)
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  material.positionNode = centre.add(world.mul(vec4(corner.xy.mul(width), 0, 0)).xyz)
  const glow = varying(lit(centre).mul(1.2).add(0.62).mul(within))
  const away: N = uv().sub(0.5).length().mul(2)
  material.maskNode = away.lessThan(1)
  material.colorNode = vec3(1, 0.93, 0.68)
  material.opacityNode = (smoothstep(1, 0.1, away) as N).mul(glow).mul(mood).mul(air.pollen).clamp(0, 1).mul(float(0.95))
  const mesh = new Mesh(g, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  mesh.name = 'pollen'
  return mesh
}
