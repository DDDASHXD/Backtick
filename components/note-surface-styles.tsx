"use client"

import * as React from "react"

import { scopeNoteCss } from "@/lib/note-custom-css"

/** Injects per-note CSS scoped to preview and rich editor surfaces. */
export const NoteSurfaceStyles = ({ css }: { css: string }) => {
  const scoped = React.useMemo(() => scopeNoteCss(css), [css])
  if (!scoped.trim()) return null
  return (
    <style data-backtick-note-css suppressHydrationWarning>
      {scoped}
    </style>
  )
}
