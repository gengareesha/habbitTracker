import { useState } from "react"

export default function SleepTracker({ today, last, average, onSave }) {
  const [draft, setDraft] = useState(today ?? "")
  const status = today === null ? (last ? `Last logged ${last.day}` : "No sleep logged")
    : today >= 7 && today <= 9 ? "On target" : today < 7 ? "Below target" : "Above target"

  function save(value) {
    if (value === "") return
    const hours = Number(value)
    if (!Number.isFinite(hours) || hours < 0 || hours > 24) return
    onSave(hours)
    setDraft(hours)
  }

  return (
    <section className="terminal-card">
      <div className="section-heading mb-4">
        <div>
          <h2 className="data-title">Sleep log</h2>
          <div className="terminal-subtext text-sm mt-2">{status}</div>
        </div>
        <strong className="metric-value">{(today ?? last?.hours) == null ? "—" : `${today ?? last.hours}h`}</strong>
      </div>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); save(draft) }}>
        <input type="number" aria-label="Hours slept today" min="0" max="24" step="any" required value={draft}
          onChange={(event) => setDraft(event.target.value)} className="terminal-input min-w-0 flex-1 px-3 py-2" placeholder="Hours slept today" />
        <button type="submit" className="terminal-button px-4 py-2">Save</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {[6, 7.5, 8, 9].map((hours) => (
          <button key={hours} type="button" className="terminal-button-muted px-3 py-2 text-xs" onClick={() => save(hours)}>{hours}h</button>
        ))}
      </div>
      <p className="terminal-subtext text-xs mt-3">7-day average {average === null ? "—" : `${average.toFixed(1)}h`} · Target 8h</p>
    </section>
  )
}
