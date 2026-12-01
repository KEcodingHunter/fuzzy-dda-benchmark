'use client'

import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  evaluatePointInstant,
  evaluateSliceInstant,
  fetchPythonInfer,
} from '../lib/fuzzy-client'
import { buildShareUrl, readUrlState } from '../lib/url-state'
import type { ActiveTab, InferPointResponse, MethodKey, TelemetryInputState } from '../types'
import { MethodComparison } from './MethodComparison'
import { RuleAndMathPanel } from './RuleAndMathPanel'
import { SegmentedControl, type SegmentedOption } from './SegmentedControl'
import { SliceAndAggChart } from './SliceAndAggChart'
import { SurfaceExplorer } from './SurfaceExplorer'
import { TelemetryControls } from './TelemetryControls'
import { WaveSimulator } from './WaveSimulator'

gsap.registerPlugin(useGSAP)

const NAV_OPTIONS: ReadonlyArray<SegmentedOption<ActiveTab>> = [
  { value: 'sandbox', label: 'Studio Kalkulator', shortLabel: 'Studio' },
  { value: 'surface', label: 'Permukaan 2D/3D', shortLabel: '2D & 3D' },
  { value: 'waves', label: 'Simulasi Wave', shortLabel: 'Simulasi' },
]

export function DDAWorkbench(): React.JSX.Element {
  const [input, setInput] = useState<TelemetryInputState>({ hp: 35, acc: 68, baseDamage: 20 })
  const [activeTab, setActiveTab] = useState<ActiveTab>('sandbox')
  const [focusedMethod, setFocusedMethod] = useState<MethodKey | null>(null)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [copied, setCopied] = useState<boolean>(false)
  const [apiResult, setApiResult] = useState<InferPointResponse | null>(null)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLElement | null>(null)
  const themeIconRef = useRef<HTMLSpanElement | null>(null)
  const copyBtnRef = useRef<HTMLButtonElement | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const initialEntranceDone = useRef<boolean>(false)

  // Hydrate initial state from shareable URL query params
  useEffect(() => {
    const parsed = readUrlState(window.location.search)
    setInput({ hp: parsed.hp, acc: parsed.acc, baseDamage: parsed.baseDamage })
    setActiveTab(parsed.tab)
    if (parsed.scrollToRules) {
      window.setTimeout(() => {
        document.getElementById('panel-aturan')?.scrollIntoView({ behavior: 'smooth' })
      }, 120)
    }
  }, [])

  // Orchestrated studio focal entrance (runs once, respects prefers-reduced-motion)
  useGSAP(
    () => {
      if (initialEntranceDone.current) return
      initialEntranceDone.current = true

      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'expo.out' } })
        tl.fromTo(
          '[data-studio-header]',
          { y: -10, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.45, clearProps: 'transform,opacity,visibility' },
        ).fromTo(
          '[data-studio-panel]',
          { y: 14, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.52,
            stagger: 0.055,
            clearProps: 'transform,opacity,visibility',
          },
          '-=0.28',
        )
      })
    },
    { scope: rootRef },
  )

  // Continuity transition when switching studio views
  const { contextSafe } = useGSAP(() => {}, { scope: rootRef })

  const switchTab = contextSafe((nextTab: ActiveTab) => {
    if (nextTab === activeTab) return
    setActiveTab(nextTab)

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (!prefersReduced && stageRef.current) {
      gsap.fromTo(
        stageRef.current,
        { autoAlpha: 0.32, y: 8 },
        { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power3.out', clearProps: 'transform' },
      )
    }
  })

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

  const toggleTheme = contextSafe((): void => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.setAttribute('data-theme', next)

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (!prefersReduced && themeIconRef.current) {
      gsap.fromTo(
        themeIconRef.current,
        { rotation: -40, scale: 0.82 },
        { rotation: 0, scale: 1, duration: 0.35, ease: 'back.out(1.6)' },
      )
    }
  })

  const copyShareLink = contextSafe(async (): Promise<void> => {
    const url = buildShareUrl(input, activeTab)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!prefersReduced && copyBtnRef.current) {
        gsap.fromTo(
          copyBtnRef.current,
          { scale: 0.96 },
          { scale: 1, duration: 0.24, ease: 'power2.out' },
        )
      }

      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked fallback
    }
  })

  const jumpToSandboxPoint = useCallback(
    (hp: number, acc: number) => {
      setInput((prev) => ({ ...prev, hp, acc }))
      switchTab('sandbox')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [switchTab],
  )

  return (
    <div ref={rootRef} className="min-h-dvh flex flex-col pb-24 sm:pb-10">
      {/* Precision Studio Header */}
      <header
        data-studio-header
        className="sticky top-0 z-30 bg-panel/85 backdrop-blur-md border-b border-line"
      >
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand Emblem & Title */}
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-9 h-9 rounded-[10px] bg-recess border border-line-strong flex items-center justify-center shrink-0 shadow-insetWell"
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
                <path
                  d="M3.5 17.5L8.5 9.5L13.5 14.5L20.5 6.5"
                  stroke="var(--accent-action)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="8.5" cy="9.5" r="2" fill="var(--method-mamdani)" />
                <circle cx="13.5" cy="14.5" r="2" fill="var(--method-tsukamoto)" />
                <circle cx="20.5" cy="6.5" r="2" fill="var(--method-sugeno)" />
              </svg>
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-[17px] font-bold text-ink leading-tight truncate">
                  Fuzzy DDA Lab
                </h1>
                <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded bg-recess border border-line text-[11px] font-mono text-ink-muted tabular-nums">
                  100×101 Grid
                </span>
              </div>
              <p className="text-xs text-ink-muted hidden md:block truncate">
                Mamdani · Tsukamoto · Sugeno Orde-Nol
              </p>
            </div>
          </div>

          {/* Desktop & Tablet Sliding Segmented Navigation */}
          <nav aria-label="Menu Studio" className="hidden sm:block w-[430px] md:w-[490px] shrink-0">
            <SegmentedControl
              options={NAV_OPTIONS}
              value={activeTab}
              onChange={switchTab}
              ariaLabel="Pilih ruang kerja"
              size="sm"
              variant="accent"
            />
          </nav>

          {/* Right Status & Utility Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="hidden lg:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-control bg-recess border border-line text-xs font-mono text-ink-secondary tabular-nums"
              title="Mesin inferensi aktif"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  displayResult.source === 'python-api' ? 'bg-zone-easy' : 'bg-mamdani'
                }`}
              />
              {displayResult.source === 'python-api'
                ? `FastAPI · ${displayResult.methods.Mamdani.latency_us.toFixed(0)}µs`
                : 'Lokal · 0ms'}
            </span>

            <button
              ref={copyBtnRef}
              type="button"
              onClick={copyShareLink}
              className={`min-h-[38px] px-3 py-1.5 rounded-control border text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                copied
                  ? 'bg-accent/15 border-accent text-ink font-semibold'
                  : 'bg-recess border-line text-ink-secondary hover:text-ink hover:border-line-strong'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                {copied ? (
                  <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                ) : (
                  <>
                    <path
                      d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}
              </svg>
              <span>{copied ? 'Tersalin' : 'Bagikan'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="min-h-[38px] min-w-[38px] p-2 rounded-control bg-recess border border-line text-ink-secondary hover:text-ink hover:border-line-strong flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span ref={themeIconRef} className="inline-flex items-center justify-center">
                {theme === 'dark' ? (
                  <svg
                    viewBox="0 0 24 24"
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
                  </svg>
                )}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Stage */}
      <main
        id="main-content"
        ref={stageRef}
        className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-6 space-y-6"
      >
        {activeTab === 'sandbox' && (
          <>
            {/* Asymmetric 12-Col Workbench: Vernier Controls (5) + Live Readout & Curve Stage (7) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div data-studio-panel className="lg:col-span-5 lg:sticky lg:top-20">
                <TelemetryControls
                  input={input}
                  result={displayResult}
                  onChange={updateInput}
                />
              </div>

              <div className="lg:col-span-7 space-y-5">
                <div data-studio-panel>
                  <MethodComparison
                    result={displayResult}
                    focusedMethod={focusedMethod}
                    onSelectMethod={(m) =>
                      setFocusedMethod((prev) => (prev === m ? null : m))
                    }
                  />
                </div>

                <div data-studio-panel>
                  <SliceAndAggChart
                    result={displayResult}
                    sliceData={sliceData}
                    focusedMethod={focusedMethod}
                    onSelectAcc={(acc) => updateInput({ acc })}
                  />
                </div>
              </div>
            </div>

            {/* Unified 3x3 Rule Firing Matrix & Exact Defuzzification Proof */}
            <div id="panel-aturan" data-studio-panel className="scroll-mt-20">
              <RuleAndMathPanel result={displayResult} />
            </div>
          </>
        )}

        {activeTab === 'surface' && (
          <SurfaceExplorer
            currentHp={input.hp}
            currentAcc={input.acc}
            theme={theme}
            onSelectPoint={jumpToSandboxPoint}
          />
        )}

        {activeTab === 'waves' && (
          <WaveSimulator
            baseDamage={input.baseDamage}
            onChangeBaseDamage={(dmg) => updateInput({ baseDamage: dmg })}
            onInspectStep={jumpToSandboxPoint}
          />
        )}
      </main>

      {/* Mobile Ergonomic Bottom Bar (<640px) */}
      <nav
        aria-label="Navigasi Bawah"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-panel/92 backdrop-blur-md border-t border-line px-3 py-2"
      >
        <SegmentedControl
          options={NAV_OPTIONS}
          value={activeTab}
          onChange={switchTab}
          ariaLabel="Menu bawah"
          size="md"
          variant="accent"
        />
      </nav>
    </div>
  )
}
