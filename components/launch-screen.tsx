"use client"

import { useEffect, useRef } from "react"

import styles from "./launch-screen.module.css"

export function LaunchScreen() {
  const screen = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = screen.current
    if (!element) return
    const frame = requestAnimationFrame(() => {
      element.dataset.ready = "true"
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return <div ref={screen} className={styles.screen} aria-hidden="true" />
}
