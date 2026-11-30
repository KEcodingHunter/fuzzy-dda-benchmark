'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  evaluatePointInstant,
  evaluateSliceInstant,
  fetchPythonInfer,
} from '../lib/fuzzy-client'
import { buildShareUrl, readUrlState } from '../lib/url-state'
import type { ActiveTab, InferPointResponse, TelemetryInputState } from '../types'
import { MethodComparison } from './MethodComparison'
import { RuleAndMathPanel } from './RuleAndMathPanel'
import { SliceAndAggChart } from './SliceAndAggChart'
import { SurfaceExplorer } from './SurfaceExplorer'
import { TelemetryControls } from './TelemetryControls'
import { WaveSimulator } from './WaveSimulator'

const NAV_ITEMS: ReadonlyArray<{ id: ActiveTab; label: string; shortLabel: string }> = [
  { id: 'sandbox', label: 'Kalkulator DDA', shortLabel: 'Kalkulator' },
  { id: 'surface', label: 'Permukaan 2D & 3D', shortLabel: '2D & 3D' },
  { id: 'rules', label: 'Aturan & Rumus', shortLabel: 'Rumus' },
  { id: 'waves', label: 'Simulasi Gelombang', shortLabel: 'Gelombang' },
]

export function DDAWorkbench(): React.JSX.Element {
  const [input, setInput] = useState<TelemetryInputState>({ hp: 35, acc: 68, baseDamage: 20 })
  const [activeTab, setActiveTab] = useState<ActiveTab>('sandbox')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [copied, setCopied] = useState<boolean>(false)
  const [apiResult, setApiResult] = useState<InferPointResponse | null>(null)

  const abortRef = useRef<AbortController | null>(null)

  // Hydrate initial state from shareable URL query params
  useEffect(() => {
    const parsed = readUrlState(window.location.search)
    setInput({ hp: parsed.hp, acc: parsed.acc, baseDamage: parsed.baseDamage })
    setActiveTab(parsed.tab)
  }, [])

  // Instant 0ms calculation + debounced Python FastAPI verification
  const instantResult = useMemo(
    () => evaluatePointInstant(input.hp, input.acc, input.baseDamage),
    [input.hp, input.acc, input.baseDamage],
  )

  const sliceData = useMemo(() => evaluateSliceInstant(input.hp), [input.hp])

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      const remote = await fetchPythonInfer(input.hp, input.acc, input.baseDamage, ctrl.signal)
      if (remote && !ctrl.signal.aborted) {
        setApiResult(remote)
      }
    }, 110)

    const nextUrl = buildShareUrl(input, activeTab)
    window.history.replaceState(null, '', nextUrl)

    return () => window.clearTimeout(timer)
  }, [input, activeTab])

  const displayResult: InferPointResponse =
    apiResult &&
    apiResult.inputs.hp === instantResult.inputs.hp &&
    apiResult.inputs.acc === instantResult.inputs.acc &&
    apiResult.inputs.base_damage === instantResult.inputs.base_damage
      ? apiResult
      : instantResult

  const updateInput = useCallback((patch: Partial<TelemetryInputState>) => {
    setInput((prev) => ({ ...prev, ...patch }))
  }, [])

  const toggleTheme = (): void => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.setAttribute('data-theme', next)
  }

  const copyShareLink = async (): Promise<void> => {
    const url = buildShareUrl(input, activeTab)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked fallback
    }
  }

  const jumpToSandboxPoint = useCallback((hp: number, acc: number) => {
    setInput((prev) => ({ ...prev, hp, acc }))
    setActiveTab('sandbox')
  }, [])

  return (
    <div className="min-h-dvh flex flex-col pb-20 sm:pb-8">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-panel/95 backdrop-blur border-b border-line">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-8 h-8 rounded-lg bg-elevated border border-line-strong flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-mamdani" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M3 17l5-5 4 4 9-9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div className="truncate">
              <h1 className="text-base sm:text-lg font-bold text-ink leading-tight truncate">
                Fuzzy DDA Lab
              </h1>
              <p className="text-xs text-ink-muted hidden md:block truncate">
                Mamdani · Tsukamoto · Sugeno Orde-Nol
              </p>
            </div>
          </div>

          {/* Desktop & Tablet Navigation */}
          <nav aria-label="Menu Utama" className="hidden sm:flex items-center gap-1 bg-recess border border-line rounded-control p-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[36px] px-3 py-1 rounded text-xs font-medium transition-colors ${
                  activeTab === item.id
                    ? 'bg-accent text-accent-ink font-semibold'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Actions: Engine Status, Permalink Copy, Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-recess border border-line text-xs font-mono text-ink-muted tabular-nums"
              title="Status mesin komputasi"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  displayResult.source === 'python-api' ? 'bg-zone-easy' : 'bg-mamdani'
                }`}
              />
              {displayResult.source === 'python-api'
                ? `Python API · ${displayResult.methods.Mamdani.latency_us.toFixed(0)}µs`
                : 'Mode Instan'}
            </span>

            <button
              type="button"
              onClick={copyShareLink}
              className="min-h-[38px] px-3 py-1.5 rounded-control bg-recess border border-line text-xs font-medium text-ink hover:border-accent transition-colors"
            >
              {copied ? 'Tautan Tersalin' : 'Salin Tautan'}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="min-h-[38px] min-w-[38px] p-2 rounded-control bg-recess border border-line text-ink hover:border-accent flex items-center justify-center"
            >
              {theme === 'dark' ? (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main id="main-content" className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {activeTab === 'sandbox' && (
          <>
            <TelemetryControls
              input={input}
              fuzzification={displayResult.fuzzification}
              onChange={updateInput}
            />
            <MethodComparison result={displayResult} />
            <SliceAndAggChart
              result={displayResult}
              sliceData={sliceData}
              onSelectAcc={(acc) => updateInput({ acc })}
            />
          </>
        )}

        {activeTab === 'surface' && (
          <SurfaceExplorer
            currentHp={input.hp}
            currentAcc={input.acc}
            onSelectPoint={jumpToSandboxPoint}
          />
        )}

        {activeTab === 'rules' && (
          <>
            <TelemetryControls
              input={input}
              fuzzification={displayResult.fuzzification}
              onChange={updateInput}
            />
            <RuleAndMathPanel result={displayResult} />
          </>
        )}

        {activeTab === 'waves' && (
          <WaveSimulator baseDamage={input.baseDamage} onInspectStep={jumpToSandboxPoint} />
        )}
      </main>

      {/* Mobile Cross-Platform Bottom Navigation Bar (<640px) */}
      <nav
        aria-label="Navigasi Bawah"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-panel/95 backdrop-blur border-t border-line grid grid-cols-4 px-2 py-1.5"
      >
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`min-h-[44px] rounded-control text-xs font-medium flex items-center justify-center transition-colors ${
              activeTab === item.id
                ? 'bg-accent text-accent-ink font-semibold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {item.shortLabel}
          </button>
        ))}
      </nav>
    </div>
  )
}
