import GUI from 'lil-gui'
import { settings, tempo } from '../settings'
import { compare } from './compare'
import { music } from './sound'
import { view } from '../camera'
import type { Quality } from '../quality'
import { script } from './writing'
import type { createStructure } from './structure'

export function createPanel(refresh: { compare: () => void; volume: () => void; free: (on: boolean) => void; write: () => void }, structure: ReturnType<typeof createStructure>, quality: Quality, backend: string) {
  const gui = new GUI({ title: `Control Panel · ${backend}`, width: 300 })
  const { water, air, strokes } = settings

  const speed = gui.addFolder('Performance')
  speed.add(quality, 'mode', { Automatic: 'auto', 'Maximum (9/9)': 0, 'High (7/9)': 2, 'Medium (5/9)': 4, 'Light (3/9)': 6, 'Lightest (1/9)': 8 }).name('Quality').onChange((mode: 'auto' | number) => quality.choose(mode))
  speed.add({ get size() { const c = document.getElementById('scene') as HTMLCanvasElement; return `${c.width} × ${c.height}` } }, 'size').name('Resolution').disable().listen()

  const camera = gui.addFolder('Camera')
  camera.add(view, 'free').name('Free camera (C)').onChange(refresh.free)
  camera.add(view, 'locked').name('Lock to the painting')
  camera.add(view, 'yaw', 0, 20, 0.5).name('Pan, sideways (°)')
  camera.add(view, 'up', 0, 12, 0.5).name('Pan, up (°)')
  camera.add(view, 'down', 0, 8, 0.5).name('Pan, down (°)')

  camera.add(view, 'softness', 0.3, 4, 0.1).name('Pan, softness')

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
  life.add(tempo, 'speed', { Stopped: 0, '1/8': 0.125, '1/4': 0.25, '1/2': 0.5, Normal: 1, Double: 2 }).name('Speed')
  life.add(settings.wind, 'value', 0, 2, 0.01).name('Wind')
  life.add(settings.petals, 'value', 0, 1, 0.01).name('Falling petals')
  life.add(settings.ophelia.float, 'value', 0, 2, 0.01).name('Ophelia floats')

  const brush = gui.addFolder('Brushwork on the water')
  brush.add(strokes.water.amount, 'value', 0, 3, 0.01).name('Amount')
  brush.add(strokes.water.size, 'value', 0.3, 12, 0.05).name('Stroke size')
  brush.add(strokes.water.length, 'value', 0.2, 6, 0.05).name('Stroke length')
  brush.add(strokes.water.relief, 'value', 0, 5, 0.01).name('Relief')
  brush.add(strokes.water.variation, 'value', 0, 4, 0.01).name('Colour variation')

  const paint = gui.addFolder('Brushwork on the rest')
  paint.add(strokes.amount, 'value', 0, 3, 0.01).name('Amount')
  paint.add(strokes.size, 'value', 0.3, 12, 0.05).name('Stroke size')
  paint.add(strokes.relief, 'value', 0, 5, 0.01).name('Relief')
  for (const [part, name] of [['irises', 'Irises'], ['plants', 'Banks and trees'], ['flowers', 'Flowers'], ['ophelia', 'Ophelia']] as const) paint.add(strokes[part], 'value', 0, 2, 0.01).name(name)

  const sky = gui.addFolder('Air')
  sky.add(air.rays, 'value', 0, 2, 0.01).name('God rays')
  sky.add(air.haze, 'value', 0, 2, 0.01).name('Mist')
  sky.add(air.pollen, 'value', 0, 1.5, 0.01).name('Pollen')

  const look = gui.addFolder('Look')
  look.add(settings.ophelia.texture, 'value', 0, 1, 0.01).name('Painting texture')

  const grade = gui.addFolder('Final pass')
  grade.add(settings.grade.brightness, 'value', 0.3, 3, 0.01).name('Brightness')
  grade.add(settings.grade.contrast, 'value', 0.3, 3, 0.01).name('Contrast')

  const lines = gui.addFolder('Writing')
  lines.add(script, 'on').name('Lines of Hamlet').listen()
  lines.add({ again: refresh.write }, 'again').name('Write them again')
  lines.add(script, 'speed', 0.25, 3, 0.05).name('Speed of the pen')
  lines.add(script, 'pull', 0.25, 3, 0.05).name('Speed of the pull')
  lines.add(script, 'sway', 0, 3, 0.05).name('Sway of the thread')
  lines.add(script, 'size', 0.5, 2, 0.01).name('Size')
  lines.add(script, 'height', -1, 0.9, 0.01).name('Height over Ophelia')
  lines.addColor(script, 'ink').name('Ink')
  lines.add(script, 'glow', 0, 1, 0.01).name('Glow')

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
