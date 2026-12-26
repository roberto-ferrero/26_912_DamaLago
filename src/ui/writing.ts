import { write } from './hand'
import { Pen, plan, run } from './pen'
import type { Order } from './pen.worker'
import Clerk from './pen.worker?worker&inline'

/** The queen tells of the death of Ophelia: Hamlet, act IV, scene VII. Each seed gives other forms to the letters of its line: these are easy to read. */
const SPEECHES = {
  en: {
    seeds: [9, 31, 36, 52],
    lines: [
      'Her clothes spread wide,',
      'And mermaid-like awhile they bore her up,',
      'Which time she chanted snatches of old lauds,',
      'As one incapable of her own distress…'
    ]
  },
  es: {
    seeds: [7, 20, 33, 46, 62],
    lines: [
      'Sus vestidos se extendieron',
      'y, semejante a una sirena,',
      'la mantuvieron a flote durante un tiempo,',
      'mientras cantaba fragmentos de antiguos himnos,',
      'como si fuera incapaz de comprender su propia desgracia.'
    ]
  }
}
/** In English, as Shakespeare wrote it, unless the address asks for `lang=es`. */
const language = new URLSearchParams(location.search).get('lang')?.toLowerCase().startsWith('es') ? 'es' : 'en'
/** Seconds that the title has for itself. */
const WAIT = 0.9

/**
 * Writes the lines with a quill on a canvas of the page. The pen works in a thread of its own, because this one
 * is busy with building the scene and would hold it still. Where that cannot be, it writes from here.
 */
export function handwrite(sheet: HTMLCanvasElement, whole: boolean) {
  const { lines, seeds } = SPEECHES[language], page = plan(lines.map((line, i) => write(line, seeds[i], i === 0, i === lines.length - 1))), wait = whole ? undefined : WAIT
  sheet.lang = language
  sheet.setAttribute('aria-label', lines.join(' '))
  sheet.style.setProperty('--aspect', String(page.width / page.height))
  // Finer than the screen, so that the edges of the ink are soft.
  const size = () => {
    const k = Math.min(3, devicePixelRatio < 2 ? 2 * devicePixelRatio : devicePixelRatio)
    return { width: Math.max(1, Math.round(sheet.clientWidth * k)), height: Math.max(1, Math.round(sheet.clientHeight * k)) }
  }
  const here = () => {
    const pen = new Pen(page, sheet, wait), fit = () => pen.size(size().width, size().height)
    fit()
    new ResizeObserver(fit).observe(sheet)
    run(pen)
  }
  if (!('transferControlToOffscreen' in sheet)) return here()
  try {
    const clerk = new Clerk(), send = (order: Order, moved: Transferable[] = []) => clerk.postMessage(order, moved)
    clerk.onerror = here
    clerk.onmessage = () => {
      clerk.onerror = null
      const offscreen = sheet.transferControlToOffscreen()
      send({ plan: page, sheet: offscreen, wait, ...size() }, [offscreen])
      const watch = new ResizeObserver(() => (sheet.isConnected ? send(size()) : (watch.disconnect(), clerk.terminate())))
      watch.observe(sheet)
    }
  } catch {
    here()
  }
}
