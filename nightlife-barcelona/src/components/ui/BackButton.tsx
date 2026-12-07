"use client"

import { useRouter } from "next/navigation"
import { usePagePath } from "../../lib/pagePath"

export default function BackButton() {
  const router = useRouter()
  const pathname = usePagePath()

  const hideOn = ["/", "/login", "/signup", "/map", "/events", "/clubs", "/essentials"]
  
  if (hideOn.includes(pathname)) return null
  if (pathname.startsWith("/event/")) return null
  if (pathname.startsWith("/essentials/")) return null
  if (pathname.startsWith("/club-event/")) return null

  return (
    <div className="sticky top-20 z-[9999] pointer-events-none">
      <div className="relative max-w-7xl mx-auto px-4">
        <button
          onClick={() => router.back()}
          className="pointer-events-auto absolute top-3 left-4 flex items-center gap-2 rounded-full border border-white/10 bg-black/80 px-4 py-2.5 text-sm font-medium text-white backdrop-blur-xl transition hover:bg-white/10"
        >
          ← Back
        </button>
      </div>
    </div>
  )
}