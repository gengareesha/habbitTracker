"use client"

import { useEffect, useRef, useState } from "react"
import { getDailyLog, getScheduledHabits } from "@/lib/dashboard"
import { getDayKey } from "@/lib/systemLogic"

const DEFAULT_TIME = "09:00"

async function showReminder(title, options) {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("/habit-reminders.js")
      const registration = await navigator.serviceWorker.ready
      await registration.showNotification(title, options)
      return
    } catch {
      // Some browsers only support page notifications.
    }
  }
  new Notification(title, options)
}

export default function HabitReminders({ system, setSystem }) {
  const [status, setStatus] = useState("")
  const pending = useRef(false)
  const time = system.reminderTime ?? DEFAULT_TIME
  const enabled = Boolean(system.habitRemindersEnabled)

  useEffect(() => {
    if (!enabled || !("Notification" in window) || Notification.permission !== "granted") return
    async function check() {
      const now = new Date()
      const day = getDayKey(now)
      const clock = now.toTimeString().slice(0, 5)
      if (clock < time || pending.current || localStorage.getItem("teeshaOS.lastReminder") === day) return
      const completed = getDailyLog(system, day).habitsCompleted
      const habits = getScheduledHabits(system, day).filter((habit) => !completed.includes(habit.name))
      if (!habits.length) return
      pending.current = true
      try {
        await showReminder("HABITS · Scheduled habits", {
          body: habits.map((habit) => habit.name).join(", "),
          tag: `habits-${day}`
        })
        localStorage.setItem("teeshaOS.lastReminder", day)
      } catch {
        setStatus("This browser could not display the reminder.")
      } finally {
        pending.current = false
      }
    }
    void check()
    const timer = window.setInterval(check, 30000)
    window.addEventListener("focus", check)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", check)
    }
  }, [enabled, system, time])

  async function toggle() {
    if (enabled) {
      setSystem((current) => ({ ...current, habitRemindersEnabled: false }))
      setStatus("Reminders disabled.")
      return
    }
    if (!window.isSecureContext || !("Notification" in window)) {
      setStatus("Notifications are unavailable in this browser or connection.")
      return
    }
    try {
      if (await Notification.requestPermission() !== "granted") {
        setStatus("Notification permission was declined.")
        return
      }
      setSystem((current) => ({ ...current, habitRemindersEnabled: true }))
      setStatus("Reminders enabled.")
    } catch {
      setStatus("Reminders could not be enabled.")
    }
  }

  return (
    <div className="reminder-controls">
      <label>Reminder time <input className="terminal-input px-2 py-2" type="time" value={time}
        onChange={(event) => {
          const value = event.target.value
          if (value) setSystem((current) => ({ ...current, reminderTime: value }))
        }} /></label>
      <button type="button" className="terminal-button-muted px-3 py-2" onClick={toggle}>
        {enabled ? "Disable reminders" : "Enable reminders"}
      </button>
      <p className="terminal-subtext text-xs mt-2" role="status">{status || "Reminders run while HABITS is open."}</p>
    </div>
  )
}
