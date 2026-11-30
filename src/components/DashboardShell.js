"use client"

import { useEffect, useRef, useState } from "react"

const THEMES = [
  { id: "volt", name: "Volt Yellow", color: "#f4e515" },
  { id: "ion", name: "Ion Cyan", color: "#40ecff" },
  { id: "pulse", name: "Pulse Magenta", color: "#ff63c0" },
  { id: "reactor", name: "Reactor Green", color: "#a7ff4e" },
  { id: "flare", name: "Flare Orange", color: "#ff9c55" },
  { id: "ultraviolet", name: "Ultraviolet", color: "#bba2ff" }
]

const BOOT_DURATION = 2350
const GLITCH_GROUPS = [
  "#dashboard-title, .data-title, .quote-strip p, .gauge-value, .metric-value",
  ".progress-track, .thin-track, .trend-plot, .gauge-ring",
  ".hero, .terminal-card, .quote-strip"
]
const GLITCH_SLICES = [
  { offset: 0, clipPath: "inset(14% 0 65%)", translate: "-9px 0" },
  { offset: .16, clipPath: "inset(68% 0 8%)", translate: "10px 0" },
  { offset: .32, clipPath: "inset(45% 0 46%)", translate: "-6px 1px" },
  { offset: .49, clipPath: "inset(50% 0)", translate: "0" },
  { offset: .64, clipPath: "inset(20% 0 36%)", translate: "7px -1px" },
  { offset: .82, clipPath: "inset(78% 0 11%)", translate: "-4px 0" },
  { offset: 1, clipPath: "inset(50% 0)", translate: "0" }
]

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)]
}

function isVisible(element) {
  const { left, right, top, bottom } = element.getBoundingClientRect()
  const visibleWidth = Math.min(right, window.innerWidth) - Math.max(left, 0)
  const visibleHeight = Math.min(bottom, window.innerHeight) - Math.max(top, 0)
  return visibleWidth > 4 && visibleHeight > 2 && !element.matches(":focus-within")
    && (element.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? true)
}

function playSlicedGlitch(target, layer) {
  const { left, top, width, height } = target.getBoundingClientRect()
  const strip = document.createElement("div")
  strip.className = "glitch-strip"
  Object.assign(strip.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` })
  const copy = target.cloneNode(true)
  const style = getComputedStyle(target)
  for (const property of ["color", "fontFamily", "fontSize", "fontWeight", "letterSpacing", "lineHeight", "textAlign", "textTransform"]) {
    copy.style[property] = style[property]
  }
  copy.removeAttribute("id")
  copy.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"))
  strip.append(copy)
  layer.append(strip)
  const animation = strip.animate(GLITCH_SLICES, { duration: 330, easing: "steps(1, end)" })
  animation.finished.then(() => strip.remove(), () => strip.remove())
  return animation
}

export default function DashboardShell({ system, setSystem, children }) {
  const theme = THEMES.find(({ id }) => id === system.hudTheme) ?? THEMES[0]
  const [playIntro] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  const [boot, setBoot] = useState(playIntro)
  const [bootProgress, setBootProgress] = useState(0)
  const [transition, setTransition] = useState(null)
  const [motionStatus, setMotionStatus] = useState("")
  const [motionEnabled, setMotionEnabled] = useState(() => {
    return "DeviceMotionEvent" in window && typeof DeviceMotionEvent.requestPermission !== "function"
  })
  const lastSwap = useRef(0)
  const dashboard = useRef(null)
  const glitchLayer = useRef(null)

  useEffect(() => {
    if (!boot) return
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    const start = performance.now()
    let frame
    function update(now) {
      const elapsed = now - start
      const progress = Math.max(0, Math.min(100, Math.floor((elapsed - 140) / BOOT_DURATION * 100)))
      setBootProgress(progress)
      if (reducedMotion.matches || elapsed >= BOOT_DURATION + 620) setBoot(false)
      else frame = window.requestAnimationFrame(update)
    }
    frame = window.requestAnimationFrame(update)
    return () => window.cancelAnimationFrame(frame)
  }, [boot])

  useEffect(() => {
    if (boot || transition) return
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    let currentGlitch
    let previousTarget
    const timer = window.setInterval(() => {
      if (document.hidden || reducedMotion.matches) return
      if (typeof Element.prototype.animate !== "function") return
      const groups = GLITCH_GROUPS.map((selector) =>
        [...dashboard.current.querySelectorAll(selector)].filter(isVisible)
      ).filter((targets) => targets.length)
      if (!groups.length) return
      const targets = randomItem(groups)
      const alternatives = targets.filter((element) => element !== previousTarget)
      const target = randomItem(alternatives.length ? alternatives : targets)
      previousTarget = target
      currentGlitch = playSlicedGlitch(target, glitchLayer.current)
    }, 2000)
    function cancelGlitch() {
      if (reducedMotion.matches || document.hidden) currentGlitch?.cancel()
    }
    reducedMotion.addEventListener("change", cancelGlitch)
    document.addEventListener("visibilitychange", cancelGlitch)
    function stopGlitch() { currentGlitch?.cancel() }
    window.addEventListener("scroll", stopGlitch, { passive: true })
    window.addEventListener("resize", stopGlitch)
    return () => {
      window.clearInterval(timer)
      currentGlitch?.cancel()
      reducedMotion.removeEventListener("change", cancelGlitch)
      document.removeEventListener("visibilitychange", cancelGlitch)
      window.removeEventListener("scroll", stopGlitch)
      window.removeEventListener("resize", stopGlitch)
    }
  }, [boot, transition])

  useEffect(() => {
    if (!transition) return
    const swap = window.setTimeout(() => {
      try {
        setSystem((current) => ({ ...current, hudTheme: transition.id }))
      } catch {
        setMotionStatus("Theme could not be saved.")
      }
    }, 270)
    const dismiss = window.setTimeout(() => setTransition(null), 850)
    return () => {
      window.clearTimeout(swap)
      window.clearTimeout(dismiss)
    }
  }, [transition, setSystem])

  useEffect(() => {
    if (!motionEnabled || boot) return
    function onMotion(event) {
      const vector = event.accelerationIncludingGravity
      if (!vector || Math.hypot(vector.x ?? 0, vector.y ?? 0, vector.z ?? 0) < 24) return
      if (Date.now() - lastSwap.current < 1600 || document.hidden) return
      lastSwap.current = Date.now()
      setTransition(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length])
    }
    window.addEventListener("devicemotion", onMotion)
    return () => window.removeEventListener("devicemotion", onMotion)
  }, [theme, boot, motionEnabled])

  async function enableMotion() {
    if (!("DeviceMotionEvent" in window)) {
      setMotionStatus("Motion sensors are unavailable in this browser.")
      return
    }
    try {
      const granted = typeof DeviceMotionEvent.requestPermission !== "function"
        || (await DeviceMotionEvent.requestPermission()) === "granted"
      setMotionEnabled(granted)
      setMotionStatus(granted ? "Shake to switch themes." : "Motion permission was declined.")
    } catch {
      setMotionStatus("Motion permission is unavailable.")
    }
  }

  return (
    <div className="hud" data-theme={theme.id}>
      <div ref={dashboard} className={`hud-inner${playIntro && !boot ? " dashboard-reveal" : ""}`}
        aria-hidden={boot || undefined} inert={boot || undefined}>
        <header className="topbar">
          <a className="brand" href="#dashboard" aria-label="HABITS dashboard"><span aria-hidden="true" /> HABITS</a>
          <nav aria-label="Dashboard navigation">
            <a href="#dashboard">Overview</a>
            <a href="#trends">Trends</a>
            <a href="#data">Data</a>
          </nav>
          <details className="theme-menu">
            <summary className="terminal-button-muted"><i style={{ background: theme.color }} />{theme.name}</summary>
            <div className="theme-options">
              <div className="theme-swatches" aria-label="Color themes">
                {THEMES.map((option) => (
                  <button key={option.id} type="button" aria-label={option.name} aria-pressed={theme.id === option.id}
                    title={option.name} style={{ background: option.color }} onClick={() => {
                      if (option.id === theme.id) return
                      lastSwap.current = Date.now()
                      setTransition(option)
                    }} />
                ))}
              </div>
              <button className="terminal-button-muted px-3 py-2" type="button" onClick={enableMotion}>Enable shake</button>
              <p role="status">{motionStatus}</p>
            </div>
          </details>
        </header>
        {children}
      </div>
      <div ref={glitchLayer} className="glitch-layer" aria-hidden="true" inert />
      {boot ? (
        <div className={`system-overlay boot-overlay${bootProgress === 100 ? " boot-complete" : ""}`}
          role="dialog" aria-modal="true" aria-label="HABITS startup">
          <div className="boot-screen">
            <p>{bootProgress < 28 ? "INITIALIZING LOCAL SYSTEM"
              : bootProgress < 62 ? "READING HABIT HISTORY"
                : bootProgress < 100 ? "ASSEMBLING DASHBOARD" : "SYSTEM READY"}</p>
            <strong>HABITS<span className="boot-title-glitch" aria-hidden="true">HABITS</span></strong>
            <div className="boot-readout">
              <div className="boot-progress boot-meter" role="progressbar" aria-label="Loading HABITS"
                aria-valuenow={bootProgress} style={{ "--boot-fraction": bootProgress / 100 }} />
              <span aria-hidden="true">{bootProgress}%</span>
            </div>
            <button autoFocus className="terminal-button-muted px-4 py-2" onClick={() => setBoot(false)} type="button">Skip intro</button>
          </div>
        </div>
      ) : null}
      {transition ? (
        <div className="system-overlay swap-overlay" role="status">
          <div className="boot-screen">
            <p>THEME CHANGE INITIATED</p>
            <strong>{transition.name}</strong>
            <div className="boot-progress" />
          </div>
        </div>
      ) : null}
    </div>
  )
}
