/**
 * Census of the leaves, stalks and hairs that can be seen from the places the pointer takes the camera to.
 * Each one is painted flat in a colour of its own; those whose colour never shows are left out of the drawing.
 * Run it again after changing the vegetation, the hair or the range of the camera, with `npm run dev` running:
 *
 *   node tools/seen.mjs [http://localhost:5173/]
 *
 * It needs Playwright, here or in the `node_modules` that the PLAYWRIGHT variable points to.
 */
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)('playwright')
const file = new URL('../src/data/seen.json', import.meta.url)
const site = process.argv[2] ?? 'http://localhost:5173/'

/** Screens: a very wide one, and a close look at her hair. Upright ones show more above and below, and draw it all. */
const SCREENS = [{ size: [2800, 1000] }, { size: [1200, 800], zoom: [280, 640, 720] }]
const YAWS = [-15, -10, -5, 0, 5, 10, 15], PITCHES = [-8, -3, 0, 6, 12], TIMES = [3, 31]
/** Pixels that a leaf, or a stalk or a hair, must cover in some view to be worth drawing. */
const ENOUGH = { copy: 6, part: 2 }

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const views = YAWS.flatMap(yaw => SCREENS.map(screen => ({ ...screen, yaw })))
const found = {}, start = Date.now()
/** Pages of their own look at a share of the views each. */
const work = async share => {
  const page = await browser.newPage()
  page.on('pageerror', e => console.error(e.message))
  await page.goto(`${site}?still&webgl&census`)
  await page.waitForFunction(() => window.still, null, { timeout: 60000 })
  for (let view; (view = share.shift());) {
    await page.setViewportSize({ width: view.size[0], height: view.size[1] })
    const part = await page.evaluate(async ({ size: [width, height], zoom, yaw, PITCHES, TIMES, ENOUGH }) => {
      const url = performance.getEntriesByType('resource').map(r => r.name)
      const { MeshBasicNodeMaterial, RenderTarget, Float32BufferAttribute, NearestFilter } = await import(url.find(n => /three_webgpu\.js/.test(n)))
      const { attribute, instanceIndex, vec3, vec4, float, varying } = await import(url.find(n => /three_tsl\.js/.test(n)))
      dispatchEvent(new Event('resize'))
      if (zoom) {
        rig.camera.aspect = 2000 / 1360
        rig.camera.setViewOffset(2000, 1360, zoom[0], zoom[1], zoom[2], zoom[2] * height / width)
      } else rig.camera.clearViewOffset()
      const names = Object.keys(crowds), first = {}
      let total = 1
      for (const name of names) {
        first[name] = total
        total += crowds[name].size
      }
      const real = new Map(), hidden = []
      window.flat ??= new Map()
      scene.traverse(o => {
        if (!o.isMesh || !o.visible) return
        // What lets others show through hides nothing.
        if (o.material.opacityNode || o.name === 'surface' || o.name === 'pollen') { o.visible = false; hidden.push(o); return }
        const own = o.isInstancedMesh ? o : o.userData.from ?? o, name = names.find(n => crowds[n].mesh === own)
        if (!flat.has(o)) {
          const m = new MeshBasicNodeMaterial({ side: o.material.side })
          m.positionNode = o.material.positionNode
          let id = float(0)
          if (name && o.isInstancedMesh) id = varying(float(instanceIndex)).add(first[name])
          else if (name) {
            const vertex = crowds[name].ends, part = new Float32Array(vertex.at(-1))
            vertex.forEach((end, i) => part.fill(i, i ? vertex[i - 1] : 0, end))
            o.geometry.setAttribute('part', new Float32BufferAttribute(part, 1))
            id = attribute('part', 'float').add(first[name])
          }
          const n = id.add(0.5).floor()
          m.fragmentNode = vec4(vec3(n.mod(256), n.div(256).floor().mod(256), n.div(65536).floor()).div(255), 1)
          flat.set(o, m)
        }
        real.set(o, o.material)
        o.material = flat.get(o)
      })
      const background = scene.background, target = new RenderTarget(width, height, { minFilter: NearestFilter, magFilter: NearestFilter })
      scene.background = null
      const wind = v => { settings.wind.value = v }, best = new Uint32Array(total), now = new Uint32Array(total)
      for (const [i, pitch] of PITCHES.entries()) for (const time of TIMES) {
        wind(time === TIMES[1] ? 1.2 : 0.5)
        pose(time, yaw, pitch)
        renderer.setRenderTarget(target)
        renderer.setClearColor(0, 1)
        renderer.clear()
        renderer.render(scene, rig.camera)
        const px = await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height)
        renderer.setRenderTarget(null)
        now.fill(0)
        for (let k = 0; k < px.length; k += 4) now[px[k] + px[k + 1] * 256 + px[k + 2] * 65536]++
        for (let k = 0; k < total; k++) if (now[k] > best[k]) best[k] = now[k]
      }
      wind(0.5)
      target.dispose()
      scene.background = background
      real.forEach((m, o) => { o.material = m })
      hidden.forEach(o => { o.visible = true })
      const out = {}
      for (const name of names) {
        const { size, order, mesh } = crowds[name], list = []
        // Copies are numbered in the order they are drawn; merged parts, in their own.
        for (let k = 0; k < size; k++) if (best[first[name] + k] >= (mesh.isInstancedMesh ? ENOUGH.copy : ENOUGH.part)) list.push(mesh.isInstancedMesh ? order[k] : k)
        out[name] = { size, list }
      }
      return out
    }, { ...view, PITCHES, TIMES, ENOUGH })
    for (const [name, { size, list }] of Object.entries(part)) {
      const all = (found[name] ??= { size, set: new Set() }).set
      list.forEach(i => all.add(i))
    }
    console.log(((Date.now() - start) / 1000).toFixed(), 's', view.size.join('×'), view.yaw, Object.entries(found).map(([n, { size, set }]) => `${n} ${set.size}/${size}`).join(', '))
  }
}
await Promise.all([work(views), work(views), work(views)])
await browser.close()

const census = Object.fromEntries(Object.entries(found).map(([name, { size, set }]) => {
  const bits = Buffer.alloc(Math.ceil(size / 8))
  for (const i of set) bits[i >> 3] |= 1 << (i & 7)
  return [name, { size, bits: bits.toString('base64') }]
}))
writeFileSync(file, `${JSON.stringify(census, null, 1)}\n`)
