import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type Material } from 'three/webgpu'
import { REST } from '../painting'
import { crowd } from './crowds'

/** One geometry with all the parts. It remembers where the vertices and the indices of each one end. */
export const merge = (parts: BufferGeometry[]) => {
  const position: number[] = [], color: number[] = [], normal: number[] = [], index: number[] = []
  const ends = { vertex: [] as number[], index: [] as number[] }
  let offset = 0
  for (const g of parts) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color')
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i))
      normal.push(n.getX(i), n.getY(i), n.getZ(i))
      color.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1)
    }
    const idx = g.getIndex()
    if (idx) for (let i = 0; i < idx.count; i++) index.push(idx.getX(i) + offset)
    else for (let i = 0; i < p.count; i++) index.push(i + offset)
    offset += p.count
    ends.vertex.push(offset)
    ends.index.push(index.length)
  }
  const g = build(position, index, color, normal)
  g.userData.ends = ends
  return g
}

export function build(position: number[], index: number[], color?: number[], normal?: number[], uv?: number[]) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  if (color) g.setAttribute('color', new Float32BufferAttribute(color, 3))
  if (uv) g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  if (normal) g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  else g.computeVertexNormals()
  return g
}

/** Leaf along +y, 1 unit long, folded along its midrib. */
export function leaf(width: number, belly = 0.45, bend = 0.12) {
  const w = width / 2
  return build(
    [0, 0, 0, -w * 0.8, belly * 0.55, bend * 0.5, w * 0.8, belly * 0.55, bend * 0.5, 0, belly * 0.6, 0, -w, belly, bend * 0.6, w, belly, bend * 0.6, 0, 1, -bend],
    [0, 3, 1, 0, 2, 3, 1, 3, 4, 3, 2, 5, 4, 3, 6, 3, 5, 6]
  )
}

/** Tube through points with a radius and a colour at each of them. */
export function tube(points: Vector3[], radius: (t: number) => number, color: (p: Vector3, t: number) => Color, sides = 6) {
  const position: number[] = [], colors: number[] = [], index: number[] = []
  const tangent = new Vector3(), side = new Vector3(), up = new Vector3(), v = new Vector3()
  const count = points.length
  points.forEach((p, i) => {
    tangent.subVectors(points[Math.min(count - 1, i + 1)], points[Math.max(0, i - 1)]).normalize()
    side.crossVectors(tangent, Math.abs(tangent.y) > 0.9 ? v.set(1, 0, 0) : v.set(0, 1, 0)).normalize()
    up.crossVectors(side, tangent)
    const t = i / (count - 1), r = radius(t)
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2
      v.copy(p).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r)
      position.push(v.x, v.y, v.z)
      const c = color(v, t)
      colors.push(c.r, c.g, c.b)
      if (i < count - 1) {
        const a0 = i * sides + s, a1 = i * sides + ((s + 1) % sides)
        index.push(a0, a0 + sides, a1, a1, a0 + sides, a1 + sides)
      }
    }
  })
  return build(position, index, colors)
}

export interface Placement { position: Vector3; rotation: Quaternion; scale: number | Vector3; color: Color }

/** Copies kept by `instances`, to build shorter lists from them. */
export const placements = new WeakMap<InstancedMesh, Placement[]>()

/**
 * Copies of a geometry. Each one also knows where it is attached and has a phase of its own (`root`).
 * The closest ones to the painter go first, so that they hide the rest before it is shaded.
 * Those of a named list that nobody could see are left for the free camera.
 */
export function instances(geometry: BufferGeometry, material: Material, all: Placement[], name?: string): InstancedMesh {
  const eye = new Vector3(0, REST.height, REST.distance), range = new Map(all.map(p => [p, p.position.distanceToSquared(eye)]))
  const list = all.slice().sort((a, b) => range.get(a)! - range.get(b)!)
  return name ? crowd(name, list, (own, seen) => copies(geometry, material, own, seen)) : copies(geometry, material, list)
}

function copies(geometry: BufferGeometry, material: Material, list: Placement[], seen = list.length) {
  const root = new Float32Array(list.length * 4)
  const mesh = new InstancedMesh(geometry, material, list.length)
  const m = new Matrix4(), s = new Vector3()
  list.forEach((p, i) => {
    typeof p.scale === 'number' ? s.setScalar(p.scale) : s.copy(p.scale)
    mesh.setMatrixAt(i, m.compose(p.position, p.rotation, s))
    mesh.setColorAt(i, p.color)
    root.set([p.position.x, p.position.y, p.position.z, (i * 0.618034) % 1], i * 4)
  })
  geometry.setAttribute('root', new InstancedBufferAttribute(root, 4))
  mesh.frustumCulled = false
  placements.set(mesh, list.slice(0, seen))
  return mesh
}

/** The same mesh without the triangles that lie wholly over, or under, a height. */
export function trimmed(g: BufferGeometry, keep: (low: number, high: number) => boolean) {
  const index = g.getIndex()!, p = g.getAttribute('position'), out: number[] = []
  const { seen } = g.userData
  let left = 0
  for (let i = 0; i < index.count; i += 3) {
    if (i === seen) left = out.length
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)], y = [p.getY(a), p.getY(b), p.getY(c)]
    if (keep(Math.min(...y), Math.max(...y))) out.push(a, b, c)
  }
  // The vertices are shared with the original.
  const cut = new BufferGeometry()
  for (const [name, attribute] of Object.entries(g.attributes)) cut.setAttribute(name, attribute)
  cut.setIndex(new BufferAttribute(new Uint32Array(out), 1))
  if (seen) {
    cut.userData.seen = seen < index.count ? left : out.length
    cut.setDrawRange(0, g.drawRange.count === Infinity ? Infinity : cut.userData.seen)
  }
  return cut
}

/** Smooth path through control points. */
export function path(points: Vector3[], steps: number) {
  const out: Vector3[] = []
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]
  for (let i = 0; i <= steps; i++) {
    const f = (i / steps) * (points.length - 1), k = Math.min(points.length - 2, Math.floor(f)), t = f - k
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)]
    const mix = (x: 'x' | 'y' | 'z') => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t * t * t)
    out.push(new Vector3(mix('x'), mix('y'), mix('z')))
  }
  return out
}
