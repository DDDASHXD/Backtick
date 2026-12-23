import { build } from "esbuild"
import { mkdirSync } from "node:fs"
import { spawnSync } from "node:child_process"

mkdirSync("dist", { recursive: true })
await import("node:fs/promises").then(async ({ readFile, writeFile }) => {
  const source = await readFile(new URL("../shared/src/manifest.ts", import.meta.url), "utf8")
  await writeFile(new URL("./manifest.ts", import.meta.url), `// Generated from @backtick/shared. Do not edit by hand.\n${source}`)
})

const tsc = spawnSync(
  "pnpm",
  ["exec", "tsc", "-p", "tsconfig.json", "--emitDeclarationOnly", "--outDir", "dist"],
  { stdio: "inherit" },
)
if (tsc.status) process.exit(tsc.status ?? 1)

await build({
  entryPoints: ["index.ts", "manifest.ts", "ui.tsx"],
  outdir: "dist",
  bundle: true,
  format: "esm",
  platform: "neutral",
  jsx: "automatic",
  external: [
    "react",
    "react-dom",
    "react/jsx-runtime",
    "yjs",
    "y-protocols",
    "zod",
    "@base-ui/react",
    "@hugeicons/react",
    "class-variance-authority",
    "cmdk",
    "sonner",
  ],
})
