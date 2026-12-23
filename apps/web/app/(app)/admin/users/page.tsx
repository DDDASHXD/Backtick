import { redirect } from "next/navigation"

import { AdminPanel } from "@/components/admin-panel"
import { getAdminUsers } from "@/lib/server/queries"

const AdminUsersPage = async () => {
  const data = await getAdminUsers()
  if (!data) redirect("/settings")
  return <AdminPanel {...data} />
}

export default AdminUsersPage
