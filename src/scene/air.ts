import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3, Vector4 } from 'three/webgpu'
import { Fn, Loop as loop, attribute, cameraWorldMatrix, exp, float, fract, positionGeometry, sin, smoothstep, step, texture, uniform, uniformArray, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { settings } from '../settings'
import { random } from '../random'
import { noise, type N } from './materials'

const { time, mood, air } = settings
const Loop = loop as N

/** Towards the light: high on the left and a little behind the trees, where the painting opens to the sky. */
const TOWARDS = new Vector3(-0.46, 0.86, -0.22).normalize()
const sun: N = vec3(TOWARDS.x, TOWARDS.y, TOWARDS.z)
export const DAYLIGHT = vec3(1, 0.79, 0.42)

/** Beams between the boughs: where each one meets the water (x, z), radius in metres and strength. */
const BEAMS = [
  [-1.32, -0.55, 0.05, 0.7], [-1.14, -0.42, 0.1, 0.8], [-0.62, -0.78, 0.035, 0.75], [-0.42, -0.6, 0.075, 1], [-0.27, -0.72, 0.025, 0.8],
  [0.06, -0.36, 0.06, 0.9], [0.2, -0.48, 0.11, 1], [0.42, -0.3, 0.03, 0.8], [0.58, -0.52, 0.065, 0.9], [0.98, -0.2, 0.09, 0.75], [1.2, -0.4, 0.035, 0.8], [1.62, -0.3, 0.08, 0.7]
]
const spots: N = uniformArray(BEAMS.map(([x, z, radius, strength]) => new Vector4(x, z, radius, strength)))
/** The boughs that sway above open and close them. */
const open = (i: N): N => sin(time.mul(0.23).add(float(i).mul(2.4))).mul(0.3).add(sin(time.mul(0.71).add(float(i).mul(4.1))).mul(0.16).mul(settings.wind)).add(0.66)

/** Light of the beams at a point of the air or of a thing. */
export const lit: N = (Fn as N)(([p]: N[]) => {
  const sum: N = float(0).toVar()
  Loop(BEAMS.length, ({ i }: N) => {
    const beam: N = spots.element(i).toVar(), off: N = p.sub(vec3(beam.x, 0, beam.y)).toVar()
    const away: N = off.sub(sun.mul(off.dot(sun))).length().div(beam.z)
    sum.addAssign(smoothstep(1.25, 0.3, away).mul(beam.w).mul(open(i)))
  })
  return sum
})

/** Light that the beams add along a line of sight of a given length. Solved exactly, so they have no grain. */
export const beams: N = (Fn as N)(([from, ray, reach]: N[]) => {
  const sum: N = float(0).toVar(), long: N = ray.length().toVar(), way: N = ray.div(long).toVar()
  const between: N = way.dot(sun).toVar(), across: N = between.mul(between).oneMinus().max(0.02).toVar()
  Loop(BEAMS.length, ({ i }: N) => {
    const beam: N = spots.element(i).toVar(), off: N = from.sub(vec3(beam.x, 0, beam.y)).toVar()
    // Where the line of sight passes closest to the axis of the beam, and how far from it.
    const t: N = between.mul(off.dot(sun)).sub(off.dot(way)).div(across).toVar()
    const near: N = off.add(way.mul(t)).toVar(), up: N = near.dot(sun).toVar()
    const away: N = near.sub(sun.mul(up)).length().div(beam.z).toVar()
    const dust: N = (texture(noise, vec2(up.mul(0.35).sub(time.mul(0.006)), float(i).mul(0.17).add(away.mul(0.04)))) as N).level(0).b
    const seen: N = smoothstep(beam.z.negate(), beam.z, reach.mul(long).sub(t)).mul(step(0, t))
    sum.addAssign(smoothstep(1.1, 0.1, away).mul(beam.w).mul(open(i)).mul(seen).mul(dust.mul(1.3).add(0.35)).mul(smoothstep(-0.1, 1.1, up).mul(0.65).add(0.35)).mul(beam.z.mul(4).add(0.62)))
  })
  return sum
})

/** Damp air that lies over the water and gathers towards the far bank. */
export function mist(p: N): N {
  const drifting: N = (texture(noise, p.xz.mul(vec2(0.28, 0.5)).sub(vec2(path.x.mul(0.28), time.mul(0.004)))) as N).level(0).b
  return exp(p.y.max(0).mul(-3.2)).mul(smoothstep(0.3, 0.68, drifting)).mul(smoothstep(1.1, -0.9, p.z).mul(0.85).add(0.15)) as N
}

/** Way travelled by the air. It is accumulated, so that changing the wind never makes anything jump. */
const path: N = uniform(new Vector3())
let before = 0
export function blow(now: number) {
  const delta = Math.max(0, now - before), wind = settings.wind.value
  before = now
  const gust = 0.55 + 0.45 * Math.sin(now * 0.31) * Math.sin(now * 0.13 + 1) + 0.25 * Math.sin(now * 0.9)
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
