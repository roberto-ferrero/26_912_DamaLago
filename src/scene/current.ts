import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three/webgpu'
import { inside, onWater, type Outline } from '../painting'
import { smooth } from '../random'
import { SKIRT } from './ophelia'
import { torsoSpan } from './torso'

/** Area of the river around Ophelia that is solved, in metres, and its grid. */
export const FIELD = { x: -2.6, z: -1.35, width: 6.2, depth: 2.8 }
const W = 288, H = 130, CELL_X = FIELD.width / (W - 1), CELL_Z = FIELD.depth / (H - 1)

/** Cells covered by her body where it crosses the surface, on the grid or on one several times finer. */
function obstacle(fine = 1) {
  const wide = W * fine, solid = new Uint8Array(wide * H * fine)
  const skirt: Outline = SKIRT.map(([x, y]) => {
    const p = onWater(1400 + (x - 1400) * 0.93, 985 + (y - 985) * 0.93)
    return [p.x, p.z]
  })
  const span = torsoSpan(), discs = [[-0.663, -0.337, 0.085], [-0.6, -0.31, 0.07], [-0.54, -0.29, 0.06]]
  const hand = onWater(925, 812), other = onWater(700, 1000)
  discs.push([hand.x, hand.z, 0.03], [other.x, other.z, 0.05])
  for (let j = 0; j < H * fine; j++) for (let i = 0; i < wide; i++) {
    const x = FIELD.x + (i / fine) * CELL_X, z = FIELD.z + (j / fine) * CELL_Z
    let hit = inside(skirt, x, z) || discs.some(([cx, cz, radius]) => (x - cx) ** 2 + (z - cz) ** 2 < radius * radius)
    for (let k = 0; !hit && k < span.length - 1; k++) {
      const [xa, na, fa] = span[k], [xb, nb, fb] = span[k + 1]
      if (x < xa || x >= xb) continue
      const t = (x - xa) / (xb - xa)
      hit = z < na + (nb - na) * t && z > fa + (fb - fa) * t
    }
    if (hit) solid[j * wide + i] = 1
  }
  return solid
}

/** Potential flow: successive over-relaxation, with the body as a wall. */
function relax(f: Float32Array, solid: Uint8Array, wall: number | undefined, rounds: number) {
  const across = 1 / CELL_X ** 2, along = 1 / CELL_Z ** 2
  for (let n = 0; n < rounds; n++) for (let j = 0; j < H; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i
    if (solid[k] || (wall !== undefined && (j === 0 || j === H - 1))) continue
    let sum = 0, weight = 0
    const take = (m: number, w: number) => {
      if (solid[m] && wall === undefined) return
      sum += f[m] * w
      weight += w
    }
    take(k - 1, across)
    take(k + 1, across)
    if (j > 0) take(k - W, along)
    if (j < H - 1) take(k + W, along)
    if (weight) f[k] += 1.88 * (sum / weight - f[k])
  }
}

/** Carries the values next to the body into it, so that reading between cells never mixes both sides. */
function extend(f: Float32Array, solid: Uint8Array) {
  const known = Uint8Array.from(solid, s => (s ? 0 : 1))
  for (let n = 0; n < 6; n++) {
    const before = known.slice()
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const k = j * W + i
      if (before[k]) continue
      const near = [k - 1, k + 1, k - W, k + W].filter(m => before[m])
      if (!near.length) continue
      f[k] = near.reduce((sum, m) => sum + f[m], 0) / near.length
      known[k] = 1
    }
  }
}

/** Distance to the body in metres, measured on a finer grid to keep its outline smooth. */
function distances() {
  const fine = 3, solid = obstacle(fine), WIDE = W * fine, HIGH = H * fine, STEP_X = CELL_X / fine, STEP_Z = CELL_Z / fine
  const d = Float32Array.from(solid, s => (s ? 0 : 9)), slant = Math.hypot(STEP_X, STEP_Z)
  const pass = (from: number, to: number, step: number) => {
    for (let j = from; j !== to; j += step) for (let n = 0; n < WIDE; n++) {
      const i = step > 0 ? n : WIDE - 1 - n, k = j * WIDE + i, row = j - step >= 0 && j - step < HIGH, back = i - step >= 0 && i - step < WIDE, on = i + step >= 0 && i + step < WIDE
      let best = d[k]
      if (back) best = Math.min(best, d[k - step] + STEP_X)
      if (row) best = Math.min(best, d[k - step * WIDE] + STEP_Z)
      if (row && back) best = Math.min(best, d[k - step * WIDE - step] + slant)
      if (row && on) best = Math.min(best, d[k - step * WIDE + step] + slant)
      d[k] = best
    }
  }
  pass(0, HIGH, 1)
  pass(HIGH - 1, -1, -1)
  return Float32Array.from({ length: W * H }, (_, k) => d[Math.floor(k / W) * fine * WIDE + (k % W) * fine])
}

function blur(f: Float32Array) {
  const out = f.slice()
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i
    out[k] = f[k] * 0.4 + (f[k - 1] + f[k + 1]) * 0.1 + (f[k - W] + f[k + W]) * 0.2
  }
  return out
}

/**
 * The current around her, solved once. RG: offsets that turn a position into coordinates
 * which follow the streamlines, B: foam shed by the body and carried downstream, A: distance to her.
 */
export function currentTexture() {
  const solid = obstacle(), stream = new Float32Array(W * H), potential = new Float32Array(W * H)
  let sum = 0, cells = 0
  for (let k = 0; k < W * H; k++) {
    potential[k] = FIELD.x + (k % W) * CELL_X
    stream[k] = FIELD.z + Math.floor(k / W) * CELL_Z
    if (solid[k]) { sum += stream[k]; cells++ }
  }
  const middle = sum / cells
  for (let k = 0; k < W * H; k++) if (solid[k]) stream[k] = middle
  relax(stream, solid, middle, 320)
  relax(potential, solid, undefined, 320)
  let distance = distances()
  for (let n = 0; n < 3; n++) distance = blur(distance)

  // Foam rises where the current meets or leaves the body, and drifts away along the streamlines.
  const source = new Float32Array(W * H), u = new Float32Array(W * H), w = new Float32Array(W * H)
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i
    if (solid[k]) continue
    const a = (stream[k + W] - stream[k - W]) / (2 * CELL_Z), b = -(stream[k + 1] - stream[k - 1]) / (2 * CELL_X), speed = Math.hypot(a, b) + 0.05
    u[k] = a / speed
    w[k] = b / speed
    const facing = (distance[k + 1] - distance[k - 1]) / (2 * CELL_X)
    source[k] = smooth(0.075, 0.015, distance[k]) * (0.22 + 0.7 * Math.max(0, -facing) + 0.95 * Math.max(0, facing))
  }
  let foam = source.slice()
  const step = 0.9 * CELL_X, keep = Math.exp(-step / 1.5)
  for (let n = 0; n < 260; n++) {
    const next = new Float32Array(W * H)
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const k = j * W + i
      if (solid[k]) continue
      const x = Math.max(0, i - (u[k] * step) / CELL_X), y = Math.max(0, Math.min(H - 1.001, j - (w[k] * step) / CELL_Z))
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, m = yi * W + xi
      const carried = (foam[m] * (1 - fx) + foam[m + 1] * fx) * (1 - fy) + (foam[m + W] * (1 - fx) + foam[m + W + 1] * fx) * fy
      next[k] = Math.max(source[k], carried * keep)
    }
    foam = n % 9 === 8 ? blur(next) : next
  }

  for (const f of [potential, stream, foam]) extend(f, solid)

  const data = new Uint16Array(W * H * 4)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, edge = smooth(0, 14, Math.min(i, W - 1 - i)) * smooth(0, 14, Math.min(j, H - 1 - j))
    const values = [(potential[k] - FIELD.x - i * CELL_X) * edge, (stream[k] - FIELD.z - j * CELL_Z) * edge, Math.min(1, foam[k]) * edge, Math.min(1, distance[k])]
    values.forEach((value, c) => { data[4 * k + c] = DataUtils.toHalfFloat(value) })
  }
  const map = new DataTexture(data, W, H, RGBAFormat, HalfFloatType)
  map.minFilter = map.magFilter = LinearFilter
  map.wrapS = map.wrapT = ClampToEdgeWrapping
  map.needsUpdate = true
  return map
}
