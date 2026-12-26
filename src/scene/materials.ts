import { Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial, RGBAFormat, RepeatWrapping, UnsignedByteType, Vector3 } from 'three/webgpu'
import { attribute, cameraPosition, cross, exp, float, max, mix, normalWorld, positionLocal, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'
import { settings } from '../settings'
import { random } from '../random'

/* TSL's generic types get in the way of composing small helpers. */
export type N = any

const { time, life, wind, water } = settings
export const LIGHT = new Vector3(-0.35, 0.85, 0.4).normalize()
export const light = vec3(LIGHT.x, LIGHT.y, LIGHT.z)
export const deepWater = uniform(new Color('#120d0c'))

/** Tileable noise. RG: slope, B: height, A: long streaks. */
function buildNoise(size = 256) {
  const r = random(7)
  const layer = (cx: number, cy: number) => {
    const grid = Float32Array.from({ length: cx * cy }, () => r.next())
    return (u: number, v: number) => {
      const x = u * cx, y = v * cy, x0 = Math.floor(x), y0 = Math.floor(y)
      const fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
      const g = (i: number, j: number) => grid[((j + cy) % cy) * cx + ((i + cx) % cx)]
      return (g(x0, y0) * (1 - sx) + g(x0 + 1, y0) * sx) * (1 - sy) + (g(x0, y0 + 1) * (1 - sx) + g(x0 + 1, y0 + 1) * sx) * sy
    }
  }
  const octaves = [4, 8, 16, 32].map(n => layer(n, n))
  const streaks = [layer(3, 40), layer(6, 80)]
  const height = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    height[y * size + x] = octaves.reduce((sum, o, i) => sum + o(x / size, y / size) * [0.5, 0.27, 0.15, 0.08][i], 0)
  }
  const bytes = new Uint8Array(size * size * 4)
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = 4 * (y * size + x)
    bytes[i] = byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * 7)
    bytes[i + 1] = byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * 7)
    bytes[i + 2] = byte(at(x, y))
    bytes[i + 3] = byte(streaks[0](x / size, y / size) * 0.6 + streaks[1](x / size, y / size) * 0.4)
  }
  const map = new DataTexture(bytes, size, size, RGBAFormat, UnsignedByteType)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
export const noise = buildNoise()

/** Distance travelled by the current, in metres. It runs towards +x. */
export const drift = time.mul(water.flow)

/**
 * Colour seen through the water: every submerged material fades to the deep tone
 * with the length of the path through it. The transparency slider drives this.
 */
export function submerged(color: N): N {
  const below = max(positionWorld.y.negate(), 0)
  const view = cameraPosition.sub(positionWorld).normalize()
  const path = below.div(max(view.y, 0.2))
  const murk = float(1).sub(water.transparency)
  const density = murk.mul(murk).mul(16).add(0.25)
  const p = positionWorld.xz
  const a = texture(noise, p.mul(vec2(1.3, 2.1)).sub(vec2(drift.mul(1.3), 0))).b
  const b = texture(noise, p.mul(vec2(1.9, 1.5)).sub(vec2(drift.mul(1.05), 0.4))).b
  const web = float(1).sub(a.sub(b).abs().mul(9)).clamp(0, 1).pow(3)
  const lit = color.mul(web.mul(water.caustics).mul(1.6).mul(smoothstep(0, 0.12, below)).add(1))
  const filter: N = exp(vec3(0.85, 0.95, 1.25).mul(path).mul(density).negate())
  return (mix as N)(deepWater, lit, filter)
}

/**
 * The river lifts and rocks whatever floats on it. Everything that belongs to Ophelia goes
 * through this one wave, so head, neck, back and dress follow each other without coming apart.
 */
export function swell(p: N = positionLocal): N {
  const lift = sin(p.x.mul(3.6).sub(time.mul(1.5))).mul(0.015).add(sin(p.x.mul(8.5).add(p.z.mul(4)).sub(time.mul(2.5))).mul(0.005))
  const drag = sin(p.x.mul(2.7).sub(time.mul(1.05)).add(0.7)).mul(0.02)
  return p.add(vec3(0, lift, drag).mul(life).mul(settings.ophelia.float))
}

/** A slow gust that crosses the bank: its strength at a point, and how far it carries a branch there. */
function gust(at: N, strength: number) {
  const force: N = sin(time.mul(0.6).sub(at.x.mul(1.1)).add(at.y.mul(0.6))).mul(0.5).add(0.5)
  const branch: N = sin(time.mul(1.15).add(at.x.mul(1.7)).add(at.z.mul(2.1))).mul(force.mul(0.8).add(0.3)).mul(strength).mul(smoothstep(-0.1, 0.5, at.y))
  return { force, carried: vec3(branch, branch.mul(0.25), branch.mul(0.4)) as N }
}

/** Wind on branches and stems: they follow the leaves that they carry. */
export const breeze = (strength: number): N => positionLocal.add(gust(positionLocal, strength).carried.mul(wind).mul(life))

/**
 * Wind on leaves and flowers placed with `instances`. The gust moves whole branches
 * together, while each leaf turns around its own stem with its own rhythm.
 */
export function flutter(strength: number, turn = 0.3): N {
  const root: N = attribute('root', 'vec4'), phase = root.w.mul(6.283), own = positionLocal.sub(root.xyz)
  const { force, carried } = gust(root, strength)
  const twist = vec3(sin(time.mul(1.9).add(phase)), sin(time.mul(1.3).add(phase.mul(3))).mul(0.6), sin(time.mul(2.4).add(phase.mul(5)))).mul(force.mul(0.8).add(0.25)).mul(turn)
  return positionLocal.add(carried.add(cross(twist, own)).mul(wind).mul(life))
}

/** Sway for anything that grows; `reach` limits it near the roots. */
export function sway(strength: number, reach: N = float(1)): N {
  const p = positionLocal
  const gust = sin(time.mul(0.55).add(p.x.mul(0.7))).mul(0.5).add(0.75)
  const slow = sin(time.mul(1.25).add(p.x.mul(1.9)).add(p.z.mul(2.3)))
  const fast = sin(time.mul(3.1).add(p.x.mul(11)).add(p.y.mul(7))).mul(0.35)
  const amount: N = slow.add(fast).mul(gust).mul(wind).mul(life).mul(strength).mul(reach)
  return p.add(vec3(amount, amount.mul(0.25), amount.mul(0.4)))
}

/** Matte material whose vertex or instance colours already hold painted light. */
export function painted({ position, contrast = 0.3, tint, grain = 0 }: { position?: N; contrast?: number; tint?: N; grain?: number } = {}) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide })
  const shade: N = normalWorld.dot(light).abs().mul(contrast).add(1 - contrast * 0.6)
  // Bark and earth: the noise runs in all three axes, so that slopes are not smeared.
  const rough: N = texture(noise, positionLocal.xy.mul(vec2(2.2, 5))).b.add(texture(noise, positionLocal.zy.mul(vec2(7, 13))).b).sub(1).mul(grain).add(1)
  material.colorNode = (tint ?? vec3(1)).mul(shade.mul(rough))
  if (position) material.positionNode = position
  return material
}

/** Same as `painted`, but it also fades with depth below the water. */
export function wet(color: N, position?: N) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide })
  material.colorNode = submerged(color)
  if (position) material.positionNode = position
  return material
}
