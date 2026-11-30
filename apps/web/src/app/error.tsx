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
      <div className="bg-panel border border-line rounded-panel p-6 space-y-3">
        <h2 className="text-base font-semibold text-ink">Halaman gagal memuat perhitungan</h2>
        <p className="text-sm text-ink-secondary">
          Terjadi gangguan saat merender komponen ({error.message || 'kesalahan tak terduga'}). Muat ulang tampilan untuk memulihkan sesi.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="min-h-[40px] px-4 py-2 rounded-control bg-accent text-accent-ink text-xs font-semibold"
        >
          Muat Ulang Komponen
        </button>
      </div>
    </div>
  )
}
