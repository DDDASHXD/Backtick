import type { ViewMode } from "@/lib/types"

type Listener = () => void

let selectedMode: ViewMode | undefined
let desktopMedia: MediaQueryList | undefined
const listeners = new Set<Listener>()

const desktop = () =>
  typeof window === "undefined"
    ? undefined
    : (desktopMedia ??= window.matchMedia("(min-width: 48rem)"))

const notify = () => {
  for (const listener of listeners) listener()
}

export const getViewMode = (): ViewMode =>
  selectedMode ?? (desktop()?.matches === false ? "editor" : "split")

export const setViewMode = (next: ViewMode) => {
  selectedMode = next
  notify()
}

export const subscribeViewMode = (listener: Listener) => {
  const media = desktop()
  if (!listeners.size) media?.addEventListener("change", notify)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (!listeners.size) media?.removeEventListener("change", notify)
  }
}
