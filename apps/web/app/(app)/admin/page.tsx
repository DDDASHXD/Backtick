import { redirect } from "next/navigation"

import { AdminOverview } from "@/components/admin-overview"
import { getAdminOverview } from "@/lib/server/queries"

const AdminPage = async () => {
  const data = await getAdminOverview()
  if (!data) redirect("/settings")
  return <AdminOverview {...data} />
}

export default AdminPage
