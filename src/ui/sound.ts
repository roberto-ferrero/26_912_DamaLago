/** Thomas Tallis, Spem in alium. Oxford Camerata, conducted by Jeremy Summerly. */
const TRACK = 'music/spem-in-alium.mp3'
/** The recording opens almost in silence: it enters here, in seconds, just before a swell. */
const ENTRY = 8.5, FADE_IN = 0.6
/** Its first minute is about 10 dB softer than the rest, so it is lifted and then let down. */
const LIFT = 2.2, SETTLED = 75

/** Volume of Storm over the Black Sea. */
export const music = { volume: 0.62 }

export class Sound {
  private wanted = true
  private started = false
  private playing = false
  private broken = false
  private audio = new Audio()
  private context?: AudioContext
  /** Shape of the entry, and the volume chosen in the panel. */
  private swell?: GainNode
  private level?: GainNode
  private release?: () => void
  private offer?: number

  constructor(private button: HTMLButtonElement, private hint: HTMLElement, private choice: HTMLElement) {
    const { audio } = this
    audio.preload = 'auto'
    audio.addEventListener('loadedmetadata', () => { audio.currentTime = ENTRY }, { once: true })
    audio.addEventListener('error', () => this.fail())
    audio.addEventListener('ended', () => {
      audio.currentTime = ENTRY
      audio.play().then(() => this.enter()).catch(() => {})
    })
    audio.src = new URL(TRACK, document.baseURI).href
    try {
      this.context = new AudioContext()
      this.swell = this.context.createGain()
      this.level = this.context.createGain()
      this.context.createMediaElementSource(audio).connect(this.swell).connect(this.level).connect(this.context.destination)
      this.setVolume()
      this.context.onstatechange = () => this.play()
    } catch {
      this.fail()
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

  setVolume() {
    if (this.level) this.level.gain.value = music.volume
  }

  private show(on: boolean) {
    if (this.broken) return
    this.button.setAttribute('aria-pressed', String(on))
    this.button.textContent = on ? 'Sound on' : 'Sound off'
    this.button.title = `${on ? 'Mute' : 'Play'} music: Thomas Tallis, Spem in alium`
    this.hint.textContent = on ? 'Music will start as the painting fades.' : 'Click anywhere on the screen to start the experience with music.'
  }

  /** Without the recording the experience goes on in silence. */
  private fail() {
    this.show(false)
    this.broken = true
    this.wanted = false
    this.button.disabled = true
    this.button.textContent = 'Audio unavailable'
    this.hint.textContent = ''
    if (this.started) this.go()
  }

  private go() {
    clearTimeout(this.offer)
    this.choice.hidden = true
    this.button.hidden = false
    this.release?.()
    this.release = undefined
  }

  private ask() {
    this.show(false)
    this.button.hidden = true
    this.choice.hidden = false
  }

  private enter() {
    const gain = this.swell!.gain, now = this.context!.currentTime
    const left = Math.max(0, SETTLED - this.audio.currentTime), from = 1 + (LIFT - 1) * Math.min(1, left / (SETTLED - ENTRY))
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(0, now)
    gain.linearRampToValueAtTime(from, now + FADE_IN)
    if (left > FADE_IN) gain.linearRampToValueAtTime(1, now + left)
  }

  private play() {
    if (!this.started || !this.wanted || this.playing || this.context?.state !== 'running') return
    this.playing = true
    clearTimeout(this.offer)
    // A slow download must not hold the painting back for long.
    this.offer = window.setTimeout(() => this.go(), 2500)
    this.swell!.gain.value = 0
    this.audio.play().then(() => {
      this.enter()
      this.show(true)
      this.go()
    }).catch(() => {
      this.playing = false
      clearTimeout(this.offer)
      if (this.wanted && this.release) this.ask()
    })
  }

  private unmute() {
    this.wanted = true
    this.show(true)
    this.context?.resume().then(() => this.play()).catch(() => {})
  }

  private mute() {
    this.wanted = false
    this.playing = false
    this.audio.pause()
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
      if (!this.release || this.playing) return
      this.context.resume().catch(() => {})
      this.offer = window.setTimeout(() => this.ask(), 350)
    })
  }
}
