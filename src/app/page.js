"use client"

import { useState } from "react"
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import DashboardShell from "@/components/DashboardShell"
import DataControls from "@/components/DataControls"
import HabitReminders from "@/components/HabitReminders"
import HabitTracker from "@/components/HabitTracker"
import SleepTracker from "@/components/SleepTracker"
import { useTeesha } from "@/context/TeeshaContext"
import { getDailyLog, getHabitCompletionStats, updateDailyLog } from "@/lib/dashboard"
import { getDayKey, isHabitScheduledForDay } from "@/lib/systemLogic"
import { getQuoteOfTheDay } from "@/lib/quotes"

function recentDays(count, now) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now)
    date.setDate(date.getDate() - count + 1 + index)
    return { day: getDayKey(date), label: date.toLocaleDateString("en", { month: "short", day: "numeric" }) }
  })
}

function Trend({ data, title, domain, target, format }) {
  return (
    <div className="trend-plot">
      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
        <AreaChart data={data} margin={{ top: 12, right: 12, left: -22, bottom: 0 }} accessibilityLayer>
          <defs>
            <linearGradient id={title} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--secondary)" stopOpacity={0.5} />
              <stop offset="100%" stopColor="var(--signal)" stopOpacity={0.08} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={20} />
          <YAxis domain={domain} tick={{ fill: "var(--muted)", fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} width={54} />
          {target != null ? <ReferenceLine y={target} stroke="var(--muted)" strokeDasharray="4 5" /> : null}
          <Tooltip formatter={format} cursor={{ stroke: "var(--accent)" }}
            contentStyle={{ background: "var(--panel)", color: "var(--ink)", borderColor: "var(--line)" }}
            itemStyle={{ color: "var(--accent)" }} />
          <Area type="linear" dataKey="value" stroke="var(--secondary)" strokeWidth={2} fill={`url(#${title})`}
            dot={{ r: 2.5, fill: "var(--signal)", strokeWidth: 0 }} activeDot={{ r: 5 }}
            isAnimationActive="auto" animationDuration={450} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function getMomentum(system, day, today) {
  if (day !== today && Object.hasOwn(system.habitMomentum ?? {}, day)) return system.habitMomentum[day]
  if (day !== today && !Object.hasOwn(system.dailyLogs, day)) return null
  const historical = day === today ? system : {
    ...system,
    habits: [...system.habits, ...(system.archivedHabits ?? [])].filter((habit) =>
      (!habit.createdOn || habit.createdOn <= day) && (!habit.deletedOn || habit.deletedOn > day))
  }
  const stats = getHabitCompletionStats(historical, day)
  return stats.total ? Math.round(stats.progress * 100) : null
}

export default function Page() {
  const { system, setSystem } = useTeesha()
  const [selection, setSelection] = useState("all")
  const [celebration, setCelebration] = useState(0)
  if (!system) return null

  const now = new Date()
  const today = getDayKey(now)
  const todaySleep = getDailyLog(system, today).checkIn
  const sleep = todaySleep.sleepLogged ? todaySleep.sleep : null
  const lastSleep = Object.entries(system.dailyLogs)
    .filter(([day, log]) => day <= today && log.checkIn.sleepLogged)
    .sort(([a], [b]) => b.localeCompare(a))[0]
  const days = recentDays(7, now)
  const sleepSeries = days.map(({ day, label }) => {
    const log = getDailyLog(system, day)
    return { label, value: log.checkIn.sleepLogged ? log.checkIn.sleep : null }
  })
  const hours = sleepSeries.map(({ value }) => value).filter((value) => value !== null)
  const average = hours.length ? hours.reduce((sum, value) => sum + value, 0) / hours.length : null
  const stats = getHabitCompletionStats(system, today)
  const momentum = stats.total ? Math.round(stats.progress * 100) : 0
  const chartHabits = [...system.habits, ...(system.archivedHabits ?? [])]
  const habit = chartHabits.find((entry) => String(entry.id) === selection)
  const trendDays = recentDays(habit ? 14 : 7, now)
  const habitTrend = trendDays.map(({ day, label }) => {
    if (!habit) return { label, value: getMomentum(system, day, today) }
    const log = getDailyLog(system, day)
    const scheduled = isHabitScheduledForDay(habit, day) && (!habit.createdOn || habit.createdOn <= day)
      && (!habit.deletedOn || habit.deletedOn >= day)
    const completed = log.habitsCompleted.includes(habit.name) || (habit.deletedOn === day && habit.completedOnDeletion)
    return { label, value: scheduled ? Number(Boolean(completed)) : null }
  })
  const recentAmounts = habit ? Object.entries(system.dailyLogs)
    .filter(([day, log]) => day <= today && log.habitAmounts?.[habit.id])
    .sort(([a], [b]) => b.localeCompare(a)).slice(0, 7)
    .map(([day, log]) => ({ day, ...log.habitAmounts[habit.id] })) : []
  const latestUnit = recentAmounts[0]?.unit
  const amountTrend = habit && recentAmounts.length ? trendDays.map(({ day, label }) => {
    const entry = getDailyLog(system, day).habitAmounts?.[habit.id]
    return { label, value: entry && entry.unit === latestUnit ? entry.amount : null }
  }) : null
  const quote = getQuoteOfTheDay(now)
  const dateLabel = now.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })

  function selectHabit(id) {
    setSelection(String(id))
    document.getElementById("trends")?.scrollIntoView({ block: "start" })
  }

  return (
    <DashboardShell system={system} setSystem={setSystem} celebration={celebration}>
      <main id="dashboard">
        <section className="hero" aria-labelledby="dashboard-title">
          <div className="hero-circuits" aria-hidden="true" />
          <div className="hero-copy">
            <time dateTime={today}>{dateLabel}</time>
            <h1 id="dashboard-title">Daily<br />dashboard</h1>
            <div className="hero-stats">
              <div><span>Habits done</span><strong>{stats.completed} / {stats.total}</strong></div>
              <div><span>{sleep === null && lastSleep ? "Last sleep" : "Sleep today"}</span><strong>{(sleep ?? lastSleep?.[1].checkIn.sleep) == null ? "—" : `${sleep ?? lastSleep[1].checkIn.sleep}h`}</strong></div>
            </div>
          </div>
          <div className="momentum" aria-label={`Daily momentum ${momentum} percent`}>
            <div className="gauge" style={{ "--score": `${momentum}%` }}>
              <span className="gauge-ring" aria-hidden="true" />
              <div className="gauge-value"><strong>{momentum}<small>%</small></strong><span>Momentum</span></div>
            </div>
            {stats.total === 0 ? <span className="gauge-note">No habits scheduled</span> : null}
          </div>
        </section>

        <blockquote className="quote-strip"><span aria-hidden="true">“</span><p>{quote.quote}</p></blockquote>

        <div className="dashboard-grid">
          <div className="dashboard-column">
            <HabitTracker onSelectHabit={selectHabit} onPositiveTick={({ allDone }) => {
              if (allDone) setCelebration((count) => count + 1)
            }} />
            <SleepTracker key={today + ":" + sleep} today={sleep} last={lastSleep && { day: lastSleep[0], hours: lastSleep[1].checkIn.sleep }}
              average={average} onSave={(value) => setSystem((current) => updateDailyLog(current, today, (log) => ({
                ...log,
                checkIn: { ...log.checkIn, sleep: value, sleepLogged: true }
              })))} />
          </div>
          <div className="dashboard-column">
            <section id="trends" className="terminal-card">
              <div className="section-heading gap-2">
                <div>
                  <h2 className="data-title">{habit ? "Habit progress" : "Momentum history"}</h2>
                  <p className="terminal-subtext text-xs mt-2">{habit ? "Last 14 days" : "Last 7 days · Scheduled habits"}</p>
                </div>
                <select aria-label="Habit progress chart" className="terminal-select trend-select px-2 py-2 text-xs"
                  value={habit ? selection : "all"} onChange={(event) => setSelection(event.target.value)}>
                  <option value="all">All habits</option>
                  {chartHabits.map((entry) => <option key={entry.id} value={String(entry.id)}>{entry.name}{entry.deletedOn ? " (archived)" : ""}</option>)}
                </select>
              </div>
              <Trend key={habit?.id ?? "momentum"} data={habitTrend} title="habit-trend" domain={habit ? [0, 1] : [0, 100]}
                format={(value) => habit ? [value ? "Done" : "Missed", habit.name] : [`${value}%`, "Momentum"]} />
              {amountTrend ? (
                <div className="amount-history">
                  <h3 className="data-title">Logged amounts{latestUnit ? ` · ${latestUnit}` : ""}</h3>
                  <Trend key={habit.id + latestUnit} data={amountTrend} title="amount-trend" domain={[0, "auto"]}
                    format={(value) => [latestUnit ? `${value} ${latestUnit}` : value, habit.name]} />
                  <ul>{recentAmounts.map(({ day, amount, unit }) => <li key={day}><time>{day}</time><strong>{amount} {unit}</strong></li>)}</ul>
                </div>
              ) : null}
            </section>

            <section className="terminal-card">
              <h2 className="data-title">Sleep history</h2>
              <p className="terminal-subtext text-xs mt-2">Last 7 days · 8h target</p>
              <Trend data={sleepSeries} title="sleep-trend" domain={[0, (max) => Math.max(max, 10)]}
                target={8} format={(value) => [`${value}h`, "Sleep"]} />
            </section>
          </div>
        </div>
        <div className="dashboard-tools">
          <details className="terminal-card disclosure">
            <summary>Habit reminders</summary>
            <div className="disclosure-body">
              <HabitReminders system={system} setSystem={setSystem} />
            </div>
          </details>
          <DataControls system={system} />
        </div>
      </main>
    </DashboardShell>
  )
}
