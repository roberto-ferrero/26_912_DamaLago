import { Color, MathUtils, PerspectiveCamera, Vector3 } from 'three/webgpu'
import url from './assets/ophelia-millais.jpg'

/**
 * Everything is authored against the painting. Pixel coordinates refer to the
 * 2000 x 1360 reference image; world units are metres, the water surface is y = 0.
 *
 * Camera estimate: Ophelia measures ~820 px per metre at a distance of 3 m, her
 * hands and skirt are foreshortened as seen from ~21 degrees above the water, and
 * the light gap at the top of the painting puts the horizon at y ~ 30 px.
 */
export const PAINTING = { url, width: 2000, height: 1360, aspect: 2000 / 1360 }

const FOCAL = 2460
const PITCH = Math.atan((680 - 30) / FOCAL)
const BODY = PITCH + Math.atan((960 - 680) / FOCAL)
export const REST = {
  fov: MathUtils.radToDeg(2 * Math.atan(680 / FOCAL)),
  pitch: -PITCH,
  height: 3 * Math.sin(BODY),
  distance: 3 * Math.cos(BODY)
}

const cos = Math.cos(PITCH), sin = Math.sin(PITCH)

function ray(px: number, py: number) {
  const x = (px - PAINTING.width / 2) / FOCAL
  const y = (PAINTING.height / 2 - py) / FOCAL
  return { x, y: y * cos - sin, z: -(cos + y * sin) }
}

/** World point seen at a pixel, on the horizontal plane y = height. */
export function onWater(px: number, py: number, height = 0) {
  const r = ray(px, Math.max(py, 60))
  const k = (height - REST.height) / r.y
  return new Vector3(r.x * k, height, REST.distance + r.z * k)
}

/** World point seen at a pixel, on the vertical plane at depth z. */
export function atDepth(px: number, py: number, z: number) {
  const r = ray(px, py)
  const k = (z - REST.distance) / r.z
  return new Vector3(r.x * k, REST.height + r.y * k, z)
}

/** World point seen at a pixel, at a distance along the camera axis. */
export function atRange(px: number, py: number, range: number) {
  const r = ray(px, py)
  return new Vector3(r.x * range, REST.height + r.y * range, REST.distance + r.z * range)
}

/** Pixel of the painting where a world point is seen from the resting camera. */
export function toPixel(p: Vector3) {
  const dy = p.y - REST.height, dz = p.z - REST.distance
  const depth = -dz * cos - dy * sin
  return { x: PAINTING.width / 2 + (FOCAL * p.x) / depth, y: PAINTING.height / 2 - (FOCAL * (dy * cos - dz * sin)) / depth, depth }
}

export type Outline = [x: number, y: number][]

export const inside = (outline: Outline, x: number, y: number) => {
  let hit = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, yi] = outline[i], [xj, yj] = outline[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

/** Nearest pixel inside an outline. */
export function clampTo(outline: Outline, x: number, y: number): [number, number] {
  if (inside(outline, x, y)) return [x, y]
  let best: [number, number] = [x, y], least = Infinity
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j], [bx, by] = outline[i], dx = bx - ax, dy = by - ay
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    const px = ax + dx * t, py = ay + dy * t, d = (px - x) ** 2 + (py - y) ** 2
    if (d < least) { least = d; best = [px, py] }
  }
  return best
}

/** Metres covered by one pixel at a world point. */
export const pixelSize = (p: Vector3) => toPixel(p).depth / FOCAL

export function restCamera() {
  const camera = new PerspectiveCamera(REST.fov, PAINTING.aspect, 0.1, 40)
  camera.position.set(0, REST.height, REST.distance)
  camera.rotation.x = REST.pitch
  camera.updateMatrixWorld()
  return camera
}

export const image = new Image()
let data: Uint8ClampedArray
const W = 1000, H = 680

/** Decodes the painting once so that colours can be picked from it. */
export async function loadPainting() {
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(image, 0, 0, W, H)
  data = context.getImageData(0, 0, W, H).data
}

const mirror = (v: number, size: number) => {
  const m = ((v % (2 * size)) + 2 * size) % (2 * size)
  return m < size ? m : 2 * size - 1 - m
}

/** First painted row under the arched top at column x. */
const ARCH = [[0, 252], [6, 246], [28, 228], [85, 177], [169, 115], [282, 61], [423, 16], [564, 0], [1411, 0], [1552, 13], [1693, 58], [1834, 121], [1947, 194], [1992, 238], [2000, 245]]
export const archTop = (x: number) => {
  let i = 1
  while (i < ARCH.length - 1 && x > ARCH[i][0]) i++
  const [x0, y0] = ARCH[i - 1], [x1, y1] = ARCH[i]
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) + 8
}

/** Colour of the painting at a pixel. Outside the frame the painting is mirrored. */
export function pick(px: number, py: number, target = new Color()) {
  const x = mirror(px, PAINTING.width)
  const top = archTop(x)
  let y = py
  if (y < top) y = top + (top - y) * 0.6
  y = mirror(y, PAINTING.height)
  const i = 4 * (Math.min(H - 1, Math.floor(y / 2)) * W + Math.min(W - 1, Math.floor(x / 2)))
  return target.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, 'srgb')
}
