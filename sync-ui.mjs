import ts from "typescript"
import { mkdirSync, writeFileSync } from "node:fs"
import { join, basename, dirname, resolve } from "node:path"

// Emit the host's public props without shipping any component implementations.
const root = resolve(process.argv[2])
const config = ts.readConfigFile(join(root, "tsconfig.json"), ts.sys.readFile)
const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
const entry = join(root, "lib/plugins/host-ui.ts")
const program = ts.createProgram([entry], {
  ...options,
  noEmit: false,
  incremental: false,
  declaration: true,
  emitDeclarationOnly: true,
  noEmitOnError: true,
})
const result = program.emit(undefined, (file, text) => {
  if (
    file !== entry.replace(/\.ts$/, ".d.ts") &&
    dirname(file) !== join(root, "components/ui")
  )
    return
  const path = file.endsWith("/host-ui.d.ts")
    ? "host-ui/index.d.ts"
    : "host-ui/" + basename(file)
  mkdirSync("host-ui", { recursive: true })
  writeFileSync(
    path,
    text.replace(/"(?:@|\.\.\/\.\.)\/components\/ui\/([\w-]+)"/g, '"./$1.js"'),
  )
})
if (result.emitSkipped)
  throw Error(
    ts.formatDiagnostics(result.diagnostics, ts.createCompilerHost(options)),
  )
