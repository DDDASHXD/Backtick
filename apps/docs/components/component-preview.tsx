"use client"

import * as React from "react"
import { Button } from "@backtick/ui/button"
import { Input } from "@backtick/ui/input"
import { Badge } from "@backtick/ui/badge"
import { Switch } from "@backtick/ui/switch"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@backtick/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@backtick/ui/dialog"
import { SettingsGroup, SettingsPage, SettingsSwitch } from "@backtick/ui/settings-layout"
import {
  DocumentBody,
  DocumentFrame,
  DocumentTopBar,
  ShareButton,
} from "@backtick/ui/document"
import { SearchField } from "@backtick/ui/search-field"
import { EmptyState, TagList, WorkspacePage, WorkspaceToolbar } from "@backtick/ui/workspace"
import { toast } from "@backtick/ui"
import {
  NoteTags,
  TagEditor,
  WorkspaceTagFilter,
} from "@backtick/ui/workspace-tag-controls"
import { WorkspaceViewOptions } from "@backtick/ui/workspace-view-options"
import {
  defaultNotePreferences,
  type WorkspaceNotePreferences,
} from "@backtick/ui/workspace-preferences"
import type { TagKey, TagMatch } from "@backtick/ui/workspace-tags"
import {
  emptyInviteRecipient,
  PersonPicker,
  type InviteRecipient,
} from "@backtick/ui/person-picker"
import { FolderTrail } from "@backtick/ui/folder-trail"
import type { FolderRecord } from "@backtick/shared/types"
import { DatePicker } from "@backtick/ui/date-picker"
import { Calendar, type DateRange } from "@backtick/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@backtick/ui/popover"

const PreviewFrame = ({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) => (
  <div className="not-prose my-6 overflow-hidden rounded-xl border border-border bg-card">
    <div className="border-b border-border px-4 py-2 text-sm text-muted-foreground">{title}</div>
    <div className="flex flex-wrap items-center gap-3 p-4">{children}</div>
  </div>
)

const sampleTags = ["project", "ideas", "reading", "draft"]
const sampleTagOptions = [
  { tag: "project", count: 4 },
  { tag: "ideas", count: 2 },
  { tag: "reading", count: 3 },
  { tag: "draft", count: 1 },
  { tag: null, count: 2 },
]

const sampleFolder = (
  id: string,
  name: string,
  parentId: string | null,
): FolderRecord => ({
  id,
  workspaceId: "docs",
  parentId,
  name,
  slug: id,
  siteSlug: null,
  siteIndexNoteId: null,
  publishedAt: null,
  createdAt: "2026-03-01T00:00:00.000Z",
  updatedAt: "2026-03-01T00:00:00.000Z",
  deletedAt: null,
})

const sampleFolders = [
  sampleFolder("research", "Research", null),
  sampleFolder("notes", "Notes", "research"),
]

const samplePeople = [
  { id: "ada", name: "Ada Lovelace", email: "ada@example.com" },
  { id: "alan", name: "Alan Turing", email: "alan@example.com" },
]

const TagEditorPreview = () => {
  const [open, setOpen] = React.useState(false)
  const [tags, setTags] = React.useState(["project", "ideas"])
  return (
    <PreviewFrame title="TagEditor">
      <TagList tags={tags} />
      <Button variant="outline" onClick={() => setOpen(true)}>
        Edit tags
      </Button>
      {open ? (
        <TagEditor
          title="Release notes"
          tags={sampleTags}
          initialTags={tags}
          onSave={(values) => setTags(values)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </PreviewFrame>
  )
}

const NoteTagsPreview = () => {
  const [tags, setTags] = React.useState(["project"])
  const [draft, setDraft] = React.useState("")
  return (
    <PreviewFrame title="NoteTags">
      <NoteTags
        tags={tags}
        availableTags={sampleTags}
        draft={draft}
        onDraft={setDraft}
        inWorkspaceHeader={false}
        onRemove={(tag) => setTags(tags.filter((item) => item !== tag))}
        onAdd={(tag) => {
          if (tag) setTags([...tags, tag])
          setDraft("")
        }}
      />
    </PreviewFrame>
  )
}

const TagFilterPreview = () => {
  const [selected, setSelected] = React.useState<TagKey[]>([])
  const [match, setMatch] = React.useState<TagMatch>("or")
  const [prefs, setPrefs] = React.useState<WorkspaceNotePreferences>(defaultNotePreferences)
  return (
    <div className="not-prose my-6 rounded-xl border border-border bg-card p-4">
      <WorkspaceToolbar>
        <WorkspaceTagFilter
          tags={sampleTagOptions}
          selected={selected}
          match={match}
          onSelected={setSelected}
          onMatch={setMatch}
        />
        <WorkspaceViewOptions
          preferences={prefs}
          onChange={(changes) => setPrefs({ ...prefs, ...changes })}
        />
      </WorkspaceToolbar>
      <p className="mt-3 text-sm text-muted-foreground">
        {selected.length
          ? `Filtering ${match.toUpperCase()} ${selected.map((tag) => tag ?? "Untagged").join(", ")}.`
          : "No tag filter selected."}
      </p>
    </div>
  )
}

const DatePickerPreview = ({
  name,
  mode,
}: {
  name: string
  mode: "date" | "datetime" | "time"
}) => {
  const [value, setValue] = React.useState<Date | undefined>(
    mode === "date" ? new Date(2026, 11, 24) : new Date(2026, 11, 24, 10, 14),
  )
  return (
    <PreviewFrame title={name}>
      <div className="w-full max-w-xs">
        <DatePicker
          mode={mode}
          value={value ?? null}
          onValueChange={setValue}
        />
      </div>
    </PreviewFrame>
  )
}

const DateRangePreview = () => {
  const [range, setRange] = React.useState<DateRange | undefined>({
    from: new Date(2026, 11, 24),
    to: new Date(2026, 11, 31),
  })
  return (
    <PreviewFrame title="Date range">
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              className="min-w-56 justify-start font-normal"
            />
          }
        >
          {range?.from
            ? range.to
              ? range.from.toLocaleDateString() +
                " – " +
                range.to.toLocaleDateString()
              : range.from.toLocaleDateString()
            : "Pick a date range"}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-3">
          <Calendar
            mode="range"
            selected={range}
            onSelect={setRange}
            defaultMonth={range?.from}
            weekStartsOn={1}
          />
        </PopoverContent>
      </Popover>
    </PreviewFrame>
  )
}

const PersonPickerPreview = () => {
  const [recipient, setRecipient] = React.useState<InviteRecipient>(emptyInviteRecipient)
  return (
    <PreviewFrame title="PersonPicker">
      <div className="w-full max-w-sm">
        <PersonPicker
          id="docs-person-picker"
          label="Invite someone"
          slug="docs"
          value={recipient}
          onChange={setRecipient}
          disabled={false}
          searchUsers={async (_slug, query) =>
            samplePeople.filter((person) =>
              `${person.name} ${person.email}`.toLowerCase().includes(query.toLowerCase()),
            )
          }
        />
      </div>
    </PreviewFrame>
  )
}

export const ComponentPreview = ({ name }: { name: string }) => {
  const [query, setQuery] = React.useState("")
  const [enabled, setEnabled] = React.useState(true)

  if (name === "button") {
    return (
      <PreviewFrame title="Button">
        <Button>Save</Button>
        <Button variant="outline">Cancel</Button>
        <Button variant="ghost">More</Button>
      </PreviewFrame>
    )
  }
  if (name === "input") {
    return (
      <PreviewFrame title="Input">
        <Input placeholder="Note title" className="max-w-xs" />
      </PreviewFrame>
    )
  }
  if (name === "badge") {
    return (
      <PreviewFrame title="Badge">
        <Badge>Draft</Badge>
        <Badge variant="secondary">Shared</Badge>
      </PreviewFrame>
    )
  }
  if (name === "switch") {
    return (
      <PreviewFrame title="Switch">
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </PreviewFrame>
    )
  }
  if (name === "tabs") {
    return (
      <PreviewFrame title="Tabs">
        <Tabs defaultValue="edit">
          <TabsList>
            <TabsTrigger value="edit">Edit</TabsTrigger>
            <TabsTrigger value="preview">Preview</TabsTrigger>
          </TabsList>
          <TabsContent value="edit">Editor pane</TabsContent>
          <TabsContent value="preview">Preview pane</TabsContent>
        </Tabs>
      </PreviewFrame>
    )
  }
  if (name === "dialog") {
    return (
      <PreviewFrame title="Dialog">
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>Share</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Share note</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">Mock sharing dialog for documentation.</p>
          </DialogContent>
        </Dialog>
      </PreviewFrame>
    )
  }
  if (name === "settings") {
    return (
      <div className="not-prose my-6 rounded-xl border border-border bg-card p-4">
        <SettingsPage title="Editor" description="Mock settings used by the documentation site.">
          <SettingsGroup title="Editing">
            <SettingsSwitch
              title="Visual editor"
              description="Open notes in the visual editor by default."
              checked={enabled}
              onCheckedChange={setEnabled}
            />
          </SettingsGroup>
        </SettingsPage>
      </div>
    )
  }
  if (name === "document") {
    return (
      <div className="not-prose my-6 overflow-hidden rounded-xl border border-border">
        <DocumentFrame workspace={false}>
          <DocumentTopBar workspace={false} leading={<span className="text-sm">Workspace / Notes</span>}>
            <ShareButton workspace={false} onClick={() => toast("Share dialog is mocked in docs.")} />
          </DocumentTopBar>
          <DocumentBody workspace={false}>
            <div className="bg-workspace-paper p-6">
              <h1 className="text-2xl font-semibold">Release notes</h1>
              <p className="mt-2 text-sm text-muted-foreground">Mock document chrome with no workspace data.</p>
            </div>
          </DocumentBody>
        </DocumentFrame>
      </div>
    )
  }
  if (name === "search") {
    return (
      <PreviewFrame title="SearchField">
        <SearchField label="Search notes" value={query} onChange={setQuery} />
      </PreviewFrame>
    )
  }
  if (name === "workspace") {
    return (
      <div className="not-prose my-6 rounded-xl border border-border bg-background p-4">
        <WorkspacePage title="Home">
          <EmptyState>No notes in this folder yet.</EmptyState>
        </WorkspacePage>
      </div>
    )
  }
  if (name === "tag-editor") return <TagEditorPreview />
  if (name === "note-tags") return <NoteTagsPreview />
  if (name === "tag-filter") return <TagFilterPreview />
  if (name === "person-picker") return <PersonPickerPreview />
  if (name === "date-picker")
    return <DatePickerPreview name="DatePicker" mode="date" />
  if (name === "date-time-picker")
    return <DatePickerPreview name="Date and time" mode="datetime" />
  if (name === "time-picker")
    return <DatePickerPreview name="TimePicker" mode="time" />
  if (name === "date-range") return <DateRangePreview />
  if (name === "folder-trail") {
    return (
      <PreviewFrame title="FolderTrail">
        <FolderTrail
          workspace={{ slug: "docs", name: "Docs workspace" }}
          folders={sampleFolders}
          folderId="notes"
          leaf="Release notes"
        />
      </PreviewFrame>
    )
  }
  return <p>Unknown preview: {name}</p>
}
