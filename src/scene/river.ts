import { Color, Euler, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicNodeMaterial, NoBlending, Object3D, type Camera, PlaneGeometry, Quaternion, Vector3 } from 'three/webgpu'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { attribute, cameraPosition, exp, max, mix, normalWorld, positionLocal, positionWorld, pow, reflect, reflector, screenUV, sin, smoothstep, texture, vec2, vec3, viewportSharedTexture } from 'three/tsl'
import { settings } from '../settings'
import { inside, onWater, pick, pixelSize } from '../painting'
import { random } from '../random'
import { build, instances, leaf, placements, trimmed, type Placement } from './geometry'
import { drift, light, noise, wet, type N } from './materials'
import { bankEdge } from './banks'
import { FIELD, currentTexture } from './current'
import { nearIris } from './irises'
import { ripples } from './ripples'
import { SKIRT } from './ophelia'

const { time, life, water } = settings
const SURFACE = 10
/** Layer of what the water mirrors: a lighter version of the set. */
const MIRROR = 1

const cheek = onWater(505, 925)
/** The surface itself: refraction, reflection and the pattern that shows the current. */
function surface() {
  const place = positionWorld.xz
  // Coordinates that follow the current: the pattern parts at her head and closes behind the dress.
  const map = currentTexture(), at = place.sub(vec2(FIELD.x, FIELD.z)).div(vec2(FIELD.width, FIELD.depth))
  const field: N = texture(map, at)
  const wake: N = field.b.mul(life), gap: N = field.a
  const bent: N = place.add(field.rg)
  const meander: N = sin(bent.x.mul(6).sub(drift.mul(6)) as N)
  const p: N = bent.add(vec2(0, meander.mul(wake).mul(0.045)))
  // Ripples that ring the body and die out within a hand's breadth.
  const reach = 0.022, away: N = vec2((texture(map, at.add(vec2(reach / FIELD.width, 0))) as N).a.sub(gap), (texture(map, at.add(vec2(0, reach / FIELD.depth))) as N).a.sub(gap)).div(reach)
  const ring: N = away.mul(sin(gap.mul(58).sub(time.mul(2)))).mul(exp(gap.div(-0.09))).mul(life).mul(water.foam).mul(0.3)
  const a = texture(noise, p.mul(vec2(0.55, 1.5)).sub(vec2(drift.mul(0.55), 0)))
  const b = texture(noise, p.mul(vec2(1.25, 3.1)).sub(vec2(drift.mul(1.7), time.mul(0.004))).add(0.37))
  const c = texture(noise, p.mul(vec2(3.1, 6.3)).sub(vec2(drift.mul(4.6), time.mul(-0.006))).add(0.71))
  const rings = ripples(place)
  const slope = a.rg.sub(0.5).add(b.rg.sub(0.5).mul(0.7)).add(c.rg.sub(0.5).mul(0.35)).mul(wake.mul(0.9).add(1)).mul(water.ripples).add(ring).add(rings.slope.mul(0.7))
  const normal = vec3(slope.x.negate(), 1.6, slope.y.negate()).normalize()
  const view = cameraPosition.sub(positionWorld).normalize()

  const behind = viewportSharedTexture(screenUV.add(slope.sub(ring.mul(0.6)).sub(c.rg.sub(0.5).mul(water.ripples).mul(0.25)).mul(vec2(0.02, 0.03)).mul(water.refraction)))
  const mirror = reflector({ resolutionScale: 0.5, bounces: false })
  const base = (mirror as N)._reflectorBaseNode, copy = base.getVirtualCamera.bind(base)
  base.getVirtualCamera = (camera: Camera) => {
    const virtual = copy(camera)
    virtual.layers.set(MIRROR)
    return virtual
  }
  mirror.uvNode = mirror.uvNode!.add(slope.mul(vec2(0.05, 0.12)))

  const fresnel = pow(max(normal.dot(view), 0).oneMinus(), 4).mul(1.15).add(0.03).mul(water.reflection).clamp(0, 1)
  // The hair shades the water beside her cheek, which would otherwise mirror the face.
  const shaded = smoothstep(0.1, 0.3, place.sub(vec2(cheek.x, cheek.z)).length()).mul(0.9).add(0.1)
  const glint = pow(max(reflect(view.negate(), normal).dot(light), 0), 90).mul(water.glints)
  const lines = texture(noise, p.mul(vec2(0.5, 0.55)).add(slope.mul(0.06)).sub(vec2(drift.mul(0.5), 0))).a
  const streaks = smoothstep(0.48, 0.85, lines).mul(smoothstep(0.36, 0.66, b.b)).mul(water.glints).mul(life.mul(0.14).add(0.06)).mul(smoothstep(0.01, 0.16, gap))

  // Foam: patches and fine threads, torn by the same noise that travels with the current.
  const patches: N = texture(noise, p.mul(vec2(1.7, 5.2)).sub(vec2(drift.mul(1.7), 0))).b
  const cells: N = texture(noise, p.mul(vec2(5.5, 11)).sub(vec2(drift.mul(5.5), 0))).b
  const threads: N = smoothstep(0.05, 0.008, cells.add(patches.mul(0.6)).sub(0.8).abs())
  // Bubbles do not stretch with the current: they break up what would be a film where it stands still.
  const bubbles: N = texture(noise, place.mul(vec2(9, 15)).sub(vec2(drift.mul(3), 0))).b
  const clots: N = smoothstep(0.58, 0.74, cells.mul(0.45).add(patches.mul(0.25)).add(bubbles.mul(0.3)).add(wake.mul(0.07))).mul(smoothstep(0.36, 0.62, bubbles).mul(0.8).add(0.2))
  const contact: N = smoothstep(0.04, 0.006, gap).mul(smoothstep(0.45, 0.6, bubbles)).mul(life)
  const foam: N = threads.mul(0.6).add(clots.mul(0.42)).mul(smoothstep(0.03, 0.55, wake)).add(contact.mul(0.3)).mul(smoothstep(0, 0.014, gap)).mul(water.foam).clamp(0, 0.85)

  const material = new MeshBasicNodeMaterial({ transparent: true })
  const open: N = mix((behind as N).rgb, (mirror as N).rgb, fresnel.mul(shaded)).add(vec3(0.8, 0.82, 0.78).mul(glint.add(streaks)))
    // The rings of what falls catch the sky on one side and the shade of the bank on the other.
    .mul(rings.height.mul(0.6).add(1)).add(vec3(0.62, 0.68, 0.6).mul(rings.height.max(0).mul(0.21)))
  material.colorNode = mix(open, vec3(0.5, 0.52, 0.45), foam)
  // Small faces: a pair of huge ones that pass behind the camera lose their depth from some heights.
  const mesh = new Mesh(new PlaneGeometry(14, 7, 56, 28), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.z = -0.2
  mesh.renderOrder = SURFACE
  mesh.add(mirror.target)
  return mesh
}

export const bedHeight = (x: number, z: number) =>
  -0.36 + 0.05 * Math.sin(x * 1.7 + z) + 0.04 * Math.sin(z * 3.1 - x * 0.6) + 0.42 * Math.max(0, Math.min(1, (bankEdge(x) + 0.45 - z) / 0.6)) ** 2

/** Sphere whose triangles share vertices, so that it can be deformed and stay smooth. */
export const smoothSphere = (detail: number) => mergeVertices(new IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv'), 1e-4)

/** Bed of a rainy woodland stream: silt, gravel and mossy stones. Pebbles have fewer faces than stones. */
function bed() {
  const group = new Group()
  const r = random(21)
  const ground = new PlaneGeometry(15, 4.6, 200, 60)
  ground.rotateX(-Math.PI / 2)
  ground.translate(0, 0, -0.1)
  const p = ground.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setY(i, bedHeight(p.getX(i), p.getZ(i)))
  ground.computeVertexNormals()
  const w = positionWorld.xz
  const grain = texture(noise, w.mul(1.7)).b.add(texture(noise, w.mul(6.1)).b.mul(0.7))
  group.add(new Mesh(ground, wet(mix(vec3(0.03, 0.018, 0.01), vec3(0.2, 0.13, 0.07), smoothstep(0.5, 1.2, grain)).mul(0.8))))

  const mottling = texture(noise, positionLocal.xz.mul(2.7).add(positionLocal.y.mul(1.9))).b
  const moss = smoothstep(0.45, 0.85, normalWorld.y).mul(smoothstep(0.42, 0.58, texture(noise, w.mul(0.9)).b))
  const tone = attribute('color', 'vec3') as N
  const stone = tone.mul(mottling.mul(1.3).add(0.4)).mul(max(normalWorld.dot(light), 0).mul(0.75).add(0.2))
  const material = wet(mix(stone, vec3(0.09, 0.13, 0.03).mul(mottling.add(0.5)), moss.mul(0.75)))
  for (let shape = 0; shape < 4; shape++) {
    const seed = r.range(0, 50)
    const rock = (detail: number) => {
      const g = smoothSphere(detail), q = g.getAttribute('position'), v = new Vector3(), c: number[] = []
      for (let i = 0; i < q.count; i++) {
        v.fromBufferAttribute(q, i)
        const d = 1 + 0.16 * Math.sin(v.x * 2.3 + seed) + 0.13 * Math.sin(v.y * 3.1 + seed * 2) + 0.12 * Math.sin(v.z * 2.7 + seed * 3)
        q.setXYZ(i, v.x * d, v.y * d * 0.55, v.z * d * 0.82)
        c.push(1, 1, 1)
      }
      g.computeVertexNormals()
      g.setAttribute('color', build(c, []).getAttribute('position'))
      return g
    }
    const list: Placement[] = []
    for (let i = 0; i < 420; i++) {
      const x = r.range(-3.6, 3.6), z = r.range(-1.7, 1.7)
      if (z < bankEdge(x) + 0.3) continue
      const size = 0.016 + 0.1 * r.next() ** 3.2
      list.push({
        position: new Vector3(x, bedHeight(x, z) + size * 0.2, z),
        rotation: new Quaternion().setFromEuler(new Euler(r.spread(0.4), r.range(0, 6.3), r.spread(0.4))),
        scale: size,
        color: new Color(r.pick(['#8d7a62', '#6f6656', '#a08a68', '#5a4a3b', '#7a705f', '#94643f'])).multiplyScalar(r.range(0.7, 1.15))
      })
    }
    group.add(instances(rock(1), material, list.filter(p => p.scale as number < 0.035)), instances(rock(2), material, list.filter(p => p.scale as number >= 0.035)))
  }
  return group
}

/** Outline of the floating weed, in painting pixels. */
const WEED: [number, number][][] = [
  [[400, 1050], [640, 1062], [880, 1072], [1080, 1105], [1300, 1150], [1480, 1200], [1640, 1280], [1730, 1370], [1700, 1450], [1540, 1470], [1400, 1540], [1180, 1510], [980, 1590], [800, 1500], [660, 1480], [590, 1380], [620, 1240], [760, 1130], [420, 1140]],
  [[1490, 790], [1620, 778], [1800, 772], [2100, 790], [2400, 800], [2400, 880], [2000, 868], [1820, 850], [1640, 822]],
  [[-300, 640], [60, 625], [300, 640], [640, 628], [860, 668], [1090, 690], [1080, 702], [640, 700], [200, 705], [-300, 700]]
]

function weed() {
  const r = random(33)
  const list: Placement[] = []
  const color = new Color(), moss = new Color('#3f5a12')
  const count = [15000, 3600, 2600]
  WEED.forEach((poly, k) => {
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1])
    for (let i = 0, tries = 0; i < count[k] && tries < 200000; tries++) {
      const x = r.range(Math.min(...xs), Math.max(...xs)), y = r.range(Math.min(...ys), Math.max(...ys))
      const below = y > 1360 ? 1 : 0
      if (!inside(poly, x + r.spread(26 + 120 * below), y + r.spread(10 + 70 * below))) continue
      const position = onWater(x, y, -0.004 - 0.05 * r.next() ** 2)
      // Room for the irises and for her skirt.
      if (nearIris(position, 0.075) || inside(SKIRT, x, y - 24)) { i++; continue }
      // Below the frame the colours come from random spots of the painted weed.
      below ? pick(r.range(850, 1450), r.range(1130, 1300), color) : pick(x, y, color)
      if (color.g < color.r * 1.08 || color.b > color.g * 0.8) color.lerp(moss, 0.75)
      color.multiplyScalar(r.range(0.82, 1.3))
      const size = pixelSize(position) * r.range(16, 46)
      list.push({
        position,
        rotation: new Quaternion().setFromEuler(new Euler(-Math.PI / 2 + r.spread(0.3), r.spread(0.15), -Math.PI / 2 + r.spread(0.75), 'YXZ')),
        scale: new Vector3(size * 0.75, size, size),
        color: color.clone()
      })
      i++
    }
  })
  const q = positionLocal
  const wave = sin(time.mul(1.4).sub(q.x.mul(7)).add(q.z.mul(5))).mul(0.006).mul(life)
  const tone = vec3(normalWorld.y.abs().mul(0.3).add(0.78))
  return instances(leaf(0.2, 0.4, 0.05), wet(tone, q.add(vec3(0, wave.mul(0.4), wave))), list, 'weed')
}

export function river() {
  const group = new Group()
  const parts = { bed: bed(), weed: weed(), surface: surface() }
  for (const [name, part] of Object.entries(parts)) {
    part.name = name
    group.add(part)
  }
  // The weed floats over the bed.
  parts.weed.renderOrder = -1
  return group
}

/** What the water mirrors. The rest is left out, as nobody would miss it in a rippled reflection. */
export function mirrored<T extends Object3D>(object: T, only = false) {
  object.traverse(o => { only ? o.layers.set(MIRROR) : o.layers.enable(MIRROR) })
  return object
}

/**
 * The surface shows, displaced, whatever was drawn before it. What stands above the
 * water is therefore drawn after it, or its outline would leak into the ripples.
 * `far` (0 to 1) sorts it from the closest to the farthest: what is hidden is then not shaded.
 */
export function above<T extends Object3D>(object: T, far = 0) {
  object.traverse(o => {
    if (!(o instanceof Mesh)) return
    o.material.transparent = true
    // Solid things only share the queue; mixing them with what is behind would cost memory traffic.
    if (!o.material.opacityNode) o.material.blending = NoBlending
    // They write depth like solid things: drawing back and front apart would only double the work.
    o.material.forceSinglePass = true
    // Things with a melted rim go last, over what shows through it.
    o.renderOrder = SURFACE + 10 + (o.renderOrder > 0 ? 1 : far * 0.9)
  })
  return object
}

/** How far the wind and the swell move things up or down, at most. */
const STIR = 0.05

/** For things half sunk in the river: a first copy, drawn before the surface, holds the sunken part. */
export function halfSunk(object: Object3D, far = 0) {
  const group = new Group()
  object.updateMatrixWorld(true)
  object.traverse(o => {
    if (!(o instanceof Mesh)) return
    const material = o.material.clone()
    // A little above the water too: ripples also show what stands beside the waterline.
    material.maskNode = positionWorld.y.lessThan(0.03)
    let sunken: Mesh
    if (o instanceof InstancedMesh) {
      const reach = (p: Placement) => typeof p.scale === 'number' ? p.scale : Math.max(...p.scale.toArray())
      const list = placements.get(o)!.filter(p => p.position.y - reach(p) < 0.03 + STIR)
      if (!list.length) return
      sunken = instances(o.geometry.clone(), material, list)
    } else {
      sunken = new Mesh(trimmed(o.geometry, low => low < 0.03 + STIR), material)
      o.geometry = trimmed(o.geometry, (_, high) => high > -STIR)
    }
    // The solid ones before the bed, which they hide.
    sunken.userData.from = o
    o.userData.sunken = sunken
    sunken.renderOrder = material.transparent ? 2 : -2
    group.add(sunken)
  })
  group.add(above(object, far))
  return group
}
