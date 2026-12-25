import { Color, Euler, Group, Quaternion } from 'three/webgpu'
import { positionLocal, sin, vec3 } from 'three/tsl'
import { settings } from '../settings'
import { atDepth, onWater, pick, pixelSize } from '../painting'
import { random } from '../random'
import { build, instances, leaf, merge, type Placement } from './geometry'
import { painted, sway, type N } from './materials'

/** Open flower facing +z, 1 unit across, with a coloured heart. */
function flower(petals: number, heart: string, cup = 0.18) {
  const parts = [], half = Math.min(0.21, 0.5 * Math.sin(Math.PI / petals) * 1.12), steps = 7
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), lift = (i % 2) * 0.012
    const position: number[] = [], tone: number[] = [], index: number[] = []
    for (let j = 0; j <= steps; j++) {
      const t = j / steps, w = half * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * t ** 0.8)))) * (j === steps ? 0.45 : 1)
      const y = 0.03 + 0.47 * t - (j === steps ? 0.012 : 0), shade = 0.62 + 0.4 * t
      for (const side of [-1, 0, 1]) {
        const x = side * w, z = cup * t * t + lift + (side ? 0.03 * t : 0)
        position.push(x * c - y * s, x * s + y * c, z)
        tone.push(shade * (side ? 1.03 : 0.92), shade * (side ? 1.03 : 0.92), shade * (side ? 1.03 : 0.92))
      }
      if (j < steps) for (const e of [0, 1]) {
        const o = j * 3 + e
        index.push(o, o + 1, o + 3, o + 1, o + 4, o + 3)
      }
    }
    parts.push(build(position, index, tone))
  }
  const k = new Color(heart), ring: number[] = [0, 0, 0.09], tone = [k.r, k.g, k.b], index: number[] = []
  for (let i = 0; i < 8; i++) {
    ring.push(Math.cos((i * Math.PI) / 4) * 0.09, Math.sin((i * Math.PI) / 4) * 0.09, 0.07)
    tone.push(k.r, k.g, k.b)
    index.push(0, i + 1, ((i + 1) % 8) + 1)
  }
  parts.push(build(ring, index, tone))
  return merge(parts)
}

const ROSES: [number, number][] = [
  [1411, 40], [1343, 107], [1355, 137], [1306, 142], [1397, 132], [1418, 130], [1272, 160], [1222, 163], [1196, 170], [1221, 188], [1240, 197], [1270, 188], [1319, 205], [1370, 218], [1470, 188], [1498, 200], [1169, 204], [1322, 234], [1305, 266], [1324, 264], [1368, 270], [1408, 264], [1426, 240], [1453, 270], [1504, 240], [1187, 262], [1205, 287], [1226, 305], [1244, 302], [1251, 328], [1113, 348], [1299, 374], [1210, 383], [1110, 392], [1137, 394], [1156, 388], [1251, 422], [1203, 432], [1419, 439], [1272, 470], [1106, 506], [1126, 519], [1269, 515], [1050, 560], [1243, 547], [1421, 560], [1183, 629], [1314, 676], [1197, 695], [1293, 716], [1331, 725], [1376, 722], [1378, 740], [1299, 703]
]
const CROWFOOT: [number, number][] = [[675, 1217], [672, 1224], [858, 1248], [918, 1246], [984, 1243], [943, 1264], [883, 1281], [1026, 1251], [1001, 1291], [1038, 1285], [1070, 1329], [1092, 1328], [1130, 1318], [1130, 1334], [1066, 1355], [1259, 1326], [1213, 1358], [200, 1291], [362, 1352], [757, 1358]]
const LOOSESTRIFE: [number, number, number][] = [[1928, 215, 70], [1944, 262, 60], [1982, 240, 55], [1966, 300, 45], [1868, 252, 38], [1950, 445, 30], [1994, 380, 40], [2070, 250, 70], [2140, 320, 60], [2230, 230, 80]]

/** Flowers around Ophelia: pixel, size in px, colour, petals. */
const FLOATING: [number, number, number, string, number][] = [
  [820, 1012, 52, '#c2281c', 4], [806, 884, 20, '#8b3464', 5], [815, 906, 18, '#d3502c', 5], [832, 910, 18, '#cf4526', 5], [850, 1016, 18, '#efe9d8', 9], [883, 1018, 22, '#efe9d8', 9], [625, 995, 30, '#dfa81a', 5], [752, 1014, 20, '#dda51c', 5], [718, 957, 20, '#d8b428', 5], [742, 958, 24, '#6a5fae', 6], [760, 962, 28, '#6f62b8', 6], [896, 990, 30, '#3a4bb2', 6], [606, 962, 26, '#a7688c', 7], [578, 980, 20, '#ad3423', 5], [568, 1006, 20, '#d9c4cf', 9], [508, 1008, 16, '#d8d1ad', 5], [530, 1010, 16, '#d8d1ad', 5], [813, 992, 24, '#d9a4ae', 5], [1064, 948, 18, '#d8ac24', 5], [1022, 954, 22, '#7d77c4', 6], [1006, 974, 14, '#a8202a', 5], [1302, 997, 42, '#5b3a82', 5], [1386, 1018, 18, '#6c78bf', 5], [1408, 1054, 28, '#e0a91a', 5], [1481, 1132, 40, '#d59a9a', 8], [1555, 797, 22, '#b9341a', 5], [1512, 794, 14, '#d9b3a3', 5], [1628, 802, 22, '#a35a75', 7], [1855, 1168, 26, '#b98a9b', 7], [1822, 1184, 18, '#b9b08c', 7], [1772, 1192, 20, '#76294c', 6], [1950, 1206, 22, '#6b3a6b', 6], [482, 888, 18, '#c46a5c', 6]
]

const petal = (position: N) => {
  const material = painted({ position, contrast: 0.2 })
  material.vertexColors = true
  return material
}

export function flowers() {
  const r = random(29), group = new Group()
  const facing = (tilt: number, spread: number) => new Quaternion().setFromEuler(new Euler(tilt + r.spread(spread), r.spread(spread), r.range(0, 6.3), 'YXZ'))
  const roses: Placement[] = ROSES.map(([x, y]) => {
    const position = atDepth(x, y, -0.86 + 0.1 * r.next() - 0.55 * Math.min(1, Math.abs(x - 1330) / 420) ** 2)
    return { position, rotation: facing(-0.1, 0.8), scale: pixelSize(position) * r.range(21, 30), color: new Color('#e6d5c6').multiplyScalar(r.range(0.88, 1.08)) }
  })
  for (let i = 0; i < 26; i++) {
    const position = atDepth(r.range(1100, 1560), r.range(-420, 0), -1.0)
    roses.push({ position, rotation: facing(0, 0.9), scale: pixelSize(position) * 24, color: new Color('#ddcbbb') })
  }
  group.add(instances(flower(5, '#c09a3c'), petal(sway(0.016)), roses))

  const bob = positionLocal.add(vec3(0, sin(settings.time.mul(1.1).add(positionLocal.x.mul(4))).mul(0.003).mul(settings.life), 0))
  const float = petal(bob)
  const small = CROWFOOT.map(([x, y]): Placement => {
    const position = onWater(x, y, 0.016)
    return { position, rotation: facing(-0.7, 0.5), scale: pixelSize(position) * r.range(18, 25), color: new Color('#e9e3c4') }
  })
  for (let i = 0; i < 34; i++) {
    const position = onWater(r.pick([r.range(-700, -60), r.range(2060, 2700), r.range(300, 1700)]), r.range(1390, 1560), 0.014)
    small.push({ position, rotation: facing(-0.8, 0.5), scale: pixelSize(position) * 20, color: new Color('#e9e3c4') })
  }
  group.add(instances(flower(5, '#d1a92c', 0.1), float, small))

  for (const petals of new Set(FLOATING.map(f => f[4]))) {
    const list = FLOATING.filter(f => f[4] === petals).map(([x, y, size, tone]): Placement => {
      const position = onWater(x, y, 0.014)
      return { position, rotation: facing(-0.65, 0.4), scale: pixelSize(position) * size * 1.1, color: new Color(tone) }
    })
    group.add(instances(flower(petals, petals === 4 ? '#1c1418' : '#c79a2a'), float, list))
  }

  // Garland of violets at the collar.
  const violets: Placement[] = [], collar = [[574, 888], [592, 876], [610, 866], [628, 857], [643, 846], [652, 834], [655, 824]] as const
  for (let i = 0; i < 20; i++) {
    const f = r.next() * (collar.length - 1), k = Math.min(collar.length - 2, Math.floor(f)), t = f - k
    const x = collar[k][0] + (collar[k + 1][0] - collar[k][0]) * t, y = collar[k][1] + (collar[k + 1][1] - collar[k][1]) * t
    const position = onWater(x + r.spread(5), y + r.spread(4), 0.058 + 0.02 * r.next())
    violets.push({ position, rotation: facing(-0.5, 0.9), scale: pixelSize(position) * r.range(9, 15), color: new Color('#4a3a78').multiplyScalar(r.range(0.6, 1.2)) })
  }
  group.add(instances(flower(5, '#241a3a'), float, violets))

  const spikes: Placement[] = []
  for (const [x, y, length] of LOOSESTRIFE) for (let i = 0; i < length * 0.9; i++) {
    const t = r.next(), position = atDepth(x + r.spread(9 * (0.4 + t)) + t * 6, y + t * length, -0.95 + r.spread(0.03))
    spikes.push({ position, rotation: facing(0, 1), scale: pixelSize(position) * r.range(8, 13), color: new Color('#a4588f').multiplyScalar(r.range(0.75, 1.25)) })
  }
  for (let i = 0; i < 90; i++) {
    const position = atDepth(r.range(1845, 2150), r.range(622, 735), -0.62 + r.spread(0.08))
    spikes.push({ position, rotation: facing(-0.2, 0.7), scale: pixelSize(position) * r.range(7, 11), color: new Color('#8f9ccb').multiplyScalar(r.range(0.85, 1.15)) })
  }
  group.add(instances(flower(5, '#cfc06a'), petal(sway(0.02)), spikes))

  // Leaf rosettes at the bottom edge and the forget-me-not cushion on the right bank.
  const greens: Placement[] = [], c = new Color()
  for (const [x, y, n] of [[245, 1330, 11], [430, 1335, 13], [545, 1300, 15], [590, 1340, 12], [120, 1400, 10], [700, 1420, 12], [900, 1450, 12], [1500, 1470, 12]] as const) {
    for (let i = 0; i < n; i++) {
      const position = onWater(x + r.spread(24), y + r.spread(12), 0.02), a = r.spread(1.35)
      greens.push({ position, rotation: new Quaternion().setFromEuler(new Euler(-0.75 + r.spread(0.7), r.spread(1.2), a, 'YXZ')), scale: pixelSize(position) * r.range(36, 68), color: c.set('#6f8a58').multiplyScalar(r.range(0.55, 1.05)).clone() })
    }
  }
  for (let i = 0; i < 520; i++) {
    const x = r.range(1820, 2300), y = r.range(625, 750), position = atDepth(x, y, -0.68 + r.spread(0.1))
    greens.push({ position, rotation: facing(0, 0.8), scale: pixelSize(position) * r.range(26, 46), color: pick(x, y, c).lerp(new Color('#3f6b2c'), 0.35).multiplyScalar(r.range(0.8, 1.2)).clone() })
  }
  group.add(instances(leaf(0.27, 0.5, 0.12), painted({ position: sway(0.01), contrast: 0.3 }), greens))
  return group
}
