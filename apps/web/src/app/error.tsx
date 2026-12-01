'use client'

import React from 'react'

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}): React.JSX.Element {
  return (
    <div className="max-w-xl mx-auto px-4 py-16">
      <div className="instrument-surface p-6 space-y-4">
        <h2 className="text-lg font-bold text-ink">Komponen gagal dimuat</h2>
        <p className="text-sm text-ink-secondary">
          Terjadi kendala saat merender perhitungan ({error.message || 'kesalahan tak terduga'}). Muat ulang tampilan untuk melanjutkan sesi.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="min-h-[40px] px-4 py-2 rounded-control bg-accent text-accent-ink text-xs font-semibold hover:opacity-95 transition-opacity"
        >
          Muat Ulang
        </button>
      </div>
    </div>
  )
}
