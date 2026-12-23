import Link from "next/link"

const NotFound = () => {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-8">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-sm text-muted-foreground">That documentation page does not exist.</p>
      <Link href="/docs" className="text-sm underline">
        Back to docs
      </Link>
    </main>
  )
}

export default NotFound
