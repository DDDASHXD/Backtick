import { NotificationSettings } from "@/components/notification-settings"
import { pushKeys } from "@/lib/server/push"
import { deviceSettings } from "@/lib/server/push-actions"

export default async function NotificationsPage() {
  const [keys, device] = await Promise.all([pushKeys(), deviceSettings()])
  return <NotificationSettings publicKey={keys.publicKey} device={device} />
}
