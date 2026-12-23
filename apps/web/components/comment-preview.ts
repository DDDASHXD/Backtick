import { anchorAt, locate, type Anchor } from "@/lib/annotations"
import type { useComments } from "./note-comments"

// Rendered Markdown can omit punctuation and entire blocks. Keep context in
// rendered coordinates and let the source adapter match the same quotation.
function rangeFor(root: HTMLElement, anchor: Anchor) {
  const from = locate(root.textContent ?? "", anchor)
  if (from < 0) return
  const range = document.createRange()
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let offset = 0
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const next = offset + (node.textContent?.length ?? 0)
    if (offset <= from && from < next) range.setStart(node, from - offset)
    if (next >= from + anchor.quote.length) {
      range.setEnd(node, from + anchor.quote.length - offset)
      return range
    }
    offset = next
  }
}

export function connectPreview(
  root: HTMLElement,
  api: NonNullable<ReturnType<typeof useComments>>,
) {
  const surface = () =>
    root.querySelector<HTMLElement>(".note-md-surface:not(.editor-source)")
  function offer() {
    const selection = window.getSelection()
    const element = surface()
    if (!selection?.rangeCount || selection.isCollapsed || !element) return
    const range = selection.getRangeAt(0)
    if (!element.contains(range.commonAncestorContainer)) return
    const prefix = document.createRange()
    prefix.selectNodeContents(element)
    prefix.setEnd(range.startContainer, range.startOffset)
    const from = prefix.toString().length
    api.offer(
      anchorAt(element.textContent ?? "", from, from + range.toString().length),
      () => element.isConnected ? range.getBoundingClientRect() : null,
    )
  }
  const ranges = new Map<string, Range>()
  function click(e: MouseEvent) {
    if (!window.getSelection()?.isCollapsed) return
    for (const [id, range] of ranges) {
      if (
        Array.from(range.getClientRects()).some(
          (r) =>
            r.left <= e.clientX &&
            r.right >= e.clientX &&
            r.top <= e.clientY &&
            r.bottom >= e.clientY,
        )
      ) {
        api.open(id)
        break
      }
    }
  }
  const stop = api.onNavigate((anchor) => {
    const element = surface()
    const node = element && rangeFor(element, anchor)?.startContainer
    node?.parentElement?.scrollIntoView({ block: "center" })
  })
  let redraw = () => {}
  const unsubscribe = api.subscribe((threads, active) => {
    redraw = () => {
      ranges.clear()
      const element = surface()
      if (element)
        for (const t of threads) {
          if (t.resolved && active !== t.id) continue
          const range = rangeFor(element, t.anchor)
          if (range) ranges.set(t.id, range)
        }
      if (typeof Highlight !== "undefined")
        CSS.highlights.set("note-comments", new Highlight(...ranges.values()))
    }
    redraw()
  })
  let last = surface()
  const observer = new MutationObserver((records) => {
    const next = surface()
    if (
      next !== last ||
      (next && records.some((r) => next.contains(r.target)))
    ) {
      last = next
      redraw()
    }
  })
  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  document.addEventListener("selectionchange", offer)
  root.addEventListener("pointerup", offer)
  root.addEventListener("keyup", offer)
  root.addEventListener("click", click)
  return () => {
    stop()
    unsubscribe()
    observer.disconnect()
    document.removeEventListener("selectionchange", offer)
    root.removeEventListener("pointerup", offer)
    root.removeEventListener("keyup", offer)
    root.removeEventListener("click", click)
    CSS.highlights?.delete("note-comments")
  }
}
