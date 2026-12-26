import { BufferAttribute, type BufferGeometry, type InstancedMesh, type Mesh } from 'three/webgpu'
import seen from '../data/seen.json'

/**
 * Most leaves of a thicket are never seen from where the painter stands, nor from anywhere the pointer can
 * take the camera. `tools/seen.mjs` finds out which ones are, and the rest are drawn only for the free camera.
 */
export interface Crowd { mesh: Mesh; size: number; seen: number; order: number[]; ends?: number[]; show: (all: boolean) => void }
export const crowds: Record<string, Crowd> = {}
let everything = false
/** For the census itself, which needs all of them everywhere. */
const census = new URLSearchParams(location.search).has('census')

/** Positions in the list of the things that are seen, and then those of the others. */
function ranked(name: string, size: number) {
  const known = (seen as Record<string, { size: number; bits: string }>)[name], order = Array.from({ length: size }, (_, i) => i)
  // Without a census of exactly this thicket, all of it is drawn.
  if (census || known?.size !== size) return { order, seen: size }
  const bits = Uint8Array.from(atob(known.bits), c => c.charCodeAt(0)), shown = (i: number) => (bits[i >> 3] >> (i & 7)) & 1
  const first = order.filter(shown)
  return { order: [...first, ...order.filter(i => !shown(i))], seen: first.length }
}

/** Copies of one thing. `make` builds the mesh from the list in the order that it is given. */
export function crowd<T>(name: string, list: T[], make: (list: T[], seen: number) => InstancedMesh) {
  const own = ranked(name, list.length), mesh = make(own.order.map(i => list[i]), own.seen)
  const show = (all: boolean) => { mesh.count = all ? list.length : own.seen }
  crowds[name] = { mesh, size: list.length, ...own, show }
  show(everything)
  return mesh
}

/** Things of all shapes that `merge` put together in one geometry. */
export function bundle<T extends Mesh<BufferGeometry>>(name: string, mesh: T) {
  const { geometry } = mesh, ends: number[] = geometry.userData.ends.index, own = ranked(name, ends.length)
  const from = geometry.getIndex()!.array, index = new Uint32Array(from.length)
  let at = 0
  geometry.userData.seen = from.length
  own.order.forEach((part, k) => {
    if (k === own.seen) geometry.userData.seen = at
    const piece = from.subarray(part ? ends[part - 1] : 0, ends[part])
    index.set(piece, at)
    at += piece.length
  })
  geometry.setIndex(new BufferAttribute(index, 1))
  // The geometry may be trimmed later on, and have a sunken copy: each one keeps a count of its own.
  const show = (all: boolean) => {
    for (const one of [mesh, mesh.userData.sunken as T | undefined]) one?.geometry.setDrawRange(0, all ? Infinity : one.geometry.userData.seen)
  }
  crowds[name] = { mesh, size: ends.length, ...own, ends: geometry.userData.ends.vertex, show }
  show(everything)
  return mesh
}

/** All of every thicket, or only what the painter could see. */
export function showAll(on: boolean) {
  if (on === everything) return
  everything = on
  for (const { show } of Object.values(crowds)) show(on)
}
