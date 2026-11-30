import { createDefaultSystem, getDayKey, normalizeSystem } from "@/lib/systemLogic"
import { getHabitCompletionStats } from "@/lib/dashboard"

export const STORAGE_KEY = "teeshaOS.v2"
const LEGACY_KEY = "teeshaOS"
const BACKUP_PREFIX = "teeshaOS.backup."
const REMINDER_KEY = "teeshaOS.lastReminder"
const listeners = new Set()
let cachedSnapshot = null

function readRaw() {
  return localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_KEY)
}

function archiveRecord(raw) {
  const id = crypto.getRandomValues(new Uint32Array(4)).join("-")
  localStorage.setItem(BACKUP_PREFIX + id, raw)
}

function readStoredSystem() {
  const raw = readRaw()
  try {
    return raw === null ? createDefaultSystem() : normalizeSystem(JSON.parse(raw))
  } catch {
    return createDefaultSystem()
  }
}

export function getSystemSnapshot() {
  if (typeof window === "undefined") return null
  cachedSnapshot ??= readStoredSystem()
  return cachedSnapshot
}

export function refreshStoredSystem() {
  cachedSnapshot = readStoredSystem()
  listeners.forEach((listener) => listener())
  return cachedSnapshot
}

export function subscribeSystem(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getBackupPayload() {
  const records = {}
  for (const key of Object.keys(localStorage)) {
    if (key === STORAGE_KEY || key === LEGACY_KEY || key === REMINDER_KEY || key.startsWith(BACKUP_PREFIX)) {
      records[key] = localStorage.getItem(key)
    }
  }
  return { format: "habits-backup", version: 1, system: readStoredSystem(), records }
}

function commit(next) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  cachedSnapshot = next
  listeners.forEach((listener) => listener())
  return next
}

export function updateStoredSystem(updater) {
  const raw = readRaw()
  const persisted = raw === null ? null : JSON.parse(raw)
  if (raw !== null && (!persisted || typeof persisted !== "object" || Array.isArray(persisted))) {
    throw new Error("Stored data is unreadable. Export a backup before restoring.")
  }
  const current = persisted ? normalizeSystem(persisted) : createDefaultSystem()
  const changed = typeof updater === "function" ? updater(current) : updater
  const next = normalizeSystem(changed)
  if (raw !== null && (!localStorage.getItem(STORAGE_KEY) || persisted.schemaVersion < 4 || !persisted.schemaVersion)) {
    const key = BACKUP_PREFIX + "pre-v4"
    if (localStorage.getItem(key) === null) localStorage.setItem(key, raw)
    else if (localStorage.getItem(key) !== raw) archiveRecord(raw)
  }
  const day = getDayKey()
  if (changed.habits !== current.habits || changed.dailyLogs?.[day]?.habitsCompleted !== current.dailyLogs?.[day]?.habitsCompleted
    || !Object.hasOwn(next.habitMomentum ?? {}, day)) {
    const stats = getHabitCompletionStats(next, day)
    next.habitMomentum = {
      ...next.habitMomentum,
      [day]: stats.total ? Math.round(stats.progress * 100) : null
    }
  }
  return commit(next)
}

export function restoreStoredSystem(system, records) {
  const next = normalizeSystem(system)
  const previous = getBackupPayload().records
  const existingArchives = new Set(Object.entries(previous)
    .filter(([key]) => key.startsWith(BACKUP_PREFIX))
    .map(([, value]) => value))
  const sources = [
    [STORAGE_KEY, previous[STORAGE_KEY]],
    [LEGACY_KEY, previous[LEGACY_KEY]],
    ...Object.entries(records).filter(([key]) =>
      key === STORAGE_KEY || key === LEGACY_KEY || key.startsWith(BACKUP_PREFIX))
  ]
  for (const [, raw] of sources) {
    if (typeof raw !== "string" || existingArchives.has(raw)) continue
    archiveRecord(raw)
    existingArchives.add(raw)
  }
  return commit(next)
}
