"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

const defaultSize = 50
const minSize = 20
const maxSize = 80
const clampSize = (size: number) => Math.min(maxSize, Math.max(minSize, size))

const SplitHandle = ({
  sideBySide = false,
  editorId,
  size,
  onResize,
}: {
  sideBySide?: boolean
  editorId: string
  size: number
  onResize: (size: number) => void
}) => {
  const drag = React.useRef<{ start: number; size: number; extent: number } | null>(null)

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label="Markdown editor"
      aria-controls={editorId}
      aria-orientation={sideBySide ? "vertical" : "horizontal"}
      aria-valuemin={minSize}
      aria-valuemax={maxSize}
      aria-valuenow={Math.round(size)}
      aria-valuetext={`${Math.round(size)}% editor`}
      className={cn(
        "group absolute z-10 touch-none select-none outline-none",
        sideBySide
          ? "inset-y-0 start-[var(--editor-size)] hidden w-4 cursor-col-resize @2xl:block"
          : "inset-x-0 top-[var(--editor-size)] h-4 cursor-row-resize @2xl:hidden"
      )}
      onPointerDown={(event) => {
        const handle = event.currentTarget
        const panes = handle.parentElement
        if (!event.isPrimary || event.button !== 0 || !panes) return

        const extent = sideBySide ? panes.clientWidth : panes.clientHeight
        if (!extent) return
        const direction = sideBySide && getComputedStyle(panes).direction === "rtl" ? -1 : 1
        drag.current = { start: sideBySide ? event.clientX : event.clientY, size, extent: extent * direction }
        event.preventDefault()
        handle.focus({ preventScroll: true })
        handle.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
        const { start, size, extent } = drag.current
        const position = sideBySide ? event.clientX : event.clientY
        onResize(clampSize(size + ((position - start) / extent) * 100))
      }}
      onLostPointerCapture={() => { drag.current = null }}
      onDoubleClick={() => onResize(defaultSize)}
      onKeyDown={(event) => {
        const decrease = sideBySide ? "ArrowLeft" : "ArrowUp"
        const increase = sideBySide ? "ArrowRight" : "ArrowDown"
        const direction = sideBySide && getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1
        let next: number
        if (event.key === "Home") next = minSize
        else if (event.key === "End") next = maxSize
        else if (event.key === decrease) next = Math.round(size) - 5 * direction
        else if (event.key === increase) next = Math.round(size) + 5 * direction
        else return
        event.preventDefault()
        onResize(clampSize(next))
      }}
    >
      <span
        className={cn(
          "pointer-events-none absolute bg-border group-hover:bg-ring group-focus-visible:bg-ring",
          sideBySide ? "inset-y-0 start-0 w-px" : "inset-x-0 top-0 h-px"
        )}
      />
      <span
        className={cn(
          "absolute rounded-full bg-muted-foreground/30 group-hover:bg-muted-foreground group-focus-visible:ring-2 group-focus-visible:ring-ring",
          sideBySide
            ? "start-0 top-1/2 -ms-0.5 h-8 w-1.5 -translate-y-1/2"
            : "top-0 left-1/2 -mt-0.5 h-1.5 w-8 -translate-x-1/2"
        )}
      />
    </div>
  )
}

export const NotePanes = ({
  split,
  showEditor,
  showRichEditor,
  editor,
  richEditor,
  children,
}: {
  split: boolean
  showEditor: boolean
  showRichEditor: boolean
  editor: React.ReactNode
  richEditor: React.ReactNode
  children: React.ReactNode
}) => {
  const [size, setSize] = React.useState(defaultSize)
  const editorId = React.useId()

  return (
    <div
      className={cn(
        "grid min-h-0 flex-1 grid-cols-1 border-t border-border/70",
        split
          ? "relative isolate grid-rows-[minmax(0,var(--editor-size))_minmax(0,1fr)] overflow-hidden @2xl:grid-cols-[minmax(0,var(--editor-size))_minmax(0,1fr)] @2xl:grid-rows-1"
          : "grid-rows-1"
      )}
      style={split ? { "--editor-size": `${size}%` } as React.CSSProperties : undefined}
    >
      <div
        id={editorId}
        className={cn(
          "min-h-0 min-w-0 overflow-hidden bg-editor-surface",
          !showEditor && "hidden"
        )}
      >
        {editor}
      </div>
      {split ? (
        <>
          <SplitHandle editorId={editorId} size={size} onResize={setSize} />
          <SplitHandle editorId={editorId} size={size} onResize={setSize} sideBySide />
        </>
      ) : null}
      <div className={cn("min-h-0 min-w-0 overflow-hidden", !showRichEditor && "hidden")}>
        {richEditor}
      </div>
      {children}
    </div>
  )
}
