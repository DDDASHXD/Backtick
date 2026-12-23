import { isTextGitPath } from "@/lib/git-sync-types"

const API = "https://api.github.com"
const HEADERS = {
  Accept: "application/vnd.github+json",
  "User-Agent": "backtick",
  "X-GitHub-Api-Version": "2022-11-28",
} as const

export type GithubRepo = {
  id: number
  full_name: string
  name: string
  owner: { login: string }
  private: boolean
  default_branch: string
  description: string | null
}

export type GithubBranch = {
  name: string
  commit: { sha: string }
}

export type GithubTreeEntry = {
  path: string
  mode: string
  type: "blob" | "tree" | "commit"
  sha: string
  size?: number
}

export type GithubFileContent = {
  path: string
  sha: string
  content: string
  encoding: string
}

type GithubErrorBody = {
  message?: string
  documentation_url?: string
}

const githubFetch = async <T>(
  accessToken: string,
  path: string,
  init?: RequestInit,
): Promise<T> => {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      ...HEADERS,
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  })
  if (response.status === 204) return undefined as T
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = body as GithubErrorBody
    throw new Error(error.message || `GitHub API error (${response.status}).`)
  }
  return body as T
}

export const listGithubRepos = async (accessToken: string, page = 1) => {
  const repos = await githubFetch<GithubRepo[]>(
    accessToken,
    `/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member&page=${page}`,
  )
  return repos
}

export const listGithubBranches = async (
  accessToken: string,
  owner: string,
  repo: string,
) =>
  githubFetch<GithubBranch[]>(
    accessToken,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`,
  )

export const getGithubBranch = async (
  accessToken: string,
  owner: string,
  repo: string,
  branch: string,
) =>
  githubFetch<GithubBranch>(
    accessToken,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches/${encodeURIComponent(branch)}`,
  )

export const getGithubTree = async (
  accessToken: string,
  owner: string,
  repo: string,
  treeSha: string,
) => {
  const result = await githubFetch<{ tree: GithubTreeEntry[]; truncated: boolean }>(
    accessToken,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(treeSha)}?recursive=1`,
  )
  return result
}

export const listTextFilesUnderPrefix = async (
  accessToken: string,
  owner: string,
  repo: string,
  branch: string,
  pathPrefix: string,
) => {
  const ref = await getGithubBranch(accessToken, owner, repo, branch)
  const tree = await getGithubTree(accessToken, owner, repo, ref.commit.sha)
  const prefix = pathPrefix.replace(/^\/+|\/+$/g, "")
  const files = tree.tree.filter((entry) => {
    if (entry.type !== "blob") return false
    if (!isTextGitPath(entry.path)) return false
    if (!prefix) return true
    return entry.path === prefix || entry.path.startsWith(`${prefix}/`)
  })
  return { commitSha: ref.commit.sha, truncated: tree.truncated, files }
}

export const getGithubFile = async (
  accessToken: string,
  owner: string,
  repo: string,
  path: string,
  ref: string,
) => {
  try {
    const file = await githubFetch<GithubFileContent>(
      accessToken,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path
        .split("/")
        .map(encodeURIComponent)
        .join("/")}?ref=${encodeURIComponent(ref)}`,
    )
    if (Array.isArray(file)) throw new Error("Path points to a directory, not a file.")
    const content =
      file.encoding === "base64"
        ? Buffer.from(file.content.replace(/\n/g, ""), "base64").toString("utf8")
        : file.content
    return { path: file.path, sha: file.sha, content }
  } catch (error) {
    if (error instanceof Error && /Not Found/i.test(error.message)) return null
    throw error
  }
}

const createBlob = async (accessToken: string, owner: string, repo: string, content: string) => {
  const blob = await githubFetch<{ sha: string }>(
    accessToken,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, encoding: "utf-8" }),
    },
  )
  return blob.sha
}

export const commitGithubFiles = async (input: {
  accessToken: string
  owner: string
  repo: string
  branch: string
  message: string
  files: { path: string; content: string }[]
}) => {
  if (input.files.length === 0) return null

  const branch = await getGithubBranch(
    input.accessToken,
    input.owner,
    input.repo,
    input.branch,
  )
  const baseCommit = await githubFetch<{ sha: string; tree: { sha: string } }>(
    input.accessToken,
    `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/git/commits/${branch.commit.sha}`,
  )

  const treeItems = await Promise.all(
    input.files.map(async (file) => ({
      path: file.path,
      mode: "100644" as const,
      type: "blob" as const,
      sha: await createBlob(input.accessToken, input.owner, input.repo, file.content),
    })),
  )

  const tree = await githubFetch<{ sha: string }>(
    input.accessToken,
    `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/git/trees`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        base_tree: baseCommit.tree.sha,
        tree: treeItems,
      }),
    },
  )

  const commit = await githubFetch<{ sha: string }>(
    input.accessToken,
    `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/git/commits`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: input.message,
        tree: tree.sha,
        parents: [baseCommit.sha],
      }),
    },
  )

  await githubFetch(
    input.accessToken,
    `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/git/refs/heads/${encodeURIComponent(input.branch)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sha: commit.sha }),
    },
  )

  return { commitSha: commit.sha, baseSha: baseCommit.sha }
}

export const createOrUpdateSingleFile = async (input: {
  accessToken: string
  owner: string
  repo: string
  branch: string
  path: string
  content: string
  message: string
  sha?: string | null
}) => {
  const body: Record<string, unknown> = {
    message: input.message,
    content: Buffer.from(input.content, "utf8").toString("base64"),
    branch: input.branch,
  }
  if (input.sha) body.sha = input.sha

  const result = await githubFetch<{
    content: { sha: string; path: string }
    commit: { sha: string }
  }>(
    input.accessToken,
    `/repos/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/contents/${input.path
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  )
  return {
    path: result.content.path,
    blobSha: result.content.sha,
    commitSha: result.commit.sha,
  }
}
