/** Discreet line in the top band: graphics API in use and frames per second. */
export function createVitals(element: HTMLElement, backend: string) {
  const WINDOW = 500
  let frames = 0, since = 0
  const show = (rate: string) => { element.textContent = `${backend} · ${rate} fps` }
  show('–')
  // Hidden tabs do not draw; counting starts afresh when they come back.
  document.addEventListener('visibilitychange', () => { since = 0 })
  return (now: number) => {
    if (!since) {
      since = now
      frames = 0
      return
    }
    frames++
    if (now - since < WINDOW) return
    const rate = (frames * 1000) / (now - since)
    show(rate.toFixed(rate < 10 ? 1 : 0))
    since = now
    frames = 0
  }
}
