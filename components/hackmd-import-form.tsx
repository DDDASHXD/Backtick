"use client"

import { Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DialogFooter } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  notifyWorkspaceInvites,
  WorkspaceSetupFields,
  workspaceSetupInput,
  type WorkspaceSetupDraft,
} from "@/components/workspace-setup-fields"
import type { HackmdProgress, HackmdSource } from "@/lib/hackmd-import"
import {
  connectHackmd,
  endHackmdImport,
  listHackmdImports,
  previewHackmd,
  runHackmdBatch,
  startHackmdImport,
} from "@/lib/server/hackmd-actions"

type Props = {
  onBusyChange: (busy: boolean) => void
  onClose: () => void
} & (
  | { slug: string; workspaceName: string }
  | {
      setup: WorkspaceSetupDraft
      onSetupChange: React.Dispatch<React.SetStateAction<WorkspaceSetupDraft>>
      onNavigate: (path: string) => void
    }
)

const requestKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("")

const count = (value: number, type: string) => `${value} ${type}${value === 1 ? "" : "s"}`
const pluralNote = (value: number) => count(value, "note")

const pendingLabels = {
  connect: "Connecting to HackMD…",
  preview: "Reading folders and notes…",
  start: "Preparing the import…",
  import: "Importing…",
  end: "Ending import…",
}

const ImportSpinner = () => (
  <HugeiconsIcon
    icon={Loading03Icon}
    strokeWidth={2}
    className="size-4 shrink-0 motion-safe:animate-spin"
    aria-hidden="true"
  />
)

export const HackmdImportForm = (props: Props) => {
  const { onBusyChange, onClose } = props
  const slug = "slug" in props ? props.slug : undefined
  const id = React.useId()
  const [token, setToken] = React.useState("")
  const [sources, setSources] = React.useState<HackmdSource[] | null>(null)
  const [sourceId, setSourceId] = React.useState("personal")
  const [preview, setPreview] = React.useState<{
    folders: number
    notes: number
  } | null>(null)
  const [memberRead, setMemberRead] = React.useState(true)
  const [job, setJob] = React.useState<HackmdProgress | null>(null)
  const [saved, setSaved] = React.useState<HackmdProgress[]>([])
  const [savedError, setSavedError] = React.useState("")
  const [error, setError] = React.useState("")
  const [busy, setBusy] = React.useState<keyof typeof pendingLabels | null>(null)
  const [pausing, setPausing] = React.useState(false)
  const [confirmEnd, setConfirmEnd] = React.useState(false)
  const mounted = React.useRef(false)
  const busyRef = React.useRef(false)
  const stop = React.useRef(false)
  const requestId = React.useRef<string | null>(null)

  React.useEffect(() => {
    if (!slug) return
    let active = true
    void listHackmdImports(slug)
      .then((result) => {
        if (!active) return
        if (result.ok) setSaved(result.data)
        else setSavedError(result.error)
      })
      .catch(() => {
        if (active) setSavedError("Could not check for pending imports.")
      })
    return () => {
      active = false
    }
  }, [slug])

  React.useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const perform = async (stage: NonNullable<typeof busy>, work: () => Promise<void>) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(stage)
    setError("")
    onBusyChange(true)
    try {
      await work()
    } catch {
      setError("Could not complete the request. Try again.")
    } finally {
      busyRef.current = false
      setBusy(null)
      setPausing(false)
      onBusyChange(false)
    }
  }

  const run = async (initial: HackmdProgress) => {
    if (!mounted.current) return
    stop.current = false
    setBusy("import")
    let current = initial
    while (mounted.current && !current.done && !stop.current) {
      const result = await runHackmdBatch(token, current.slug, current.id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      current = result.data.progress
      setJob(current)
      if (result.data.error) {
        setError(result.data.error)
        return
      }
    }
    if (current.done) setToken("")
  }

  const submit = () => {
    if (job) {
      void perform("import", () => run(job))
      return
    }
    if (!sources) {
      void perform("connect", async () => {
        const result = await connectHackmd(token)
        if (result.ok) setSources(result.data)
        else setError(result.error)
      })
      return
    }
    if (!preview) {
      void perform("preview", async () => {
        const result = await previewHackmd(token, sourceId)
        if (!result.ok) {
          setError(result.error)
          return
        }
        setPreview(result.data)
        const suggested = sources.find((source) => source.id === sourceId)?.name
        if ("setup" in props && suggested) {
          props.onSetupChange((current) =>
            current.name.trim() ? current : { ...current, name: suggested.slice(0, 80) },
          )
        }
      })
      return
    }
    void perform("start", async () => {
      requestId.current ??= requestKey()
      const destination =
        "slug" in props ? { slug: props.slug } : { setup: workspaceSetupInput(props.setup) }
      const result = await startHackmdImport(
        token,
        sourceId,
        destination,
        memberRead,
        requestId.current,
      )
      if (!result.ok) {
        setError(result.error)
        return
      }
      notifyWorkspaceInvites(result.data.invitations)
      setJob(result.data.progress)
      await run(result.data.progress)
    })
  }

  const reset = () => {
    setToken("")
    setSources(null)
    setSourceId("personal")
    setPreview(null)
    setConfirmEnd(false)
    setError("")
  }

  const end = (current: HackmdProgress) => {
    void perform("end", async () => {
      const result = await endHackmdImport(current.slug, current.id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      if ("onNavigate" in props) {
        props.onNavigate(`/w/${current.slug}`)
        return
      }
      setJob(null)
      setSaved((all) => all.filter((item) => item.id !== current.id))
      requestId.current = null
      reset()
    })
  }

  const completed = job !== null && job.done
  const alreadyImported = job ? job.processedNotes - job.addedNotes - job.unavailable : 0
  const sourceOptions = sources?.map((source) => ({
    value: source.id,
    label: source.kind === "personal" ? `Personal workspace (${source.name})` : source.name,
  }))
  const tokenInput = (
    <div className="grid gap-2">
      <Label htmlFor={`${id}-token`}>HackMD API token</Label>
      <Input
        id={`${id}-token`}
        type="password"
        value={token}
        onChange={(event) => setToken(event.target.value)}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={1024}
        required
      />
      <p className="text-xs text-muted-foreground">
        <a
          className="underline underline-offset-2"
          href="https://hackmd.io/settings#api"
          target="_blank"
          rel="noreferrer"
        >
          Get a token from HackMD
        </a>
        . Backtick doesn’t store it.
      </p>
    </div>
  )

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!completed) submit()
      }}
    >
      <p className="sr-only" role="status">
        {!job && busy ? pendingLabels[busy] : ""}
      </p>
      {job ? (
        <div className="grid gap-4">
          <div className="grid gap-2 rounded-lg border p-3" role="status">
            <p className="flex items-center gap-2 font-medium">
              {!completed && busy === "import" ? <ImportSpinner /> : null}
              {completed
                ? "Import complete"
                : `${busy ? "Importing" : "Paused"}: ${job.sourceName}`}
            </p>
            <p className="text-sm text-muted-foreground">
              {completed
                ? `Added ${count(job.addedFolders, "folder")} and ${pluralNote(job.addedNotes)}.`
                : `${job.processedFolders} of ${count(job.folders, "folder")} and ${job.processedNotes} of ${pluralNote(job.notes)} processed.`}
            </p>
            <Progress
              aria-label="HackMD import progress"
              max={Math.max(1, job.folders + job.notes)}
              value={
                completed
                  ? Math.max(1, job.folders + job.notes)
                  : job.processedFolders + job.processedNotes
              }
            />
            {job.unavailable > 0 ? (
              <p className="text-sm text-muted-foreground">
                {pluralNote(job.unavailable)} could not be read from HackMD or exceeded the import
                size limit.
              </p>
            ) : null}
            {completed && alreadyImported > 0 ? (
              <p className="text-sm text-muted-foreground">
                {pluralNote(alreadyImported)} already existed and{" "}
                {alreadyImported === 1 ? "was" : "were"} left unchanged.
              </p>
            ) : null}
            {!completed && !busy ? (
              <p className="text-sm text-muted-foreground">
                Progress is saved. Resume here or from workspace settings.
              </p>
            ) : null}
          </div>
          {!completed && !busy && !confirmEnd ? tokenInput : null}
          {!completed && confirmEnd ? (
            <p className="text-sm">
              End this import? Folders and notes already added will stay in the workspace.
            </p>
          ) : null}
        </div>
      ) : (
        <fieldset disabled={busy !== null} className="grid min-w-0 gap-4">
          {saved.length ? (
            <div className="grid gap-2 rounded-lg border p-3">
              <p className="font-medium">Pending imports</p>
              {saved.map((item) => (
                <div className="flex items-center justify-between gap-2" key={item.id}>
                  <p className="min-w-0 wrap-anywhere text-muted-foreground">{item.sourceName}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      reset()
                      setJob(item)
                    }}
                  >
                    Resume
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
          {savedError ? <p className="text-sm text-muted-foreground">{savedError}</p> : null}
          {!sources ? (
            tokenInput
          ) : (
            <>
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={`${id}-source`}>HackMD workspace</Label>
                  <Button type="button" variant="ghost" size="sm" onClick={reset}>
                    Change token
                  </Button>
                </div>
                <Select<string>
                  items={sourceOptions}
                  value={sourceId}
                  disabled={busy !== null}
                  onValueChange={(value) => {
                    if (value === null || value === sourceId) return
                    setSourceId(value)
                    setPreview(null)
                    setError("")
                  }}
                >
                  <SelectTrigger id={`${id}-source`} className="h-9 w-full min-w-0">
                    <SelectValue className="min-w-0" />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    {sourceOptions?.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {preview ? (
                <>
                  <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm">
                    Found {count(preview.folders, "folder")} and {pluralNote(preview.notes)}.
                    {"slug" in props
                      ? ` Existing content in ${props.workspaceName} won’t be changed.`
                      : ""}
                  </p>
                  {"setup" in props ? (
                    <WorkspaceSetupFields
                      value={props.setup}
                      onChange={props.onSetupChange}
                      disabled={busy !== null}
                    />
                  ) : null}
                  <div className="flex items-start gap-2">
                    <Checkbox
                      aria-labelledby={`${id}-member-read-label`}
                      aria-describedby={`${id}-member-read-description`}
                      className="mt-0.5"
                      checked={memberRead}
                      onCheckedChange={setMemberRead}
                    />
                    <div className="grid gap-1">
                      <Label id={`${id}-member-read-label`} htmlFor={`${id}-member-read`}>Let workspace members read and edit imported notes</Label>
                      <span id={`${id}-member-read-description`} className="text-xs text-muted-foreground">
                        Otherwise only you and workspace owners or admins can open them. Sharing
                        and publishing stay with note managers. Notes aren’t published.
                      </span>
                    </div>
                  </div>
                </>
              ) : null}
            </>
          )}
        </fieldset>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        {completed ? (
          <Button
            type="button"
            onClick={() => {
              if ("onNavigate" in props) props.onNavigate(`/w/${job.slug}`)
              else onClose()
            }}
          >
            {slug ? "Done" : "Open workspace"}
          </Button>
        ) : job ? (
          busy === "import" ? (
            <Button
              type="button"
              variant="outline"
              disabled={pausing}
              onClick={() => {
                stop.current = true
                setPausing(true)
              }}
            >
              {pausing ? "Pausing…" : "Pause"}
            </Button>
          ) : confirmEnd ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={busy !== null}
                onClick={() => setConfirmEnd(false)}
              >
                Keep import
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy !== null}
                onClick={() => end(job)}
              >
                {busy === "end" ? "Ending…" : "End import"}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                disabled={busy !== null}
                onClick={() => setConfirmEnd(true)}
              >
                End import
              </Button>
              {"onNavigate" in props ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => props.onNavigate(`/w/${job.slug}/settings`)}
                >
                  Workspace settings
                </Button>
              ) : null}
              <Button type="submit" disabled={busy !== null || !token.trim()}>
                Resume import
              </Button>
            </>
          )
        ) : (
          <Button type="submit" disabled={busy !== null || !token.trim()}>
            {busy ? <ImportSpinner /> : null}
            {busy
              ? pendingLabels[busy]
              : !sources
                ? "Connect"
                : !preview
                  ? "Preview import"
                  : slug
                    ? "Import into workspace"
                    : "Create and import"}
          </Button>
        )}
      </DialogFooter>
    </form>
  )
}
