import { image } from '../painting'

export type CompareMode = 'off' | 'overlay' | 'difference' | 'wipe'
export const compare = { mode: 'off' as CompareMode, opacity: 0.5, wipe: 0.5 }

/** Lays the real painting over the scene, at the framing of the resting camera. */
export function createCompare(stage: HTMLElement) {
  const layer = document.createElement('div')
  layer.id = 'compare'
  layer.append(image)
  const handle = document.createElement('div')
  handle.id = 'wipe'
  stage.append(layer, handle)
  const update = () => {
    const { mode, opacity, wipe } = compare
    layer.hidden = mode === 'off'
    handle.hidden = mode !== 'wipe'
    image.style.opacity = mode === 'overlay' ? String(opacity) : '1'
    layer.style.mixBlendMode = mode === 'difference' ? 'difference' : 'normal'
    layer.style.clipPath = mode === 'wipe' ? `inset(0 0 0 ${wipe * 100}%)` : 'none'
    handle.style.left = `${wipe * 100}%`
  }
  handle.addEventListener('pointerdown', e => handle.setPointerCapture(e.pointerId))
  handle.addEventListener('pointermove', e => {
    if (!handle.hasPointerCapture(e.pointerId)) return
    const box = stage.getBoundingClientRect()
    compare.wipe = Math.min(0.98, Math.max(0.02, (e.clientX - box.left) / box.width))
    update()
  })
  update()
  return update
}
