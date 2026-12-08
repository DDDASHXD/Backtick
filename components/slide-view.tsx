"use client"

import * as React from "react"

import { MarkdownView } from "@/components/markdown-view"
import { Button } from "@/components/ui/button"

const slidesOf = (content: string) => {
  const parts = content.split(/\n---\n/g).map((part) => part.trim()).filter(Boolean)
  return parts.length ? parts : [content]
}

export const SlideView = ({ content }: { content: string }) => {
  const slides = slidesOf(content)
  const [index, setIndex] = React.useState(0)
  const current = Math.min(index, slides.length - 1)

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") setIndex((value) => Math.min(slides.length - 1, value + 1))
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(0, value - 1))
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [slides.length])

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1 items-center justify-center p-8">
        <div className="markdown w-full max-w-3xl">
          <MarkdownView
            content={slides[current] ?? ""}
            className="prose prose-neutral dark:prose-invert max-w-none"
          />
        </div>
      </div>
      <div className="flex items-center justify-center gap-3 border-t py-3 text-sm">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setIndex((value) => Math.max(0, value - 1))}
          disabled={current === 0}
        >
          Previous
        </Button>
        <span className="text-muted-foreground">
          {current + 1} / {slides.length}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setIndex((value) => Math.min(slides.length - 1, value + 1))}
          disabled={current === slides.length - 1}
        >
          Next
        </Button>
      </div>
    </div>
  )
}
