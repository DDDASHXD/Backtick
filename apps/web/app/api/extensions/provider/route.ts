import { getDb } from "@/lib/db"
import { load } from "@/lib/plugins/packages"
import { plugins, safe } from "@/lib/plugins/store"
export async function GET() {
  if (!safe()) {
    const choice = await (
      await getDb()
    )
      .collection("extensionChoices")
      .findOne({ scope: "instance", name: "collaboration" })
    if (choice?.plugin) {
      const p = await (
        await plugins()
      ).findOne({
        _id: choice.plugin,
        enabled: true,
        "m.replaces": "collaboration",
      })
      if (p)
        return Response.json({ client: (await load(p.hash)).client, id: p._id })
    }
  }
  return Response.json(null)
}
