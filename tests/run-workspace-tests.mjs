import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"

const require = createRequire(import.meta.url)
const output = mkdtempSync(join(tmpdir(), "whackmd-workspace-tests-"))
const run = (args) => {
  const result = spawnSync(process.execPath, args, { stdio: "inherit" })
  if (result.error) throw result.error
  return result.status ?? 1
}

try {
  const compiled = run([
    require.resolve("typescript/bin/tsc"),
    "--target",
    "es2023",
    "--module",
    "commonjs",
    "--esModuleInterop",
    "--strict",
    "--skipLibCheck",
    "--outDir",
    output,
    "tests/workspace-import.test.ts",
    "tests/quick-note.test.ts",
    "tests/workspace-notes.test.ts",
    "tests/appearance.test.ts",
  ])
  process.exitCode = compiled || run([
    "--test",
    join(output, "tests/workspace-import.test.js"),
    join(output, "tests/quick-note.test.js"),
    join(output, "tests/workspace-notes.test.js"),
    join(output, "tests/appearance.test.js"),
  ])
} finally {
  rmSync(output, { recursive: true, force: true })
}
