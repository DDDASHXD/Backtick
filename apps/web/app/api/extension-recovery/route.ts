import { cookies } from "next/headers"
import { SESSION_COOKIE } from "@/lib/cookie"
import { resolveUser } from "@/lib/server/session"
import { admin, adminInput, plugins, safe } from "@/lib/plugins/store"
import { host } from "@/lib/plugins/native-server"
import { getDb } from "@/lib/db"
async function allowed() {
  return (
    (await resolveUser((await cookies()).get(SESSION_COOKIE)?.value))?.role ===
    "admin"
  )
}
export async function GET() {
  if (!(await allowed())) return new Response(null, { status: 403 })
  const list = await (await plugins()).find().toArray()
  const html = list
    .map(
      (p) =>
        `<form method="post"><h2>${p.m.id} · ${p.m.version}</h2><p>${p.enabled ? "Enabled" : "Disabled"}</p><input type="hidden" name="id" value="${p.m.id}"><input type="hidden" name="hash" value="${p.hash}"><button name="op" value="disable">Disable</button> ${p.previous ? '<button name="op" value="rollback">Roll back and disable</button>' : ""}</form>`,
    )
    .join("")
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>Extension recovery</title><h1>Extension recovery</h1><p>Safe mode is ${safe() ? "on" : "off"}. Restart the instance after recovery. Rolling back code does not restore data.</p>${html || "No extensions installed."}`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'none'; form-action 'self'; frame-ancestors 'none'",
      },
    },
  )
}
export async function POST(req: Request) {
  if (!(await allowed()) || req.headers.get("sec-fetch-site") !== "same-origin")
    return new Response(null, { status: 403 })
  const q = adminInput.parse(Object.fromEntries(await req.formData()))
  if (!q.id || !["disable", "rollback"].includes(q.op))
    return new Response(null, { status: 400 })
  await admin(q, true)
  await (
    await plugins()
  ).updateOne({ _id: q.id }, { $unset: { pending: 1, pendingHash: 1 } })
  await (
    await getDb()
  )
    .collection("extensionChoices")
    .deleteMany({ $or: [{ plugin: q.id }, { pending: q.id }] })
  await host.refresh()
  return new Response(null, {
    status: 303,
    headers: { Location: "/api/extension-recovery" },
  })
}
