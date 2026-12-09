import { redirect } from "next/navigation"

import { StorageSettings } from "@/components/storage-settings"
import { readImageUploadLimit, readInstanceStorage } from "@/lib/db"
import { s3SettingsView } from "@/lib/server/s3-config"
import { getRenderUser } from "@/lib/server/session"

const AdminStoragePage = async () => {
  const user = await getRenderUser()
  if (user?.role !== "admin") redirect("/settings")
  const [storage, limitMb] = await Promise.all([readInstanceStorage(), readImageUploadLimit()])
  return <StorageSettings settings={s3SettingsView(storage)} limitMb={limitMb} />
}

export default AdminStoragePage
