"use client"

import * as React from "react"
import ReactMarkdown, { type Options } from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"
import remarkGfm from "remark-gfm"

import "highlight.js/styles/github-dark.css"

const schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "input"],
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), "className"],
    span: [...(defaultSchema.attributes?.span ?? []), "className"],
    pre: [...(defaultSchema.attributes?.pre ?? []), "className"],
    input: [
      ...(defaultSchema.attributes?.input ?? []),
      ["type", "checkbox"],
      "checked",
      "disabled",
    ],
  },
}

const sourceBlocks = new Set([
  "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "li", "p", "pre", "table", "tr",
])

type MarkdownTree = ReturnType<ReturnType<typeof rehypeSanitize>>
type MarkdownNode = MarkdownTree["children"][number]
type MarkdownElement = Extract<MarkdownNode, { type: "element" }>
type TaskMarker = { from: number; to: number; label: string }
type TaskToggle = (marker: TaskMarker, checked: boolean) => void

declare module "hast" {
  interface ElementData {
    taskMarker?: TaskMarker
  }
}

const TaskToggleContext = React.createContext<TaskToggle | undefined>(undefined)

const rehypeSourceLines = () => (tree: MarkdownTree) => {
  const mark = (parent: Pick<MarkdownTree, "children">) => {
    for (const child of parent.children) {
      if (child.type !== "element") continue
      if (sourceBlocks.has(child.tagName) && child.position) {
        child.properties.dataSourceLine = child.position.start.line
      }
      if (child.tagName !== "pre") mark(child)
    }
  }
  mark(tree)
}

const taskText = (node: MarkdownNode): string => {
  if (node.type === "text") return node.value
  if (node.type !== "element" || sourceBlocks.has(node.tagName) || node.tagName === "ul" || node.tagName === "ol") return ""
  if (node.tagName === "img" && typeof node.properties.alt === "string") return node.properties.alt
  return node.children.map(taskText).join("")
}

const rehypeTaskMarkers = () => (tree: MarkdownTree, file: { toString(): string }) => {
  const source = file.toString()
  // The parser ignores a leading BOM when counting source offsets.
  const bom = source.startsWith("\uFEFF") ? 1 : 0

  const markTask = (item: MarkdownElement) => {
    const first = item.children.find((child) => child.type !== "text" || child.value.trim())
    const children = first?.type === "element" && first.tagName === "p" ? first.children : item.children
    const checkbox = children[0]
    const position = item.position
    if (
      checkbox?.type !== "element" || checkbox.tagName !== "input" || checkbox.position ||
      checkbox.properties.type !== "checkbox" || typeof checkbox.properties.checked !== "boolean" ||
      position?.start.offset === undefined || position.end.offset === undefined
    ) return

    // GFM puts the task marker before the item's content. Container prefixes
    // can span lines, but cannot contain brackets before the marker.
    const open = source.indexOf("[", position.start.offset + bom)
    if (open === -1) return
    const close = source.indexOf("]", open + 1)
    if (close === -1 || close >= position.end.offset + bom) return

    const label = children.map(taskText).join("").trim() || `Task on line ${position.start.line}`
    const taskMarker: TaskMarker = { from: open + 1, to: close, label }
    checkbox.data = { ...checkbox.data, taskMarker }
  }

  const walk = (parent: Pick<MarkdownTree, "children">) => {
    for (const child of parent.children) {
      if (child.type !== "element" || child.tagName === "pre") continue
      if (child.tagName === "li") markTask(child)
      walk(child)
    }
  }
  walk(tree)
}

const markdownPlugins: Options["rehypePlugins"] = [[rehypeSanitize, schema], rehypeHighlight]
// Add positions from the parsed document after sanitizing, not from user HTML.
const splitPlugins: Options["rehypePlugins"] = [...markdownPlugins, rehypeSourceLines]

const MarkdownCheckbox = ({ node, checked, ...props }: React.ComponentProps<"input"> & {
  node?: MarkdownElement
}) => {
  const toggle = React.useContext(TaskToggleContext)
  const marker = node?.data?.taskMarker
  if (!toggle || !marker) return <input {...props} checked={checked} disabled />

  return (
    <input
      {...props}
      aria-label={marker.label}
      checked={checked}
      className="cursor-pointer"
      disabled={false}
      onChange={(event) => toggle(marker, event.currentTarget.checked)}
    />
  )
}

const markdownComponents: Options["components"] = {
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
  input: MarkdownCheckbox,
}

export const MarkdownView = ({
  content,
  className,
  sourceLines = false,
  onTaskToggle,
}: {
  content: string
  className?: string
  sourceLines?: boolean
  onTaskToggle?: TaskToggle
}) => {
  const plugins = sourceLines ? splitPlugins : markdownPlugins
  return (
    <TaskToggleContext.Provider value={onTaskToggle}>
      <div className={className}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={onTaskToggle ? [...plugins, rehypeTaskMarkers] : plugins}
          components={markdownComponents}
        >
          {content || ""}
        </ReactMarkdown>
      </div>
    </TaskToggleContext.Provider>
  )
}
