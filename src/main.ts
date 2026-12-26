import { Color, MathUtils, Scene, WebGPURenderer } from 'three/webgpu'
import './styles.css'
import { CameraRig, FreeCamera, view } from './camera'
import { PAINTING, loadPainting } from './painting'
import { Picture } from './post'
import { Quality } from './quality'
import { settings, tempo } from './settings'
import { blow, pollen } from './scene/air'
import { banks } from './scene/banks'
import { crowds, showAll } from './scene/crowds'
import { dragonflies } from './scene/dragonflies'
import { Drifters } from './scene/drifters'
import { Fallen } from './scene/fallen'
import { touch, widen } from './scene/ripples'
import { flowers } from './scene/flowers'
import { ophelia3d } from './scene/ophelia'
import { above, river } from './scene/river'
import { compare, createCompare } from './ui/compare'
import { Intro } from './ui/intro'
import { createPanel } from './ui/panel'
import { createStructure } from './ui/structure'
import { Sound } from './ui/sound'
import { createVitals } from './ui/vitals'
import { Writing } from './ui/writing'

const query = new URLSearchParams(location.search)
const stage = document.getElementById('stage')!
const canvas = document.getElementById('scene') as HTMLCanvasElement

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

async function start() {
  const intro = new Intro(query.has('still') || query.has('direct'))
  await intro.prepare()
  await intro.step(0)
  const renderer = new WebGPURenderer({ canvas, antialias: false, forceWebGL: query.has('webgl') })
  await Promise.all([renderer.init(), loadPainting()])

  await intro.step(1)

  const scene = new Scene()
  scene.background = new Color('#0c0f08')
  const rig = new CameraRig()
  scene.add(rig.root)
  await intro.step(2)
  scene.add(banks())
  await intro.step(3)
  scene.add(river())
  await intro.step(4)
  scene.add(ophelia3d())
  await intro.step(5)
  const drifters = new Drifters()
  const blooms = flowers()
  blooms.name = 'flowers'
  drifters.mesh.name = 'petals'
  const insects = dragonflies(), fallen = new Fallen()
  fallen.group.name = 'fallen'
  scene.add(blooms, above(drifters.mesh), above(insects.group), above(fallen.group), above(pollen()))
  const structure = createStructure(scene), free = new FreeCamera(rig, canvas)
  const picture = new Picture(renderer, scene, rig.camera)

  const refreshCompare = createCompare(stage)
  /** Kinds of screen and ways of the camera that nobody took a census of show things that were left out. */
  const uncounted = () => view.yaw > 15 || view.up > 12 || view.down > 8 || rig.camera.aspect > 2.8 || rig.camera.aspect < 1.4
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = stage
    renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(quality.pixels / (w * h))))
    renderer.setSize(w, h, false)
    rig.resize(w / h)
    free.resize()
    // On the body: the measures of the intro and of the white frame derive from it there.
    document.body.style.setProperty('--painting-width', `${Math.min(w, h * PAINTING.aspect)}px`)
  }
  const quality = new Quality(renderer, picture, resize)
  addEventListener('resize', resize)
  resize()

  const animate = (time: number) => {
    settings.time.value = time
    blow(time)
    drifters.update(time)
    insects.update(time)
  }

  const backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
  document.documentElement.dataset.backend = backend

  let eye = rig.camera
  // In English, as Shakespeare wrote it, unless the address asks for `lang=es`.
  const writing = new Writing(stage, query.get('lang')?.toLowerCase().startsWith('es') ? 'es' : 'en', (picture, leaf, x, y, size) => {
    const { clientWidth: w, clientHeight: h } = stage
    fallen.drop(picture, leaf, (2 * x) / w - 1, 1 - (2 * y) / h, size / h, eye)
  })
  if (query.has('still')) {
    // Single frames on demand, used to check the framing against the painting.
    const pose = (time: number, yaw: number, pitch: number) => {
      rig.set(yaw, pitch)
      animate(time)
    }
    Object.assign(window, {
      still: async (time = 0, yaw = 0, pitch = 0, life = 1, mood = life) => {
        settings.life.value = life
        settings.mood.value = mood
        pose(time, yaw, pitch)
        const { zoom, eye } = window as unknown as { zoom?: [number, number, number]; eye?: number[] }
        if (eye) {
          // From anywhere in the set: position and target.
          free.camera.position.fromArray(eye)
          if (eye.length > 6) free.camera.up.set(eye[6], eye[7], eye[8])
          free.camera.lookAt(eye[3], eye[4], eye[5])
          showAll(true)
          return picture.render(free.camera)
        }
        showAll(uncounted())
        if (zoom) {
          const [x, y, w] = zoom
          rig.camera.aspect = PAINTING.aspect
          rig.camera.setViewOffset(PAINTING.width, PAINTING.height, x, y, w, (w * stage.clientHeight) / stage.clientWidth)
        }
        picture.render(rig.camera)
      },
      settings, compare, refreshCompare, scene, renderer, structure, picture, crowds, showAll, rig, pose, quality, writing, fallen, touch, widen
    })
    return
  }

  const roam = (on: boolean) => {
    on ? free.enter() : free.leave()
    document.body.classList.toggle('roaming', on)
    if (on && compare.mode !== 'off') {
      compare.mode = 'off'
      refreshCompare()
    }
    panel.controllersRecursive().forEach(c => c.updateDisplay())
  }
  const panel = createPanel({ compare: refreshCompare, volume: () => sound.setVolume(), free: roam, write: () => writing.restart() }, structure, quality, backend)
  byId<HTMLButtonElement>('home').onclick = () => roam(false)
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
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || opening() || (e.target instanceof HTMLInputElement && e.target.type !== 'checkbox')) return
    const key = e.key.toLowerCase()
    if (key === 'i') showPanel(panel._hidden)
    if (key === 'c') roam(!view.free)
    if (key === 'escape' && view.free) roam(false)
  })
  const sound = new Sound(byId<HTMLButtonElement>('sound'), byId('musicHint') ?? document.createElement('span'), byId('audioChoice'))

  stage.addEventListener('pointermove', e => {
    if (opening() || view.free) return
    const box = stage.getBoundingClientRect()
    rig.aim((2 * (e.clientX - box.left)) / box.width - 1, 1 - (2 * (e.clientY - box.top)) / box.height)
  })
  document.documentElement.addEventListener('pointerleave', () => rig.aim(0, 0))
  await quality.tune(() => picture.compile(rig.camera), () => {
    // As it is when everything is awake.
    settings.life.value = settings.mood.value = 1
    animate(0)
    picture.render(rig.camera)
  })
  settings.mood.value = 0
  const count = createVitals(byId('vitals'), backend, () => quality.label)
  let first = true, dirty = true
  addEventListener('resize', () => { dirty = true })
  let clock = 0, last = performance.now()
  await renderer.setAnimationLoop(now => {
    const delta = Math.min(0.1, (now - last) / 1000)
    last = now
    settings.life.value = intro.life
    // Beams, pollen and dragonflies come in slowly once the frame is open.
    if (!opening()) settings.mood.value = Math.min(1, settings.mood.value + delta / 7)
    tempo.now = MathUtils.damp(tempo.now, tempo.speed, 3, delta)
    clock += delta * settings.life.value * tempo.now
    // The scene stands still behind the painting until it starts to wake up.
    if (opening() && !dirty && settings.life.value === 0) return
    dirty = false
    rig.step(delta)
    animate(clock)
    const camera = free.step(delta), start = performance.now()
    eye = camera
    widen(delta * tempo.now)
    fallen.update(delta * tempo.now)
    showAll(camera !== rig.camera || uncounted())
    picture.render(camera)
    if (!opening()) {
      count(now)
      quality.watch(delta, start)
      writing.step(delta)
    }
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
