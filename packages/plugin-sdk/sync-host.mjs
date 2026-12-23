// Refresh the SDK's portable host surface after changing Backtick exports.
import ts from "typescript"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const appRoot = process.argv[2] || join(import.meta.dirname, "../../apps/web")
const read = (file) =>
  readFileSync(join(appRoot, "lib", file + ".ts"), "utf8")
const types = ["git-sync-types", "types", "actions/types"].map((file) => {
  const source = ts.createSourceFile(
    file + ".ts",
    read(file),
    ts.ScriptTarget.Latest,
  )
  return source.statements
    .filter(ts.isTypeAliasDeclaration)
    .map((node) => node.getText(source))
    .join("\n")
})
const patch = ts.createSourceFile(
  "store.ts",
  read("server/store"),
  ts.ScriptTarget.Latest,
)
types.push(
  patch.statements
    .find(
      (node) =>
        ts.isTypeAliasDeclaration(node) && node.name.text === "NotePatch",
    )
    .getText(patch),
)
const root = appRoot
const config = ts.parseJsonConfigFileContent(
  ts.readConfigFile(join(root, "tsconfig.json"), ts.sys.readFile).config,
  ts.sys,
  root,
)
const sources = ["server/store", "server/queries", "server/mutations"]
const program = ts.createProgram(
  sources.map((file) => join(root, "lib", file + ".ts")),
  config.options,
)
const checker = program.getTypeChecker()
const include = (file, names) => {
  const source = ts.createSourceFile(
    file + ".ts",
    read(file),
    ts.ScriptTarget.Latest,
  )
  for (const node of source.statements)
    if (ts.isTypeAliasDeclaration(node) && names.includes(node.name.text))
      types.push(node.getText(source))
}
include("workspace-setup", ["WorkspaceSetup", "WorkspaceInviteDraft"])
include("server/queries", ["PublicResolution"])
include("db", [
  "MembershipDoc",
  "WorkspaceDoc",
  "NoteDoc",
  "FolderDoc",
  "PublicationDoc",
])
include("folder-site", ["FolderSiteSettings"])
include("server/api-tokens", ["PublicApiToken"])
include("server/webhooks", ["PublicWebhook", "PublicWebhookDelivery"])
types.push(`
export interface ObjectId { toString():string; toHexString():string; equals(other:unknown):boolean }
type WithId<T> = T & {_id:ObjectId}
type Binary = {value():Uint8Array}
type UserDoc = { _id:ObjectId; name:string; email:string; role:AppRole; [key:string]:unknown }
type IdentityImageDoc = {id:ObjectId}
type PersonalAppearance = Record<string,unknown>
type ParsedImage = unknown
type ApiTokenScope = string
type WebhookEventType = string
`)
function contracts(file) {
  const source = program.getSourceFile(join(root, "lib", file + ".ts"))
  const signatures = []
  for (const symbol of checker.getExportsOfModule(
    checker.getSymbolAtLocation(source),
  )) {
    const fn = checker
      .getTypeOfSymbolAtLocation(symbol, source)
      .getCallSignatures()[0]
    if (!fn) continue
    const signature = checker.signatureToString(
      fn,
      source,
      ts.TypeFormatFlags.NoTruncation |
        ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope |
        ts.TypeFormatFlags.WriteArrowStyleSignature,
      ts.SignatureKind.Call,
    )
    if (signature.includes("import("))
      throw Error("Non-portable signature: " + symbol.name)
    signatures.push("    " + symbol.name + ": " + signature)
  }
  return signatures.join("\n")
}
// Preserve parameter names and portable annotations. Internal Node, database and
// Next types stay loose so browser extensions need no host build dependencies.
const portable = new Set(
  [...types.join("\n").matchAll(/type (\w+) =/g)].map((m) => m[1]),
)
portable.add("FormData")
function signature(fn, source) {
  if (!fn || !(ts.isArrowFunction(fn) || ts.isFunctionDeclaration(fn)))
    return "any"
  const parameters = fn.parameters.map((param, i) => {
    if (param.dotDotDotToken) return "...args: any[]"
    const name = ts.isIdentifier(param.name) ? param.name.text : "arg" + i
    const optional = param.questionToken || param.initializer ? "?" : ""
    let type = param.type?.getText(source) ?? "any"
    if (
      /\b[A-Z]\w*/g.test(type) &&
      type.match(/\b[A-Z]\w*/g).some((word) => !portable.has(word))
    )
      type = "any"
    return name + optional + ": " + type
  })
  const async = fn.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)
  return (
    "(" + parameters.join(", ") + ") => " + (async ? "Promise<any>" : "any")
  )
}
const modules = {
  mutations: "server/mutations",
  editor: "editor-bridge",
  actions: "actions/registry",
  queries: "server/queries",
  store: "server/store",
  session: "server/session",
  permissions: "permissions",
  database: "db",
  auth: "server/request-user",
}
const surfaces = Object.entries(modules).map(([name, file]) => {
  const source = ts.createSourceFile(
    file + ".ts",
    read(file),
    ts.ScriptTarget.Latest,
  )
  if (sources.includes(file))
    return "  " + name + ": {\n" + contracts(file) + "\n  }"
  const names = new Map()
  for (const node of source.statements) {
    if (!node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
      continue
    if (ts.isFunctionDeclaration(node))
      names.set(node.name.text, signature(node, source))
    if (ts.isVariableStatement(node))
      for (const d of node.declarationList.declarations)
        names.set(d.name.getText(source), signature(d.initializer, source))
  }
  return (
    "  " +
    name +
    ": {\n" +
    [...names].map(([key, type]) => "    " + key + ": " + type).join("\n") +
    "\n  }"
  )
})
writeFileSync(
  "host.ts",
  "// Generated by sync-host.mjs from Backtick.\n" +
    types.join("\n") +
    "\nexport type HostModules = {\n" +
    surfaces.join("\n") +
    "\n}\n",
)
