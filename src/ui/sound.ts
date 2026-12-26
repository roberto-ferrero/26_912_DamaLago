/** Thomas Tallis, Spem in alium. Oxford Camerata, conducted by Jeremy Summerly. */
const TRACK = 'music/spem-in-alium.mp3'
/** The recording opens almost in silence: it enters here, in seconds, just before a swell. */
const ENTRY = 8.5, FADE_IN = 0.6
/** Its first minute is about 10 dB softer than the rest, so it is lifted and then let down. */
const LIFT = 2.2, SETTLED = 75
/** Milliseconds that a slow download may hold the painting back. */
const PATIENCE = 2500

/** Volume of Storm over the Black Sea. */
export const music = { volume: 0.62 }

export class Sound {
  broken = false
  private wanted = false
  private audio = new Audio()
  private context?: AudioContext
  /** Shape of the entry, and the volume chosen in the panel. */
  private swell?: GainNode
  private level?: GainNode
  /** The recording, on its way or already sounding. */
  private running?: Promise<void>

  constructor(private button: HTMLButtonElement) {
    const { audio } = this
    audio.preload = 'auto'
    audio.addEventListener('loadedmetadata', () => { if (!this.running) audio.currentTime = ENTRY }, { once: true })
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
    } catch {
      this.fail()
    }
    button.onclick = () => {
      if (this.wanted) return this.mute()
      this.ready()
      void this.start()
    }
  }

  setVolume() {
    if (this.level) this.level.gain.value = music.volume
  }

  private show(on: boolean) {
    this.wanted = on
    this.button.hidden = false
    if (this.broken) return
    this.button.setAttribute('aria-pressed', String(on))
    this.button.textContent = on ? 'Sound on' : 'Sound off'
    this.button.title = `${on ? 'Mute' : 'Play'} music: Thomas Tallis, Spem in alium`
  }

  /** Without the recording the experience goes on in silence. */
  private fail() {
    this.broken = true
    this.wanted = false
    this.button.disabled = true
    this.button.textContent = 'Audio unavailable'
  }

  /**
   * Sets the recording off, still unheard, so many seconds before its entry. Browsers only allow it
   * while the visitor presses something, and the painting has yet to take its place.
   */
  ready(lead = 0) {
    this.show(true)
    if (this.broken) return
    if (!this.running) this.audio.currentTime = ENTRY - lead
    this.swell!.gain.cancelScheduledValues(0)
    this.swell!.gain.value = 0
    this.context!.resume().catch(() => {})
    this.running = this.audio.play()
    this.running.catch(() => { if (this.wanted) this.mute() })
  }

  /** It is heard from now on. Resolves when it sounds, when it takes too long or when silence was chosen. */
  async start() {
    if (!this.wanted || this.broken) return
    const sounds = this.running!.then(() => { if (this.wanted) this.enter() }).catch(() => {})
    await Promise.race([sounds, new Promise(resolve => setTimeout(resolve, PATIENCE))])
  }

  mute() {
    this.audio.pause()
    this.show(false)
  }

  private enter() {
    const gain = this.swell!.gain, now = this.context!.currentTime
    const left = Math.max(0, SETTLED - this.audio.currentTime), from = 1 + (LIFT - 1) * Math.min(1, left / (SETTLED - ENTRY))
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(0, now)
    gain.linearRampToValueAtTime(from, now + FADE_IN)
    if (left > FADE_IN) gain.linearRampToValueAtTime(1, now + left)
  }
}
