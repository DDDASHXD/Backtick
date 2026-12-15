"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  SettingsPage,
  SettingsGroup,
  SettingsSwitch,
} from "@/components/settings-layout"
import { pushTopics, type PushTopic } from "@/lib/push"
import { useExperimentals } from "./experimentals"
import { saveDevice } from "@/lib/server/push-actions"

const all = Object.keys(pushTopics) as PushTopic[]
export function NotificationSettings({
  publicKey,
  device,
}: {
  publicKey: string
  device: { endpoint: string; topics: PushTopic[] } | null
}) {
  const { todos } = useExperimentals()
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null
  )
  const [topics, setTopics] = useState(device?.topics ?? all)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  useEffect(() => {
    let active = true
    async function prepare() {
      if (!window.isSecureContext)
        return setMessage("Open Backtick over HTTPS to enable notifications.")
      if (!(
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
      ))
        return setMessage("Push notifications are unavailable in this browser.")
      if (Notification.permission === "denied")
        return setMessage(
          "Allow notifications in your browser or device settings, then reload this page."
        )
      await navigator.serviceWorker.register("/sw.js")
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (!active) return
      setRegistration(reg)
      if (
        sub &&
        sub.endpoint === device?.endpoint &&
        Notification.permission === "granted"
      )
        setSubscription(sub)
    }
    prepare().catch(() => {
      if (active)
        setMessage("Could not start notifications. Reload to try again.")
    })
    return () => {
      active = false
    }
  }, [device?.endpoint])

  async function change(enabled: boolean, next = topics) {
    if (!registration || busy) return
    setBusy(true)
    setMessage("")
    let failure = "Backtick couldn’t turn off push notifications. Try again."
    try {
      if (!enabled) {
        if (!(await saveDevice(null))) throw new Error()
        setSubscription(null)
        failure =
          "Backtick stopped sending alerts, but the browser couldn’t remove its subscription."
        await subscription?.unsubscribe()
        return
      }
      failure =
        "The browser couldn’t request notification permission. Check this site’s notification settings."
      if (
        Notification.permission !== "granted" &&
        (await Notification.requestPermission()) !== "granted"
      ) {
        setMessage(
          "Allow notifications in your browser or device settings to continue."
        )
        return
      }
      failure =
        "Permission is granted, but the browser couldn’t register for background push. Try again or use a browser with Web Push support. Your Backtick inbox still works."
      const sub =
        subscription ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        }))
      const keys = sub.toJSON().keys
      if (!keys?.auth || !keys.p256dh) {
        setMessage(
          "The browser didn’t provide the encryption keys needed for push notifications."
        )
        return
      }
      failure =
        "Backtick couldn’t save this device’s push settings. Check your connection and try again."
      if (
        !(await saveDevice({
          endpoint: sub.endpoint,
          keys: { auth: keys.auth, p256dh: keys.p256dh },
          topics: next,
        }))
      ) {
        setMessage(
          "Backtick couldn’t verify this push subscription. Reload and try again."
        )
        return
      }
      setTopics(next)
      setSubscription(sub)
    } catch {
      setMessage(
        Notification.permission === "denied"
          ? "Allow notifications in your browser or device settings to continue."
          : failure
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <SettingsPage
      title="Notifications"
      description="Choose which alerts to receive on this device."
    >
      <SettingsGroup
        title="Push notifications"
        description="On iPhone or iPad, use Share → Add to Home Screen in Safari, then open Backtick from the Home Screen."
      >
        <SettingsSwitch
          title="Enable on this device"
          description="Alerts can show workspace and item names on your lock screen. Signing out stops delivery."
          checked={!!subscription}
          disabled={busy || !registration}
          onCheckedChange={(value) => void change(value)}
        />
        {message && (
          <p role="status" className="mt-2 text-sm text-muted-foreground">
            {message}
          </p>
        )}
      </SettingsGroup>
      <SettingsGroup
        title="Push alerts on this device"
        description="Note and folder activity alerts only apply to workspaces where you’re an admin or owner."
        footer={
          <Link className="text-sm underline" href="/notifications">
            Open inbox
          </Link>
        }
      >
        {all
          .filter((topic) => topic !== "reminders" || todos)
          .map((topic) => (
            <SettingsSwitch
              key={topic}
              title={pushTopics[topic]}
              checked={topics.includes(topic)}
              disabled={!subscription || busy}
              onCheckedChange={(value) =>
                void change(
                  true,
                  value ? [...topics, topic] : topics.filter((t) => t !== topic)
                )
              }
            />
          ))}
      </SettingsGroup>
    </SettingsPage>
  )
}
