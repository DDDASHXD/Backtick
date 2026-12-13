"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  openGitSyncUi,
  setGitSyncUiListener,
  type GitSyncUiEvent,
} from "@/lib/git-sync-bridge"
import { DEFAULT_COMMIT_MESSAGE } from "@/lib/git-sync-types"
import type { FolderRecord, NoteRecord } from "@/lib/types"
import {
  disconnectGithubAccount,
  getGithubStatus,
  listLinkedGithubBranches,
  listLinkedGithubFiles,
  listLinkedGithubRepos,
  patchFolderGitSettings,
  patchNoteGitSettings,
  removeFolderGitLink,
  removeNoteGitLink,
  resolveNoteConflict,
  runFolderGitPull,
  runFolderGitPush,
  runNoteGitPull,
  runNoteGitPush,
  saveFolderGitLink,
  saveNoteGitLink,
} from "@/lib/server/git-sync-actions"
import { createFolder } from "@/lib/server/mutations"

type RepoOption = {
  id: number
  fullName: string
  owner: string
  name: string
  private: boolean
  defaultBranch: string
}

type HostProps = {
  workspaceSlug: string
  folders: FolderRecord[]
  notes: NoteRecord[]
}

type DialogState =
  | { kind: "new-folder"; parentId: string | null }
  | { kind: "folder-link"; folderId: string; name: string }
  | { kind: "folder-settings"; folderId: string }
  | { kind: "note-link"; noteId: string }
  | { kind: "note-settings"; noteId: string }
  | { kind: "conflict"; noteId: string }
  | null

export const openGitSync = openGitSyncUi

export const GitSyncHost = ({ workspaceSlug, folders, notes }: HostProps) => {
  const [dialog, setDialog] = React.useState<DialogState>(null)
  const [status, setStatus] = React.useState<{
    configured: boolean
    connected: boolean
    login: string | null
  }>({ configured: false, connected: false, login: null })
  const [repos, setRepos] = React.useState<RepoOption[]>([])
  const [branches, setBranches] = React.useState<string[]>([])
  const [files, setFiles] = React.useState<string[]>([])
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")

  const [folderName, setFolderName] = React.useState("Untitled folder")
  const [syncWithRepo, setSyncWithRepo] = React.useState(false)
  const [owner, setOwner] = React.useState("")
  const [repo, setRepo] = React.useState("")
  const [branch, setBranch] = React.useState("main")
  const [pathPrefix, setPathPrefix] = React.useState("")
  const [filePath, setFilePath] = React.useState("")
  const [autoSync, setAutoSync] = React.useState(false)
  const [commitMessage, setCommitMessage] = React.useState(DEFAULT_COMMIT_MESSAGE)
  const [manualContent, setManualContent] = React.useState("")

  const refreshStatus = React.useEffectEvent(async () => {
    const next = await getGithubStatus()
    setStatus({
      configured: next.configured,
      connected: next.connected,
      login: next.login ?? null,
    })
  })

  React.useEffect(() => {
    void refreshStatus()
  }, [])

  const loadRepos = React.useEffectEvent(async () => {
    const result = await listLinkedGithubRepos()
    if (!result.ok) {
      setError(result.error)
      return
    }
    setRepos(result.repos)
  })

  const loadBranches = React.useEffectEvent(async (nextOwner: string, nextRepo: string) => {
    if (!nextOwner || !nextRepo) {
      setBranches([])
      return
    }
    const result = await listLinkedGithubBranches(nextOwner, nextRepo)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setBranches(result.branches.map((item) => item.name))
  })

  const loadFiles = React.useEffectEvent(
    async (nextOwner: string, nextRepo: string, nextBranch: string, prefix = "") => {
      if (!nextOwner || !nextRepo || !nextBranch) {
        setFiles([])
        return
      }
      const result = await listLinkedGithubFiles(nextOwner, nextRepo, nextBranch, prefix)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setFiles(result.files.map((file) => file.path))
    },
  )

  const resetLinkFields = (defaults?: {
    owner?: string
    repo?: string
    branch?: string
    pathPrefix?: string
    path?: string
    autoSync?: boolean
    commitMessageTemplate?: string
  }) => {
    setError("")
    setOwner(defaults?.owner ?? "")
    setRepo(defaults?.repo ?? "")
    setBranch(defaults?.branch ?? "main")
    setPathPrefix(defaults?.pathPrefix ?? "")
    setFilePath(defaults?.path ?? "")
    setAutoSync(defaults?.autoSync ?? false)
    setCommitMessage(defaults?.commitMessageTemplate ?? DEFAULT_COMMIT_MESSAGE)
  }

  React.useEffect(() => {
    setGitSyncUiListener((event) => {
      void handleEvent(event)
    })
    return () => setGitSyncUiListener(null)
  }, [])

  const handleEvent = React.useEffectEvent(async (event: GitSyncUiEvent) => {
    await refreshStatus()
    setError("")
    if (event.type === "new-folder") {
      setFolderName("Untitled folder")
      setSyncWithRepo(false)
      resetLinkFields()
      setDialog({ kind: "new-folder", parentId: event.parentId })
      return
    }
    if (event.type === "folder-settings") {
      const folder = folders.find((item) => item.id === event.folderId)
      if (!folder) {
        toast("Folder not found.")
        return
      }
      if (folder.gitSync) {
        resetLinkFields(folder.gitSync)
        setDialog({ kind: "folder-settings", folderId: folder.id })
        if (status.connected || (await getGithubStatus()).connected) {
          void loadRepos()
          void loadBranches(folder.gitSync.owner, folder.gitSync.repo)
        }
      } else {
        resetLinkFields()
        setDialog({ kind: "folder-link", folderId: folder.id, name: folder.name })
        if ((await getGithubStatus()).connected) void loadRepos()
      }
      return
    }
    if (event.type === "folder-push") {
      setBusy(true)
      const result = await runFolderGitPush(workspaceSlug, event.folderId)
      setBusy(false)
      if (!result.ok) toast(result.error)
      else toast("Pushed to GitHub.")
      return
    }
    if (event.type === "folder-pull") {
      setBusy(true)
      const result = await runFolderGitPull(workspaceSlug, event.folderId)
      setBusy(false)
      if (!result.ok) toast(result.error)
      else toast(`Pulled ${result.imported} new, updated ${result.updated}.`)
      return
    }
    if (event.type === "note-sync" || event.type === "note-settings") {
      const note = notes.find((item) => item.id === event.noteId)
      if (!note) {
        toast("Note not found.")
        return
      }
      if (note.gitSync && event.type === "note-settings") {
        resetLinkFields(note.gitSync)
        setDialog({ kind: "note-settings", noteId: note.id })
      } else if (note.gitSync) {
        resetLinkFields(note.gitSync)
        setDialog({ kind: "note-settings", noteId: note.id })
      } else {
        resetLinkFields()
        setDialog({ kind: "note-link", noteId: note.id })
        if ((await getGithubStatus()).connected) void loadRepos()
      }
      return
    }
    if (event.type === "note-push" || event.type === "note-pull") {
      setBusy(true)
      const result =
        event.type === "note-push"
          ? await runNoteGitPush(workspaceSlug, event.noteId)
          : await runNoteGitPull(workspaceSlug, event.noteId)
      setBusy(false)
      if (!result.ok) {
        const conflict =
          !result.ok &&
          "conflict" in result &&
          result.conflict &&
          typeof result.conflict === "object" &&
          "localContent" in result.conflict
            ? (result.conflict as { localContent: string })
            : null
        if (conflict) {
          setManualContent(conflict.localContent)
          setDialog({ kind: "conflict", noteId: event.noteId })
          toast(result.error)
        } else toast(result.error)
      } else toast(event.type === "note-push" ? "Pushed to GitHub." : "Pulled from GitHub.")
      return
    }
    if (event.type === "note-conflict") {
      const note = notes.find((item) => item.id === event.noteId)
      if (!note?.gitSync?.conflict) {
        toast("No conflict on this note.")
        return
      }
      setManualContent(note.gitSync.conflict.localContent)
      setDialog({ kind: "conflict", noteId: note.id })
    }
  })

  const connectHref = `/api/github/oauth/start?returnTo=${encodeURIComponent(
    typeof window !== "undefined" ? window.location.pathname : `/w/${workspaceSlug}`,
  )}`

  const selectRepo = (fullName: string) => {
    const match = repos.find((item) => item.fullName === fullName)
    if (!match) return
    setOwner(match.owner)
    setRepo(match.name)
    setBranch(match.defaultBranch)
    void loadBranches(match.owner, match.name)
  }

  const close = () => {
    if (busy) return
    setDialog(null)
    setError("")
  }

  const ensureConnected = () => {
    if (!status.configured) {
      setError("An admin must configure GitHub OAuth under Admin → GitHub.")
      return false
    }
    if (!status.connected) {
      setError("Connect your GitHub account to continue.")
      return false
    }
    return true
  }

  const submitNewFolder = async () => {
    setBusy(true)
    setError("")
    const created = await createFolder(
      workspaceSlug,
      dialog?.kind === "new-folder" ? dialog.parentId : null,
      folderName,
    )
    if (!created.ok) {
      setBusy(false)
      setError(created.error)
      return
    }
    if (syncWithRepo) {
      if (!ensureConnected()) {
        setBusy(false)
        setDialog({ kind: "folder-link", folderId: created.id, name: folderName })
        void loadRepos()
        return
      }
      const linked = await saveFolderGitLink(workspaceSlug, created.id, {
        owner,
        repo,
        branch,
        pathPrefix,
        autoSync,
        commitMessageTemplate: commitMessage,
        pullAfterLink: true,
      })
      setBusy(false)
      if (!linked.ok) {
        setError(linked.error)
        setDialog({ kind: "folder-link", folderId: created.id, name: folderName })
        return
      }
      if ("warning" in linked && linked.warning) toast(linked.warning)
      else toast("Folder created and synced with GitHub.")
      setDialog(null)
      return
    }
    setBusy(false)
    setDialog(null)
    toast("Folder created.")
  }

  const submitFolderLink = async (folderId: string) => {
    if (!ensureConnected()) return
    setBusy(true)
    const linked = await saveFolderGitLink(workspaceSlug, folderId, {
      owner,
      repo,
      branch,
      pathPrefix,
      autoSync,
      commitMessageTemplate: commitMessage,
      pullAfterLink: true,
    })
    setBusy(false)
    if (!linked.ok) {
      setError(linked.error)
      return
    }
    toast("Folder linked to GitHub.")
    setDialog(null)
  }

  const submitFolderSettings = async (folderId: string) => {
    setBusy(true)
    const result = await patchFolderGitSettings(workspaceSlug, folderId, {
      autoSync,
      commitMessageTemplate: commitMessage,
      branch,
      pathPrefix,
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast("Git sync settings saved.")
    setDialog(null)
  }

  const submitNoteLink = async (noteId: string) => {
    if (!ensureConnected()) return
    if (!filePath.trim()) {
      setError("Choose a file path.")
      return
    }
    setBusy(true)
    const result = await saveNoteGitLink(workspaceSlug, noteId, {
      owner,
      repo,
      branch,
      path: filePath,
      autoSync,
      commitMessageTemplate: commitMessage,
      populateFromRemote: true,
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast("Note linked to GitHub.")
    setDialog(null)
  }

  const submitNoteSettings = async (noteId: string) => {
    setBusy(true)
    const result = await patchNoteGitSettings(workspaceSlug, noteId, {
      autoSync,
      commitMessageTemplate: commitMessage,
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast("Git sync settings saved.")
    setDialog(null)
  }

  const conflictNote =
    dialog?.kind === "conflict" ? notes.find((note) => note.id === dialog.noteId) : null

  React.useEffect(() => {
    if (!dialog) return
    if (
      (dialog.kind === "folder-link" ||
        dialog.kind === "folder-settings" ||
        dialog.kind === "note-link" ||
        dialog.kind === "new-folder") &&
      status.connected &&
      repos.length === 0
    ) {
      void loadRepos()
    }
  }, [dialog, status.connected, repos.length])

  React.useEffect(() => {
    if (!owner || !repo) return
    void loadBranches(owner, repo)
  }, [owner, repo])

  React.useEffect(() => {
    if (dialog?.kind !== "note-link" || !owner || !repo || !branch) return
    void loadFiles(owner, repo, branch, pathPrefix)
  }, [dialog?.kind, owner, repo, branch, pathPrefix])

  const repoPicker = (
    <div className="grid gap-3">
      {!status.configured ? (
        <p className="text-sm text-muted-foreground">
          An instance admin must configure a GitHub OAuth App under Admin → GitHub.
        </p>
      ) : !status.connected ? (
        <div className="flex flex-wrap items-center gap-2">
          <a href={connectHref} className={cn(buttonVariants())}>
            Connect GitHub
          </a>
          <p className="text-sm text-muted-foreground">Authorize access to select a repository.</p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Connected as <span className="font-medium text-foreground">{status.login}</span>.{" "}
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => {
              void disconnectGithubAccount().then(() => {
                void refreshStatus()
                setRepos([])
              })
            }}
          >
            Disconnect
          </button>
        </p>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="git-repo">Repository</Label>
        <select
          id="git-repo"
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={owner && repo ? `${owner}/${repo}` : ""}
          disabled={!status.connected || busy}
          onChange={(event) => selectRepo(event.target.value)}
        >
          <option value="">Select a repository</option>
          {repos.map((item) => (
            <option key={item.id} value={item.fullName}>
              {item.fullName}
              {item.private ? " (private)" : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="git-branch">Branch</Label>
        <select
          id="git-branch"
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={branch}
          disabled={!status.connected || busy || !repo}
          onChange={(event) => setBranch(event.target.value)}
        >
          {branches.length === 0 ? <option value={branch}>{branch}</option> : null}
          {branches.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )

  const syncOptions = (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Auto commit / push / pull</p>
          <p className="text-xs text-muted-foreground">
            Pull when opening and push after saves. Deletes are never mirrored.
          </p>
        </div>
        <Switch checked={autoSync} onCheckedChange={setAutoSync} disabled={busy} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="git-commit-message">Commit message</Label>
        <Input
          id="git-commit-message"
          value={commitMessage}
          onChange={(event) => setCommitMessage(event.target.value)}
          disabled={busy}
          placeholder={DEFAULT_COMMIT_MESSAGE}
        />
        <p className="text-xs text-muted-foreground">
          Placeholders: {"{{path}}"}, {"{{title}}"}, {"{{repo}}"}, {"{{branch}}"}, {"{{date}}"}
        </p>
      </div>
    </div>
  )

  return (
    <>
      <Dialog
        open={dialog?.kind === "new-folder"}
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <DialogContent className="max-h-[min(40rem,90dvh)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
            <DialogDescription>
              Create a folder. Optionally sync its text files with a GitHub repository.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label htmlFor="new-folder-name">Name</Label>
              <Input
                id="new-folder-name"
                value={folderName}
                onChange={(event) => setFolderName(event.target.value)}
                disabled={busy}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={syncWithRepo}
                onCheckedChange={(value) => {
                  setSyncWithRepo(value === true)
                  if (value === true && status.connected) void loadRepos()
                }}
                disabled={busy}
              />
              Sync with repo
            </label>
            {syncWithRepo ? (
              <>
                {repoPicker}
                <div className="grid gap-1.5">
                  <Label htmlFor="git-path-prefix">Subdirectory (optional)</Label>
                  <Input
                    id="git-path-prefix"
                    value={pathPrefix}
                    onChange={(event) => setPathPrefix(event.target.value)}
                    placeholder="docs"
                    disabled={busy || !status.connected}
                  />
                </div>
                {syncOptions}
              </>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void submitNewFolder()} disabled={busy}>
              {busy ? "Creating…" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog?.kind === "folder-link" || dialog?.kind === "folder-settings"}
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <DialogContent className="max-h-[min(40rem,90dvh)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {dialog?.kind === "folder-settings" ? "Git sync settings" : "Sync folder with GitHub"}
            </DialogTitle>
            <DialogDescription>
              Map this folder to a repository branch and optional subdirectory. Only text files are
              synced. Deletes are not mirrored.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            {repoPicker}
            <div className="grid gap-1.5">
              <Label htmlFor="folder-path-prefix">Subdirectory (optional)</Label>
              <Input
                id="folder-path-prefix"
                value={pathPrefix}
                onChange={(event) => setPathPrefix(event.target.value)}
                placeholder="docs"
                disabled={busy || !status.connected}
              />
            </div>
            {syncOptions}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter className="flex-wrap gap-2">
            {dialog?.kind === "folder-settings" ? (
              <Button
                type="button"
                variant="outline"
                className="text-destructive"
                disabled={busy}
                onClick={() => {
                  void removeFolderGitLink(workspaceSlug, dialog.folderId).then((result) => {
                    if (!result.ok) setError(result.error)
                    else {
                      toast("Git sync removed from folder.")
                      setDialog(null)
                    }
                  })
                }}
              >
                Unlink
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!dialog) return
                if (dialog.kind === "folder-link") void submitFolderLink(dialog.folderId)
                else if (dialog.kind === "folder-settings")
                  void submitFolderSettings(dialog.folderId)
              }}
            >
              {busy ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog?.kind === "note-link" || dialog?.kind === "note-settings"}
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <DialogContent className="max-h-[min(40rem,90dvh)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {dialog?.kind === "note-settings" ? "Git sync settings" : "Sync with Git"}
            </DialogTitle>
            <DialogDescription>
              Link this note to a file in a GitHub repository. Linking can populate the note from
              the remote file.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            {dialog?.kind === "note-link" ? (
              <>
                {repoPicker}
                <div className="grid gap-1.5">
                  <Label htmlFor="note-path-filter">Filter by subdirectory</Label>
                  <Input
                    id="note-path-filter"
                    value={pathPrefix}
                    onChange={(event) => setPathPrefix(event.target.value)}
                    placeholder="optional path prefix"
                    disabled={busy || !status.connected}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="note-file-path">File</Label>
                  <select
                    id="note-file-path"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={filePath}
                    disabled={busy || !status.connected || !repo}
                    onChange={(event) => setFilePath(event.target.value)}
                  >
                    <option value="">Select a file</option>
                    {files.map((path) => (
                      <option key={path} value={path}>
                        {path}
                      </option>
                    ))}
                  </select>
                  <Input
                    className="mt-2"
                    value={filePath}
                    onChange={(event) => setFilePath(event.target.value)}
                    placeholder="or type a path like docs/readme.md"
                    disabled={busy || !status.connected}
                  />
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {owner}/{repo}@{branch}:{filePath}
              </p>
            )}
            {syncOptions}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter className="flex-wrap gap-2">
            {dialog?.kind === "note-settings" ? (
              <Button
                type="button"
                variant="outline"
                className="text-destructive"
                disabled={busy}
                onClick={() => {
                  void removeNoteGitLink(workspaceSlug, dialog.noteId).then((result) => {
                    if (!result.ok) setError(result.error)
                    else {
                      toast("Git sync removed from note.")
                      setDialog(null)
                    }
                  })
                }}
              >
                Unlink
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!dialog) return
                if (dialog.kind === "note-link") void submitNoteLink(dialog.noteId)
                else if (dialog.kind === "note-settings") void submitNoteSettings(dialog.noteId)
              }}
            >
              {busy ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog?.kind === "conflict"}
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <DialogContent className="max-h-[min(44rem,92dvh)] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Resolve Git conflict</DialogTitle>
            <DialogDescription>
              Local and remote copies differ. Keep one side or edit a merged version.
            </DialogDescription>
          </DialogHeader>
          {conflictNote?.gitSync?.conflict ? (
            <div className="grid gap-4 py-2">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label>Local</Label>
                  <Textarea
                    readOnly
                    value={conflictNote.gitSync.conflict.localContent}
                    className="min-h-40 font-mono text-xs"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Remote</Label>
                  <Textarea
                    readOnly
                    value={conflictNote.gitSync.conflict.remoteContent}
                    className="min-h-40 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="conflict-manual">Merged result</Label>
                <Textarea
                  id="conflict-manual"
                  value={manualContent}
                  onChange={(event) => setManualContent(event.target.value)}
                  className="min-h-40 font-mono text-xs"
                  disabled={busy}
                />
              </div>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter className="flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || !conflictNote}
              onClick={() => {
                if (!conflictNote) return
                setBusy(true)
                void resolveNoteConflict(workspaceSlug, conflictNote.id, { mode: "local" }).then(
                  (result) => {
                    setBusy(false)
                    if (!result.ok) setError(result.error)
                    else {
                      toast("Kept local version.")
                      setDialog(null)
                    }
                  },
                )
              }}
            >
              Keep local
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || !conflictNote}
              onClick={() => {
                if (!conflictNote) return
                setBusy(true)
                void resolveNoteConflict(workspaceSlug, conflictNote.id, { mode: "remote" }).then(
                  (result) => {
                    setBusy(false)
                    if (!result.ok) setError(result.error)
                    else {
                      toast("Kept remote version.")
                      setDialog(null)
                    }
                  },
                )
              }}
            >
              Keep remote
            </Button>
            <Button
              type="button"
              disabled={busy || !conflictNote}
              onClick={() => {
                if (!conflictNote) return
                setBusy(true)
                void resolveNoteConflict(workspaceSlug, conflictNote.id, {
                  mode: "manual",
                  content: manualContent,
                }).then((result) => {
                  setBusy(false)
                  if (!result.ok) setError(result.error)
                  else {
                    toast("Conflict resolved.")
                    setDialog(null)
                  }
                })
              }}
            >
              Save merge
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
