import type { Element, ElementContent, Root } from "hast"
import { defaultSchema } from "rehype-sanitize"

const text = (value: string): ElementContent => ({ type: "text", value })

const element = (
  tagName: string,
  properties: Element["properties"],
  children: ElementContent[],
): Element => ({ type: "element", tagName, properties, children })

const headingText = (node: ElementContent): string => {
  if (node.type === "text") return node.value
  if (node.type !== "element") return ""
  if (node.tagName === "img") return String(node.properties.alt ?? "")
  if (node.tagName === "sup") return ""
  if (node.tagName === "br") return " "
  return node.children.map(headingText).join("")
}

export const headingSlug = (label: string) =>
  label
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .replace(/\s+/g, "-") || "section"

type OutlineHeading = { id: string; label: string; level: number }
export type ReaderOutline = "inline" | "sidebar"

const headingPrefix = "backtick-heading-"
const fragment = (id: string) => `#${encodeURIComponent(id)}`

const outlineList = (headings: OutlineHeading[]) =>
  element(
    "ul",
    { className: ["mt-2", "space-y-0.5", "text-sm"] },
    headings.map(({ id, label, level }) =>
      element("li", { style: `padding-inline-start: ${level * 0.6}rem` }, [
        element(
          "a",
          {
            href: fragment(id),
            className: [
              "block rounded-md px-2 py-1.5 leading-snug text-muted-foreground",
              "wrap-anywhere hover:bg-muted hover:text-foreground focus-visible:ring-2",
            ],
          },
          [text(label)],
        ),
      ]),
    ),
  )

const outline = (headings: OutlineHeading[], kind: ReaderOutline) =>
  element(
    "nav",
    {
      ariaLabel: "Table of contents",
      className: [
        "not-prose mb-7",
        kind === "sidebar"
          ? "lg:sticky lg:top-28 lg:order-last lg:mb-0 lg:w-47 lg:shrink-0 lg:self-start"
          : "",
      ],
    },
    [
      element(
        "details",
        {
          className: [
            kind === "sidebar" ? "lg:hidden" : "",
            "rounded-xl border bg-card px-3 py-2",
          ],
        },
        [
          element(
            "summary",
            { className: ["cursor-pointer px-2 py-1 text-sm font-medium"] },
            [text("On this page")],
          ),
          outlineList(headings),
        ],
      ),
      ...(kind === "sidebar"
        ? [
            element(
              "div",
              {
                className: [
                  "hidden max-h-[calc(100svh-8rem)] overflow-y-auto border-s py-2 ps-3 lg:block",
                ],
              },
              [
                element("p", { className: ["px-2 text-sm font-semibold"] }, [
                  text("On this page"),
                ]),
                outlineList(headings),
              ],
            ),
          ]
        : []),
    ],
  )

// Markdown creates footnote IDs before sanitization. Keep the sanitizer's
// clobbering protections and update the generated links to the sanitized IDs.
export const rehypeFootnoteLinks = () => (tree: Root) => {
  const prefix = defaultSchema.clobberPrefix ?? ""
  const walk = (parent: Root | Element) => {
    for (const child of parent.children) {
      if (child.type !== "element") continue
      const { dataFootnoteRef, dataFootnoteBackref, href } = child.properties
      if (
        child.tagName === "a" &&
        (dataFootnoteRef !== undefined || dataFootnoteBackref !== undefined) &&
        typeof href === "string" &&
        href.startsWith("#")
      ) {
        child.properties.href = fragment(prefix + href.slice(1))
      }
      walk(child)
    }
  }
  walk(tree)
}

// Only sanitized Markdown headings can participate. IDs also carry a fixed
// namespace so author-controlled heading text cannot clobber page globals.
export const rehypeReaderHeadings =
  ({ outline: outlineKind }: { outline?: ReaderOutline } = {}) =>
  (tree: Root) => {
    const headings: OutlineHeading[] = []
    const ids = new Set<string>()
    const suffixes = new Map<string, number>()
    const authoredLinks: Element[] = []
    const walk = (parent: Root | Element) => {
      for (const child of parent.children) {
        if (
          child.type !== "element" ||
          child.tagName === "pre" ||
          // rehype-raw may coerce the boolean data attribute to "".
          child.properties.dataFootnotes !== undefined
        )
          continue
        walk(child)
        const { href, dataFootnoteRef, dataFootnoteBackref } = child.properties
        if (
          child.tagName === "a" &&
          dataFootnoteRef === undefined &&
          dataFootnoteBackref === undefined &&
          typeof href === "string" &&
          href.startsWith("#")
        ) {
          authoredLinks.push(child)
        }
        if (!/^h[1-6]$/.test(child.tagName)) continue
        const label = headingText(child).trim()
        if (!label) continue
        const base = headingSlug(label)
        let slug = base
        let suffix = suffixes.get(base) ?? 1
        while (ids.has(slug)) slug = `${base}-${suffix++}`
        suffixes.set(base, suffix)
        ids.add(slug)
        const id = headingPrefix + slug
        child.properties.id = id
        child.properties.className = [
          "group/heading scroll-mt-32 wrap-anywhere",
        ]
        child.children.push(
          text(" "),
          element(
            "a",
            {
              ariaLabel: `Link to ${label}`,
              href: fragment(id),
              className: [
                "text-muted-foreground no-underline opacity-40 hover:opacity-100",
                "focus-visible:opacity-100 group-hover/heading:opacity-100",
              ],
            },
            [text("#")],
          ),
        )
        headings.push({ id, label, level: Number(child.tagName.slice(1)) })
      }
    }
    walk(tree)

    for (const link of authoredLinks) {
      try {
        const slug = decodeURIComponent(String(link.properties.href).slice(1))
        if (ids.has(slug)) link.properties.href = fragment(headingPrefix + slug)
      } catch {
        // Leave malformed authored fragments alone.
      }
    }
    if (!outlineKind) return
    const baseLevel = headings.reduce(
      (minimum, { level }) => Math.min(minimum, level),
      6,
    )
    const content = tree.children.filter(
      (child): child is ElementContent => child.type !== "doctype",
    )
    tree.children = [
      ...(headings.length
        ? [
            outline(
              headings.map((item) => ({
                ...item,
                level: item.level - baseLevel,
              })),
              outlineKind,
            ),
          ]
        : []),
      element(
        "div",
        { className: ["min-w-0 flex-1 [&>:first-child]:mt-0"] },
        content,
      ),
    ]
  }
