"use client"

import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Maximize01Icon,
  Minimize01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { MarkdownView } from "@/components/markdown-view"
import { Button } from "@/components/ui/button"
import { markdownBody } from "@/lib/markdown-frontmatter"
import { splitReaderSlides } from "@/lib/reader-slides"

const subscribeFullscreen = (callback: () => void) => {
  document.addEventListener("fullscreenchange", callback)
  return () => document.removeEventListener("fullscreenchange", callback)
}

const fullscreenAvailable = () => document.fullscreenEnabled
const fullscreenUnavailable = () => false

export const SlideView = ({
  content,
  assetQuery,
  uploadOrigin,
  hideFrontmatter = true,
}: {
  content: string
  assetQuery?: string
  uploadOrigin?: string
  hideFrontmatter?: boolean
}) => {
  const slides = React.useMemo(
    () => splitReaderSlides(hideFrontmatter ? markdownBody(content) : content),
    [content, hideFrontmatter],
  )
  const [index, setIndex] = React.useState(0)
  const [presenting, setPresenting] = React.useState(false)
  const canPresent = React.useSyncExternalStore(
    subscribeFullscreen,
    fullscreenAvailable,
    fullscreenUnavailable,
  )
  const stage = React.useRef<HTMLDivElement>(null)
  const last = slides.length - 1
  const current = Math.min(index, last)

  const step = React.useCallback(
    (change: number) => {
      setIndex((value) =>
        Math.max(0, Math.min(last, Math.min(last, value) + change)),
      )
    },
    [last],
  )

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return
      if (
        event.target instanceof HTMLElement &&
        ((event.target !== document.body && !stage.current?.contains(event.target)) ||
          event.target.isContentEditable ||
          event.target.closest(
            "input, textarea, select, [role='textbox'], [role='dialog']",
          ))
      )
        return
      const bounds = stage.current?.getBoundingClientRect()
      if (!bounds || bounds.bottom <= 0 || bounds.top >= window.innerHeight)
        return

      if (event.key === "ArrowRight" || event.key === "PageDown") step(1)
      else if (event.key === "ArrowLeft" || event.key === "PageUp") step(-1)
      else if (
        event.key === "Home" &&
        stage.current?.contains(document.activeElement)
      )
        setIndex(0)
      else if (
        event.key === "End" &&
        stage.current?.contains(document.activeElement)
      )
        setIndex(last)
      else return
      event.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [last, step])

  React.useEffect(
    () =>
      subscribeFullscreen(() =>
        setPresenting(document.fullscreenElement === stage.current),
      ),
    [],
  )

  return (
    <div
      ref={stage}
      role="region"
      aria-label="Slide presentation"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-background"
    >
      <div key={current} className="min-h-0 flex-1 overflow-auto">
        <div className="markdown mx-auto flex min-h-full w-full max-w-4xl items-center px-5 py-8 sm:px-12 sm:py-12">
          <MarkdownView
            content={slides[current] ?? ""}
            hideFrontmatter={false}
            assetQuery={assetQuery}
            uploadOrigin={uploadOrigin}
            className="prose prose-neutral dark:prose-invert w-full min-w-0 max-w-none wrap-anywhere sm:prose-lg"
          />
        </div>
      </div>
      <div className="border-t bg-card">
        <div aria-hidden="true" className="h-0.5 bg-muted">
          <div
            className="h-full bg-brand-accent motion-safe:transition-[width]"
            style={{ width: `${((current + 1) / slides.length) * 100}%` }}
          />
        </div>
        <div className="mx-auto flex max-w-4xl items-center justify-center gap-2 px-4 py-3 sm:gap-4">
          <Button
            type="button"
            variant="outline"
            aria-label="Previous slide"
            onClick={() => step(-1)}
            disabled={current === 0}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} aria-hidden="true" />
            <span className="hidden sm:inline">Previous</span>
          </Button>
          <span
            role="status"
            className="min-w-20 text-center text-sm text-muted-foreground tabular-nums"
          >
            {current + 1} / {slides.length}
          </span>
          <Button
            type="button"
            variant="outline"
            aria-label="Next slide"
            onClick={() => step(1)}
            disabled={current === last}
          >
            <span className="hidden sm:inline">Next</span>
            <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" />
          </Button>
          {canPresent ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={presenting ? "Exit fullscreen" : "Enter fullscreen"}
              title={presenting ? "Exit fullscreen" : "Enter fullscreen"}
              onClick={() =>
                void (
                  presenting
                    ? document.exitFullscreen()
                    : stage.current?.requestFullscreen()
                )?.catch(() => {})
              }
            >
              <HugeiconsIcon
                icon={presenting ? Minimize01Icon : Maximize01Icon}
                aria-hidden="true"
              />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
