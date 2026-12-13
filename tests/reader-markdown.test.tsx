import assert from "node:assert/strict"
import { test } from "node:test"

import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { MarkdownView } from "../components/markdown-view"

const render = (props: React.ComponentProps<typeof MarkdownView>) =>
  renderToStaticMarkup(<MarkdownView {...props} />)

const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]

const localTarget = (link: string) => {
  const href = attribute(link, "href")
  assert.ok(href && href.startsWith("#"), link)
  return decodeURIComponent(href.slice(1))
}

test("reader heading permalinks, author fragments, and the outline agree on unique IDs", () => {
  const html = render({
    headingAnchors: true,
    outline: "sidebar",
    content: [
      "---",
      "# Hidden metadata",
      "---",
      "",
      "[Jump](#r%C3%A9sum%C3%A9-plans) [Unknown](#unmatched) [Bad escape](#%ZZ)",
      "",
      "## *Résumé* & `Plans`",
      "",
      "### Résumé Plans-1",
      "",
      "## Résumé Plans",
      "",
      "### !!!",
      "",
      "```md",
      "# Not a heading",
      "```",
      "",
      "See the source.[^x]",
      "",
      "[^x]: Footnote",
      "",
      "    ### Heading inside footnote",
    ].join("\n"),
  })

  const headings = [
    ...html.matchAll(/<h[1-6]\b[^>]*\sid="(backtick-heading-[^"]+)"/g),
  ]
  assert.deepEqual(
    headings.map(([, id]) => id),
    [
      "backtick-heading-résumé-plans",
      "backtick-heading-résumé-plans-1",
      "backtick-heading-résumé-plans-2",
      "backtick-heading-section",
    ],
  )
  assert.match(html, /<nav[^>]*aria-label="Table of contents"/)
  const outline = /<nav\b[^>]*>[\s\S]*?<\/nav>/.exec(html)?.[0]
  assert.ok(outline)
  const outlineTargets = [...outline.matchAll(/<a\b[^>]*>/g)].map(([tag]) =>
    localTarget(tag),
  )
  const ids = headings.map(([, id]) => id)
  assert.deepEqual(outlineTargets, [...ids, ...ids])
  const permalinks = [
    ...html.matchAll(/<a\b[^>]*aria-label="Link to [^"]+"[^>]*>/g),
  ]
  assert.deepEqual(
    permalinks.map(([tag]) => localTarget(tag)),
    ids,
  )
  assert.match(html, /href="#backtick-heading-r%C3%A9sum%C3%A9-plans">Jump<\/a>/)
  assert.match(html, /href="#unmatched">Unknown<\/a>/)
  assert.match(html, /href="#%ZZ">Bad escape<\/a>/)
  assert.doesNotMatch(
    html,
    /Hidden metadata|backtick-heading-heading-inside-footnote|backtick-heading-not-a-heading/,
  )
})

test("frontmatter and outline options do not add heading anchors to the ordinary editor preview", () => {
  const html = render({
    content: "---\ntitle: Internal metadata\n---\n\n# Visible",
  })
  assert.match(html, /<h1>Visible<\/h1>/)
  assert.doesNotMatch(
    html,
    /Internal metadata|Table of contents|backtick-heading-/,
  )
  assert.doesNotMatch(
    render({ content: "No heading here", outline: "inline" }),
    /<nav\b/,
  )
})

test("sanitized GFM footnotes keep working reference and backlink fragments", () => {
  const html = render({
    headingAnchors: true,
    outline: "inline",
    content:
      "## Details[^Réf]\n\nSame footnote again.[^Réf]\n\n[^Réf]: Source.",
  })
  const tags = [...html.matchAll(/<[a-z][\w-]*\b[^>]*>/g)].map(([tag]) => tag)
  const refs = tags.filter((tag) => /\sdata-footnote-ref=/.test(tag))
  const backrefs = tags.filter((tag) => /\sdata-footnote-backref=/.test(tag))
  const idTags = new Set(
    tags.map((tag) => attribute(tag, "id")).filter(Boolean),
  )

  assert.equal(refs.length, 2)
  assert.equal(backrefs.length, 2)
  const refIds = refs.map((tag) => attribute(tag, "id"))
  assert.equal(new Set(refIds).size, 2)
  assert.ok(refIds.every((id) => id?.startsWith("user-content-")))
  assert.ok(
    refs.every((tag) => {
      const label = attribute(tag, "aria-describedby")
      return label !== undefined && idTags.has(label)
    }),
  )
  const noteTargets = refs.map(localTarget)
  assert.equal(new Set(noteTargets).size, 1)
  assert.ok(noteTargets[0].startsWith("user-content-"))
  assert.ok(noteTargets.every((id) => idTags.has(id)))
  assert.deepEqual(backrefs.map(localTarget), refIds)
  assert.ok([...refs, ...backrefs].every((tag) => !attribute(tag, "target")))
  assert.match(html, /<h2[^>]*id="backtick-heading-details"/)
})

test("HackMD color blocks and emoji shortcodes render in the preview", () => {
  const html = render({
    content: [
      ":::warning",
      ":warning: Warnings",
      ":::",
      "",
      ":::danger",
      ":radioactive_sign: Danger",
      ":::",
      "",
      ":::info",
      ":information_source: Info",
      ":::",
      "",
      ":::success",
      ":100: Success",
      ":::",
      "",
      "See :point_down:",
    ].join("\n"),
  })

  assert.match(
    html,
    /<aside class="md-color-block md-color-block-warning">[\s\S]*⚠️[\s\S]*Warnings/,
  )
  assert.match(
    html,
    /<aside class="md-color-block md-color-block-danger">[\s\S]*☢(?:️)?[\s\S]*Danger/,
  )
  assert.match(
    html,
    /<aside class="md-color-block md-color-block-info">[\s\S]*ℹ(?:️)?[\s\S]*Info/,
  )
  assert.match(
    html,
    /<aside class="md-color-block md-color-block-success">[\s\S]*💯[\s\S]*Success/,
  )
  assert.match(html, /See 👇/)
  assert.doesNotMatch(html, /:::|:warning:|:100:|:point_down:/)
})

test("color fences inside code stay literal and unknown containers are left alone", () => {
  const html = render({
    content: ["```md", ":::warning", "nope", ":::", "```", "", ":::spoiler", "Hidden", ":::"].join(
      "\n",
    ),
  })
  assert.doesNotMatch(html, /md-color-block/)
  assert.match(html, /:::warning/)
  assert.match(html, /:::spoiler|Hidden/)
})

test("reader asset context is added to local images but not ordinary links or remote images", () => {
  const path = `/api/uploads/${"c".repeat(24)}`
  const remote = `https://example.test${path}`
  const uploadOrigin = "https://backtick.example.test"
  const absolute = `${uploadOrigin}${path}`
  const assetQuery = "publication=%2Fp%2Fguide"
  const html = render({
    assetQuery,
    uploadOrigin,
    content: `![Local](${path}) ![Absolute](${absolute}) [Download](${absolute}) ![Remote](${remote})`,
  })

  const images = [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => [
    attribute(tag, "alt"),
    attribute(tag, "src"),
  ])
  assert.deepEqual(images, [
    ["Local", `${path}?${assetQuery}`],
    ["Absolute", `${path}?${assetQuery}`],
    ["Remote", remote],
  ])
  const links = [...html.matchAll(/<a\b[^>]*>/g)]
  assert.equal(links.length, 1)
  assert.equal(attribute(links[0][0], "href"), absolute)
})
