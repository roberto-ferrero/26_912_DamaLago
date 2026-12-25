import { Color, Scene, WebGPURenderer } from 'three/webgpu'
import './styles.css'
import { CameraRig } from './camera'
import { PAINTING, loadPainting } from './painting'
import { settings } from './settings'
import { banks } from './scene/banks'
import { Drifters } from './scene/drifters'
import { flowers } from './scene/flowers'
import { ophelia3d } from './scene/ophelia'
import { above, river } from './scene/river'
import { compare, createCompare } from './ui/compare'
import { Intro } from './ui/intro'
import { createPanel } from './ui/panel'
import { Sound } from './ui/sound'

const query = new URLSearchParams(location.search)
const stage = document.getElementById('stage')!
const canvas = document.getElementById('scene') as HTMLCanvasElement

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

async function start() {
  const intro = new Intro(query.has('still') || query.has('direct'))
  await intro.prepare()
  await intro.step(0)
  const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL: query.has('webgl') })
  await Promise.all([renderer.init(), loadPainting()])

  await intro.step(1)

  const scene = new Scene()
  scene.background = new Color('#0c0f08')
  const rig = new CameraRig()
  scene.add(rig.root)
  await intro.step(2)
  scene.add(banks())
  const irises = scene.getObjectByName('irises')!
  await intro.step(3)
  scene.add(river())
  await intro.step(4)
  const ophelia = ophelia3d()
  scene.add(ophelia)
  await intro.step(5)
  const drifters = new Drifters()
  scene.add(flowers(), above(drifters.mesh))

  const refreshCompare = createCompare(stage)
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = stage
    renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(3.2e6 / (w * h))))
    renderer.setSize(w, h, false)
    rig.resize(w / h)
    // On the body: the measures of the intro and of the white frame derive from it there.
    document.body.style.setProperty('--painting-width', `${Math.min(w, h * PAINTING.aspect)}px`)
  }
  addEventListener('resize', resize)
  resize()

  const animate = (time: number) => {
    settings.time.value = time
    // They give way to the left, or they would hide the face.
    irises.position.x = 0.0125 * Math.min(0, rig.yaw)
    const float = settings.life.value * settings.ophelia.float.value
    drifters.update(time)
    ophelia.position.y = 0.006 * float * Math.sin(time * 0.9)
    ophelia.rotation.x = 0.008 * float * Math.sin(time * 0.62)
    ophelia.rotation.z = 0.003 * float * Math.sin(time * 0.47)
  }

  const backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
  document.documentElement.dataset.backend = backend

  if (query.has('still')) {
    // Single frames on demand, used to check the framing against the painting.
    Object.assign(window, {
      still: async (time = 0, yaw = 0, pitch = 0, life = 1) => {
        settings.life.value = life
        rig.set(yaw, pitch)
        animate(time)
        const zoom = (window as unknown as { zoom?: [number, number, number] }).zoom
        if (zoom) {
          const [x, y, w] = zoom
          rig.camera.aspect = PAINTING.aspect
          rig.camera.setViewOffset(PAINTING.width, PAINTING.height, x, y, w, (w * stage.clientHeight) / stage.clientWidth)
        }
        renderer.render(scene, rig.camera)
      },
      settings, compare, refreshCompare, scene, renderer
    })
    return
  }

  const panel = createPanel({ compare: refreshCompare, volume: () => sound.setVolume() }, backend)
  const toggle = byId<HTMLButtonElement>('togglePanel')
  const showPanel = (on: boolean) => {
    on ? panel.show() : panel.hide()
    toggle.setAttribute('aria-expanded', String(on))
    toggle.querySelector('span')!.textContent = on ? 'Hide Control Panel' : 'Show Control Panel'
  }
  showPanel(query.has('panel'))
  toggle.onclick = () => showPanel(panel._hidden)
  const opening = () => document.body.classList.contains('opening')
  addEventListener('keydown', e => {
    if (e.key.toLowerCase() !== 'i' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || opening() || e.target instanceof HTMLInputElement) return
    showPanel(panel._hidden)
  })
  const sound = new Sound(byId<HTMLButtonElement>('sound'), byId('musicHint') ?? document.createElement('span'), byId('audioChoice'))

  stage.addEventListener('pointermove', e => {
    if (opening()) return
    const box = stage.getBoundingClientRect()
    rig.aim((2 * (e.clientX - box.left)) / box.width - 1, 1 - (2 * (e.clientY - box.top)) / box.height)
  })
  document.documentElement.addEventListener('pointerleave', () => rig.aim(0, 0))
  await renderer.compileAsync(scene, rig.camera)
  let first = true, dirty = true
  addEventListener('resize', () => { dirty = true })
  let clock = 0, last = performance.now()
  await renderer.setAnimationLoop(now => {
    const delta = Math.min(0.1, (now - last) / 1000)
    last = now
    settings.life.value = intro.life
    clock += delta * settings.life.value
    // The scene stands still behind the painting until it starts to wake up.
    if (opening() && !dirty && settings.life.value === 0) return
    dirty = false
    rig.step(delta)
    animate(clock)
    renderer.render(scene, rig.camera)
    if (first) {
      first = false
      intro.finish(() => sound.start()).catch(console.error)
    }
  })
}

start().catch(error => {
  console.error(error)
  document.getElementById('message')!.textContent = 'Could not start the scene. It needs WebGPU or WebGL 2 with hardware acceleration.'
})
