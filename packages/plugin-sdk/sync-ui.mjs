import ts from "typescript"
import { mkdirSync, writeFileSync } from "node:fs"
import { join, basename, dirname, resolve } from "node:path"

// Emit the host's public props without shipping any component implementations.
const root = resolve(process.argv[2] || join(import.meta.dirname, "../../apps/web"))
const config = ts.readConfigFile(join(root, "tsconfig.json"), ts.sys.readFile)
const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
const entry = join(root, "lib/plugins/host-ui.ts")
const program = ts.createProgram([entry], {
  ...options,
  typeRoots: [join(root, "node_modules/@types"), join(root, "../../node_modules/@types")],
  noEmit: false,
  incremental: false,
  declaration: true,
  emitDeclarationOnly: true,
  noEmitOnError: false,
})
const sources = new Set(program.getSourceFile(entry).statements
  .filter(ts.isExportDeclaration)
  .map(node => node.moduleSpecifier?.text)
  .filter(specifier => specifier?.startsWith("."))
  .map(specifier => resolve(dirname(entry), specifier) + ".d.ts"))
const result = program.emit(undefined, (file, text) => {
  if (
    file !== entry.replace(/\.ts$/, ".d.ts") &&
    !sources.has(file)
  )
    return
  const path = file.endsWith("/host-ui.d.ts")
    ? "host-ui/index.d.ts"
    : "host-ui/" + basename(file)
  mkdirSync("host-ui", { recursive: true })
  writeFileSync(
    path,
    text.replace(/"(?:@|\.\.\/\.\.)\/components\/(?:ui\/)?([\w-]+)"/g, '"./$1.js"')
      .replace(/"@backtick\/ui(?:\/[\w-]+)?"/g, '"./ui.js"')
      .replace(/"(?:@\/lib|\.\.)\/workspace-notes"/g, '"./workspace-notes.js"')
      .replace('"@/lib/server/store"', '"@backticknotes/plugin-sdk"')
      .replace(/"(?:@\/lib|\.)\/types"/g, '"@backticknotes/plugin-sdk"')
      .replace(/"@backtick\/shared\/types"/g, '"@backticknotes/plugin-sdk"')
      .replace('import type { CollabPeer } from "@/lib/collab/provider"', 'import type { Peer as CollabPeer } from "@backticknotes/plugin-sdk"')
      .replace(/"\.\.?\/([\w-]+)"/g, '"./$1.js"'),
  )
})
if (result.emitSkipped)
  throw Error(
    ts.formatDiagnostics(result.diagnostics, ts.createCompilerHost(options)),
  )
