// The local mixes use CC0 samples from Kenney and brktkrgll.
// https://kenney.nl/assets/interface-sounds
// https://kenney.nl/assets/sci-fi-sounds
// https://kenney.nl/assets/digital-audio
// https://freesound.org/people/brktkrgll/sounds/856168/
const CUES = { boot: .64, click: .55, idle: .28, complete: .66 }

export function createDashboardSound() {
  const Audio = window.AudioContext ?? window.webkitAudioContext
  if (!Audio) return null

  let context
  try {
    context = new Audio()
  } catch {
    return null
  }

  const controller = new AbortController()
  const samples = Object.fromEntries(Object.keys(CUES).map((cue) => [
    cue,
    fetch(`/audio/${cue}.wav`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Audio sample unavailable")
        return response.arrayBuffer()
      })
      .then((bytes) => context.decodeAudioData(bytes))
      .catch(() => null)
  ]))

  return {
    unlock() {
      return context.state === "running" ? Promise.resolve() : context.resume()
    },
    close() {
      controller.abort()
      void context.close().catch(() => {})
    },
    play(cue, { startedAt, signal } = {}) {
      if (context.state !== "running" || document.hidden || signal?.aborted) return
      const requestedAt = performance.now()
      void samples[cue].then((sample) => {
        if (!sample || context.state !== "running" || document.hidden || signal?.aborted) return
        const now = performance.now()
        if ((cue === "click" || cue === "idle") && now - requestedAt > 250) return
        const offset = startedAt == null ? 0 : (now - startedAt) / 1000
        if (offset >= sample.duration) return
        const source = context.createBufferSource()
        const gain = context.createGain()
        gain.gain.value = CUES[cue]
        source.buffer = sample
        source.connect(gain).connect(context.destination)
        const stop = () => source.stop()
        signal?.addEventListener("abort", stop, { once: true })
        source.addEventListener("ended", () => {
          signal?.removeEventListener("abort", stop)
          source.disconnect()
          gain.disconnect()
        }, { once: true })
        source.start(0, offset)
      })
    }
  }
}
