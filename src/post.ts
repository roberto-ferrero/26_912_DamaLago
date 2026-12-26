import { BlendMode, MaterialBlending, Matrix4, Mesh, RenderPipeline, Vector4, type Camera, type Object3D, type PerspectiveCamera, type Scene, type WebGPURenderer } from 'three/webgpu'
import { Fn as fn, If as when, Loop as loop, cos, dot, exp, float, floor, fract, interleavedGradientNoise, max, mix, mrt, output, pass, positionView, rtt, screenCoordinate, screenSize, screenUV, sin, smoothstep, sqrt, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { PAINTING, restCamera } from './painting'
import { DAYLIGHT, beams, lit, mist } from './scene/air'
import { noise, type N } from './scene/materials'
import { settings } from './settings'

const { strokes, air, mood, grade } = settings
const Fn = fn as N, If = when as N, Loop = loop as N

/**
 * Brushwork of each part of the picture: names of its objects and half length of the strokes in pixels of
 * the painting. Measured on it: long strokes on water and blades, small dabs on foliage and flowers.
 */
const ZONES: [N, number, string[]][] = [
  [strokes.water.amount.negate(), 13, ['bed', 'weed', 'surface']],
  [strokes.irises, 13, ['irises']],
  [strokes.plants, 5.5, ['bush', 'leaves', 'boughs', 'ground', 'fringe', 'backdrop']],
  [strokes.flowers, 4.5, ['flowers', 'petals']],
  [strokes.ophelia, 7, ['ophelia']],
  [strokes.flowers.mul(0.06), 3, ['fallen']]
]
/** Half width, much the same everywhere: that of a fine sable brush. */
const WIDTH = 2.1

/** What each material writes beside its colour: share of brushwork (below zero on the water), length of the strokes and distance. */
const brush = (share: N, length: number) => vec4(share, length / 16, positionView.z.negate(), output.a)

/** Tone, as the eye reads it, that contrast leaves in its place: the middle one of the painting. */
const MIDDLE = 0.36
/** Brightness and contrast of the finished picture. Black and white stay where they are, so nothing is burnt or lost. */
const graded = (colour: N): N => {
  const gain: N = mix(float(1), grade.brightness, mood), power: N = mix(float(1), grade.contrast, mood)
  const tone: N = colour.clamp(0.00001, 1).pow(1 / 2.2).toVar()
  const lit: N = tone.mul(gain).div(tone.mul(gain.sub(1)).add(1)).toVar()
  const high: N = lit.pow(vec3(power)), low: N = lit.oneMinus().max(0).pow(vec3(power)).mul(float(MIDDLE / (1 - MIDDLE)).pow(power.sub(1)))
  return high.div(high.add(low)).pow(2.2)
}

/** The scene as a painter's surface: brushwork, beams of light and damp air over the plain render. */
export class Picture {
  private pipeline: RenderPipeline
  private pass
  private lens = uniform(new Vector4())
  private view = uniform(new Matrix4())

  constructor(private renderer: WebGPURenderer, scene: Scene, camera: PerspectiveCamera) {
    for (const [share, length, names] of ZONES) for (const name of names) scene.getObjectByName(name)!.traverse((o: Object3D) => {
      if (o instanceof Mesh) o.material.mrtNode = mrt({ brush: brush(share, length) })
    })
    this.pass = pass(scene, camera, { samples: 4 })
    // What is half transparent also mixes its brushwork and its distance with those behind it.
    this.pass.setMRT(mrt({ output, brush: brush(float(0), 5) }).setBlendMode('brush', new BlendMode(MaterialBlending)))
    this.pipeline = new RenderPipeline(renderer, this.compose())
  }

  private compose() {
    const plain: N = this.pass.getTextureNode('output'), info: N = this.pass.getTextureNode('brush')
    const lens: N = this.lens, view: N = this.view
    const rest = restCamera()
    const toRest = uniform(new Matrix4().multiplyMatrices(rest.projectionMatrix, rest.matrixWorld.clone().invert())) as N
    /** Line of sight through a point of the screen, one metre deep. */
    const sight = (at: N): N => vec3(at.x.mul(2).sub(1).add(lens.z).mul(lens.x), at.y.mul(-2).add(1).add(lens.w).mul(lens.y), -1)
    const world = (at: N, depth: N): N => view.mul(vec4(sight(at).mul(depth), 1)).xyz

    // Direction of the forms: structure tensor, first per pixel and then gathered around.
    const slope = rtt(Fn(() => {
      const step = vec2(1.4).div(screenSize), at: N = screenUV
      const tone = (x: number, y: number): N => sqrt(dot(plain.sample(at.add(step.mul(vec2(x, y)))).rgb.clamp(0, 1), vec3(0.3, 0.55, 0.15)))
      const [a, b, c, d, e, f, g, h] = [tone(-1, -1), tone(0, -1), tone(1, -1), tone(-1, 0), tone(1, 0), tone(-1, 1), tone(0, 1), tone(1, 1)]
      const x: N = c.add(e.mul(2)).add(h).sub(a).sub(d.mul(2)).sub(f), y: N = f.add(g.mul(2)).add(h).sub(a).sub(b.mul(2)).sub(c)
      return vec4(x.mul(x), y.mul(y), x.mul(y), 1)
    })(), null, null, { resolutionScale: 0.5, depthBuffer: false } as object) as N
    const flow = rtt(Fn(() => {
      const step = vec2(4.2).div(screenSize), at: N = screenUV, sum: N = vec3(0).toVar()
      Loop({ start: -2, end: 2, condition: '<=', type: 'float', name: 'v' }, ({ v }: N) => {
        Loop({ start: -2, end: 2, condition: '<=', type: 'float', name: 'u' }, ({ u }: N) => {
          sum.addAssign(slope.sample(at.add(step.mul(vec2(u, v)))).xyz.mul(exp(u.mul(u).add(v.mul(v)).mul(-0.3))))
        })
      })
      // Where nothing shows a direction the hand moves sideways.
      return vec4(sum.add(vec3(0, 0.0012, 0)), 1)
    })(), null, null, { resolutionScale: 0.25, depthBuffer: false } as object) as N
    /** Way of the stroke at a point. On the water (1) the hand keeps close to the horizontal. */
    const along = (at: N, wet: N): N => {
      const t = flow.sample(at).level(0)
      const angle: N = t.z.mul(2).atan(t.x.sub(t.y).sub(t.x.add(t.y).mul(wet).mul(0.95))).mul(0.5).add(Math.PI / 2)
      return angle
    }

    const painted = Fn(() => {
      const at: N = screenUV, own: N = plain.sample(at).rgb.min(1).toVar(), data: N = info.sample(at).toVar()
      // The strokes lie on the things: their place is that of the painting's own pixels, and they stay there when the camera moves.
      const spot: N = toRest.mul(vec4(world(at, data.z), 1)).toVar(), far: N = max(spot.w, 0.05)
      const place: N = spot.xy.div(far).mul(vec2(0.5, -0.5)).add(0.5).mul(vec2(PAINTING.width, PAINTING.height)).toVar()
      const scale: N = screenSize.y.mul(0.5).div(lens.y).mul(far).div(max(data.z, 0.05)).div(rest.projectionMatrix.elements[5] * PAINTING.height / 2).toVar()
      const texel: N = vec2(1, 1).div(screenSize)
      // The water is painted with a brush of its own.
      const { water } = strokes, wet: N = step(data.x, 0).toVar()
      const asked: N = data.x.abs().mul(mix(strokes.amount, float(1), wet)).toVar(), amount: N = asked.min(1).toVar(), size: N = mix(strokes.size, water.size, wet).toVar()
      const grip: N = float(1).div(asked.sub(1).clamp(0, 5).mul(6).add(1)).toVar()
      const length: N = max(data.y.mul(16).mul(size).mul(mix(float(1), water.length, wet)), 1.5).toVar(), width: N = size.mul(WIDTH).toVar()

      // Underpainting: the colour dragged along the form.
      const angle: N = along(at, wet).toVar(), drag: N = vec2(cos(angle), sin(angle)).mul(length.mul(scale)).mul(texel).mul(0.4).toVar()
      const sum: N = own.toVar(), weight: N = float(1).toVar()
      Loop({ start: -1.5, end: 1.5, condition: '<=', type: 'float', name: 'w' }, ({ w }: N) => {
        const c: N = plain.sample(at.add(drag.mul(w))).level(0).rgb.min(1).toVar(), d: N = sqrt(c.max(0)).sub(sqrt(own.max(0)))
        const share: N = exp(dot(d, d).mul(-40)).toVar()
        sum.addAssign(c.mul(share))
        weight.addAssign(share)
      })
      const colour: N = sum.div(weight).toVar(), relief: N = float(0).toVar()

      // Two coats of strokes, the second one finer. Each takes the colour found at its centre.
      const cell: N = vec2(0).toVar()
      Loop({ start: 0, end: 1, condition: '<=', type: 'float', name: 'coat' }, ({ coat }: N) => {
        const grid: N = length.mul(coat.mul(-0.35).add(1)).mul(1.05).toVar(), shift: N = coat.mul(0.37)
        cell.assign(floor(place.div(grid).add(shift)))
        Loop({ start: -1, end: 1, condition: '<=', type: 'float', name: 'v' }, ({ v }: N) => {
          Loop({ start: -1, end: 1, condition: '<=', type: 'float', name: 'u' }, ({ u }: N) => {
            const c: N = cell.add(vec2(u, v)).toVar()
            const seed: N = fract(sin(vec3(dot(c, vec2(12.989, 78.233)), dot(c, vec2(39.346, 11.135)), dot(c, vec2(73.156, 52.235))).add(coat.mul(17))).mul(vec3(4375.85, 2843.37, 3517.61))).toVar()
            const off: N = c.add(0.5).add(seed.xy.sub(0.5).mul(0.9)).sub(shift).mul(grid).sub(place).toVar()
            // Most strokes around do not get as far as this point: nothing else is read for them.
            If(dot(off, off).lessThan(grid.mul(grid).mul(1.3)), () => {
              const there: N = at.add(off.mul(scale).mul(texel)).toVar()
              const turn: N = along(there, wet).add(seed.z.sub(0.5).mul(0.3)).toVar(), way: N = vec2(cos(turn), sin(turn))
              const x: N = dot(off, way).div(grid).toVar(), y: N = dot(off, vec2(way.y.negate(), way.x)).div(width.mul(coat.mul(-0.25).add(1))).toVar()
              const rim: N = x.mul(x).mul(x).mul(x).add(y.abs()).toVar()
              If(rim.lessThan(1.4), () => {
                const bristles: N = (texture(noise, vec2(x.mul(0.05).add(seed.x), y.mul(0.11).add(seed.y))) as N).level(0).b.sub(0.5).mul(2.4).toVar()
                const inside: N = smoothstep(1, 0.62, rim.add(bristles.mul(x.abs()).mul(0.5)))
                const taken: N = plain.sample(there).level(0).rgb.min(1).toVar(), d: N = sqrt(taken.max(0)).sub(sqrt(own.max(0)))
                // A stroke does not cross into something of another colour: forms keep their edges, until more than all is asked for.
                // Nor does the water take its colour from what stands out of it, or the other way round.
                // On the water they do blend a little, as reflections and foam are painted wet in wet.
                const kin: N = step(info.sample(there).level(0).x, 0).sub(wet).abs().oneMinus()
                const cover: N = inside.mul(kin).mul(exp(dot(d, d).mul(mix(float(-22), float(-7), wet)).mul(grip))).mul(0.92).toVar()
                // Each load of the brush is a little lighter or darker, warmer or colder than the last one.
                const load: N = seed.z.sub(0.5).mul(2).mul(water.variation).mul(wet).toVar(), hue: N = mix(vec3(0.75, 0.5, 0.3), vec3(0.4, 0.62, 0.5), seed.x)
                taken.assign(taken.mul(load.mul(0.38).add(1)).add(hue.mul(load.max(0)).mul(0.028)))
                colour.assign(mix(colour, taken, cover))
                relief.assign(mix(relief, bristles.mul(0.6).add(y.mul(dot(vec2(way.y.negate(), way.x), vec2(0.6, 0.8)))), cover))
              })
            })
          })
        })
      })
      const height: N = relief.mul(mix(strokes.relief, water.relief, wet)).toVar()
      // Thick paint also catches light where the colour is almost black.
      const raised: N = colour.mul(height.mul(0.22).add(1)).add(vec3(0.05, 0.05, 0.042).mul(height.max(0)).mul(0.3).mul(wet))
      return vec4((mix as N)(own, raised, amount), 1)
    })

    // Damp air between the camera and whatever is seen, dust lit by the beams and light that falls on things. All of it is soft, so few points are enough.
    const damp = rtt(Fn(() => {
      const at: N = screenUV, reach: N = info.sample(at).z.clamp(0.5, 5.2), from: N = view.mul(vec4(0, 0, 0, 1)).xyz.toVar()
      const ray: N = view.mul(vec4(sight(at), 0)).xyz.toVar(), start = 0.7, STEPS = 9
      const pace: N = max(reach.sub(start), 0).div(STEPS).toVar(), t: N = pace.mul(interleavedGradientNoise(screenCoordinate.xy)).add(start).toVar()
      const sum: N = float(0).toVar()
      Loop(STEPS, () => {
        sum.addAssign(mist(from.add(ray.mul(t))))
        t.addAssign(pace)
      })
      // The beams light up what they fall on, and the dust that they cross on their way.
      const dust: N = float(0).toVar(), here: N = float(0).toVar()
      If(air.rays.mul(mood).greaterThan(0.001), () => {
        const depth: N = info.sample(at).level(0).z.clamp(0.1, 30).toVar()
        dust.assign(beams(from, ray, depth))
        here.assign(lit(from.add(ray.mul(depth))))
      })
      return vec4(sum.mul(pace), dust, here, 1)
    })(), null, null, { resolutionScale: 0.35, depthBuffer: false } as object) as N

    return Fn(() => {
      const at: N = screenUV, step: N = vec2(2.2).div(screenSize), sum: N = vec3(0).toVar()
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) sum.addAssign(damp.sample(at.add(step.mul(vec2(x, y)))).xyz.mul(0.2))
      const veil: N = exp(sum.x.mul(air.haze).mul(mood).mul(-0.42)).oneMinus()
      const seen: N = painted().rgb.mul(sum.z.mul(air.rays).mul(mood).mul(0.55).mul(DAYLIGHT).add(1)).toVar()
      const rays: N = exp(sum.y.mul(air.rays).mul(mood).mul(-0.62)).oneMinus()
      const veiled: N = mix(seen, vec3(0.2, 0.225, 0.16), veil)
      return vec4(graded(veiled.add((mix as N)(vec3(0.78, 0.84, 0.5), DAYLIGHT, rays.mul(4).clamp(0, 1)).mul(rays).mul(veiled.oneMinus().clamp(0, 1)))), 1)
    })()
  }

  /** Pixels of the render for each one of the picture. The strokes, which are what the eye rests on, are always painted in full. */
  set detail(scale: number) {
    this.pass.setResolutionScale(scale)
  }

  /** Samples per pixel, 4 or 1. The strokes already soften the edges that are left without them. */
  set samples(count: number) {
    if (this.pass.options.samples === count) return
    this.pass.options.samples = this.pass.renderTarget.samples = count
    this.pass.renderTarget.dispose()
  }

  private look(camera: Camera) {
    camera.updateWorldMatrix(true, false)
    const m = (camera as PerspectiveCamera).projectionMatrix.elements
    this.view.value.copy(camera.matrixWorld)
    this.lens.value.set(1 / m[0], 1 / m[5], m[8], m[9])
    this.pass.camera = camera
  }

  compile(camera: Camera) {
    this.look(camera)
    return this.pass.compileAsync(this.renderer)
  }

  render(camera: Camera) {
    this.look(camera)
    this.pipeline.render()
  }
}
