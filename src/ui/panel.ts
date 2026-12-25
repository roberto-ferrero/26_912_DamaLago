import GUI from 'lil-gui'
import { settings } from '../settings'
import { compare } from './compare'
import { music } from './sound'
import { view } from '../camera'
import type { createStructure } from './structure'

export function createPanel(refresh: { compare: () => void; volume: () => void; free: (on: boolean) => void }, structure: ReturnType<typeof createStructure>, backend: string) {
  const gui = new GUI({ title: `Control Panel · ${backend}`, width: 300 })
  const { water } = settings

  const camera = gui.addFolder('Camera')
  camera.add(view, 'free').name('Free camera (C)').onChange(refresh.free)
  camera.add(view, 'locked').name('Lock to the painting')
  camera.add(view, 'yaw', 0, 20, 0.5).name('Pan, sideways (°)')
  camera.add(view, 'up', 0, 12, 0.5).name('Pan, up (°)')
  camera.add(view, 'down', 0, 8, 0.5).name('Pan, down (°)')

  const build = gui.addFolder('Structure').close()
  build.add(structure.wire, 'on').name('Wireframe').onChange(structure.wire.apply)
  for (const part of structure.parts) build.add(part, 'shown').name(part.label)

  const river = gui.addFolder('River')
  river.add(water.transparency, 'value', 0, 1, 0.01).name('Transparency')
  river.add(water.flow, 'value', 0, 0.6, 0.01).name('Current (m/s)')
  river.add(water.ripples, 'value', 0, 1.5, 0.01).name('Ripples')
  river.add(water.refraction, 'value', 0, 2, 0.01).name('Refraction')
  river.add(water.reflection, 'value', 0, 1.5, 0.01).name('Reflections')
  river.add(water.glints, 'value', 0, 1.5, 0.01).name('Glints')
  river.add(water.foam, 'value', 0, 1.5, 0.01).name('Foam and wake')
  river.add(water.caustics, 'value', 0, 1.5, 0.01).name('Light on the bed')

  const life = gui.addFolder('Movement')
  life.add(settings.wind, 'value', 0, 2, 0.01).name('Wind')
  life.add(settings.petals, 'value', 0, 1, 0.01).name('Falling petals')
  life.add(settings.ophelia.float, 'value', 0, 2, 0.01).name('Ophelia floats')

  const look = gui.addFolder('Look')
  look.add(settings.ophelia.texture, 'value', 0, 1, 0.01).name('Painting texture')

  const sound = gui.addFolder('Sound')
  sound.add(music, 'volume', 0, 1, 0.01).name('Music volume').onChange(refresh.volume)

  const painting = gui.addFolder('Compare with the painting')
  painting.add(compare, 'mode', ['off', 'overlay', 'difference', 'wipe']).name('Mode').onChange((mode: string) => {
    if (mode !== 'off') {
      view.locked = true
      if (view.free) refresh.free(false)
    }
    camera.controllersRecursive().forEach(c => c.updateDisplay())
    refresh.compare()
  })
  painting.add(compare, 'opacity', 0, 1, 0.01).name('Opacity').onChange(refresh.compare)
  return gui
}
