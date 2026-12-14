import { NotificationSettings } from "@/components/notification-settings"
import { getRenderUser } from "@/lib/server/session"
import { pushKeys } from "@/lib/server/push"
import { deviceSettings } from "@/lib/server/push-actions"

export default async function NotificationsPage() {
  const [keys, device, user] = await Promise.all([pushKeys(), deviceSettings(), getRenderUser()])
  return <NotificationSettings remindersEnabled={user?.remindersEnabled !== false} publicKey={keys.publicKey} device={device} />
}
