"use client"

import * as React from "react"
import { toast } from "sonner"

import { brandVariables, type ThemeMode } from "@/lib/appearance"
import {
  getDocumentTheme,
  isThemeShortcut,
  systemDarkQuery,
} from "@/lib/document-theme"
import { savePersonalAppearance } from "@/lib/server/appearance-actions"

const brandProperties = Object.keys(
  brandVariables("#000000")
) as (keyof ReturnType<typeof brandVariables>)[]

export const AppAppearance = ({
  mode,
  brandColor,
  children,
}: {
  mode: ThemeMode
  brandColor: string | null
  children: React.ReactNode
}) => {
  const [bootScript] = React.useState(
    () =>
      `(()=>{const root=document.documentElement;const mode=${JSON.stringify(mode)};root.dataset.appAppearance=mode==="system"?(matchMedia(${JSON.stringify(systemDarkQuery)}).matches?"dark":"light"):mode;const tokens=${JSON.stringify(brandVariables(brandColor)).replaceAll("<", "\\u003c")};for(const key of ${JSON.stringify(brandProperties)}){if(tokens[key])root.style.setProperty(key,tokens[key]);else root.style.removeProperty(key)}})()`
  )

  React.useLayoutEffect(() => {
    const root = document.documentElement
    return () => {
      delete root.dataset.appAppearance
      for (const key of brandProperties) root.style.removeProperty(key)
    }
  }, [])

  React.useLayoutEffect(() => {
    const root = document.documentElement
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
  }, [mode, brandColor])

  React.useEffect(() => {
    let saving = false
    const onKeyDown = async (event: KeyboardEvent) => {
      if (saving || !isThemeShortcut(event)) return
      event.preventDefault()
      saving = true
      try {
        const result = await savePersonalAppearance(
          getDocumentTheme() === "dark" ? "light" : "dark"
        )
        if (!result.ok) toast.error(result.error)
      } catch {
        toast.error("Could not save your theme preference.")
      } finally {
        saving = false
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <>
      {/* Set appearance before the signed-in shell is painted, including portaled controls. */}
      <script
        dangerouslySetInnerHTML={{ __html: bootScript }}
        suppressHydrationWarning
      />
      {children}
    </>
  )
}
