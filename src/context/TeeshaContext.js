"use client"

import { createContext, useContext, useEffect, useSyncExternalStore } from "react"
import {
  STORAGE_KEY,
  getSystemSnapshot,
  refreshStoredSystem,
  subscribeSystem,
  updateStoredSystem
} from "@/lib/storage"

const TeeshaContext = createContext()

export function TeeshaProvider({ children }) {
  const system = useSyncExternalStore(subscribeSystem, getSystemSnapshot, () => null)

  useEffect(() => {
    function handleStorage(event) {
      if (event.key === STORAGE_KEY || event.key === null) refreshStoredSystem()
    }

    window.addEventListener("focus", refreshStoredSystem)
    window.addEventListener("storage", handleStorage)
    document.addEventListener("visibilitychange", refreshStoredSystem)
    const interval = window.setInterval(refreshStoredSystem, 60000)
    return () => {
      window.removeEventListener("focus", refreshStoredSystem)
      window.removeEventListener("storage", handleStorage)
      document.removeEventListener("visibilitychange", refreshStoredSystem)
      window.clearInterval(interval)
    }
  }, [])

  return (
    <TeeshaContext.Provider value={{ system, setSystem: updateStoredSystem }}>
      {children}
    </TeeshaContext.Provider>
  )
}

export function useTeesha() {
  return useContext(TeeshaContext)
}
