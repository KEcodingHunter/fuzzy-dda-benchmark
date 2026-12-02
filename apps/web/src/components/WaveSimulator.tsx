'use client'

import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { METHOD_META, METHOD_ORDER } from '../constants'
import { downloadWaveCsv, fetchPythonSimulate, simulateWavesFallback } from '../lib/fuzzy-client'
import type { SimulateWavesResponse } from '../types'
import { AnimatedNumber } from './AnimatedNumber'
import { SegmentedControl, type SegmentedOption } from './SegmentedControl'

gsap.registerPlugin(useGSAP)

interface WaveSimulatorProps {
  baseDamage: number
  onChangeBaseDamage: (dmg: number) => void
  onInspectStep: (hp: number, acc: number) => void
}

type SimMode = 'preset_8' | 'random_walk'

const SIM_OPTIONS: ReadonlyArray<SegmentedOption<SimMode>> = [
  { value: 'preset_8', label: '8 Gelombang Tempur', shortLabel: '8 Wave' },
  { value: 'random_walk', label: 'Lintasan 64 Tick', shortLabel: '64 Tick' },
]

export function WaveSimulator({
  baseDamage,
  onChangeBaseDamage,
  onInspectStep,
}: WaveSimulatorProps): React.JSX.Element {
  const [mode, setMode] = useState<SimMode>('preset_8')
  const [seed, setSeed] = useState<number>(42)
  const [data, setData] = useState<SimulateWavesResponse>(() =>
    simulateWavesFallback('preset_8', 42, 64, baseDamage),
  )
  const [activeIdx, setActiveIdx] = useState<number>(0)
  const [isPlaying, setIsPlaying] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(false)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const playheadGroupRef = useRef<SVGGElement | null>(null)
  const playTweenRef = useRef<ReturnType<typeof gsap.to> | null>(null)
  const playStateRef = useRef<{ pos: number }>({ pos: 0 })

  const W = 760
  const H = 256
  const padL = 44
  const padR = 18
  const padT = 18
  const padB = 32
  const pw = W - padL - padR
  const ph = H - padT - padB

  const maxIdx = Math.max(data.steps.length - 1, 1)
  const xPx = useCallback((pos: number): number => padL + (pos / maxIdx) * pw, [maxIdx, pw])
  const yPx = (z: number): number => padT + ph - (z / 100) * ph

  const stopPlayback = useCallback(() => {
    if (playTweenRef.current) {
      playTweenRef.current.kill()
      playTweenRef.current = null
    }
    setIsPlaying(false)
  }, [])

  const runSimulation = useCallback(
    async (nextMode: SimMode, nextSeed: number) => {
      stopPlayback()
      setLoading(true)
      const res = await fetchPythonSimulate(nextMode, nextSeed, 64, baseDamage)
      setData(res)
      setActiveIdx(0)
      playStateRef.current.pos = 0
      if (playheadGroupRef.current) {
        gsap.set(playheadGroupRef.current, { x: padL })
      }
      setLoading(false)
    },
    [baseDamage, stopPlayback],
  )

  useEffect(() => {
    runSimulation(mode, seed)
  }, [mode, seed, runSimulation])

  useEffect(() => {
    return () => {
      playTweenRef.current?.kill()
    }
  }, [])

  const { contextSafe } = useGSAP(() => {}, { scope: rootRef })

  const movePlayheadTo = contextSafe((idx: number) => {
    const clamped = Math.min(Math.max(idx, 0), data.steps.length - 1)
    setActiveIdx(clamped)
    playStateRef.current.pos = clamped

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (playheadGroupRef.current) {
      gsap.to(playheadGroupRef.current, {
        x: xPx(clamped),
        duration: prefersReduced ? 0 : 0.24,
        ease: 'power3.out',
        overwrite: 'auto',
      })
    }
  })

  const togglePlayback = contextSafe(() => {
    if (isPlaying) {
      stopPlayback()
      return
    }

    const total = data.steps.length - 1
    if (total <= 0) return

    const startIdx = activeIdx >= total ? 0 : activeIdx
    playStateRef.current.pos = startIdx
    setActiveIdx(startIdx)
    if (playheadGroupRef.current) {
      gsap.set(playheadGroupRef.current, { x: xPx(startIdx) })
    }

    const remainingRatio = (total - startIdx) / total
    const fullDuration = mode === 'preset_8' ? 4.8 : 8.5

    setIsPlaying(true)
    playTweenRef.current = gsap.to(playStateRef.current, {
      pos: total,
      duration: Math.max(0.6, fullDuration * remainingRatio),
      ease: 'none',
      onUpdate: () => {
        const p = playStateRef.current.pos
        if (playheadGroupRef.current) {
          gsap.set(playheadGroupRef.current, { x: xPx(p) })
        }
        const rounded = Math.round(p)
        setActiveIdx((prev) => (prev === rounded ? prev : rounded))
      },
      onComplete: () => {
        playTweenRef.current = null
        setIsPlaying(false)
      },
    })
  })

  const handleChartClick = (e: React.PointerEvent<SVGSVGElement>): void => {
    stopPlayback()
    const rect = e.currentTarget.getBoundingClientRect()
    const relX = ((e.clientX - rect.left) / rect.width) * W
    const ratio = Math.min(Math.max((relX - padL) / pw, 0), 1)
    movePlayheadTo(Math.round(ratio * maxIdx))
  }

  const buildPath = (vals: number[]): string =>
    vals
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xPx(i).toFixed(1)} ${yPx(v).toFixed(1)}`)
      .join(' ')

  const currentStep = data.steps[Math.min(activeIdx, data.steps.length - 1)] ?? data.steps[0]

  return (
    <div ref={rootRef} className="space-y-6">
      {/* Main Combat Trajectory & GSAP Playback Deck */}
      <section
        aria-labelledby="heading-wave-sim"
        className="instrument-surface p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 id="heading-wave-sim" className="text-base font-bold text-ink">
              Simulasi Pertempuran Beruntun
            </h2>
            <p className="text-xs text-ink-muted">
              Putar lintasan atau klik grafik untuk memeriksa respons kesulitan per tahap
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="w-full sm:w-[280px]">
              <SegmentedControl
                options={SIM_OPTIONS}
                value={mode}
                onChange={setMode}
                ariaLabel="Mode simulasi gelombang"
                size="sm"
                variant="accent"
              />
            </div>

            {mode === 'random_walk' && (
              <button
                type="button"
                onClick={() => setSeed((s) => ((s * 17 + 31) % 9999) + 1)}
                className="min-h-[34px] px-3 py-1 bg-recess border border-line rounded-control text-xs font-mono text-ink-secondary hover:text-ink hover:border-line-strong"
              >
                Seed #{seed}
              </button>
            )}

            <div className="flex items-center gap-1.5 bg-recess border border-line rounded-control px-2.5 h-[34px]">
              <label htmlFor="wave-base-dmg" className="text-xs text-ink-muted">
                Dmg
              </label>
              <input
                id="wave-base-dmg"
                type="number"
                min={1}
                max={500}
                value={baseDamage}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (Number.isFinite(v) && v >= 1 && v <= 500) {
                    onChangeBaseDamage(Math.round(v))
                  }
                }}
                className="w-12 bg-transparent text-right font-mono text-xs font-semibold text-ink tabular-nums focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => downloadWaveCsv(data)}
              className="min-h-[34px] px-3 py-1 bg-recess border border-line rounded-control text-xs font-medium text-ink-secondary hover:text-ink hover:border-line-strong"
            >
              Unduh CSV
            </button>
          </div>
        </div>

        {/* Playback Transport Bar & Live Step Telemetry */}
        {currentStep && (
          <div className="instrument-well p-3 sm:p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlayback}
                className="min-h-[36px] px-3.5 py-1.5 rounded-control bg-accent text-accent-ink text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 hover:opacity-95 transition-opacity"
              >
                {isPlaying ? (
                  <>
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
                      <rect x="6" y="5" width="4" height="14" rx="1" />
                      <rect x="14" y="5" width="4" height="14" rx="1" />
                    </svg>
                    <span>Jeda</span>
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                    <span>Putar</span>
                  </>
                )}
              </button>

              <div className="inline-flex rounded-control border border-line bg-panel overflow-hidden shrink-0">
                <button
                  type="button"
                  aria-label="Tahap sebelumnya"
                  onClick={() => {
                    stopPlayback()
                    movePlayheadTo(activeIdx - 1)
                  }}
                  className="w-8 h-8 flex items-center justify-center text-ink-secondary hover:text-ink font-mono text-xs"
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label="Tahap berikutnya"
                  onClick={() => {
                    stopPlayback()
                    movePlayheadTo(activeIdx + 1)
                  }}
                  className="w-8 h-8 flex items-center justify-center text-ink-secondary hover:text-ink border-l border-line font-mono text-xs"
                >
                  ›
                </button>
              </div>

              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-ink truncate">
                  {currentStep.label}
                </div>
                <div className="text-[11px] font-mono text-ink-muted tabular-nums">
                  Tahap {currentStep.step}/{data.count} · HP {currentStep.hp.toFixed(0)}% · Acc{' '}
                  {currentStep.acc.toFixed(0)}%
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
              <span className="text-ink-secondary">
                M:{' '}
                <AnimatedNumber
                  value={currentStep.z_mamdani}
                  decimals={1}
                  className="font-semibold text-mamdani"
                />{' '}
                <span className="text-ink-muted">({currentStep.dmg_mamdani.toFixed(1)} HP)</span>
              </span>
              <span className="text-ink-secondary">
                T:{' '}
                <AnimatedNumber
                  value={currentStep.z_tsukamoto}
                  decimals={1}
                  className="font-semibold text-tsukamoto"
                />
              </span>
              <span className="text-ink-secondary">
                S:{' '}
                <AnimatedNumber
                  value={currentStep.z_sugeno}
                  decimals={1}
                  className="font-semibold text-sugeno"
                />
              </span>
              <button
                type="button"
                onClick={() => onInspectStep(currentStep.hp, currentStep.acc)}
                className="min-h-[32px] px-2.5 py-1 rounded bg-panel border border-line hover:border-accent font-sans text-xs font-medium text-ink transition-colors"
              >
                Buka di Studio
              </button>
            </div>
          </div>
        )}

        {/* Trajectory Oscilloscope */}
        <div className="instrument-well calibration-grid p-2 overflow-hidden">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto cursor-pointer select-none"
            role="img"
            aria-label="Grafik lintasan indeks kesulitan Z per tahap"
            onPointerDown={handleChartClick}
          >
            {/* Seimbang Flow Band [45..55] */}
            <rect
              x={padL}
              y={yPx(55)}
              width={pw}
              height={yPx(45) - yPx(55)}
              fill="var(--zone-flow)"
              fillOpacity="0.09"
            />
            <line
              x1={padL}
              y1={yPx(55)}
              x2={W - padR}
              y2={yPx(55)}
              stroke="var(--zone-flow)"
              strokeOpacity="0.45"
              strokeDasharray="5 3"
            />
            <line
              x1={padL}
              y1={yPx(45)}
              x2={W - padR}
              y2={yPx(45)}
              stroke="var(--zone-flow)"
              strokeOpacity="0.45"
              strokeDasharray="5 3"
            />
            <text
              x={W - padR - 4}
              y={yPx(50) + 3}
              textAnchor="end"
              fontSize="9.5"
              fontFamily="var(--font-mono)"
              fill="var(--zone-flow)"
            >
              Seimbang (45–55)
            </text>

            {[0, 25, 50, 75, 100].map((yv) => (
              <g key={yv}>
                <line
                  x1={padL}
                  y1={yPx(yv)}
                  x2={W - padR}
                  y2={yPx(yv)}
                  stroke="var(--border-line)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 7}
                  y={yPx(yv) + 3}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                  fill="var(--ink-muted)"
                >
                  {yv}
                </text>
              </g>
            ))}

            {/* Step X-axis ticks */}
            {data.steps
              .filter((_, i) =>
                mode === 'preset_8' ? true : i === 0 || (i + 1) % 8 === 0 || i === maxIdx,
              )
              .map((st, idx) => {
                const stepIdx = st.step - 1
                return (
                  <text
                    key={`${st.step}-${idx}`}
                    x={xPx(stepIdx)}
                    y={H - 9}
                    textAnchor="middle"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                    fill="var(--ink-muted)"
                  >
                    {mode === 'preset_8' ? `W${st.step}` : `T${st.step}`}
                  </text>
                )
              })}

            {/* Three Method Trajectories */}
            <path
              fill="none"
              stroke="var(--method-tsukamoto)"
              strokeWidth={2}
              strokeDasharray="6 4"
              d={buildPath(data.steps.map((s) => s.z_tsukamoto))}
            />
            <path
              fill="none"
              stroke="var(--method-sugeno)"
              strokeWidth={2}
              strokeDasharray="8 3 2 3"
              d={buildPath(data.steps.map((s) => s.z_sugeno))}
            />
            <path
              fill="none"
              stroke="var(--method-mamdani)"
              strokeWidth={2.5}
              d={buildPath(data.steps.map((s) => s.z_mamdani))}
            />

            {/* GSAP Animated Playhead Needle */}
            <g ref={playheadGroupRef} transform={`translate(${xPx(activeIdx)}, 0)`}>
              <line
                x1={0}
                y1={padT}
                x2={0}
                y2={padT + ph}
                stroke="var(--accent-action)"
                strokeWidth={1.8}
              />
              {currentStep && (
                <>
                  <circle
                    cx={0}
                    cy={yPx(currentStep.z_mamdani)}
                    r={4.5}
                    fill="var(--method-mamdani)"
                    stroke="var(--bg-panel)"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={0}
                    cy={yPx(currentStep.z_tsukamoto)}
                    r={4}
                    fill="var(--method-tsukamoto)"
                    stroke="var(--bg-panel)"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={0}
                    cy={yPx(currentStep.z_sugeno)}
                    r={4}
                    fill="var(--method-sugeno)"
                    stroke="var(--bg-panel)"
                    strokeWidth={1.5}
                  />
                </>
              )}
            </g>
          </svg>
        </div>

        {/* Sequence Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs tabular-nums">
          {METHOD_ORDER.map((mKey) => {
            const sum = data.summary[mKey]
            const meta = METHOD_META[mKey]
            return (
              <div key={mKey} className="instrument-well p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-sans font-semibold text-ink">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: meta.cssVar }}
                    />
                    {meta.shortName}
                  </span>
                  <span className="text-ink-muted">Mean Z {sum.mean_z.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between text-ink-secondary">
                  <span>Mean |ΔZ| {sum.mean_abs_dz.toFixed(2)}</span>
                  <span>Maks |ΔZ| {sum.max_abs_dz.toFixed(2)}</span>
                </div>
              </div>
            )
          })}
        </div>

        {loading && (
          <p className="text-xs text-ink-muted font-mono">Menyinkronkan lintasan simulasi…</p>
        )}
      </section>

      {/* Interactive Step Ledger */}
      <section aria-labelledby="heading-wave-table" className="instrument-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="heading-wave-table" className="text-base font-bold text-ink">
            Log Telemetri Tahap ({data.count} Baris)
          </h2>
          <span className="text-xs text-ink-muted">Klik baris untuk memilih tahap</span>
        </div>

        <div className="overflow-x-auto max-h-[360px] overflow-y-auto rounded-control border border-line">
          <table className="w-full border-collapse text-xs font-mono tabular-nums min-w-[600px]">
            <thead className="sticky top-0 bg-recess border-b border-line text-ink-muted z-10">
              <tr>
                <th className="p-2.5 text-left font-sans font-semibold">Tahap</th>
                <th className="p-2.5 text-right">HP</th>
                <th className="p-2.5 text-right">Acc</th>
                <th className="p-2.5 text-right text-mamdani">Mamdani (Dmg)</th>
                <th className="p-2.5 text-right text-tsukamoto">Tsukamoto</th>
                <th className="p-2.5 text-right text-sugeno">Sugeno</th>
                <th className="p-2.5 text-right">|ΔZ| Mam</th>
                <th className="p-2.5 text-right font-sans">Studio</th>
              </tr>
            </thead>
            <tbody>
              {data.steps.map((row, idx) => {
                const isSelected = idx === activeIdx
                return (
                  <tr
                    key={row.step}
                    onClick={() => {
                      stopPlayback()
                      movePlayheadTo(idx)
                    }}
                    className={`border-b border-line cursor-pointer transition-colors ${
                      isSelected ? 'bg-accent-soft' : 'hover:bg-elevated/45'
                    }`}
                  >
                    <td className="p-2.5 font-sans font-medium text-ink">{row.label}</td>
                    <td className="p-2.5 text-right text-ink-secondary">{row.hp.toFixed(0)}%</td>
                    <td className="p-2.5 text-right text-ink-secondary">{row.acc.toFixed(0)}%</td>
                    <td className="p-2.5 text-right font-semibold text-ink">
                      {row.z_mamdani.toFixed(2)}{' '}
                      <span className="text-ink-muted font-normal">
                        ({row.dmg_mamdani.toFixed(1)})
                      </span>
                    </td>
                    <td className="p-2.5 text-right text-ink-secondary">
                      {row.z_tsukamoto.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-right text-ink-secondary">
                      {row.z_sugeno.toFixed(2)}
                    </td>
                    <td className="p-2.5 text-right text-ink-muted">
                      {Math.abs(row.dz_mamdani).toFixed(2)}
                    </td>
                    <td className="p-2.5 text-right">
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          onInspectStep(row.hp, row.acc)
                        }}
                        className="min-h-[28px] px-2.5 py-0.5 rounded bg-panel border border-line font-sans text-xs text-ink hover:border-accent"
                      >
                        Uji
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
