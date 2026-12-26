import type { WebGPURenderer } from 'three/webgpu'
import type { Picture } from './post'

/** From the finest to the lightest: millions of pixels of the picture, and detail of the render under the strokes. */
const LEVELS = [[3.2, 1], [2.5, 1], [2, 0.9], [1.6, 0.8], [1.25, 0.75], [1, 0.7], [0.8, 0.7], [0.62, 0.68], [0.48, 0.65]] as const
/** Level of the trial, and time of a frame there, in milliseconds, under which the machine has power to spare. */
const TRIAL = 3, SPARE = 7
/** Longest frame that is let be, a little over 44 per second, and the one that a finer level is expected to need. */
const LONGEST = 22.5, WISHED = 14

/** Finds the finest picture that the machine can draw smoothly, before the scene shows and while it runs. */
export class Quality {
  /** 'auto', or a level chosen by hand. */
  mode: 'auto' | number = 'auto'
  level = 0
  /** Samples per pixel that the machine can afford. */
  private samples = 4
  private ceiling = 0
  private frames = 0
  private spent = 0
  /** Time that the graphics card takes, seen now and then. */
  private busy = 0
  private asking = false
  private climbed = false
  private rest = 0

  constructor(private renderer: WebGPURenderer, private picture: Picture, private resize: () => void) {}

  /** How it is told to people: 9/9 is the finest. */
  get label() { return `${LEVELS.length - this.level}/${LEVELS.length}` }

  get pixels() { return LEVELS[this.level][0] * 1e6 }

  /** What a level asks of the card, more or less. No screen is given more pixels than it has. */
  private cost(level: number) {
    const canvas = this.renderer.domElement, own = (canvas.clientWidth * canvas.clientHeight * devicePixelRatio ** 2) / 1e6, [pixels, detail] = LEVELS[level]
    return Math.min(pixels, own) * (detail ** 2 + 0.35) + 0.15
  }

  /** The first level, from this one on, that asks for no more than a share of what this one does. */
  private lighter(share: number) {
    let next = this.level
    while (next < LEVELS.length - 1 && this.cost(next) > this.cost(this.level) * share) next++
    return next
  }

  private set(level: number, samples = this.samples) {
    this.level = Math.max(0, Math.min(LEVELS.length - 1, level))
    this.picture.detail = LEVELS[this.level][1]
    this.picture.samples = samples
    this.resize()
    this.frames = this.spent = this.busy = 0
  }

  /** Resolves when the graphics card has finished what it was given. */
  private async finished() {
    const { device, gl } = this.renderer.backend as unknown as { device?: { queue: { onSubmittedWorkDone(): Promise<void> } }; gl?: WebGL2RenderingContext }
    if (device) return device.queue.onSubmittedWorkDone()
    if (!gl) return
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!sync) return
    gl.flush()
    while (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise(resolve => setTimeout(resolve, 1))
    gl.deleteSync(sync)
  }

  /** Draws a few frames, hidden by the painting, to choose where to start. */
  async tune(compile: () => Promise<unknown>, draw: () => void) {
    const time = async (level: number) => {
      this.set(level)
      const taken: number[] = [], begun = performance.now()
      // The first ones load textures, and wake up a card that was asleep.
      for (let i = 0; i < 12 && (i < 5 || performance.now() - begun < 900); i++) {
        await new Promise(requestAnimationFrame)
        const start = performance.now()
        draw()
        await this.finished()
        taken.push(performance.now() - start)
      }
      return Math.min(...taken.slice(-4))
    }
    this.samples = 1
    this.set(TRIAL)
    await compile()
    const taken = await time(TRIAL)
    if (taken < SPARE) {
      this.samples = 4
      this.set(0)
      await compile()
    } else this.set(this.lighter((WISHED * 1.3) / taken))
  }

  /** From the panel. */
  choose(mode: 'auto' | number) {
    this.mode = mode
    this.ceiling = 0
    this.set(mode === 'auto' ? this.level : mode, mode === 'auto' ? this.samples : mode < 3 ? 4 : 1)
  }

  /** After each frame: `delta` is the time since the last one, in seconds, and `start` when this one began to be drawn. */
  watch(delta: number, start: number) {
    if (this.mode !== 'auto' || document.hidden) return
    // The first frames after a change say nothing about the machine.
    if ((this.rest -= delta) > 0) return
    this.frames++
    this.spent += delta * 1000
    if (!this.asking && this.frames % 12 === 6) {
      this.asking = true
      this.finished().then(() => {
        const taken = performance.now() - start
        this.busy = this.busy ? this.busy + (taken - this.busy) * 0.4 : taken
        this.asking = false
      })
    }
    if (this.spent < 1500) return
    const mean = this.spent / this.frames, { busy, level } = this
    this.frames = this.spent = 0
    // A slow screen or a browser that saves power also gives few frames, but not because of the card.
    if (mean > LONGEST && busy > mean * 0.6 && level < LEVELS.length - 1) {
      const next = this.lighter(Math.max(0.35, Math.min(0.85, (LONGEST * 0.9) / mean)))
      if (this.climbed) this.ceiling = next
      this.climbed = false
      this.set(next)
      this.rest = 0.5
    } else if (level > this.ceiling && busy && mean < 18.5 && (busy * this.cost(level - 1)) / this.cost(level) < WISHED) {
      this.climbed = true
      this.set(level - 1)
      this.rest = 4
    }
  }
}
