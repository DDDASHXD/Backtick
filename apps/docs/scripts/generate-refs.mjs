import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const docsRoot = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(docsRoot, "../../..")

const readIfExists = async (file) => {
  try {
    return await readFile(file, "utf8")
  } catch {
    return ""
  }
}

const fence = (code) => "```ts\n" + code.trim() + "\n```\n"

const collectDeclarations = async (dir) => {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await collectDeclarations(full)))
    else if (entry.name.endsWith(".d.ts")) files.push(full)
  }
  return files.sort()
}

const writePage = async (relative, title, description, body) => {
  const file = path.join(docsRoot, "..", "content/docs", relative)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(
    file,
    `---\ntitle: ${title}\ndescription: ${description}\n---\n\n${body}`,
  )
}

const uiDir = path.join(repoRoot, "packages/ui/dist")
const sdkDist = path.join(repoRoot, "packages/plugin-sdk/dist")
const hostUi = path.join(repoRoot, "packages/plugin-sdk/host-ui")

const uiFiles = await collectDeclarations(uiDir)
const uiSections = []
for (const file of uiFiles) {
  const name = path.relative(uiDir, file)
  uiSections.push(`## \`${name}\``, "", fence(await readFile(file, "utf8")))
}
await writePage(
  "ui/reference.mdx",
  "UI TypeScript reference",
  "Generated TypeScript declarations for @backtick/ui.",
  ["These declarations are generated from `@backtick/ui`.", "", ...uiSections].join("\n"),
)

const sdkFiles = [
  path.join(sdkDist, "index.d.ts"),
  path.join(sdkDist, "host.d.ts"),
  path.join(sdkDist, "manifest.d.ts"),
  path.join(sdkDist, "ui.d.ts"),
]
const sdkSections = ["These declarations are generated from `@backticknotes/plugin-sdk`.", ""]
for (const file of sdkFiles) {
  const text = await readIfExists(file)
  if (!text) continue
  sdkSections.push(`## \`${path.basename(file)}\``, "", fence(text))
}
const hostUiIndex = await readIfExists(path.join(hostUi, "index.d.ts"))
if (hostUiIndex) {
  sdkSections.push("## `host-ui/index.d.ts`", "", fence(hostUiIndex))
}
await writePage(
  "sdk/reference.mdx",
  "SDK TypeScript reference",
  "Generated TypeScript declarations for @backticknotes/plugin-sdk.",
  sdkSections.join("\n"),
)
