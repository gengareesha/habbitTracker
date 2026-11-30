"use client"

import { useRef, useState } from "react"
import { getBackupPayload, restoreStoredSystem } from "@/lib/storage"
import { normalizeSystem } from "@/lib/systemLogic"

function isRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value)
}

function readBackup(raw) {
  const payload = JSON.parse(raw)
  if (payload?.format === "habits-backup" && payload.version !== 1) {
    throw new Error("This backup version is unsupported.")
  }
  const system = payload?.format === "habits-backup" ? payload.system : payload
  if (!isRecord(system) || !Array.isArray(system.habits) || !isRecord(system.dailyLogs)) {
    throw new Error("Choose a HABITS JSON backup with habits and daily logs.")
  }
  if (system.habits.some((habit) => !isRecord(habit) || typeof habit.name !== "string" || !habit.name.trim())) {
    throw new Error("The backup contains an invalid habit.")
  }
  for (const [day, log] of Object.entries(system.dailyLogs)) {
    const date = new Date(day + "T00:00:00Z")
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day
      || !isRecord(log) || (log.checkIn != null && !isRecord(log.checkIn))
      || (log.habitsCompleted != null && (!Array.isArray(log.habitsCompleted) || log.habitsCompleted.some((name) => typeof name !== "string")))
      || (log.habitAmounts != null && (!isRecord(log.habitAmounts) || Object.values(log.habitAmounts).some((entry) =>
        !isRecord(entry) || !Number.isFinite(entry.amount) || entry.amount < 0 || typeof entry.unit !== "string")))) {
      throw new Error("The backup contains an invalid daily log.")
    }
  }
  normalizeSystem(system)
  return { system, records: isRecord(payload.records) ? payload.records : {} }
}

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function csvCell(value) {
  let text = String(value ?? "")
  if (typeof value === "string" && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

function exportCsv(system, category) {
  const habits = [...system.habits, ...(system.archivedHabits ?? [])]
  const days = Object.entries(system.dailyLogs).sort(([a], [b]) => a.localeCompare(b))
  let rows
  switch (category) {
    case "habits":
      rows = [["ID", "Habit", "Repeat days (0 Sunday)", "Streak", "Last completed", "Unit", "Deleted on"],
        ...habits.map((habit) => [habit.id, habit.name, habit.repeatDays?.join(" "), habit.streak, habit.lastCompletedDate, habit.amountUnit, habit.deletedOn])]
      break
    case "completions":
      rows = [["Date", "Habit", "Completed", "Amount", "Unit"]]
      for (const [day, log] of days) {
        const completed = new Set(log.habitsCompleted)
        habits.filter((habit) => habit.deletedOn === day && habit.completedOnDeletion).forEach((habit) => completed.add(habit.name))
        const amounts = Object.entries(log.habitAmounts ?? {})
        const logged = new Set()
        for (const [id, value] of amounts) {
          const name = habits.find((habit) => String(habit.id) === id)?.name ?? id
          logged.add(name)
          rows.push([day, name, completed.has(name), value.amount, value.unit])
        }
        for (const name of completed) if (!logged.has(name)) rows.push([day, name, true, "", ""])
      }
      break
    case "sleep":
      rows = [["Date", "Hours"], ...days.filter(([, log]) => log.checkIn.sleepLogged).map(([day, log]) => [day, log.checkIn.sleep])]
      break
    case "finances":
      rows = [["Date", "Money earned"], ...days.map(([day, log]) => [day, log.moneyEarned])]
      break
  }
  download(`habits-${category}.csv`, "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n"), "text/csv;charset=utf-8")
}

export default function DataControls({ system }) {
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState(null)
  const readSequence = useRef(0)
  const [category, setCategory] = useState("habits")

  async function chooseBackup(event) {
    const [file] = event.target.files
    event.target.value = ""
    if (!file) return
    const sequence = ++readSequence.current
    setPending(null)
    setMessage("Validating backup…")
    try {
      const backup = readBackup(await file.text())
      if (sequence !== readSequence.current) return
      setPending(backup)
      setMessage(`${file.name} is ready to restore.`)
    } catch (error) {
      if (sequence === readSequence.current) setMessage(error instanceof SyntaxError ? "This file contains invalid JSON." : error.message)
    }
  }

  function restore() {
    try {
      restoreStoredSystem(pending.system, pending.records)
      setPending(null)
      setMessage("Backup restored. The previous records are included in future JSON exports.")
    } catch {
      setMessage("Restore failed. Check available browser storage and try again.")
    }
  }

  return (
    <details className="terminal-card disclosure" id="data">
      <summary>Export data</summary>
      <div className="disclosure-body">
        <div className="data-actions">
          <button className="terminal-button px-3 py-2" type="button" onClick={() => {
            try {
              download("habits-backup.json", JSON.stringify(getBackupPayload(), null, 2), "application/json")
              setMessage("JSON backup downloaded.")
            } catch {
              setMessage("Could not export the JSON backup.")
            }
          }}>Export JSON</button>
          <select aria-label="CSV data type" className="terminal-select px-3 py-2" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="habits">Habits</option>
            <option value="completions">Completion history</option>
            <option value="sleep">Sleep</option>
            <option value="finances">Finances</option>
          </select>
          <button className="terminal-button-muted px-3 py-2" type="button" onClick={() => {
            try {
              exportCsv(system, category)
              setMessage("CSV downloaded.")
            } catch {
              setMessage("Could not export the CSV.")
            }
          }}>Export CSV</button>
          <label className="terminal-button-muted file-action px-3 py-2">
            Import JSON <input type="file" accept=".json,application/json" className="sr-only" onChange={chooseBackup} />
          </label>
        </div>
        {message ? <p className="terminal-subtext text-sm mt-3" role="status">{message}</p> : null}
        {pending ? (
          <div className="restore-confirm">
            <p>Replace the active dashboard with this backup? A copy of your current records will be saved first.</p>
            <div className="data-actions">
              <button type="button" className="terminal-button px-3 py-2" onClick={restore}>Confirm restore</button>
              <button type="button" className="terminal-button-muted px-3 py-2" onClick={() => {
                setPending(null)
                setMessage("Restore cancelled.")
              }}>Cancel</button>
            </div>
          </div>
        ) : null}
      </div>
    </details>
  )
}
