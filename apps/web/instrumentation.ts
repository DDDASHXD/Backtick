export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { prepare, initialize } = await import("./lib/plugins/boot")
    if (!process.env.BACKTICK_PREPARED) await prepare()
    const ready = await initialize("web")
    await ready?.()
    const { startInstanceStats } = await import("./lib/server/instance-stats")
    startInstanceStats()
  }
}
