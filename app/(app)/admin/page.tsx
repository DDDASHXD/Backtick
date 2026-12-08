import { redirect } from "next/navigation"

import { AdminPanel } from "@/components/admin-panel"
import { getAdminData } from "@/lib/server/queries"

const AdminPage = async () => {
  const data = await getAdminData()
  if (!data) redirect("/")
  return (
    <AdminPanel
      counts={data.counts}
      people={data.people}
      invites={data.invites}
      currentUserId={data.currentUserId}
      registrationAllowed={data.registrationAllowed}
    />
  )
}

export default AdminPage
