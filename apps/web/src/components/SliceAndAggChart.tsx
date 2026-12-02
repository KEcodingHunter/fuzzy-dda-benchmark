'use client'

import gsap from 'gsap'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { METHOD_META, METHOD_ORDER } from '../constants'
import type { InferPointResponse, MethodKey, SliceResponse } from '../types'
import { SegmentedControl, type SegmentedOption } from './SegmentedControl'

interface SliceAndAggChartProps {
  result: InferPointResponse
  sliceData: SliceResponse
  focusedMethod: MethodKey | null
  onSelectAcc?: (acc: number) => void
}

type ChartMode = 'slice' | 'aggregation' | 'membership' | 'diagonal'

const CHART_MODES: ReadonlyArray<SegmentedOption<ChartMode>> = [
  { value: 'slice', label: 'Irisan HP', shortLabel: 'Irisan' },
  { value: 'aggregation', label: 'Agregasi', shortLabel: 'Agregasi' },
  { value: 'membership', label: 'Keanggotaan', shortLabel: 'Fungsi μ' },
  { value: 'diagonal', label: 'Diagonal', shortLabel: 'Diagonal' },
]

export function SliceAndAggChart({
  result,
  sliceData,
  focusedMethod,
  onSelectAcc,
}: SliceAndAggChartProps): React.JSX.Element {
  const [mode, setMode] = useState<ChartMode>('slice')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const sectionRef = useRef<HTMLElement | null>(null)
  const centroidMamRef = useRef<SVGGElement | null>(null)
  const centroidTsuRef = useRef<SVGGElement | null>(null)
  const centroidSugRef = useRef<SVGGElement | null>(null)
  const activeSlicePinRef = useRef<SVGGElement | null>(null)

  const W = 720
  const H = 276
  const padL = 44
  const padR = 18
  const padT = 18
  const padB = 34
  const plotW = W - padL - padR
  const plotH = H - padT - padB

  const xToPx = (x: number, xMin: number, xMax: number): number =>
    padL + ((x - xMin) / (xMax - xMin)) * plotW

  const yToPx = (y: number, yMin: number, yMax: number): number =>
    padT + plotH - ((y - yMin) / (yMax - yMin)) * plotH

  // Lightweight GSAP needle glide without per-frame context teardown
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dur = prefersReduced ? 0 : 0.24

    if (mode === 'aggregation') {
      const targets: Array<[SVGGElement | null, number]> = [
        [centroidMamRef.current, xToPx(result.methods.Mamdani.z, 0, 100)],
        [centroidTsuRef.current, xToPx(result.methods.Tsukamoto.z, 0, 100)],
        [centroidSugRef.current, xToPx(result.methods.Sugeno.z, 0, 100)],
      ]
      targets.forEach(([el, px]) => {
        if (el) {
          gsap.to(el, { x: px, duration: dur, ease: 'power2.out', overwrite: 'auto' })
        }
      })
    }

    if (mode === 'slice' && activeSlicePinRef.current) {
      gsap.to(activeSlicePinRef.current, {
        x: xToPx(result.inputs.acc, 0, 100),
        duration: dur,
        ease: 'power2.out',
        overwrite: 'auto',
      })
    }
  }, [
    mode,
    result.methods.Mamdani.z,
    result.methods.Tsukamoto.z,
    result.methods.Sugeno.z,
    result.inputs.acc,
  ])

  useEffect(() => {
    return () => {
      gsap.killTweensOf([
        centroidMamRef.current,
        centroidTsuRef.current,
        centroidSugRef.current,
        activeSlicePinRef.current,
      ])
    }
  }, [])

  const buildPath = (
    xs: number[],
    ys: number[],
    xMin: number,
    xMax: number,
    yMin: number,
    yMax: number,
  ): string =>
    xs
      .map(
        (x, i) =>
          `${i === 0 ? 'M' : 'L'} ${xToPx(x, xMin, xMax).toFixed(1)} ${yToPx(ys[i], yMin, yMax).toFixed(1)}`,
      )
      .join(' ')

  const activeSeries = mode === 'diagonal' ? sliceData.diagonal : sliceData.slice_x2
  const xMin = mode === 'diagonal' ? 1 : 0
  const xMax = 100

  const sliceAreaPath = useMemo(() => {
    const xs = activeSeries.axis
    const ys = activeSeries.Mamdani
    if (xs.length === 0) return ''
    const top = buildPath(xs, ys, xMin, xMax, 0, 100)
    return `${top} L ${xToPx(xs[xs.length - 1], xMin, xMax).toFixed(1)} ${yToPx(0, 0, 100).toFixed(1)} L ${xToPx(xs[0], xMin, xMax).toFixed(1)} ${yToPx(0, 0, 100).toFixed(1)} Z`
  }, [activeSeries, xMin])

  const aggCurve = result.methods.Mamdani
  const aggPath =
    aggCurve.curve_z.length > 0
      ? `M ${xToPx(0, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)} ` +
        aggCurve.curve_z
          .map(
            (z, i) =>
              `L ${xToPx(z, 0, 100).toFixed(1)} ${yToPx(aggCurve.curve_mu[i], 0, 1.06).toFixed(1)}`,
          )
          .join(' ') +
        ` L ${xToPx(100, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)} Z`
      : ''

  const handleSvgPointer = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (mode !== 'slice' && mode !== 'diagonal') return
    const rect = e.currentTarget.getBoundingClientRect()
    const relX = ((e.clientX - rect.left) / rect.width) * W
    const ratio = Math.min(Math.max((relX - padL) / plotW, 0), 1)
    const idx = Math.round(ratio * (activeSeries.axis.length - 1))
    setHoverIdx(idx)
  }

  const handleSvgClick = (): void => {
    if (mode === 'slice' && hoverIdx !== null && onSelectAcc) {
      onSelectAcc(activeSeries.axis[hoverIdx])
    }
  }

  const methodOpacity = (key: MethodKey): number =>
    focusedMethod === null || focusedMethod === key ? 1 : 0.25

  const titleByMode: Record<ChartMode, string> = {
    slice: `Respons Z terhadap Akurasi (HP = ${result.inputs.hp}%)`,
    aggregation: 'Area Agregasi Mamdani & Posisi Centroid',
    membership: 'Derajat Keanggotaan Input (X1 & X2)',
    diagonal: 'Respons Diagonal Simultan (HP = Akurasi)',
  }

  // Reference membership polylines for 'membership' mode
  const leftShoulderPts = `M ${xToPx(0, 0, 100).toFixed(1)} ${yToPx(1, 0, 1.06).toFixed(1)} L ${xToPx(20, 0, 100).toFixed(1)} ${yToPx(1, 0, 1.06).toFixed(1)} L ${xToPx(40, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)} L ${xToPx(100, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)}`
  const triPts = `M ${xToPx(0, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)} L ${xToPx(25, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)} L ${xToPx(50, 0, 100).toFixed(1)} ${yToPx(1, 0, 1.06).toFixed(1)} L ${xToPx(75, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)} L ${xToPx(100, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)}`
  const rightShoulderPts = `M ${xToPx(0, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)} L ${xToPx(60, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.06).toFixed(1)} L ${xToPx(80, 0, 100).toFixed(1)} ${yToPx(1, 0, 1.06).toFixed(1)} L ${xToPx(100, 0, 100).toFixed(1)} ${yToPx(1, 0, 1.06).toFixed(1)}`

  return (
    <section
      ref={sectionRef}
      aria-labelledby="heading-live-chart"
      className="instrument-surface p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 id="heading-live-chart" className="text-sm font-bold text-ink">
          {titleByMode[mode]}
        </h2>

        <div className="w-full sm:w-[360px] shrink-0">
          <SegmentedControl
            options={CHART_MODES}
            value={mode}
            onChange={(next) => {
              setMode(next)
              setHoverIdx(null)
            }}
            ariaLabel="Mode osiloskop kurva"
            size="sm"
            variant="surface"
          />
        </div>
      </div>

      {/* Oscilloscope Well */}
      <div className="instrument-well calibration-grid p-2 overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={`w-full h-auto select-none ${
            mode === 'slice' ? 'cursor-crosshair' : 'cursor-default'
          }`}
          role="img"
          aria-label={titleByMode[mode]}
          onPointerMove={handleSvgPointer}
          onPointerLeave={() => setHoverIdx(null)}
          onClick={handleSvgClick}
        >
          <defs>
            <linearGradient id="grad-mamdani-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--method-mamdani)" stopOpacity="0.32" />
              <stop offset="100%" stopColor="var(--method-mamdani)" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="grad-slice-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--method-mamdani)" stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--method-mamdani)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {mode === 'aggregation' && (
            <>
              {/* Horizontal grid */}
              {[0, 0.25, 0.5, 0.75, 1.0].map((yv) => {
                const py = yToPx(yv, 0, 1.06)
                return (
                  <g key={yv}>
                    <line
                      x1={padL}
                      y1={py}
                      x2={W - padR}
                      y2={py}
                      stroke="var(--border-line)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 7}
                      y={py + 3}
                      textAnchor="end"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fill="var(--ink-muted)"
                    >
                      {yv.toFixed(2)}
                    </text>
                  </g>
                )
              })}

              {/* Reference background consequent outlines */}
              <path
                d={leftShoulderPts}
                fill="none"
                stroke="var(--zone-easy)"
                strokeOpacity="0.26"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <path
                d={triPts}
                fill="none"
                stroke="var(--zone-flow)"
                strokeOpacity="0.26"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <path
                d={rightShoulderPts}
                fill="none"
                stroke="var(--zone-hard)"
                strokeOpacity="0.26"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />

              {[0, 20, 40, 50, 60, 80, 100].map((xv) => (
                <text
                  key={xv}
                  x={xToPx(xv, 0, 100)}
                  y={H - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                  fill="var(--ink-muted)"
                >
                  {xv}
                </text>
              ))}

              {/* Aggregated Mamdani Area */}
              {aggPath && (
                <path
                  d={aggPath}
                  fill="url(#grad-mamdani-fill)"
                  stroke="var(--method-mamdani)"
                  strokeWidth={2.2}
                />
              )}

              {/* GSAP Animated Centroid Needles */}
              <g
                ref={centroidMamRef}
                transform={`translate(${xToPx(result.methods.Mamdani.z, 0, 100)}, 0)`}
                opacity={methodOpacity('Mamdani')}
              >
                <line
                  x1={0}
                  y1={padT}
                  x2={0}
                  y2={padT + plotH}
                  stroke="var(--method-mamdani)"
                  strokeWidth={2.4}
                />
                <circle cx={0} cy={padT + 8} r={4.5} fill="var(--method-mamdani)" />
              </g>

              <g
                ref={centroidTsuRef}
                transform={`translate(${xToPx(result.methods.Tsukamoto.z, 0, 100)}, 0)`}
                opacity={methodOpacity('Tsukamoto')}
              >
                <line
                  x1={0}
                  y1={padT}
                  x2={0}
                  y2={padT + plotH}
                  stroke="var(--method-tsukamoto)"
                  strokeWidth={2.2}
                  strokeDasharray="6 4"
                />
                <circle cx={0} cy={padT + 18} r={4.5} fill="var(--method-tsukamoto)" />
              </g>

              <g
                ref={centroidSugRef}
                transform={`translate(${xToPx(result.methods.Sugeno.z, 0, 100)}, 0)`}
                opacity={methodOpacity('Sugeno')}
              >
                <line
                  x1={0}
                  y1={padT}
                  x2={0}
                  y2={padT + plotH}
                  stroke="var(--method-sugeno)"
                  strokeWidth={2.2}
                  strokeDasharray="8 3 2 3"
                />
                <circle cx={0} cy={padT + 28} r={4.5} fill="var(--method-sugeno)" />
              </g>
            </>
          )}

          {mode === 'membership' && (
            <>
              {[0, 0.5, 1.0].map((yv) => {
                const py = yToPx(yv, 0, 1.06)
                return (
                  <g key={yv}>
                    <line
                      x1={padL}
                      y1={py}
                      x2={W - padR}
                      y2={py}
                      stroke="var(--border-line)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 7}
                      y={py + 3}
                      textAnchor="end"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fill="var(--ink-muted)"
                    >
                      {yv.toFixed(1)}
                    </text>
                  </g>
                )
              })}

              {[0, 20, 25, 40, 50, 60, 75, 80, 100].map((xv) => (
                <text
                  key={xv}
                  x={xToPx(xv, 0, 100)}
                  y={H - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                  fill="var(--ink-muted)"
                >
                  {xv}
                </text>
              ))}

              {/* 3 Membership Curves */}
              <path d={leftShoulderPts} fill="none" stroke="var(--zone-hard)" strokeWidth={2.2} />
              <path d={triPts} fill="none" stroke="var(--zone-flow)" strokeWidth={2.2} />
              <path d={rightShoulderPts} fill="none" stroke="var(--zone-easy)" strokeWidth={2.2} />

              {/* Curve Labels */}
              <text
                x={xToPx(10, 0, 100)}
                y={yToPx(0.88, 0, 1.06)}
                fontSize="10"
                fontFamily="var(--font-sans)"
                fontWeight="600"
                fill="var(--zone-hard)"
              >
                Kritis / Buruk
              </text>
              <text
                x={xToPx(50, 0, 100)}
                y={yToPx(0.88, 0, 1.06)}
                textAnchor="middle"
                fontSize="10"
                fontFamily="var(--font-sans)"
                fontWeight="600"
                fill="var(--zone-flow)"
              >
                Normal / Cukup
              </text>
              <text
                x={xToPx(90, 0, 100)}
                y={yToPx(0.88, 0, 1.06)}
                textAnchor="end"
                fontSize="10"
                fontFamily="var(--font-sans)"
                fontWeight="600"
                fill="var(--zone-easy)"
              >
                Aman / Tajam
              </text>

              {/* Live HP Marker */}
              {(() => {
                const hpPx = xToPx(result.inputs.hp, 0, 100)
                const hpBadgeX = Math.min(Math.max(hpPx, padL + 28), W - padR - 28)
                const accPx = xToPx(result.inputs.acc, 0, 100)
                const accBadgeX = Math.min(Math.max(accPx, padL + 28), W - padR - 28)
                const hpDots: Array<[number, string]> = [
                  [result.fuzzification.hp.Kritis, 'var(--zone-hard)'],
                  [result.fuzzification.hp.Normal, 'var(--zone-flow)'],
                  [result.fuzzification.hp.Aman, 'var(--zone-easy)'],
                ]
                const accDots: Array<[number, string]> = [
                  [result.fuzzification.acc.Buruk, 'var(--zone-hard)'],
                  [result.fuzzification.acc.Cukup, 'var(--zone-flow)'],
                  [result.fuzzification.acc.Tajam, 'var(--zone-easy)'],
                ]
                return (
                  <>
                    <g>
                      <line
                        x1={hpPx}
                        y1={padT}
                        x2={hpPx}
                        y2={padT + plotH}
                        stroke="var(--ink-primary)"
                        strokeWidth={1.6}
                      />
                      {hpDots
                        .filter(([mu]) => mu > 0)
                        .map(([mu, col], i) => (
                          <circle
                            key={`hp-${i}`}
                            cx={hpPx}
                            cy={yToPx(mu, 0, 1.06)}
                            r={4.2}
                            fill={col}
                            stroke="var(--bg-panel)"
                            strokeWidth={1.5}
                          />
                        ))}
                      <rect
                        x={hpBadgeX - 27}
                        y={padT + 2}
                        width={54}
                        height={16}
                        rx={4}
                        fill="var(--bg-panel)"
                        stroke="var(--border-strong)"
                      />
                      <text
                        x={hpBadgeX}
                        y={padT + 13}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontFamily="var(--font-mono)"
                        fill="var(--ink-primary)"
                      >
                        X1:{result.inputs.hp}%
                      </text>
                    </g>

                    <g>
                      <line
                        x1={accPx}
                        y1={padT}
                        x2={accPx}
                        y2={padT + plotH}
                        stroke="var(--accent-action)"
                        strokeWidth={1.6}
                        strokeDasharray="4 3"
                      />
                      {accDots
                        .filter(([mu]) => mu > 0)
                        .map(([mu, col], i) => (
                          <circle
                            key={`acc-${i}`}
                            cx={accPx}
                            cy={yToPx(mu, 0, 1.06)}
                            r={4.2}
                            fill={col}
                            stroke="var(--accent-action)"
                            strokeWidth={1.5}
                          />
                        ))}
                      <rect
                        x={accBadgeX - 27}
                        y={padT + 22}
                        width={54}
                        height={16}
                        rx={4}
                        fill="var(--bg-panel)"
                        stroke="var(--accent-action)"
                      />
                      <text
                        x={accBadgeX}
                        y={padT + 33}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontFamily="var(--font-mono)"
                        fill="var(--accent-action)"
                      >
                        X2:{result.inputs.acc}%
                      </text>
                    </g>
                  </>
                )
              })()}
            </>
          )}

          {(mode === 'slice' || mode === 'diagonal') && (
            <>
              {/* Subtle Seimbang [45..55] Flow Band */}
              <rect
                x={padL}
                y={yToPx(55, 0, 100)}
                width={plotW}
                height={yToPx(45, 0, 100) - yToPx(55, 0, 100)}
                fill="var(--zone-flow)"
                fillOpacity="0.09"
              />
              <line
                x1={padL}
                y1={yToPx(55, 0, 100)}
                x2={W - padR}
                y2={yToPx(55, 0, 100)}
                stroke="var(--zone-flow)"
                strokeOpacity="0.45"
                strokeDasharray="5 3"
              />
              <line
                x1={padL}
                y1={yToPx(45, 0, 100)}
                x2={W - padR}
                y2={yToPx(45, 0, 100)}
                stroke="var(--zone-flow)"
                strokeOpacity="0.45"
                strokeDasharray="5 3"
              />
              <text
                x={W - padR - 4}
                y={yToPx(50, 0, 100) + 3}
                textAnchor="end"
                fontSize="9.5"
                fontFamily="var(--font-mono)"
                fill="var(--zone-flow)"
              >
                Seimbang (45–55)
              </text>

              {[0, 25, 50, 75, 100].map((yv) => {
                const py = yToPx(yv, 0, 100)
                return (
                  <g key={yv}>
                    <line
                      x1={padL}
                      y1={py}
                      x2={W - padR}
                      y2={py}
                      stroke="var(--border-line)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 7}
                      y={py + 3}
                      textAnchor="end"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fill="var(--ink-muted)"
                    >
                      {yv}
                    </text>
                  </g>
                )
              })}

              {(mode === 'diagonal' ? [1, 20, 40, 60, 80, 100] : [0, 20, 40, 60, 80, 100]).map(
                (xv) => (
                  <text
                    key={xv}
                    x={xToPx(xv, xMin, xMax)}
                    y={H - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                    fill="var(--ink-muted)"
                  >
                    {xv}%
                  </text>
                ),
              )}

              {/* Subtle gradient under Mamdani */}
              {sliceAreaPath && (
                <path
                  d={sliceAreaPath}
                  fill="url(#grad-slice-fill)"
                  opacity={methodOpacity('Mamdani')}
                />
              )}

              {METHOD_ORDER.map((mKey) => (
                <path
                  key={mKey}
                  fill="none"
                  stroke={METHOD_META[mKey].cssVar}
                  strokeWidth={focusedMethod === mKey ? 3 : 2.3}
                  strokeDasharray={METHOD_META[mKey].dashArray}
                  opacity={methodOpacity(mKey)}
                  d={buildPath(activeSeries.axis, activeSeries[mKey], xMin, xMax, 0, 100)}
                />
              ))}

              {/* GSAP Animated Current Coordinate Pin */}
              {mode === 'slice' && (
                <g
                  ref={activeSlicePinRef}
                  transform={`translate(${xToPx(result.inputs.acc, 0, 100)}, 0)`}
                >
                  <line
                    x1={0}
                    y1={padT}
                    x2={0}
                    y2={padT + plotH}
                    stroke="var(--ink-primary)"
                    strokeOpacity="0.65"
                    strokeWidth={1.3}
                    strokeDasharray="2 2"
                  />
                  {METHOD_ORDER.map((mKey) => (
                    <circle
                      key={mKey}
                      cx={0}
                      cy={yToPx(result.methods[mKey].z, 0, 100)}
                      r={4.5}
                      fill={METHOD_META[mKey].cssVar}
                      stroke="var(--bg-panel)"
                      strokeWidth={1.6}
                      opacity={methodOpacity(mKey)}
                    />
                  ))}
                </g>
              )}

              {hoverIdx !== null && activeSeries.axis[hoverIdx] !== undefined && (
                <line
                  x1={xToPx(activeSeries.axis[hoverIdx], xMin, xMax)}
                  y1={padT}
                  x2={xToPx(activeSeries.axis[hoverIdx], xMin, xMax)}
                  y2={padT + plotH}
                  stroke="var(--accent-action)"
                  strokeWidth={1.2}
                />
              )}
            </>
          )}
        </svg>
      </div>

      {/* Legend & Interactive Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-4">
          {METHOD_ORDER.map((mKey) => (
            <span
              key={mKey}
              className="inline-flex items-center gap-1.5 text-ink-secondary"
              style={{ opacity: methodOpacity(mKey) }}
            >
              <span
                className="w-3 h-[2.5px] rounded-full inline-block"
                style={{ backgroundColor: METHOD_META[mKey].cssVar }}
              />
              <span>{METHOD_META[mKey].shortName}:</span>
              <strong className="text-ink">{result.methods[mKey].z.toFixed(2)}</strong>
            </span>
          ))}
        </div>

        {(mode === 'slice' || mode === 'diagonal') &&
          hoverIdx !== null &&
          activeSeries.axis[hoverIdx] !== undefined && (
            <span className="text-ink-secondary bg-recess border border-line px-2 py-0.5 rounded">
              {mode === 'slice' ? 'Klik set X2=' : 'X='}
              {activeSeries.axis[hoverIdx]}% · M:{activeSeries.Mamdani[hoverIdx].toFixed(1)} · T:
              {activeSeries.Tsukamoto[hoverIdx].toFixed(1)} · S:
              {activeSeries.Sugeno[hoverIdx].toFixed(1)}
            </span>
          )}
      </div>
    </section>
  )
}
