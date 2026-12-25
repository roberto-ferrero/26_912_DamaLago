import { PAINTING } from '../painting'

/** Timings of Storm over the Black Sea, in milliseconds. */
const FIRST_STEP = 340, STEP = 690, STEP_MIN = 425, READY = 4640, READY_MIN = 715
const HOLD = 490, CENTRE = 1650, FRAMED = 360, FADE = 3400, EXPAND = 2400
const WAKE = 0.68

const STEPS: [number, string][] = [
  [19, 'Initializing the viewer'], [32, 'Materials and camera'], [46, 'Banks and willow'],
  [59, 'Filling the stream'], [73, 'Sculpting Ophelia'], [86, 'Flowers and wind']
]
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, Math.max(0, ms)))
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

/** Loading screen, centring of the painting, blend into the scene and opening of the frame. */
export class Intro {
  private root = document.getElementById('premiere')!
  private print = this.root.querySelector<HTMLImageElement>('#print img')!
  private card = this.root.querySelector<HTMLElement>('#print')!
  private bar = this.root.querySelector<HTMLElement>('[role=progressbar]')!
  private output = this.root.querySelector('output')!
  private frame = document.getElementById('paintingFrame')!
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches
  private begun = performance.now()
  private last = -100
  private fade?: Animation
  private open = false

  constructor(readonly skipped: boolean) {
    if (!skipped) return
    this.root.remove()
    this.open = true
    document.body.classList.remove('opening')
  }

  /** How alive the scene is: it wakes up over the last third of the blend. */
  get life() {
    if (this.open) return 1
    const t = Math.min(1, Math.max(0, (Number(this.fade?.currentTime ?? 0) / FADE - WAKE) / (1 - WAKE)))
    return t * t * (3 - 2 * t)
  }

  private report(value: number, text: string) {
    this.bar.setAttribute('aria-valuenow', String(value))
    this.bar.style.setProperty('--progress', String(value / 100))
    this.output.textContent = `${text} · ${value} %`
  }

  async prepare() {
    if (this.skipped) return
    this.print.src = PAINTING.url
    await Promise.all([this.print.decode(), document.fonts.ready])
    await frame()
  }

  async step(index: number) {
    if (this.skipped) return
    if (!this.still) await wait(this.begun + Math.max(FIRST_STEP + index * STEP, this.last + STEP_MIN) - performance.now())
    this.last = performance.now() - this.begun
    this.report(...STEPS[index])
    if (index === 0) this.card.classList.add('laid')
    await frame()
  }

  async finish(music: () => Promise<void>) {
    if (this.skipped) return void music()
    this.report(96, 'First frame')
    await frame()
    if (!this.still) await wait(this.begun + Math.max(READY, this.last + READY_MIN) - performance.now())
    this.report(100, 'Scene ready')
    await wait(this.still ? 80 : HOLD)
    if (!this.still) await this.centre()
    await music()
    let expand: Animation | undefined
    if (!this.still) {
      this.fade = this.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, easing: 'cubic-bezier(.44,0,.56,1)', fill: 'forwards' })
      await this.fade.finished
      expand = this.frame.animate(
        [{ left: 'var(--frame-x)', right: 'var(--frame-x)', top: 'var(--frame-y)', bottom: 'var(--frame-y)' }, { left: '0px', right: '0px', top: 'var(--bar)', bottom: 'var(--bar)' }],
        { duration: EXPAND, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'forwards' }
      )
      await expand.finished
    }
    this.open = true
    this.root.remove()
    document.body.classList.remove('opening')
    expand?.cancel()
  }

  private async centre() {
    const from = this.card.parentElement!.getBoundingClientRect()
    this.root.classList.add('closing')
    const to = this.card.getBoundingClientRect()
    const x = from.left + from.width / 2 - to.left - to.width / 2, y = from.top + from.height / 2 - to.top - to.height / 2
    await this.card.animate(
      [{ transform: `translate(${x}px,${y}px) scale(${from.width / to.width}) rotate(var(--tilt))` }, { transform: 'translate(0px,0px) scale(1) rotate(0deg)' }],
      { duration: CENTRE, easing: 'cubic-bezier(.42,0,.18,1)' }
    ).finished
    this.root.classList.add('framed')
    await wait(FRAMED)
  }
}
