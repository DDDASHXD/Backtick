"use client"

import * as React from "react"
import Link from "next/link"
import { Controls } from "./controls"
import { useRouter, useSearchParams } from "next/navigation"
import * as UI from "@/lib/plugins/host-ui"

const sections = [
  { label: "Components", href: "/ui", icon: UI.icons.grid },
  { label: "Workspace", href: "/ui?view=workspace", icon: UI.icons.folder },
  { label: "Document", href: "/ui?view=document", icon: UI.icons.file },
  { label: "Settings", href: "/ui?view=settings", icon: UI.icons.settings },
  { label: "Sharing", href: "/ui?view=sharing", icon: UI.icons.share },
  { label: "Controls", href: "/ui?view=controls", icon: UI.icons.checklist },
  { label: "Overlays", href: "/ui?view=overlays", icon: UI.icons.more },
  { label: "Navigation", href: "/ui?view=navigation", icon: UI.icons.home },
  {
    label: "Colors & icons",
    href: "/ui?view=theme",
    icon: UI.icons.appearance,
  },
]

export default function Playground() {
  const router = useRouter()
  const view = useSearchParams().get("view")
  const active =
    sections.find((s) => s.href === "/ui?view=" + view) ?? sections[0]
  return (
    <UI.SettingsShell
      title="Backtick UI"
      sections={sections}
      pathname={active.href}
      onNavigate={(href) => router.push(href)}
    >
      {view === "workspace" ? (
        <Workspace />
      ) : view === "document" ? (
        <DocumentExample />
      ) : view === "settings" ? (
        <Settings />
      ) : view === "sharing" ? (
        <Sharing />
      ) : view === "controls" ? (
        <Controls />
      ) : view === "overlays" ? (
        <Overlays />
      ) : view === "navigation" ? (
        <Navigation />
      ) : view === "theme" ? (
        <Theme />
      ) : (
        <Catalog />
      )}
    </UI.SettingsShell>
  )
}

const names = Object.keys(UI).sort()
function Catalog() {
  const [query, setQuery] = React.useState("")
  const matches = names.filter((name) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <UI.SettingsPage
      title="Backtick UI"
      description="Explore the components plugins can import from @backticknotes/plugin-sdk/host-ui. Examples use temporary data."
    >
      <UI.SettingsGroup
        title="Examples"
        description="Open a screen to try the controls in context."
      >
        <div className="grid gap-2 @lg/settings:grid-cols-2">
          {sections.slice(1).map((s) => (
            <UI.Button
              key={s.href}
              variant="outline"
              className="justify-start"
              render={<Link href={s.href} />}
              nativeButton={false}
            >
              {s.label}
            </UI.Button>
          ))}
        </div>
      </UI.SettingsGroup>
      <UI.SettingsGroup
        title="Plugin exports"
        description="Select a name to copy its import."
      >
        <UI.SearchField
          label="Search components and helpers"
          value={query}
          onChange={setQuery}
        />
        <div className="mt-3 flex flex-wrap gap-1">
          {matches.map((name) => (
            <UI.Button
              variant="secondary"
              size="sm"
              key={name}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    "import { " +
                      name +
                      ' } from "@backticknotes/plugin-sdk/host-ui"',
                  )
                  UI.toast.success("Copied import for " + name)
                } catch {
                  UI.toast.error("Could not copy the import.")
                }
              }}
            >
              {name}
            </UI.Button>
          ))}
        </div>
        {!matches.length && <UI.EmptyState>No matching exports.</UI.EmptyState>}
      </UI.SettingsGroup>
    </UI.SettingsPage>
  )
}

const samples = ["Project notes", "Reading list", "Open questions"].map(
  (title, i) => ({
    id: String(i),
    title,
    tags: [["project", "ideas"], ["reading"], []][i],
    createdAt: "2026-03-0" + (i + 1),
    updatedAt: "2026-04-0" + (3 - i),
    published: i === 1,
  }),
)
const tags = ["project", "ideas", "reading", "draft"]
function Workspace() {
  const [notes, setNotes] = React.useState(samples)
  const [selected, select] = React.useState<UI.TagKey[]>([])
  const [match, setMatch] = React.useState<UI.TagMatch>("or")
  const [prefs, setPrefs] = React.useState(UI.defaultNotePreferences)
  const [target, edit] = React.useState<(typeof samples)[number]>()
  const [query, search] = React.useState("")
  const [sharing, setShare] = React.useState("")
  const groups = UI.groupWorkspaceNotes(
    UI.filterWorkspaceNotes(
      notes.filter((n) => n.title.toLowerCase().includes(query.toLowerCase())),
      selected,
      match,
    ),
    prefs,
  )
  const reset = () => {
    setNotes(samples)
    select([])
    search("")
    setPrefs(UI.defaultNotePreferences)
    setMatch("or")
  }
  return (
    <UI.WorkspacePage
      title="Workspace"
      actions={
        <UI.Button variant="outline" onClick={reset}>
          Reset examples
        </UI.Button>
      }
      trail={
        <UI.Breadcrumb>
          <UI.BreadcrumbList>
            <UI.BreadcrumbItem>
              <UI.BreadcrumbLink href="/ui">Backtick UI</UI.BreadcrumbLink>
            </UI.BreadcrumbItem>
            <UI.BreadcrumbSeparator />
            <UI.BreadcrumbItem>
              <UI.BreadcrumbPage>Workspace</UI.BreadcrumbPage>
            </UI.BreadcrumbItem>
          </UI.BreadcrumbList>
        </UI.Breadcrumb>
      }
    >
      <UI.WorkspaceToolbar>
        <UI.WorkspaceTagFilter
          tags={UI.tagsForNotes(notes, selected)}
          selected={selected}
          match={match}
          onMatch={setMatch}
          onSelected={select}
        />
        <UI.SearchField label="Search notes" value={query} onChange={search} />
        <UI.WorkspaceViewOptions
          preferences={prefs}
          onChange={(changes) => setPrefs({ ...prefs, ...changes })}
        />
      </UI.WorkspaceToolbar>
      <div className="@container/browser grid gap-6">
        <p className="text-sm text-muted-foreground">
          Right-click a card or open its menu to edit tags, share, or remove a
          sample.
        </p>
        <UI.FolderCard
          title="Research"
          meta="Sample folder"
          site={false}
          menuActions={[
            {
              label: "Share folder",
              icon: UI.icons.share,
              onSelect: () => setShare("Research"),
            },
          ]}
        />
        {groups.map((group) => (
          <section key={group.key} className="grid gap-3">
            <UI.SectionHeading
              label={group.key === "all" ? "Notes" : UI.tagLabel(group.tag)}
              count={group.notes.length}
              icon={<UI.Icon name="tag" />}
            />
            <div
              className={
                prefs.layout === "grid"
                  ? "grid gap-3 @lg/browser:grid-cols-2 @3xl/browser:grid-cols-3"
                  : "grid gap-2"
              }
            >
              {group.notes.map((note) => (
                <UI.DocumentCard
                  key={note.id}
                  note={note}
                  bookmarked={note.id === "0"}
                  isList={prefs.layout === "list"}
                  showCreated={prefs.sortBy === "created"}
                  menuActions={[
                    {
                      label: "Edit tags",
                      icon: UI.icons.tag,
                      onSelect: () => edit(note),
                    },
                    {
                      label: "Share",
                      icon: UI.icons.share,
                      onSelect: () => setShare(note.title),
                    },
                    {
                      label: "Copy",
                      icon: UI.icons.copy,
                      submenu: [
                        UI.copyAction("Title", () => note.title),
                        UI.copyAction("Tags", () => note.tags.join(", ")),
                      ],
                    },
                    {
                      label: "Remove sample",
                      destructive: true,
                      separatorBefore: true,
                      icon: UI.icons.trash,
                      onSelect: () => setNotes(notes.filter((n) => n !== note)),
                    },
                  ]}
                />
              ))}
            </div>
          </section>
        ))}
        {!groups.length && (
          <UI.EmptyState>
            No matching notes.
            <UI.Button variant="outline" size="sm" onClick={reset}>
              Reset examples
            </UI.Button>
          </UI.EmptyState>
        )}
      </div>
      {target && (
        <UI.TagEditor
          title={target.title}
          tags={tags}
          initialTags={target.tags}
          onSave={(values) =>
            setNotes(
              notes.map((n) => (n === target ? { ...n, tags: values } : n)),
            )
          }
          onClose={() => edit(undefined)}
        />
      )}
      {sharing && (
        <SampleShare
          title={sharing}
          folder={sharing === "Research"}
          close={() => setShare("")}
        />
      )}
    </UI.WorkspacePage>
  )
}

function DocumentExample() {
  const [title, setTitle] = React.useState("Project notes")
  const [draft, setDraft] = React.useState("")
  const [values, setValues] = React.useState(["project"])
  const [mode, setMode] = React.useState("split")
  const [share, setShare] = React.useState(false)
  const [text, setText] = React.useState(
    "Try editing the title, adding a tag, or dragging the divider.",
  )
  const editor = React.useRef<HTMLTextAreaElement>(null)
  function format(mark: string) {
    const field = editor.current
    if (!field) return
    const { selectionStart: start, selectionEnd: end } = field
    const selected = text.slice(start, end) || "text"
    setText(text.slice(0, start) + mark + selected + mark + text.slice(end))
    requestAnimationFrame(() => {
      field.focus()
      field.setSelectionRange(
        start + mark.length,
        start + mark.length + selected.length,
      )
    })
  }
  return (
    <UI.DocumentFrame>
      <UI.DocumentTopBar
        leading={
          <div className="min-w-0">
            <UI.EditableNoteTitle
              value={title}
              onChange={setTitle}
              placeholder="Untitled"
            />
          </div>
        }
      >
        <UI.ViewSwitcher
          value={mode}
          onChange={setMode}
          options={[
            { value: "edit", label: "Edit", icon: <UI.Icon name="code" /> },
            { value: "split", label: "Split", icon: <UI.Icon name="grid" /> },
            { value: "read", label: "Read", icon: <UI.Icon name="file" /> },
          ]}
        />
        <UI.NoteTags
          inWorkspaceHeader
          tags={values}
          draft={draft}
          onDraft={setDraft}
          availableTags={tags}
          onRemove={(tag) => setValues(values.filter((t) => t !== tag))}
          onAdd={(tag) => {
            if (tag) setValues([...values, tag])
            setDraft("")
          }}
        />
        <UI.ShareButton onClick={() => setShare(true)} />
      </UI.DocumentTopBar>
      <UI.DocumentBody>
        {mode !== "read" && (
          <UI.Toolbar label="Formatting" className="pt-2">
            <UI.ToolbarGroup>
              <UI.ToolbarButton label="Bold" onClick={() => format("**")}>
                <UI.Icon name="bold" />
              </UI.ToolbarButton>
              <UI.ToolbarButton label="Italic" onClick={() => format("*")}>
                <UI.Icon name="italic" />
              </UI.ToolbarButton>
            </UI.ToolbarGroup>
          </UI.Toolbar>
        )}
        <UI.NotePanes
          split={mode === "split"}
          showEditor={mode !== "read"}
          showRichEditor={false}
          richEditor={null}
          editor={
            <UI.Textarea
              aria-label="Source"
              ref={editor}
              className="h-full resize-none rounded-none border-none p-5"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          }
        >
          {mode !== "edit" && (
            <article className="overflow-auto p-5">
              <h1 className="mb-3 text-xl font-semibold">
                {title || "Untitled"}
              </h1>
              <React.Suspense fallback={<span role="status">Loading…</span>}>
                <UI.MarkdownView
                  content={text}
                  className="markdown prose prose-neutral dark:prose-invert"
                />
              </React.Suspense>
            </article>
          )}
        </UI.NotePanes>
      </UI.DocumentBody>
      {share && <SampleShare title={title} close={() => setShare(false)} />}
    </UI.DocumentFrame>
  )
}

const people = [
  { id: "a", name: "Alex Chen", email: "alex@example.com" },
  { id: "s", name: "Sam Rivera", email: "sam@example.com" },
]
async function lookup(_: string | null, q: string) {
  return people.filter((p) =>
    (p.name + " " + p.email).toLowerCase().includes(q.toLowerCase()),
  )
}
function SampleShare({
  title,
  folder,
  close,
}: {
  title: string
  folder?: boolean
  close: () => void
}) {
  const [recipient, setRecipient] = React.useState(UI.emptyInviteRecipient)
  const [state, setState] = React.useState<UI.ShareState>({
    people: [{ ...people[0], write: false }],
    link: null,
  })
  function change({ recipient: id, access, rotate }: UI.ShareChange) {
    const write = access === "write"
    if (!id) {
      setState({
        ...state,
        link:
          access === "remove"
            ? null
            : {
                write,
                path:
                  rotate || !state.link
                    ? "/ui?view=sharing#" + crypto.randomUUID()
                    : state.link.path,
              },
      })
      return
    }
    const person = people.find((p) => p.id === id)
    const remaining = state.people.filter((p) => p.id !== id)
    setState({
      ...state,
      people:
        access === "remove" || !person
          ? remaining
          : [...remaining, { ...person, write }],
    })
    setRecipient(UI.emptyInviteRecipient)
  }
  const [tab, setTab] = React.useState<"share" | "publish">("share")
  const [address, setAddress] = React.useState("project-notes")
  const panel = (
    <UI.SharePanel
      state={state}
      change={change}
      recipientId={recipient.person?.id}
      renderRecipient={(id) => (
        <UI.PersonPicker
          id={id}
          slug={null}
          value={recipient}
          onChange={setRecipient}
          disabled={false}
          searchUsers={lookup}
        />
      )}
    />
  )
  if (folder)
    return (
      <UI.ShareDialog
        open
        onOpenChange={(open) => {
          if (!open) close()
        }}
        title={title}
        kind="folder"
      >
        {panel}
      </UI.ShareDialog>
    )
  return (
    <UI.SharePublishDialog
      title={title}
      tab={tab}
      onTabChange={setTab}
      close={close}
      share={
        <div className="grid gap-4 overflow-auto p-4 sm:p-6">
          <p className="text-sm text-muted-foreground">
            Try searching for Sam. This demo only changes sample permissions.
          </p>
          {panel}
        </div>
      }
      publish={
        <div className="grid gap-4 overflow-auto p-4 sm:p-6">
          <UI.NoteAddressField
            id="demo-address"
            title={title}
            value={address}
            onChange={setAddress}
            prefix="/p/"
            status="idle"
          />
          <UI.EmptyState>
            Preview only. Nothing will be published.
          </UI.EmptyState>
        </div>
      }
    />
  )
}

function Sharing() {
  const [sample, setSample] = React.useState("")
  const [write, setWrite] = React.useState(false)
  return (
    <UI.SettingsPage
      title="Sharing"
      description="Search for Sam Rivera or Alex Chen. Sample links return here and grant no access."
    >
      <UI.SettingsGroup title="Share dialogs">
        {["Note", "Folder"].map((kind) => (
          <UI.SettingsRow key={kind} title={kind}>
            <UI.Button variant="outline" onClick={() => setSample(kind)}>
              <UI.Icon name="share" />
              Share {kind.toLowerCase()}
            </UI.Button>
          </UI.SettingsRow>
        ))}
        <UI.SettingsRow title="Access">
          <UI.AccessSelect
            label="Sample access"
            write={write}
            onChange={setWrite}
          />
        </UI.SettingsRow>
      </UI.SettingsGroup>
      {sample && (
        <SampleShare
          title={sample === "Folder" ? "Research" : "Project notes"}
          folder={sample === "Folder"}
          close={() => setSample("")}
        />
      )}
    </UI.SettingsPage>
  )
}

function Settings() {
  const [enabled, setEnabled] = React.useState(true)
  const [layout, setLayout] = React.useState("grid")
  const [saved, setSaved] = React.useState(false)
  return (
    <UI.SettingsPage
      title="Settings"
      description="Try the responsive settings layout, form states, and footer. Changes stay on this page."
    >
      <form
        onChange={() => setSaved(false)}
        onSubmit={(e) => {
          e.preventDefault()
          setSaved(true)
        }}
      >
        <UI.SettingsGroup
          title="General"
          description="Workspace preferences"
          footer={
            <UI.PreferenceFooter
              dirty={!saved}
              pending={false}
              feedback={
                saved ? { message: "Saved for this preview." } : undefined
              }
            />
          }
        >
          <UI.SettingsRow title="Name" htmlFor="demo-name">
            <UI.Input id="demo-name" defaultValue="Research" required />
          </UI.SettingsRow>
          <UI.SettingsRow title="Description" htmlFor="demo-description">
            <React.Suspense fallback={<span role="status">Loading…</span>}>
              <UI.MarkdownField
                id="demo-description"
                placeholder="Add a description"
              />
            </React.Suspense>
          </UI.SettingsRow>
          <UI.SettingsRow title="Address">
            <UI.InputGroup>
              <UI.InputGroupAddon>/w/</UI.InputGroupAddon>
              <UI.InputGroupInput
                aria-label="Address"
                defaultValue="research"
              />
            </UI.InputGroup>
          </UI.SettingsRow>
          <UI.SettingsRow title="Role">
            <UI.SettingsRoleSelect
              label="Role"
              onValueChange={() => setSaved(false)}
            />
          </UI.SettingsRow>
          <UI.SettingsRow title="Default layout">
            <UI.PreferenceOptions
              label="Default layout"
              options={["grid", "list"] as const}
              value={layout}
              onChange={setLayout}
              disabled={false}
              renderPreview={(v) => ({
                label: v,
                preview: <UI.Icon name={v === "grid" ? "grid" : "list"} />,
              })}
            />
          </UI.SettingsRow>
          <UI.SettingsSwitch
            title="Notifications"
            description="Receive updates about edits."
            checked={enabled}
            onCheckedChange={(v) => {
              setEnabled(v)
              setSaved(false)
            }}
          />
          <UI.SettingsSwitch
            title="Weekly digest"
            checked={false}
            disabled
            onCheckedChange={() => {}}
          />
        </UI.SettingsGroup>
      </form>
      <UI.SettingsGroup title="Control states">
        <UI.SettingsRow title="Inputs">
          <div className="grid gap-2">
            <UI.Input
              aria-label="Invalid field"
              aria-invalid
              defaultValue="Invalid value"
            />
            <UI.Input
              aria-label="Disabled field"
              disabled
              defaultValue="Disabled"
            />
          </div>
        </UI.SettingsRow>
        <UI.SettingsRow title="Selection">
          <UI.Label>
            <UI.Checkbox defaultChecked /> Show bookmarks
          </UI.Label>
        </UI.SettingsRow>
        <UI.SettingsRow title="Actions">
          <div className="flex flex-wrap gap-2">
            {(
              [
                "default",
                "outline",
                "ghost",
                "secondary",
                "destructive",
                "link",
              ] as const
            ).map((v) => (
              <UI.Button key={v} variant={v} onClick={() => UI.toast(v)}>
                {v}
              </UI.Button>
            ))}
          </div>
        </UI.SettingsRow>
        <UI.SettingsRow title="Progress">
          <UI.Progress value={62}>
            <UI.ProgressLabel>Storage</UI.ProgressLabel>
            <UI.ProgressValue />
          </UI.Progress>
        </UI.SettingsRow>
      </UI.SettingsGroup>
    </UI.SettingsPage>
  )
}

function Overlays() {
  const [open, show] = React.useState("")
  const close = () => show("")
  const actions: UI.MenuAction[] = [
    { label: "Rename", onSelect: () => show("modal") },
    { label: "More", submenu: [UI.copyAction("Copy title", () => "Research")] },
  ]
  return (
    <UI.SettingsPage
      title="Overlays"
      description="Try keyboard navigation, focus return, and dismissal."
    >
      <UI.SettingsGroup title="Dialogs and panels">
        <div className="flex flex-wrap gap-2">
          <UI.Button onClick={() => show("modal")}>Open modal</UI.Button>
          <UI.Button variant="outline" onClick={() => show("move")}>
            Move note
          </UI.Button>
          <UI.Button variant="outline" onClick={() => show("sheet")}>
            Open sheet
          </UI.Button>
          <UI.Button variant="outline" onClick={() => show("commands")}>
            Commands
          </UI.Button>
          <UI.Button
            variant="outline"
            onClick={() => UI.toast.success("Changes saved")}
          >
            Toast
          </UI.Button>
        </div>
        <UI.Modal
          open={open === "modal"}
          onOpenChange={close}
          title="Rename folder"
          description="Use a name you can find later."
        >
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              close()
              UI.toast.success("Preview saved")
            }}
          >
            <UI.Input
              aria-label="Folder name"
              defaultValue="Research"
              required
            />
            <UI.DialogFooter>
              <UI.Button type="button" variant="outline" onClick={close}>
                Cancel
              </UI.Button>
              <UI.Button type="submit">Save</UI.Button>
            </UI.DialogFooter>
          </form>
        </UI.Modal>
        {open === "move" && (
          <UI.MoveNoteDialog
            open
            current={{ folderId: null, quick: false }}
            folders={[]}
            onOpenChange={close}
            onPick={() => {
              close()
              UI.toast.success("Sample moved")
            }}
          />
        )}
        <UI.Sheet open={open === "sheet"} onOpenChange={close}>
          <UI.SheetContent>
            <UI.SheetHeader>
              <UI.SheetTitle>Document details</UI.SheetTitle>
              <UI.SheetDescription>Research notes</UI.SheetDescription>
            </UI.SheetHeader>
            <div className="px-4">
              <UI.TagList tags={tags} />
            </div>
            <UI.SheetFooter>
              <UI.Button onClick={close}>Done</UI.Button>
            </UI.SheetFooter>
          </UI.SheetContent>
        </UI.Sheet>
        <UI.CommandDialog open={open === "commands"} onOpenChange={close}>
          <UI.Command>
            <UI.CommandInput placeholder="Search examples" />
            <UI.CommandList>
              <UI.CommandEmpty>No results.</UI.CommandEmpty>
              <UI.CommandGroup heading="Examples">
                {["modal", "sheet"].map((v) => (
                  <UI.CommandItem key={v} onSelect={() => show(v)}>
                    Open {v}
                  </UI.CommandItem>
                ))}
              </UI.CommandGroup>
            </UI.CommandList>
          </UI.Command>
        </UI.CommandDialog>
      </UI.SettingsGroup>
      <UI.SettingsGroup title="Menus and hints">
        <div className="flex flex-wrap gap-3">
          <UI.ActionContextMenu
            actions={actions}
            trigger={<UI.Button variant="outline" />}
          >
            Right-click or press Shift + F10
          </UI.ActionContextMenu>
          <UI.CardMenu title="Example" actions={actions} />
          <UI.Popover>
            <UI.PopoverTrigger render={<UI.Button variant="outline" />}>
              Popover
            </UI.PopoverTrigger>
            <UI.PopoverContent>
              <UI.PopoverTitle>Tags</UI.PopoverTitle>
              <UI.TagList tags={tags} />
            </UI.PopoverContent>
          </UI.Popover>
          <UI.Tooltip>
            <UI.TooltipTrigger render={<UI.Button variant="outline" />}>
              Tooltip
            </UI.TooltipTrigger>
            <UI.TooltipContent>Keyboard focus works too</UI.TooltipContent>
          </UI.Tooltip>
        </div>
      </UI.SettingsGroup>
    </UI.SettingsPage>
  )
}

function Navigation() {
  const [active, setActive] = React.useState("Home")
  return (
    <UI.SettingsPage
      title="Navigation"
      description="The surrounding navigation is the same SettingsShell used by Backtick."
    >
      <UI.Frame>
        <UI.FrameHeader>
          <UI.FrameTitle>Workspace sidebar</UI.FrameTitle>
        </UI.FrameHeader>
        <UI.FramePanel className="grid overflow-hidden p-0 @lg/settings:grid-cols-[13rem_1fr]">
          <UI.Sidebar
            label="Sample navigation"
            header={
              <div className="px-3 py-2">
                <UI.BacktickWordmark />
              </div>
            }
            footer={
              <UI.SidebarItem
                label="Settings"
                icon={<UI.Icon name="settings" />}
                active={active === "Settings"}
                onClick={() => setActive("Settings")}
              />
            }
          >
            {(["Home", "Recent", "Trash"] as const).map((name, i) => (
              <UI.SidebarItem
                key={name}
                label={name}
                icon={
                  <UI.Icon
                    name={i === 0 ? "home" : i === 1 ? "recent" : "trash"}
                  />
                }
                count={i + 1}
                active={active === name}
                onClick={() => setActive(name)}
              />
            ))}
          </UI.Sidebar>
          <div className="grid gap-4 p-5">
            <UI.SectionHeading label={active} count={0} />
            <UI.EmptyState>Nothing in here yet.</UI.EmptyState>
          </div>
        </UI.FramePanel>
      </UI.Frame>
      <UI.Card>
        <UI.CardHeader>
          <UI.CardTitle>Tabs and badges</UI.CardTitle>
          <UI.CardAction>
            <UI.Badge>Preview</UI.Badge>
          </UI.CardAction>
        </UI.CardHeader>
        <UI.CardContent>
          <UI.Tabs defaultValue="people">
            <UI.TabsList>
              <UI.TabsTrigger value="people">People</UI.TabsTrigger>
              <UI.TabsTrigger value="tags">Tags</UI.TabsTrigger>
            </UI.TabsList>
            <UI.TabsContent value="people">
              <div className="flex items-center gap-2">
                <UI.PersonOption person={people[0]} />
              </div>
            </UI.TabsContent>
            <UI.TabsContent value="tags">
              <UI.TagList tags={tags} />
            </UI.TabsContent>
          </UI.Tabs>
        </UI.CardContent>
      </UI.Card>
    </UI.SettingsPage>
  )
}

const tokens = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "primary",
  "primary-foreground",
  "secondary",
  "muted",
  "muted-foreground",
  "accent",
  "destructive",
  "border",
  "input",
  "ring",
  "brand-accent",
  "settings-navigation",
  "workspace-paper",
  "workspace-tile",
  "workspace-chip",
  "workspace-accent",
  "editor-surface",
  "sidebar",
  "sidebar-foreground",
  "sidebar-accent",
  "sidebar-border",
  "sidebar-active-icon",
]
function Theme() {
  return (
    <UI.SettingsPage
      title="Colors & icons"
      description="These swatches follow your current appearance. Use the same CSS variables and Hugeicons in plugins."
    >
      <UI.SettingsGroup title="Theme variables">
        <div className="grid gap-3 @lg/settings:grid-cols-2">
          {tokens.map((token) => (
            <div key={token} className="flex min-w-0 items-center gap-2">
              <span
                className="size-8 shrink-0 rounded-lg border"
                style={{ backgroundColor: "var(--" + token + ")" }}
              />
              <code className="text-xs wrap-anywhere">--{token}</code>
            </div>
          ))}
        </div>
      </UI.SettingsGroup>
      <UI.SettingsGroup title="Icons">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-3">
          {(Object.keys(UI.icons) as (keyof typeof UI.icons)[]).map((name) => (
            <div
              key={name}
              className="grid justify-items-center gap-2 py-2 text-xs"
            >
              <UI.Icon name={name} size={20} />
              {name}
            </div>
          ))}
        </div>
      </UI.SettingsGroup>
    </UI.SettingsPage>
  )
}
