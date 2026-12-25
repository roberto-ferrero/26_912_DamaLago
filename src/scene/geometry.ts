import { BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type Material } from 'three/webgpu'

export const merge = (parts: BufferGeometry[]) => {
  const position: number[] = [], color: number[] = [], normal: number[] = [], index: number[] = []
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
  }
  return build(position, index, color, normal)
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

/** Copies of a geometry. Each one also knows where it is attached and has a phase of its own (`root`). */
export function instances(geometry: BufferGeometry, material: Material, list: Placement[]) {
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
  return mesh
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
