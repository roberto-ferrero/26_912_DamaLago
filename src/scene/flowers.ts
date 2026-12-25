import { Color, Euler, Group, Mesh, Quaternion } from 'three/webgpu'
import { positionLocal, sin, vec3 } from 'three/tsl'
import { settings } from '../settings'
import { atDepth, onWater, pick, pixelSize } from '../painting'
import { random } from '../random'
import { onCloth } from './torso'
import { build, instances, leaf, merge, path, tube, type Placement } from './geometry'
import { above } from './river'
import { flutter, painted, swell, type N } from './materials'

/** Open flower facing +z, 1 unit across, with a coloured heart. */
function flower(petals: number, heart: string, cup = 0.18) {
  const parts = [], half = Math.min(petals === 4 ? 0.33 : 0.21, 0.5 * Math.sin(Math.PI / petals) * 1.12), steps = 7
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), lift = (i % 2) * 0.012, ragged = 1 + 0.09 * Math.sin(i * 2.4 + petals)
    const position: number[] = [], tone: number[] = [], index: number[] = []
    for (let j = 0; j <= steps; j++) {
      const t = j / steps, w = half * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * t ** 0.8)))) * (j === steps ? 0.45 : 1)
      const y = (0.03 + 0.47 * t - (j === steps ? 0.012 : 0)) * ragged, shade = 0.5 + 0.55 * t ** 0.8
      for (const side of [-1, 0, 1]) {
        const x = side * w, z = cup * t * t + lift + (side ? 0.05 * t * side * Math.sin(i * 1.7 + 1) + 0.03 * t : 0)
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
  [820, 1012, 52, '#c2281c', 4], [806, 884, 20, '#8b3464', 5], [815, 906, 18, '#d3502c', 5], [832, 910, 18, '#cf4526', 5], [850, 1016, 18, '#efe9d8', 13], [883, 1018, 22, '#efe9d8', 13], [625, 995, 30, '#dfa81a', 5], [752, 1014, 20, '#dda51c', 5], [718, 957, 20, '#d8b428', 5], [742, 958, 24, '#6a5fae', 6], [760, 962, 28, '#6f62b8', 6], [896, 990, 30, '#3a4bb2', 11], [606, 962, 26, '#a7688c', 7], [578, 980, 20, '#ad3423', 5], [568, 1006, 20, '#d9c4cf', 9], [508, 1008, 16, '#d8d1ad', 5], [530, 1010, 16, '#d8d1ad', 5], [813, 992, 24, '#d9a4ae', 5], [1064, 948, 18, '#d8ac24', 5], [1022, 954, 22, '#7d77c4', 6], [1006, 974, 14, '#a8202a', 5], [1302, 997, 42, '#5b3a82', 5], [1386, 1018, 18, '#6c78bf', 5], [1408, 1054, 28, '#e0a91a', 5], [1481, 1132, 40, '#d59a9a', 8], [1555, 797, 22, '#b9341a', 5], [1512, 794, 14, '#d9b3a3', 5], [1628, 802, 22, '#a35a75', 7], [1855, 1168, 26, '#b98a9b', 7], [1822, 1184, 18, '#b9b08c', 7], [1772, 1192, 20, '#76294c', 6], [1950, 1206, 22, '#6b3a6b', 6], [482, 888, 18, '#c46a5c', 6]
]

const petal = (position: N) => {
  const material = painted({ position, contrast: 0.2 })
  material.vertexColors = true
  return material
}

const STEMS: [number, number][][] = [
  [[500, 1010], [550, 1006], [610, 996]], [[800, 890], [860, 900], [935, 908]], [[870, 975], [930, 962], [1005, 958]], [[900, 985], [960, 968], [1030, 952]],
  [[1310, 1002], [1350, 1004], [1385, 995], [1410, 1022], [1440, 1057]], [[1440, 1050], [1470, 1046], [1500, 1053]], [[755, 965], [800, 955], [850, 958]],
  [[1800, 1190], [1870, 1183], [1965, 1194]], [[1812, 1204], [1880, 1228], [1948, 1245]], [[1850, 1200], [1920, 1202], [2010, 1212]], [[1520, 792], [1620, 806], [1745, 822]], [[1470, 1108], [1490, 1118], [1505, 1108]]
]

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
  group.add(instances(flower(5, '#c09a3c'), petal(flutter(0.014, 0.25)), roses))

  const bob = positionLocal.add(vec3(0, sin(settings.time.mul(1.1).add(positionLocal.x.mul(4))).mul(0.003).mul(settings.life), 0))
  const float = petal(bob), hers = petal(swell())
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
    // Millais painted small bunches: each flower brings a few lesser ones, except the poppy.
    const bunch = FLOATING.filter(f => f[4] === petals).flatMap(([x, y, size, tone]) => [
      [x, y, size, tone] as const,
      ...Array.from({ length: petals === 4 || petals === 13 ? 0 : 3 }, () => [x + r.spread(size * 0.8), y + r.spread(size * 0.4), size * r.range(0.4, 0.75), tone] as const)
    ])
    const list = bunch.map(([x, y, size, tone]): Placement => {
      const position = onWater(x, y, 0.012 + 0.008 * r.next())
      return { position, rotation: facing(-0.75, 0.75), scale: pixelSize(position) * size * r.range(0.85, 1.1), color: new Color(tone).multiplyScalar(r.range(0.62, 1.02)) }
    })
    group.add(instances(flower(petals, petals === 4 ? '#1c1418' : '#c79a2a', petals === 4 ? 0.26 : 0.3), hers, list))
  }

  // Garland of violets at the collar.
  const stems = STEMS.map(line => tube(path(line.map(([x, y]) => onWater(x, y, 0.007)), 14), t => 0.0022 * (1.2 - 0.6 * t), () => new Color('#55702f').multiplyScalar(r.range(0.6, 1.1)), 5))
  const stalk = painted({ position: swell(), contrast: 0.3 })
  stalk.vertexColors = true
  group.add(new Mesh(merge(stems), stalk))
  const violets: Placement[] = [], collar = [[572, 897], [592, 884], [610, 872], [628, 861], [643, 850], [654, 840], [664, 834]] as const
  for (let i = 0; i < 20; i++) {
    const f = r.next() * (collar.length - 1), k = Math.min(collar.length - 2, Math.floor(f)), t = f - k
    const x = collar[k][0] + (collar[k + 1][0] - collar[k][0]) * t, y = collar[k][1] + (collar[k + 1][1] - collar[k][1]) * t
    const position = onCloth(x + r.spread(5), y + r.spread(3))
    position.y += 0.006
    violets.push({ position, rotation: facing(-0.5, 0.9), scale: pixelSize(position) * r.range(7, 11), color: new Color('#3d3262').multiplyScalar(r.range(0.5, 1.15)) })
  }
  group.add(instances(flower(5, '#241a3a'), hers, violets))

  const spikes: Placement[] = []
  for (const [x, y, length] of LOOSESTRIFE) for (let i = 0; i < length * 0.9; i++) {
    const t = r.next(), position = atDepth(x + r.spread(9 * (0.4 + t)) + t * 6, y + t * length, -0.95 + r.spread(0.03))
    spikes.push({ position, rotation: facing(0, 1), scale: pixelSize(position) * r.range(8, 13), color: new Color('#a4588f').multiplyScalar(r.range(0.75, 1.25)) })
  }
  for (let i = 0; i < 90; i++) {
    const position = atDepth(r.range(1845, 2150), r.range(622, 735), -0.62 + r.spread(0.08))
    spikes.push({ position, rotation: facing(-0.2, 0.7), scale: pixelSize(position) * r.range(7, 11), color: new Color('#8f9ccb').multiplyScalar(r.range(0.85, 1.15)) })
  }
  group.add(instances(flower(5, '#cfc06a'), petal(flutter(0.018, 0.2)), spikes))

  // Leaf rosettes at the bottom edge and the forget-me-not cushion on the right bank.
  const greens: Placement[] = [], sprigs: Placement[] = [], c = new Color()
  for (const [x, y, n] of [[245, 1330, 11], [430, 1335, 13], [545, 1300, 15], [590, 1340, 12], [120, 1400, 10], [700, 1420, 12], [900, 1450, 12], [1500, 1470, 12]] as const) {
    for (let i = 0; i < n * 3; i++) {
      const position = onWater(x + r.spread(52), y + r.spread(26), 0.01 + 0.03 * r.next()), a = r.spread(1.45)
      greens.push({ position, rotation: new Quaternion().setFromEuler(new Euler(-0.75 + r.spread(0.7), r.spread(1.2), a, 'YXZ')), scale: pixelSize(position) * r.range(24, 50), color: c.set(r.pick(['#6f8a58', '#7c8f66', '#58743f', '#8b9a6a'])).multiplyScalar(r.range(0.55, 1.05)).clone() })
    }
  }
  // Foliage among the loose flowers of her garland.
  for (const [x, y, n, wide] of [[850, 1020, 16, 60], [900, 975, 14, 50], [1000, 965, 18, 50], [840, 900, 12, 60], [600, 990, 12, 50], [740, 962, 9, 30], [1440, 1030, 8, 40], [1880, 1195, 14, 70], [590, 895, 14, 40], [1620, 803, 10, 90]] as const) for (let i = 0; i < n; i++) {
    const position = onWater(x + r.spread(wide), y + r.spread(14), 0.008 + 0.008 * r.next())
    sprigs.push({ position, rotation: new Quaternion().setFromEuler(new Euler(-1.25 + r.spread(0.3), r.spread(0.5), r.range(0, 6.3), 'YXZ')), scale: pixelSize(position) * r.range(12, 30), color: c.set(r.pick(['#5a7a3a', '#6f8a58', '#3f5a2a'])).multiplyScalar(r.range(0.5, 1)).clone() })
  }
  for (let i = 0; i < 520; i++) {
    const x = r.range(1820, 2300), y = r.range(625, 750), position = atDepth(x, y, -0.68 + r.spread(0.1))
    greens.push({ position, rotation: facing(0, 0.8), scale: pixelSize(position) * r.range(26, 46), color: pick(x, y, c).lerp(new Color('#3f6b2c'), 0.35).multiplyScalar(r.range(0.8, 1.2)).clone() })
  }
  group.add(instances(leaf(0.27, 0.5, 0.12), painted({ position: flutter(0.008, 0.25), contrast: 0.3 }), greens), instances(leaf(0.27, 0.5, 0.12), painted({ position: swell(), contrast: 0.3 }), sprigs))
  return above(group)
}
