"use client"

import {remarkWiki} from "@/lib/markdown-wiki"
import {useInternalLinks} from "./internal-links"
import * as React from "react"
import ReactMarkdown, {
  defaultUrlTransform,
  type Options,
} from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import rehypeRaw from "rehype-raw"
import rehypeSanitize from "rehype-sanitize"
import remarkDirective from "remark-directive"
import remarkGfm from "remark-gfm"

import { remarkAlphabeticalLists } from "@/lib/markdown-alpha-lists"
import { remarkQuoteAlerts } from "@/lib/markdown-alerts"
import {
  remarkCodeFenceOptions,
  rehypeCodeFence,
} from "@/lib/markdown-code-fence"
import { remarkColorBlocks } from "@/lib/markdown-color-blocks"
import { remarkEmoji } from "@/lib/markdown-emoji"
import { recipeSourceOffset, renderRecipe } from "@/lib/markdown-recipe"
import { maskMarkdownFrontmatter } from "@/lib/markdown-frontmatter"
import { markdownHtmlSchema, NOTE_MD_SURFACE } from "@/lib/markdown-html"
import { remarkInlineMarkup } from "@/lib/markdown-inline"
import { remarkTimeQuotes } from "@/lib/markdown-time"
import {
  rehypeTableOfContents,
  remarkTableOfContents,
} from "@/lib/markdown-toc"
import { withReaderAssetQuery } from "@/lib/reader-assets"
import {
  rehypeFootnoteLinks,
  rehypeReaderHeadings,
  type ReaderOutline,
} from "@/lib/reader-markdown"
import { parseTodo, type Person } from "@/lib/todos"
import { useExperimentals } from "./experimentals"
import { TodoCards } from "./todo-cards"
import { cn } from "@/lib/utils"

import "highlight.js/styles/github-dark.css"

const remarkPlugins: Options["remarkPlugins"] = [
  // Keep ~~strike~~ but leave single ~ for HackMD subscripts.
  [remarkGfm, { singleTilde: false }],
  remarkAlphabeticalLists,
  remarkDirective,
  remarkEmoji,
  remarkInlineMarkup,
  remarkColorBlocks,
  remarkQuoteAlerts,
  remarkTimeQuotes,
  remarkCodeFenceOptions,
  remarkTableOfContents,
]

const sourceBlocks = new Set([
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "li",
  "p",
  "pre",
  "table",
  "tr",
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
  if (
    node.type !== "element" ||
    sourceBlocks.has(node.tagName) ||
    node.tagName === "ul" ||
    node.tagName === "ol"
  )
    return ""
  if (node.tagName === "img" && typeof node.properties.alt === "string")
    return node.properties.alt
  return node.children.map(taskText).join("")
}

const rehypeTaskMarkers =
  () => (tree: MarkdownTree, file: { toString(): string }) => {
    const source = file.toString()
    // The parser ignores a leading BOM when counting source offsets.
    const bom = source.startsWith("\uFEFF") ? 1 : 0

    const markTask = (item: MarkdownElement) => {
      const first = item.children.find(
        (child) => child.type !== "text" || child.value.trim()
      )
      const children =
        first?.type === "element" && first.tagName === "p"
          ? first.children
          : item.children
      const checkbox = children[0]
      const position = item.position
      if (
        checkbox?.type !== "element" ||
        checkbox.tagName !== "input" ||
        checkbox.position ||
        checkbox.properties.type !== "checkbox" ||
        typeof checkbox.properties.checked !== "boolean" ||
        position?.start.offset === undefined ||
        position.end.offset === undefined
      )
        return

      // GFM puts the task marker before the item's content. Container prefixes
      // can span lines, but cannot contain brackets before the marker.
      const open = source.indexOf("[", position.start.offset + bom)
      if (open === -1) return
      const close = source.indexOf("]", open + 1)
      if (close === -1 || close >= position.end.offset + bom) return

      const label =
        children.map(taskText).join("").trim() ||
        `Task on line ${position.start.line}`
      const taskMarker: TaskMarker = { from: open + 1, to: close, label }
      checkbox.data = {
        ...(checkbox.data ?? {}),
        taskMarker,
      } as typeof checkbox.data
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

const markdownPlugins: Options["rehypePlugins"] = [
  rehypeRaw,
  [rehypeSanitize, markdownHtmlSchema],
  rehypeHighlight,
  rehypeCodeFence,
  rehypeFootnoteLinks,
]
// Add positions from the parsed document after sanitizing, not from user HTML.
const splitPlugins: Options["rehypePlugins"] = [
  ...markdownPlugins,
  rehypeSourceLines,
]

const MarkdownCheckbox = ({
  node,
  checked,
  ...props
}: React.ComponentProps<"input"> & {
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

type TodoChange = (from: number, to: number, insert: string) => void
const TodoContext = React.createContext<{
  source: string
  people?: Person[]
  change?: TodoChange
} | null>(null)

function ListItem({
  node,
  ...props
}: React.ComponentProps<"li"> & { node?: MarkdownElement }) {
  const context = React.useContext(TodoContext)
  const position = node?.position
  if (context && position?.start.column === 1) {
    const bom = context.source.startsWith("\uFEFF") ? 1 : 0
    const from = (position.start.offset ?? 0) + bom
    const to = (position.end.offset ?? 0) + bom
    const todo = parseTodo(context.source.slice(from, to))
    if (todo) {
      const change = context.change
      return (
        <li className="list-none">
          <TodoCards
            todos={[todo]}
            people={context.people}
            change={change && ((_, line) => change(from, to, line))}
          />
        </li>
      )
    }
  }
  return <li {...props} />
}

const markdownComponents: Options["components"] = {
  a: ({ node, href, ...props }) => {
    const newTab =
      href && !href.startsWith("#") && !node?.properties.dataFootnoteRef
    return (
      <a
        {...props}
        href={href}
        target={newTab ? "_blank" : undefined}
        rel={newTab ? "noreferrer" : undefined}
      />
    )
  },
  img: ({ node, alt, ...props }) => (
    // User-provided Markdown images are rendered directly, without proxying.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...props}
      alt={alt ?? String(node?.properties.alt ?? "")}
      referrerPolicy="no-referrer"
    />
  ),
  li: ListItem,
  input: MarkdownCheckbox,
}

const footnoteOptions = { clobberPrefix: "" }

export const MarkdownView = ({
  internalSource, shareContext,
  content,
  className,
  hideFrontmatter = true,
  sourceLines = false,
  assetQuery,
  uploadOrigin,
  headingAnchors = false,
  outline,
  people,
  onTodoChange,
  onTaskToggle,
}: {
  internalSource?:string
  shareContext?:string
  content: string
  className?: string
  hideFrontmatter?: boolean
  sourceLines?: boolean
  assetQuery?: string
  uploadOrigin?: string
  headingAnchors?: boolean
  outline?: ReaderOutline
  people?: Person[]
  onTodoChange?: TodoChange
  onTaskToggle?: TaskToggle
}) => {
  const plugins: Options["rehypePlugins"] = [
    ...(sourceLines ? splitPlugins : markdownPlugins),
    ...(onTaskToggle ? [rehypeTaskMarkers] : []),
  ]
  if (headingAnchors || outline)
    plugins.push([rehypeReaderHeadings, { outline }])
  // Expand [toc] after reader headings so permalink IDs stay aligned.
  plugins.push(rehypeTableOfContents)
  const toggle: TaskToggle | undefined =
    onTaskToggle && hideFrontmatter
      ? (marker, checked) => {
          const from = recipeSourceOffset(content, marker.from)
          onTaskToggle(
            { ...marker, from, to: from + marker.to - marker.from },
            checked
          )
        }
      : onTaskToggle
  const source = hideFrontmatter
    ? maskMarkdownFrontmatter(renderRecipe(content))
    : content
  const change: TodoChange | undefined =
    onTodoChange && hideFrontmatter
      ? (from, to, insert) =>
          onTodoChange(
            recipeSourceOffset(content, from),
            recipeSourceOffset(content, to),
            insert
          )
      : onTodoChange
  const {open,dialog}=useInternalLinks(internalSource,shareContext)
  return (
    <TodoContext.Provider
      value={useExperimentals().todos ? { source, people, change } : null}
    >
      <TaskToggleContext.Provider value={toggle}>
        {dialog}
        <div className={cn(NOTE_MD_SURFACE, className)} onClick={event=>{
          const hash=event.target instanceof Element?event.target.closest("a")?.getAttribute("href"):null
          if(internalSource&&hash?.startsWith("#backtick-note-")){
            event.preventDefault()
            try{void open(decodeURIComponent(hash.slice(15)))}catch{}
          }
        }}>
          <ReactMarkdown
            remarkPlugins={internalSource?[...remarkPlugins,remarkWiki]:remarkPlugins}
            remarkRehypeOptions={footnoteOptions}
            rehypePlugins={plugins}
            components={markdownComponents}
            urlTransform={
              assetQuery || uploadOrigin
                ? (url, key, node) => {
                    const safe = defaultUrlTransform(url)
                    return key === "src" && node.tagName === "img"
                      ? withReaderAssetQuery(safe, assetQuery, uploadOrigin)
                      : safe
                  }
                : undefined
            }
          >
            {source}
          </ReactMarkdown>
        </div>
      </TaskToggleContext.Provider>
    </TodoContext.Provider>
  )
}
