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

function syncThemeColorMeta(nextTheme: 'dark' | 'light'): void {
  const color = nextTheme === 'light' ? '#F4F1EA' : '#14161A'
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  meta.content = color
}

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

  // Hydrate initial state from shareable URL query params & persisted theme
  useEffect(() => {
    const parsed = readUrlState(window.location.search)
    setInput({ hp: parsed.hp, acc: parsed.acc, baseDamage: parsed.baseDamage })
    setActiveTab(parsed.tab)

    const currentAttr = document.documentElement.getAttribute('data-theme')
    if (currentAttr === 'light' || currentAttr === 'dark') {
      setTheme(currentAttr)
      syncThemeColorMeta(currentAttr)
    }

    if (parsed.scrollToRules) {
      window.setTimeout(() => {
        document.getElementById('panel-aturan')?.scrollIntoView({ behavior: 'smooth' })
      }, 120)
    }
  }, [])

  // Orchestrated studio focal entrance (desktop only so mobile paints at 0ms without stutter)
  useGSAP(
    () => {
      if (initialEntranceDone.current) return
      initialEntranceDone.current = true

      const mm = gsap.matchMedia()
      mm.add('(min-width: 640px) and (prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'expo.out' } })
        tl.fromTo(
          '[data-studio-panel]',
          { y: 12, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.44,
            stagger: 0.045,
            clearProps: 'transform,opacity,visibility',
          },
        )
      })
    },
    { scope: rootRef },
  )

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
        { autoAlpha: 0.4, y: 6 },
        { autoAlpha: 1, y: 0, duration: 0.24, ease: 'power2.out', clearProps: 'transform' },
      )
    }
  })

  // Instant 0ms calculation + fast precomputed LUT slice
  const instantResult = useMemo(
    () => evaluatePointInstant(input.hp, input.acc, input.baseDamage),
    [input.hp, input.acc, input.baseDamage],
  )

  const sliceData = useMemo(() => evaluateSliceInstant(input.hp), [input.hp])

  // Debounced Python FastAPI verification & debounced URL sync (never stalls mobile slider drag)
  useEffect(() => {
    const apiTimer = window.setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      const remote = await fetchPythonInfer(input.hp, input.acc, input.baseDamage, ctrl.signal)
      if (remote && !ctrl.signal.aborted) {
        setApiResult(remote)
      }
    }, 180)

    const urlTimer = window.setTimeout(() => {
      const nextUrl = buildShareUrl(input, activeTab)
      window.history.replaceState(null, '', nextUrl)
    }, 320)

    return () => {
      window.clearTimeout(apiTimer)
      window.clearTimeout(urlTimer)
    }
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
    syncThemeColorMeta(next)
    try {
      localStorage.setItem('fuzzy-dda-theme', next)
    } catch {
      // Storage blocked fallback
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (!prefersReduced && themeIconRef.current) {
      gsap.fromTo(
        themeIconRef.current,
        { rotation: -35, scale: 0.85 },
        { rotation: 0, scale: 1, duration: 0.3, ease: 'power2.out' },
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
          { scale: 1, duration: 0.2, ease: 'power2.out' },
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
      window.scrollTo({ top: 0, behavior: 'auto' })
    },
    [switchTab],
  )

  return (
    <div ref={rootRef} className="min-h-dvh flex flex-col pb-24 sm:pb-10">
      {/* Studio Header — opaque on mobile (zero backdrop-blur GPU stalls), light glass on desktop */}
      <header className="sticky top-0 z-30 bg-panel sm:bg-panel/92 sm:backdrop-blur-sm border-b border-line">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand Emblem & Title */}
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-9 h-9 rounded-[10px] bg-recess border border-line-strong flex items-center justify-center shrink-0"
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
          <nav aria-label="Menu Studio" className="hidden sm:block w-[420px] md:w-[468px] shrink-0">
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
              aria-label={theme === 'dark' ? 'Beralih ke tema terang' : 'Beralih ke tema gelap'}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-control bg-recess border border-line text-xs font-medium text-ink-secondary hover:text-ink hover:border-line-strong inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
              <span className="hidden sm:inline">{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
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
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div data-studio-panel className="lg:col-span-5 lg:sticky lg:top-20">
                <TelemetryControls input={input} result={displayResult} onChange={updateInput} />
              </div>

              <div className="lg:col-span-7 space-y-5">
                <div data-studio-panel>
                  <MethodComparison
                    result={displayResult}
                    focusedMethod={focusedMethod}
                    onSelectMethod={(m) => setFocusedMethod((prev) => (prev === m ? null : m))}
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

      {/* Mobile Bottom Navigation — crisp opaque surface (zero scroll blur jank) */}
      <nav
        aria-label="Navigasi Bawah"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-panel border-t border-line px-3 py-2"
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
