import React from 'react'

export default function Loading(): React.JSX.Element {
  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-10 space-y-5">
      <div className="instrument-surface p-6 flex items-center gap-3">
        <span className="w-2.5 h-2.5 rounded-full bg-accent animate-pulse" />
        <span className="font-mono text-sm text-ink-secondary">
          Menyiapkan ruang kalibrasi Fuzzy DDA…
        </span>
      </div>
    </div>
  )
}
