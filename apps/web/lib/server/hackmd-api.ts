import {
  hackmdNoteFolder,
  isSourceId,
  orderHackmdFolders,
  type HackmdFolder,
  type HackmdSource,
} from "../hackmd-import"

const api = "https://api.hackmd.io/v1"

export class HackmdError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

export const hackmdToken = (value: unknown) => {
  const token = typeof value === "string" ? value.trim() : ""
  if (!token || token.length > 1024 || !/^[\x21-\x7e]+$/.test(token)) {
    throw new HackmdError("Enter a valid HackMD API token.")
  }
  return token
}

const asObject = (value: unknown): Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new HackmdError("HackMD returned unexpected data. Try again.")
  }
  return value as Record<string, unknown>
}

const asList = (value: unknown) => {
  if (!Array.isArray(value)) throw new HackmdError("HackMD returned an unexpected list. Try again.")
  return value.map(asObject)
}

const asId = (value: unknown) => {
  if (!isSourceId(value)) throw new HackmdError("HackMD returned an invalid item ID.")
  return value
}

const asName = (value: unknown, fallback: string) =>
  (typeof value === "string" ? value.trim() : "").slice(0, 120) || fallback

const get = async (token: string, path: string): Promise<unknown> => {
  let response: Response
  try {
    response = await fetch(`${api}${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new HackmdError("Could not reach HackMD. Try again.")
  }
  if (!response.ok) {
    const status = response.status
    if (status === 401)
      throw new HackmdError("HackMD rejected the API token. Check it and try again.", status)
    if (status === 403 || status === 404)
      throw new HackmdError("This HackMD item is unavailable to your account.", status)
    if (status === 429) {
      const retry = response.headers.get("retry-after")
      const reset = response.headers.get("x-ratelimit-userreset")
      const timestamp =
        (retry && !/^\d+$/.test(retry) ? Date.parse(retry) : 0) ||
        (reset && /^\d+$/.test(reset) ? Number(reset) * 1000 : 0)
      const minutes =
        retry && /^\d+$/.test(retry)
          ? Math.ceil(Number(retry) / 60)
          : Math.ceil((timestamp - Date.now()) / 60_000)
      throw new HackmdError(
        `HackMD’s API limit was reached. ${
          minutes > 0 && minutes <= 60
            ? `Try again in about ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`
            : "Check your remaining quota in HackMD’s API settings before trying again."
        }`,
        status,
      )
    }
    throw new HackmdError("HackMD could not complete the request. Try again.", status)
  }
  try {
    return await response.json()
  } catch {
    throw new HackmdError("HackMD returned an unreadable response. Try again.")
  }
}

type Account = {
  id: string
  sources: (HackmdSource & { apiPath: string })[]
}

export const getHackmdAccount = async (token: string): Promise<Account> => {
  const profile = asObject(await get(token, "/me"))
  return {
    id: asId(profile.id),
    sources: [
      {
        id: "personal",
        kind: "personal",
        name: asName(profile.name, "Personal workspace"),
        apiPath: "",
      },
      ...asList(profile.teams ?? profile.Teams).map((team) => {
        const path = team.path
        if (
          typeof path !== "string" ||
          !path ||
          path === "." ||
          path === ".." ||
          path.length > 160
        ) {
          throw new HackmdError("HackMD returned an invalid team address.")
        }
        return {
          id: `team-${asId(team.id)}`,
          kind: "team" as const,
          name: asName(team.name, path),
          apiPath: `/teams/${encodeURIComponent(path)}`,
        }
      }),
    ],
  }
}

export const getHackmdSource = (account: Account, sourceId: unknown) => {
  const source = account.sources.find((item) => item.id === sourceId)
  if (!source) throw new HackmdError("That workspace is unavailable to this HackMD account.")
  return source
}

export const getHackmdInventory = async (token: string, apiPath: string) => {
  const [folderData, noteData] = await Promise.all([
    get(token, `${apiPath}/folders`),
    get(token, `${apiPath}/notes`),
  ])
  const { folders, depths } = orderHackmdFolders(
    asList(folderData).map((folder): HackmdFolder => ({
      id: asId(folder.id),
      name: asName(folder.name, "Untitled folder"),
      parentFolderId: folder.parentFolderId === null ? null : asId(folder.parentFolderId),
      createdAt: typeof folder.createdAt === "number" ? folder.createdAt : undefined,
      updatedAt: typeof folder.updatedAt === "number" ? folder.updatedAt : undefined,
    })),
  )
  const seen = new Set<string>()
  const notes = asList(noteData).map((note) => {
    const id = asId(note.id)
    if (seen.has(id)) throw new HackmdError("HackMD returned duplicate notes.")
    seen.add(id)
    const folderId = hackmdNoteFolder(note.folderPaths, depths)
    return folderId === undefined ? { id } : { id, folderId }
  })
  return { folders, notes }
}

export const getHackmdNote = async (token: string, apiPath: string, id: string) => {
  const note = asObject(await get(token, `${apiPath}/notes/${encodeURIComponent(id)}`))
  if (note.id !== id || typeof note.content !== "string" || !Array.isArray(note.tags)) {
    throw new HackmdError("HackMD returned an incomplete note. Try again.")
  }
  if (Buffer.byteLength(note.content, "utf8") > 8_000_000) {
    throw new HackmdError("A HackMD note is too large to import.", 413)
  }
  return {
    title: typeof note.title === "string" ? note.title : "",
    content: note.content,
    tags: [...new Set(note.tags.filter((tag): tag is string => typeof tag === "string"))],
    createdAt: note.createdAt,
    updatedAt: note.lastChangedAt,
    folderPaths: note.folderPaths,
  }
}
