import { Color, Float32BufferAttribute, Group, Mesh, MeshBasicNodeMaterial, Texture, Vector3, type BufferGeometry } from 'three/webgpu'
import { attribute, cos, mix, normalWorld, positionLocal, positionWorld, sin, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl'
import { settings } from '../settings'
import { PAINTING, archTop, image, onWater, pick, toPixel } from '../painting'
import { smooth } from '../random'
import { build, path } from './geometry'
import { embroideryTexture } from './embroidery'
import { HEAD_CONTRAST, coverage, hair, handGeometry, headGeometry, neckGeometry, scalp } from './head'
import { halfSunk, mirrored } from './river'
import { light, noise, swell, wet, type N } from './materials'
import { torsoGeometry } from './torso'

const { time, life, ophelia } = settings

let paint: Texture
/** Matte cloth or skin; the painting can be blended in as its texture. */
export function textured(position?: N, contrast = 0.35, embroidery?: (own: N) => N, twin = false) {
  if (!paint) {
    paint = new Texture(image)
    paint.colorSpace = 'srgb'
    paint.anisotropy = 4
    paint.needsUpdate = true
  }
  const shade = normalWorld.dot(light).mul(0.5).add(0.5).mul(contrast * 2).add(1 - contrast)
  // Shares are kept within bounds: on slivers of triangles they are extrapolated, and left sparks.
  let own = (attribute('color', 'vec3') as N).mul(shade)
  if (embroidery) own = embroidery(own)
  let painting: N = texture(paint, uv()).rgb
  if (twin) painting = (mix as N)(painting, texture(paint, attribute('twinAt', 'vec2')).rgb, (attribute('twin', 'float') as N).clamp(0, 1))
  return wet((mix as N)(own, painting, ophelia.texture.mul((attribute('coverage', 'float') as N).clamp(0, 1))), position)
}

/** UVs that place the painting on a geometry as seen from the resting camera. */
export function project(g: BufferGeometry, skin = false) {
  const p = g.getAttribute('position'), v = new Vector3(), out: number[] = []
  for (let i = 0; i < p.count; i++) {
    const q = toPixel(v.fromBufferAttribute(p, i))
    out.push(q.x / PAINTING.width, 1 - q.y / PAINTING.height)
  }
  const mapped = build(Array.from(p.array), Array.from(g.getIndex()!.array), Array.from(g.getAttribute('color').array), Array.from(g.getAttribute('normal').array), out)
  mapped.setAttribute('coverage', g.getAttribute('coverage') ?? new Float32BufferAttribute(coverage(mapped, skin), 1))
  for (const name of ['twinAt', 'twin']) if (g.hasAttribute(name)) mapped.setAttribute(name, g.getAttribute(name))
  // Nothing to take from outside the painted area.
  const share = mapped.getAttribute('coverage')
  for (let i = 0; i < share.count; i++) {
    const x = out[2 * i] * PAINTING.width, y = (1 - out[2 * i + 1]) * PAINTING.height
    if (x < 2 || x > PAINTING.width - 2 || y > PAINTING.height - 2 || y < archTop(x) + 4) share.setX(i, 0)
  }
  return mapped
}

/** Billowing cloth: rings shrink from an outline to a centre, both in painting pixels. */
function cloth(outline: [number, number][], centre: [number, number], height: (s: number, x: number, y: number) => number, color: Color, fade = 0.07) {
  const loop = path([...outline, outline[0]].map(([x, y]) => new Vector3(x, y, 0)), 150)
  const rings = 34, position: number[] = [], colors: number[] = [], index: number[] = [], shown: number[] = [], n = loop.length
  for (let j = 0; j <= rings; j++) for (const q of loop) {
    const s = 1 - j / rings, x = centre[0] + (q.x - centre[0]) * s, y = centre[1] + (q.y - centre[1]) * s
    const v = onWater(x, y, height(s, x, y))
    position.push(v.x, v.y, v.z)
    colors.push(color.r, color.g, color.b)
    shown.push(smooth(1, 1 - fade * (0.7 + 0.5 * Math.sin(x * 0.031 + y * 0.023) ** 2), s))
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i
    index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
  }
  const g = build(position, index, colors)
  g.setAttribute('coverage', new Float32BufferAttribute(coverage(g, false, -0.25, 0.02), 1))
  const mapped = project(g)
  mapped.setAttribute('shown', new Float32BufferAttribute(shown, 1))
  return mapped
}

export const SKIRT: [number, number][] = [[905, 1050], [900, 1020], [950, 955], [1010, 885], [1090, 842], [1210, 822], [1400, 826], [1560, 845], [1700, 890], [1800, 945], [1888, 1030], [1890, 1085], [1810, 1112], [1735, 1125], [1745, 1160], [1680, 1172], [1560, 1148], [1440, 1110], [1250, 1085], [1080, 1080], [960, 1068]]
const VEIL: [number, number][] = [[1420, 840], [1560, 826], [1720, 850], [1880, 872], [1985, 905], [2030, 980], [2000, 1070], [1910, 1118], [1800, 1140], [1600, 1130], [1450, 1080]]
const HAIR: [number, number][] = [[380, 800], [440, 768], [520, 748], [660, 742], [800, 750], [910, 790], [960, 850], [930, 900], [800, 940], [690, 985], [580, 1010], [470, 1000], [395, 965], [370, 890]]

/** Silver-gold scrolls stitched on the cloth, inside an area given in painting pixels. */
let stitches: Texture
const embroidery = (from: [number, number], to: [number, number], width: number) => (own: N): N => {
  stitches ??= embroideryTexture()
  const px = vec2(uv().x.mul(PAINTING.width), uv().y.oneMinus().mul(PAINTING.height))
  const at = px.div(vec2(width, width / 2 * 0.72)), thread = texture(stitches, at).r
  // The thread stands out: its upper left side catches the light, the other one darkens.
  const relief = thread.sub(texture(stitches, at.add(vec2(0.0022, 0.0044))).r)
  const beads = smoothstep(0.74, 0.8, texture(noise, px.mul(8 / width)).b)
  const zone = smoothstep(from[0], from[0] + 60, px.x).mul(smoothstep(to[0], to[0] - 90, px.x)).mul(smoothstep(from[1], from[1] + 35, px.y)).mul(smoothstep(to[1], to[1] - 35, px.y))
  return (mix as N)(own, vec3(0.6, 0.47, 0.25), thread.mul(zone).mul(0.8)).add(relief.mul(zone).mul(0.22)).add(vec3(0.3, 0.29, 0.24).mul(beads).mul(zone.mul(0.8).add(0.1)))
}

/** Folds of the wet skirt: they fan out from the waist and break near the hem. */
const folds = (x: number, y: number) => {
  const angle = Math.atan2(y - 990, x - 760), far = Math.hypot(x - 760, y - 990)
  return 0.011 * Math.sin(angle * 34 + far * 0.004) + 0.006 * Math.sin(angle * 71 + far * 0.013) + 0.006 * Math.sin(x * 0.021 + y * 0.055)
}

/** Cloth whose rim melts into the water. It is drawn before the surface, which refracts it. */
function dissolved(g: BufferGeometry, material: MeshBasicNodeMaterial, order = 2) {
  material.transparent = true
  // What has melted away must not hide the hair behind it.
  material.alphaTest = 0.03
  material.opacityNode = attribute('shown', 'float') as N
  const mesh = new Mesh(g, material)
  mesh.renderOrder = order
  return mesh
}

/** The arms are lost in the dark water a few centimetres under the surface. */
function forearm(g: BufferGeometry) {
  const p = g.getAttribute('position')
  const at = g.getAttribute('uv')
  g.setAttribute('shown', new Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => {
    const x = at.getX(i) * PAINTING.width, wrist = x < 800 ? smooth(752, 728, x) : 1
    return smooth(-0.055, -0.004, p.getY(i)) ** 1.5 * wrist
  }), 1))
  return dissolved(g, textured(swell(), 0.42))
}

export function ophelia3d() {
  const group = new Group()
  const ripple = sin(positionLocal.x.mul(9).sub(time.mul(1.7)).add(positionLocal.z.mul(5))).mul(0.008).add(sin(positionLocal.x.mul(21).sub(time.mul(2.9))).mul(0.003))
  const flowing = swell(positionLocal.add(vec3(0, ripple, cos(positionLocal.x.mul(6).sub(time.mul(1.3))).mul(0.005)).mul(life)))

  const skirt = cloth(SKIRT, [1400, 985], (s, x, y) => 0.14 * (1 - s ** 2.2) - 0.03 + folds(x, y) * (0.35 + 0.65 * s), new Color('#a08a70'))
  const bodice = torsoGeometry(new Color('#8c7a5c'))
  // The hem spreads under the surface, downstream of the skirt.
  const veil = cloth(VEIL, [1660, 975], (s, x, y) => -0.022 - 0.05 * s + 0.006 * Math.sin(x * 0.03 + y * 0.04), new Color('#5d5145'), 0.75)
  const drifting = swell(positionLocal.add(vec3(0, sin(positionLocal.x.mul(8).sub(time.mul(1.4)).add(positionLocal.z.mul(6))).mul(0.014), sin(positionLocal.x.mul(5).sub(time.mul(1.1))).mul(0.016)).mul(life)))
  const chest = dissolved(bodice, textured(swell(), 0.35, embroidery([540, 800], [840, 965], 360)))
  // It melts away with the depth it has at each moment, as the swell lifts it and lets it sink.
  chest.material.opacityNode = (attribute('shown', 'float') as N).mul(smoothstep(-0.045, 0.008, positionWorld.y))
  group.add(...[
    dissolved(skirt, textured(flowing, 0.5, embroidery([1080, 895], [1820, 1075], 620))),
    chest
  ].map(o => mirrored(o)))
  const veiled = dissolved(veil, textured(drifting), 1)

  const hand = new Color('#c4915f')
  const head = headGeometry()
  group.add(
    mirrored(new Mesh(project(head), textured(swell(), HEAD_CONTRAST, undefined, true))),
    scalp(),
    new Mesh(project(neckGeometry(), true), textured(swell())),
    mirrored(forearm(project(handGeometry('left', hand), true))),
    forearm(project(handGeometry('right', hand), true)),
    hair()
  )
  // Dark mass of hair just under the surface, which holds the loose locks together.
  const mass = cloth(HAIR, [610, 870], (_, x, y) => -0.016 + 0.004 * Math.sin(x * 0.05 + y * 0.11), new Color('#22120a'), 0.5)
  const share = mass.getAttribute('coverage'), at = mass.getAttribute('uv'), c = new Color()
  for (let i = 0; i < share.count; i++) {
    pick(at.getX(i) * PAINTING.width, (1 - at.getY(i)) * PAINTING.height, c)
    share.setX(i, share.getX(i) * smooth(0.16, 0.07, c.r) * smooth(1.05, 1.3, c.r / (c.g + 0.004)))
  }
  const all = new Group()
  all.add(veiled, dissolved(mass, textured(drifting), 1), halfSunk(group, 0.05))
  all.name = 'ophelia'
  return all
}
