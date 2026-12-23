"use client"

import * as React from "react"

export const systemDarkQuery = "(prefers-color-scheme: dark)"

export const getDocumentTheme = (): "dark" | "light" => {
  const root = document.documentElement
  const mode = root.dataset.appAppearance ?? root.dataset.publicTheme
  return mode === "dark" ? "dark" : "light"
}

const subscribe = (notify: () => void) => {
  const observer = new MutationObserver(notify)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-app-appearance", "data-public-theme"],
  })
  return () => observer.disconnect()
}

export const useDocumentTheme = () =>
  React.useSyncExternalStore(subscribe, getDocumentTheme, () => undefined)

export const isThemeShortcut = (event: KeyboardEvent) => {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey ||
    event.key.toLowerCase() !== "d"
  )
    return false

  const target = event.target
  return !(
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest(
        "input, textarea, select, [role='textbox'], [role='combobox']"
      ))
  )
}
