export type GitSyncConflict = {
  localContent: string
  remoteContent: string
  remoteSha: string
  detectedAt: string
}

export type NoteGitSync = {
  owner: string
  repo: string
  branch: string
  path: string
  autoSync: boolean
  commitMessageTemplate: string
  remoteSha: string | null
  lastSyncedAt: string | null
  lastError: string | null
  conflict: GitSyncConflict | null
  /** When set, this note participates in a folder sync tree. */
  fromFolder: boolean
}

export type FolderGitSync = {
  owner: string
  repo: string
  branch: string
  /** Repo subdirectory to sync into; empty string means repo root. */
  pathPrefix: string
  autoSync: boolean
  commitMessageTemplate: string
  lastSyncedAt: string | null
  lastCommitSha: string | null
  lastError: string | null
  status: "idle" | "syncing" | "error" | "conflict"
}

export const DEFAULT_COMMIT_MESSAGE = "Update {{path}} from Backtick"

export const TEXT_FILE_EXTENSIONS = new Set([
  ".md",
  ".markdown",
  ".mdx",
  ".txt",
  ".text",
  ".rst",
  ".org",
  ".csv",
  ".tsv",
  ".json",
  ".yaml",
  ".yml",
  ".toml",
  ".xml",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".less",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".mjs",
  ".cjs",
  ".py",
  ".rb",
  ".go",
  ".rs",
  ".java",
  ".kt",
  ".sh",
  ".bash",
  ".zsh",
  ".fish",
  ".env",
  ".gitignore",
  ".dockerignore",
  ".editorconfig",
  ".svg",
  ".graphql",
  ".gql",
  ".sql",
  ".vue",
  ".svelte",
  ".ini",
  ".cfg",
  ".conf",
  ".properties",
  ".lock",
  ".npmrc",
  ".nvmrc",
])

const EXTENSIONLESS_TEXT = new Set([
  "readme",
  "license",
  "licence",
  "copying",
  "authors",
  "contributors",
  "changelog",
  "changes",
  "history",
  "makefile",
  "dockerfile",
  "procfile",
  "gemfile",
  "rakefile",
  "vagrantfile",
])

export const isTextGitPath = (path: string) => {
  const base = path.split("/").pop() ?? path
  const dot = base.lastIndexOf(".")
  if (dot <= 0) return EXTENSIONLESS_TEXT.has(base.toLowerCase())
  return TEXT_FILE_EXTENSIONS.has(base.slice(dot).toLowerCase())
}

export const renderCommitMessage = (
  template: string,
  vars: { path?: string; title?: string; repo?: string; branch?: string },
) => {
  const source = template.trim() || DEFAULT_COMMIT_MESSAGE
  return source
    .replaceAll("{{path}}", vars.path ?? "")
    .replaceAll("{{title}}", vars.title ?? "")
    .replaceAll("{{repo}}", vars.repo ?? "")
    .replaceAll("{{branch}}", vars.branch ?? "")
    .replaceAll("{{date}}", new Date().toISOString().slice(0, 10))
}

export const joinGitPath = (...parts: (string | null | undefined)[]) =>
  parts
    .flatMap((part) => (part ?? "").split("/"))
    .map((part) => part.trim())
    .filter(Boolean)
    .join("/")

export const slugifyGitFilename = (title: string) => {
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
  return cleaned || "untitled"
}
