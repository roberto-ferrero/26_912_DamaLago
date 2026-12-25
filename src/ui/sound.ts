/**
 * Provisional music, generated in the browser: running water and slow plucked
 * notes. It will be replaced by a recording; volume and entry follow Black Sea.
 */
const VOLUME = 0.62
const NOTES = [146.83, 174.61, 220, 261.63, 293.66, 349.23, 440, 523.25]
const PHRASES = [[0, 2, 4, 6], [1, 3, 5, 7], [0, 3, 4, 5], [2, 4, 1, 6], [0, 2, 5, 4], [1, 4, 3, 2]]
const BAR = 5.2

function compose(context: BaseAudioContext) {
  const rate = context.sampleRate, length = Math.floor(rate * BAR * PHRASES.length)
  const buffer = context.createBuffer(2, length, rate)
  for (let channel = 0; channel < 2; channel++) {
    const out = buffer.getChannelData(channel)
    let low = 0, band = 0, seed = 17 + channel
    for (let i = 0; i < length; i++) {
      seed = (seed * 16807) % 2147483647
      const white = (seed / 2147483647) * 2 - 1, t = i / length
      low += (white - low) * 0.055
      band += (low - band) * 0.012
      out[i] = (low - band) * 0.16 * (0.8 + 0.2 * Math.sin(2 * Math.PI * (3 * t + channel * 0.3)))
    }
    PHRASES.forEach((phrase, bar) => phrase.forEach((note, k) => {
      const start = Math.floor((bar * BAR + k * 1.15 + channel * 0.011) * rate), f = NOTES[note]
      const tail = Math.floor(rate * 4.6), level = 0.085 * (k ? 0.8 : 1)
      for (let i = 0; i < tail; i++) {
        const s = i / rate, env = Math.min(1, s / 0.012) * Math.exp(-s * 1.15) * (1 - i / tail)
        out[(start + i) % length] += level * env * (Math.sin(2 * Math.PI * f * s) + 0.35 * Math.sin(4 * Math.PI * f * s) * Math.exp(-s * 2) + 0.4 * Math.sin(Math.PI * f * s))
      }
    }))
    PHRASES.forEach((phrase, bar) => {
      const start = Math.floor(bar * BAR * rate), size = Math.floor(rate * BAR * 1.5), f = NOTES[phrase[0]] / 2
      for (let i = 0; i < size; i++) {
        const s = i / rate, env = Math.sin((Math.PI * i) / size) ** 2 * 0.05
        out[(start + i) % length] += env * (Math.sin(2 * Math.PI * f * s) + 0.6 * Math.sin(2 * Math.PI * f * 1.5 * s + channel))
      }
    })
  }
  return buffer
}

export class Sound {
  private wanted = true
  private started = false
  private context?: AudioContext
  private buffer?: AudioBuffer
  private source?: AudioBufferSourceNode
  private release?: () => void
  private offer?: number

  constructor(private button: HTMLButtonElement, private hint: HTMLElement, private choice: HTMLElement) {
    try {
      this.context = new AudioContext()
      this.buffer = compose(this.context)
      this.context.onstatechange = () => this.play()
    } catch {
      this.wanted = false
      button.disabled = true
      button.textContent = 'Audio unavailable'
      hint.textContent = ''
    }
    const unlock = (event: Event) => {
      const target = event.target as Node
      if (button.contains(target) || choice.contains(target) || !this.wanted) return
      this.context?.resume().then(() => {
        if (!this.started) this.show(true)
        this.play()
      }).catch(() => {})
    }
    for (const type of ['pointerup', 'click', 'keydown', 'touchend']) document.addEventListener(type, unlock, { capture: true, passive: true })
    button.onclick = () => (button.getAttribute('aria-pressed') === 'true' ? this.mute() : this.unmute())
    choice.querySelector<HTMLButtonElement>('#withAudio')!.onclick = () => this.unmute()
    choice.querySelector<HTMLButtonElement>('#withoutAudio')!.onclick = () => this.mute()
  }

  private show(on: boolean) {
    this.button.setAttribute('aria-pressed', String(on))
    this.button.textContent = on ? 'Sound on' : 'Sound off'
    this.button.title = on ? 'Mute music' : 'Play music'
    this.hint.textContent = on ? 'Music will start as the painting fades.' : 'Click anywhere on the screen to start the experience with music.'
  }

  private go() {
    clearTimeout(this.offer)
    this.choice.hidden = true
    this.button.hidden = false
    this.release?.()
    this.release = undefined
  }

  private play() {
    const { context, buffer } = this
    if (!this.started || !this.wanted || !context || !buffer || context.state !== 'running' || this.source) return
    const gain = context.createGain()
    gain.gain.value = VOLUME
    this.source = context.createBufferSource()
    this.source.buffer = buffer
    this.source.loop = true
    this.source.connect(gain).connect(context.destination)
    this.source.start()
    this.show(true)
    this.go()
  }

  private unmute() {
    this.wanted = true
    this.show(true)
    this.context?.resume().then(() => this.play()).catch(() => {})
  }

  private mute() {
    this.wanted = false
    this.source?.stop()
    this.source = undefined
    this.show(false)
    this.go()
  }

  /** Resolves when the music plays, or when the visitor prefers silence. */
  start() {
    this.started = true
    return new Promise<void>(resolve => {
      this.release = resolve
      if (!this.wanted || !this.context) return this.go()
      this.play()
      if (!this.release) return
      this.context.resume().catch(() => {})
      this.offer = window.setTimeout(() => {
        this.show(false)
        this.button.hidden = true
        this.choice.hidden = false
      }, 350)
    })
  }
}
