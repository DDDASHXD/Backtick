"use client"

import * as React from "react"
import { toast } from "sonner"

import {
  brandVariables,
  resolveThemeMode,
  type ThemeMode,
} from "@/lib/appearance"
import {
  brandProperties,
  getAppearanceBootScript,
} from "@/lib/appearance-bootstrap"
import {
  getDocumentTheme,
  isThemeShortcut,
  systemDarkQuery,
} from "@/lib/document-theme"
import {
  appearanceStorageKey,
  parseAppearanceSnapshot,
  readCachedAppearance,
  type AppearanceSnapshot,
  type PersonalAppearance,
} from "@/lib/personal-appearance"

const subscribeOnce = () => () => {}
const endpoint = "/api/account/appearance"
const syncInterval = 30_000

const AppearanceContext = React.createContext<{
  preferences: PersonalAppearance
  defaultMode: ThemeMode
  save: (patch: Partial<PersonalAppearance>) => Promise<void>
} | null>(null)

export const useOptionalPersonalAppearance = () => React.useContext(AppearanceContext)

export const usePersonalAppearance = () => {
  const context = useOptionalPersonalAppearance()
  if (!context) throw new Error("Missing the signed-in appearance provider.")
  return context
}

export const AppAppearance = ({
  userId,
  initialSnapshot,
  defaultMode,
  brandColor,
  children,
}: {
  userId: string
  initialSnapshot: AppearanceSnapshot
  defaultMode: ThemeMode
  brandColor: string | null
  children: React.ReactNode
}) => {
  // Only the initial HTML needs a script. Client navigations use the layout effects.
  const initialHtml = React.useSyncExternalStore(
    subscribeOnce,
    () => false,
    () => true
  )
  const [bootScript] = React.useState(() =>
    getAppearanceBootScript({
      userId,
      snapshot: initialSnapshot,
      defaultMode,
      brandColor,
      systemDarkQuery,
    })
  )
  const [snapshot, setSnapshot] = React.useState(initialSnapshot)
  const latest = React.useRef(initialSnapshot)
  const storageKey = appearanceStorageKey(userId)

  const acceptSnapshot = React.useCallback(
    (next: AppearanceSnapshot, persist = true) => {
      if (next.revision < latest.current.revision) return
      const raw = JSON.stringify(next)
      if (raw !== JSON.stringify(latest.current)) {
        latest.current = next
        setSnapshot(next)
      }
      if (!persist) return
      try {
        const cached = window.localStorage.getItem(storageKey)
        if (
          cached !== raw &&
          (readCachedAppearance(cached)?.revision ?? 0) <= next.revision
        )
          window.localStorage.setItem(storageKey, raw)
      } catch {
        // Private browsing or a full cache must not prevent account preferences from applying.
      }
    },
    [storageKey]
  )

  React.useLayoutEffect(() => {
    // The server may have rendered before another tab saved a newer revision.
    try {
      const cached = readCachedAppearance(
        window.localStorage.getItem(storageKey)
      )
      if (cached && cached.revision > initialSnapshot.revision)
        acceptSnapshot(cached, false)
    } catch {
      // The server snapshot is enough when browser storage is unavailable.
    }
    acceptSnapshot(initialSnapshot)
  }, [acceptSnapshot, initialSnapshot, storageKey])

  React.useLayoutEffect(() => {
    const root = document.documentElement
    return () => {
      delete root.dataset.appAppearance
      delete root.dataset.appTextSize
      delete root.dataset.appMobileNavigation
      for (const key of brandProperties) root.style.removeProperty(key)
    }
  }, [])

  React.useLayoutEffect(() => {
    const root = document.documentElement
    const preferences = latest.current.preferences
    const mode = resolveThemeMode(preferences.theme, defaultMode)
    root.dataset.appTextSize = preferences.textSize
    root.dataset.appMobileNavigation = preferences.mobileNavigation
    const system = window.matchMedia(systemDarkQuery)
    const tokens = brandVariables(brandColor)
    let frame = 0
    const applyAppearance = () => {
      const nextMode =
        mode === "system" ? (system.matches ? "dark" : "light") : mode
      if (
        root.dataset.appAppearance === nextMode &&
        brandProperties.every(
          (key) => root.style.getPropertyValue(key) === (tokens[key] ?? "")
        )
      )
        return

      root.dataset.appearanceChanging = ""
      root.dataset.appAppearance = nextMode
      for (const key of brandProperties) {
        const value = tokens[key]
        if (value) root.style.setProperty(key, value)
        else root.style.removeProperty(key)
      }

      // Paint the new palette before restoring transitions for ordinary interactions.
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => {
          delete root.dataset.appearanceChanging
        })
      })
    }
    applyAppearance()
    if (mode === "system") system.addEventListener("change", applyAppearance)
    return () => {
      system.removeEventListener("change", applyAppearance)
      window.cancelAnimationFrame(frame)
      delete root.dataset.appearanceChanging
    }
  }, [snapshot, defaultMode, brandColor])

  React.useEffect(() => {
    let active = true
    let request: AbortController | undefined
    const sync = async () => {
      if (document.visibilityState === "hidden" || request) return
      const controller = new AbortController()
      request = controller
      try {
        const reply = await fetch(endpoint, {
          cache: "no-store",
          signal: controller.signal,
        })
        if (!reply.ok) return
        const { userId: owner, snapshot: data } = await reply.json()
        const next = parseAppearanceSnapshot(data)
        if (active && owner === userId && next) acceptSnapshot(next)
      } catch {
        // Keep the last known appearance while offline and retry when visible.
      } finally {
        request = undefined
      }
    }
    const onStorage = (event: StorageEvent) => {
      if (
        event.storageArea !== window.localStorage ||
        (event.key !== storageKey && event.key !== null)
      )
        return
      const next = readCachedAppearance(event.newValue)
      if (next) acceptSnapshot(next, false)
      else void sync()
    }
    // The layout already fetched the account preferences; recheck while the app stays open.
    const timer = window.setInterval(sync, syncInterval)
    window.addEventListener("focus", sync)
    window.addEventListener("online", sync)
    window.addEventListener("pageshow", sync)
    window.addEventListener("storage", onStorage)
    document.addEventListener("visibilitychange", sync)
    return () => {
      active = false
      request?.abort()
      window.clearInterval(timer)
      window.removeEventListener("focus", sync)
      window.removeEventListener("online", sync)
      window.removeEventListener("pageshow", sync)
      window.removeEventListener("storage", onStorage)
      document.removeEventListener("visibilitychange", sync)
    }
  }, [acceptSnapshot, storageKey, userId])

  const save = React.useCallback(
    async (patch: Partial<PersonalAppearance>) => {
      const reply = await fetch(endpoint, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Backtick-Account": userId,
        },
        body: JSON.stringify(patch),
      })
      const data = await reply.json().catch(() => null)
      if (!reply.ok)
        throw new Error(
          data?.error ?? "Could not save your appearance settings. Try again."
        )
      const next = parseAppearanceSnapshot(data?.snapshot)
      if (!next || data?.userId !== userId)
        throw new Error(
          "Could not confirm your appearance settings. Try again."
        )
      acceptSnapshot(next)
    },
    [acceptSnapshot, userId]
  )

  React.useEffect(() => {
    let saving = false
    const onKeyDown = async (event: KeyboardEvent) => {
      if (saving || !isThemeShortcut(event)) return
      event.preventDefault()
      saving = true
      try {
        await save({ theme: getDocumentTheme() === "dark" ? "light" : "dark" })
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not save your theme preference."
        )
      } finally {
        saving = false
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [save])

  return (
    <AppearanceContext.Provider
      value={{ preferences: snapshot.preferences, defaultMode, save }}
    >
      {initialHtml && (
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      )}
      {children}
    </AppearanceContext.Provider>
  )
}
