import assert from "node:assert/strict"
import { test } from "node:test"

import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js"
import type * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { AppAppearance } from "../components/app-appearance"
import { DefaultEditorViewSettings } from "../components/default-editor-view-settings"
import { NoteEditor } from "../components/note-editor"
import { resolvePersonalAppearance } from "../lib/personal-appearance"
import type { DefaultEditorView, ViewMode } from "../lib/view-mode"

const noop = () => {}
const router = {
  back: noop,
  forward: noop,
  refresh: noop,
  push: noop,
  replace: noop,
  prefetch: noop,
  bfcacheId: "test",
}

const renderForAccount = (
  children: React.ReactNode,
  appearance?: {
    defaultDesktopEditorView?: DefaultEditorView
    defaultMobileEditorView?: DefaultEditorView
  },
) =>
  renderToStaticMarkup(
    <AppAppearance
      userId="test"
      initialSnapshot={resolvePersonalAppearance({ appearance })}
      defaultMode="light"
      brandColor={null}
    >
      {children}
    </AppAppearance>,
  )

const note = {
  noteId: "note",
  initialTitle: "Note",
  initialAutoTitle: false,
  initialContent: "# Note",
  initialTags: [],
  initialRevision: 1,
  shareSlug: null,
  shareView: "edit",
  readPermission: "owner",
  writePermission: "owner",
  commentsEnabled: false,
  published: false,
  publicationSlug: null,
  publicationDescription: "",
  publicationCover: null,
  publicationTopics: [],
  imageUploadLimitMb: 5,
  folders: [],
  folderId: null,
  canManage: false,
} satisfies React.ComponentProps<typeof NoteEditor>

const renderNote = (
  defaultDesktopEditorView?: DefaultEditorView,
  sharedView?: ViewMode,
  overrides?: Partial<React.ComponentProps<typeof NoteEditor>>,
) => {
  const editor = (
    <AppRouterContext.Provider value={router}>
      <NoteEditor
        {...note}
        {...overrides}
        sharedEditorPreferences={
          sharedView
            ? resolvePersonalAppearance({
                appearance: {
                  defaultDesktopEditorView: sharedView as DefaultEditorView,
                  defaultMobileEditorView: sharedView as DefaultEditorView,
                },
              }).preferences
            : undefined
        }
      />
    </AppRouterContext.Provider>
  )
  return sharedView
    ? renderToStaticMarkup(editor)
    : renderForAccount(editor, defaultDesktopEditorView
      ? { defaultDesktopEditorView }
      : undefined)
}

test("Appearance shows separate desktop and mobile default views", () => {
  const html = renderForAccount(
    <DefaultEditorViewSettings
      value={{
        defaultDesktopEditorView: "editor",
        defaultMobileEditorView: "preview",
      }}
      pending={false}
      change={() => {}}
    />,
    {
      defaultDesktopEditorView: "editor",
      defaultMobileEditorView: "preview",
    },
  )
  assert.match(html, />Default editor view</)
  assert.match(html, />Desktop</)
  assert.match(html, />Mobile</)
  assert.match(html, /aria-label="Desktop default editor view"/)
  assert.match(html, /aria-label="Mobile default editor view"/)
  assert.doesNotMatch(html, /aria-label="Book"|aria-label="Slides"/)
  const pressed = (label: string) =>
    new RegExp(
      `<button(?=[^>]*aria-label="${label}")(?=[^>]*aria-pressed="true")`,
    )
  assert.match(html, pressed("Edit"))
  assert.match(html, pressed("Preview"))
  assert.doesNotMatch(html, pressed("Split"))
})

test("notes render their account's opening view before hydration", () => {
  const pressed = (label: string) =>
    new RegExp(
      `<button(?=[^>]*aria-label="${label}")(?=[^>]*aria-pressed="true")`,
    )
  assert.match(renderNote(), pressed("Preview"))
  assert.match(renderNote("editor"), pressed("Edit"))
  assert.match(renderNote("preview"), pressed("Preview"))
  assert.match(renderNote(undefined, "preview"), pressed("Preview"))
  assert.match(renderNote("split"), pressed("Split"))
  const guest = renderToStaticMarkup(
    <AppRouterContext.Provider value={router}>
      <NoteEditor {...note} />
    </AppRouterContext.Provider>,
  )
  assert.match(guest, pressed("Preview"))
})

test("the workspace header renders mobile back, breadcrumb title, and note actions", () => {
  const folder = {
    id: "ideas",
    workspaceId: "my-space",
    parentId: null,
    name: "Ideas",
    slug: "ideas",
    siteSlug: null,
    siteIndexNoteId: null,
    publishedAt: null,
    createdAt: "",
    updatedAt: "",
    deletedAt: null,
  }
  const html = renderNote("split", undefined, {
    workspace: { slug: "my-space", name: "My space" },
    folderId: "drafts",
    folders: [folder, { ...folder, id: "drafts", parentId: folder.id, name: "Drafts", slug: "drafts" }],
    initialTags: ["project"],
    canManage: true,
  })

  assert.match(html, /data-slot="workspace-note-editor"/)
  const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0] ?? ""
  assert.match(header, /^<header[^>]*class="workspace-note-header-frame">/)
  assert.match(header, /<div class="workspace-note-header grid\b/)
  assert.match(header, /<a(?=[^>]*aria-label="Back to Drafts")(?=[^>]*href="\/w\/my-space\/folder\/ideas\/drafts")(?=[^>]*\bmd:hidden\b)/)
  assert.match(header, /<ol[^>]*class="[^"]*\bflex-nowrap\b/)
  let position = -1
  for (const attribute of [
    'aria-label="Breadcrumb"',
    'aria-label="Back to Drafts"',
    'href="/w/my-space"',
    'href="/w/my-space/folder/ideas"',
    'aria-label="Title"',
    'aria-label="View mode"',
    'aria-label="Tags (1)"',
    'aria-label="Share"',
    'aria-label="More note actions"',
  ]) {
    const next = header.indexOf(attribute)
    assert.ok(next > position, `Expected ${attribute} in order`)
    position = next
  }
  assert.match(header, /<button(?=[^>]*aria-label="Title")[^>]*>\s*Note\s*<\/button>/)
  assert.doesNotMatch(header, /class="[^"]*\bworkspace-title\b/)
})

test("workspace roots stay linked and Share still requires a saved, manageable note", () => {
  const workspace = { slug: "my-space", name: "My space" }
  const unmanageable = renderNote("split", undefined, { workspace })
  const draft = renderNote("split", undefined, {
    workspace,
    initialRevision: 0,
    quickNote: true,
    canManage: true,
  })

  assert.match(unmanageable, /<a(?=[^>]*aria-label="Back to My space")(?=[^>]*href="\/w\/my-space")/)
  assert.match(draft, /<a(?=[^>]*aria-label="Back to Quick notes")(?=[^>]*href="\/w\/my-space\?view=quick-notes")/)
  assert.doesNotMatch(unmanageable, /aria-label="Share"/)
  assert.doesNotMatch(draft, /aria-label="Share"/)
})

test("workspace and shared editing keep the status bar and image upload without the toolbar by default", () => {
  const shared = renderNote(undefined, "editor")
  const workspace = renderNote("split", undefined, {
    workspace: { slug: "my-space", name: "My space" },
  })

  assert.match(shared, /data-slot="shared-note-editor"/)
  assert.match(shared, /class="[^"]*\bworkspace-title\b/)
  assert.doesNotMatch(shared, /workspace-note-header|aria-label="Breadcrumb"/)
  for (const html of [workspace, shared]) {
    assert.doesNotMatch(html, /aria-label="Markdown formatting"/)
    assert.match(html, /data-slot="editor-status-chrome"/)
    assert.match(html, /data-slot="editor-status-bar"/)
    assert.match(html, /data-image-dialog/)
  }
})
