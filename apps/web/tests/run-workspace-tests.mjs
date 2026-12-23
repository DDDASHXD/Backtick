import { spawnSync } from "node:child_process"
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL("../", import.meta.url))
const args = process.argv.slice(2)
if (args.length > 1 || (args.length === 1 && args[0] !== "--mongo")) {
  console.error("Usage: node tests/run-workspace-tests.mjs [--mongo]")
  process.exit(1)
}

const files = readdirSync(new URL("./", import.meta.url))
  .filter((name) => /\.test\.tsx?$/.test(name))
  .filter(
    (name) => args[0] === "--mongo" || !/\.integration\.test\.tsx?$/.test(name),
  )
  .sort()

const output = realpathSync(
  mkdtempSync(join(tmpdir(), "backtick-workspace-tests-")),
)
const run = (args) => {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    stdio: "inherit",
  })
  if (result.error) throw result.error
  return result.status ?? 1
}

try {
  // Keep the emitted ESM outside the checkout while using its installed packages.
  writeFileSync(join(output, "package.json"), '{"type":"module"}')
  const modules = [
    join(root, "node_modules"),
    join(root, "../..", "node_modules"),
  ].find((dir) => existsSync(dir))
  if (!modules) throw Error("Missing node_modules for workspace tests")
  symlinkSync(modules, join(output, "node_modules"), "junction")
  const compiled = run([
    require.resolve("typescript/bin/tsc"),
    "--project",
    "tests/tsconfig.json",
    "--outDir",
    output,
  ])
  const loader = new URL("./workspace-test-loader.mjs", import.meta.url).href
  const outputUrl = pathToFileURL(`${output}${sep}`).href
  const register = `import { register } from "node:module";
    register(${JSON.stringify(loader)}, { data: ${JSON.stringify(outputUrl)} });`
  process.exitCode =
    compiled ||
    run([
      "--import",
      `data:text/javascript,${encodeURIComponent(register)}`,
      "--test",
      ...files.map((name) =>
        join(output, "tests", name.replace(/\.tsx?$/, ".js")),
      ),
    ])
} finally {
  rmSync(output, { recursive: true, force: true })
}
