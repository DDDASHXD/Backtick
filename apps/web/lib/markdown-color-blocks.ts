import type { Root, RootContent } from "mdast"
import type { ContainerDirective } from "mdast-util-directive"
import { visit } from "unist-util-visit"

export const COLOR_BLOCK_TYPES = [
  "info",
  "success",
  "warning",
  "danger",
] as const

export type ColorBlockType = (typeof COLOR_BLOCK_TYPES)[number]

const colorBlockTypes = new Set<string>(COLOR_BLOCK_TYPES)

export const isColorBlockType = (value: string): value is ColorBlockType =>
  colorBlockTypes.has(value)

export const COLOR_BLOCK_OPEN = /^:::(info|success|warning|danger)[ \t]*$/
export const COLOR_BLOCK_CLOSE = /^:::[ \t]*$/

/** Map HackMD `:::info|success|warning|danger` containers onto styled asides. */
export const remarkColorBlocks = () => {
  return (tree: Root) => {
    visit(tree, (node, index, parent) => {
      if (node.type !== "containerDirective") return
      const directive = node as ContainerDirective

      if (isColorBlockType(directive.name)) {
        const data = directive.data || (directive.data = {})
        data.hName = "aside"
        data.hProperties = {
          className: ["md-color-block", `md-color-block-${directive.name}`],
        }
        return
      }

      // Keep unknown containers' content instead of dropping the whole block.
      if (parent && typeof index === "number") {
        parent.children.splice(
          index,
          1,
          ...(directive.children as RootContent[]),
        )
        return index
      }
    })
  }
}

export type ColorBlockRange = {
  from: number
  to: number
  type: ColorBlockType
  inner: string
}

const fenceLine = (line: string) => {
  const open = COLOR_BLOCK_OPEN.exec(line)
  if (open?.[1] && isColorBlockType(open[1])) return { kind: "open" as const, type: open[1] }
  if (COLOR_BLOCK_CLOSE.test(line)) return { kind: "close" as const }
  return undefined
}

/** Line-based ranges for the rich CodeMirror preview (skips fenced code). */
export const findColorBlockRanges = (source: string): ColorBlockRange[] => {
  const ranges: ColorBlockRange[] = []
  const lines = source.split(/\n/)
  let offset = 0
  let fence: string | undefined
  let open:
    | { type: ColorBlockType; from: number; contentStart: number }
    | undefined

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? ""
    const lineStart = offset
    const lineEnd = offset + line.length
    const nextOffset = lineEnd + (index < lines.length - 1 ? 1 : 0)

    const fenceOpen = /^(`{3,}|~{3,})/.exec(line)
    if (fence) {
      if (line.startsWith(fence)) fence = undefined
      offset = nextOffset
      continue
    }
    if (fenceOpen) {
      fence = fenceOpen[1]
      offset = nextOffset
      continue
    }

    const marker = fenceLine(line)
    if (!open) {
      if (marker?.kind === "open") {
        open = {
          type: marker.type,
          from: lineStart,
          contentStart: nextOffset,
        }
      }
      offset = nextOffset
      continue
    }

    if (marker?.kind === "close") {
      ranges.push({
        from: open.from,
        to: lineEnd,
        type: open.type,
        inner: source.slice(open.contentStart, lineStart).replace(/\n$/, ""),
      })
      open = undefined
    }
    offset = nextOffset
  }

  return ranges
}
