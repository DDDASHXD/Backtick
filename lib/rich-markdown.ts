import { isolateHistory } from "@codemirror/commands"
import { markdown } from "@codemirror/lang-markdown"
import { yamlFrontmatter } from "@codemirror/lang-yaml"
import { languages } from "@codemirror/language-data"
import { syntaxTree } from "@codemirror/language"
import type { Range } from "@codemirror/state"
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type ViewUpdate,
} from "@codemirror/view"
import { GFM } from "@lezer/markdown"
import Markdoc, { type RenderableTreeNode } from "@markdoc/markdoc"
import { defaultUrlTransform } from "react-markdown"

import { withReaderAssetQuery } from "@/lib/reader-assets"
import richMarkdoc from "@/lib/vendor/codemirror-rich-markdoc/index"
import { touchesSelection } from "@/lib/vendor/codemirror-rich-markdoc/render-block"

const language = yamlFrontmatter({
  content: markdown({ codeLanguages: languages, extensions: GFM }),
})

type AssetOptions = { assetQuery?: string; uploadOrigin?: string }
type ImageAttributes = { src: string; alt: string; title: string }

export const richImageAttributes = (
  attributes: Record<string, unknown>,
  { assetQuery, uploadOrigin }: AssetOptions,
): ImageAttributes | undefined => {
  const source =
    typeof attributes.src === "string" &&
    defaultUrlTransform(attributes.src.trim())
  if (!source) return
  try {
    if (
      !["http:", "https:"].includes(
        new URL(source, "https://relative.invalid").protocol,
      )
    )
      return
  } catch {
    return
  }

  return {
    src: withReaderAssetQuery(source, assetQuery, uploadOrigin),
    alt: typeof attributes.alt === "string" ? attributes.alt : "",
    title: typeof attributes.title === "string" ? attributes.title : "",
  }
}

const createImage = (
  document: Document,
  { src, alt, title }: ImageAttributes,
) => {
  const image = document.createElement("img")
  image.className = "cm-markdoc-image"
  image.src = src
  image.alt = alt
  if (title) image.title = title
  image.decoding = "async"
  image.draggable = false
  return image
}

const safeBlockTags = new Set([
  "p",
  "blockquote",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "strong",
  "em",
  "s",
  "del",
  "code",
  "pre",
  "ul",
  "ol",
  "li",
  "hr",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
])

// Render only the Markdown elements we support; never insert generated HTML
// or forward arbitrary attributes from a note.
export const renderRichBlock = (
  node: RenderableTreeNode,
  parent: HTMLElement,
  options: AssetOptions,
) => {
  if (!Markdoc.Tag.isTag(node)) {
    if (typeof node === "string" || typeof node === "number")
      parent.append(String(node))
    return
  }
  const document = parent.ownerDocument
  if (node.name === "img") {
    const image = richImageAttributes(node.attributes, options)
    if (image) parent.append(createImage(document, image))
    else if (typeof node.attributes.alt === "string")
      parent.append(node.attributes.alt)
    return
  }
  // Links inside a block enter editing when clicked, just like the rest of the block.
  const tag = node.name === "a" ? "span" : node.name
  const element =
    safeBlockTags.has(tag) || tag === "span"
      ? document.createElement(tag)
      : parent
  if (node.name === "a") element.className = "cm-markdoc-link"
  if (element !== parent) parent.append(element)
  for (const child of node.children) renderRichBlock(child, element, options)
}

class ImageWidget extends WidgetType {
  constructor(private readonly image: ImageAttributes) {
    super()
  }

  eq(other: ImageWidget) {
    return (
      this.image.src === other.image.src &&
      this.image.alt === other.image.alt &&
      this.image.title === other.image.title
    )
  }

  toDOM(view: EditorView) {
    return createImage(view.dom.ownerDocument, this.image)
  }

  ignoreEvent() {
    return false
  }
}

class TaskWidget extends WidgetType {
  constructor(private readonly checked: boolean) {
    super()
  }

  eq(other: TaskWidget) {
    return this.checked === other.checked
  }

  toDOM(view: EditorView) {
    const input = view.dom.ownerDocument.createElement("input")
    input.type = "checkbox"
    input.checked = this.checked
    input.className = "cm-markdoc-task"
    input.setAttribute("aria-label", "Completed task")
    input.addEventListener("change", () => {
      const from = view.posAtDOM(input)
      const marker = view.state.sliceDoc(from, from + 3)
      if (!/^\[[ xX]\]$/.test(marker)) {
        input.checked = this.checked
        return
      }
      view.dispatch({
        changes: {
          from: from + 1,
          to: from + 2,
          insert: input.checked ? "x" : " ",
        },
        annotations: isolateHistory.of("full"),
      })
      if (!input.isConnected) view.focus()
    })
    return input
  }
}

const inlineWidgets = (options: AssetOptions) =>
  ViewPlugin.fromClass(
    class {
      decorations

      constructor(view: EditorView) {
        this.decorations = this.build(view)
      }

      update({
        view,
        docChanged,
        selectionSet,
        viewportChanged,
        startState,
        state,
      }: ViewUpdate) {
        if (
          docChanged ||
          selectionSet ||
          viewportChanged ||
          syntaxTree(startState) !== syntaxTree(state)
        )
          this.decorations = this.build(view)
      }

      build({ state, visibleRanges }: EditorView) {
        const widgets: Range<Decoration>[] = []
        for (const { from, to } of visibleRanges) {
          syntaxTree(state).iterate({
            from,
            to,
            enter(node) {
              if (node.name !== "Image" && node.name !== "TaskMarker") return
              if (touchesSelection(state, node.from, node.to)) return false
              const source = state.sliceDoc(node.from, node.to)
              let widget: WidgetType | undefined
              if (node.name === "TaskMarker") {
                widget = new TaskWidget(/x/i.test(source))
              } else if (node.node.getChild("URL")) {
                const paragraph = Markdoc.parse(source).children[0]
                const imageNode = paragraph?.children[0]?.children[0]
                if (imageNode?.type === "image") {
                  const { src, alt, title } = imageNode.attributes
                  const image = richImageAttributes(
                    { src, alt, title },
                    options,
                  )
                  if (image) widget = new ImageWidget(image)
                }
              }
              if (widget)
                widgets.push(
                  Decoration.replace({ widget }).range(node.from, node.to),
                )
              return false
            },
          })
        }
        return Decoration.set(widgets, true)
      }
    },
    { decorations: (plugin) => plugin.decorations },
  )

export const richMarkdown = (options: AssetOptions) => [
  richMarkdoc(language, {
    render: (node, parent) => renderRichBlock(node, parent, options),
  }),
  inlineWidgets(options),
]
