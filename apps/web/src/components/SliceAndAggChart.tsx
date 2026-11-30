'use client'

import React, { useState } from 'react'
import { METHOD_META, METHOD_ORDER } from '../constants'
import type { InferPointResponse, SliceResponse } from '../types'

interface SliceAndAggChartProps {
  result: InferPointResponse
  sliceData: SliceResponse
  onSelectAcc?: (acc: number) => void
}

type ChartMode = 'slice' | 'aggregation' | 'diagonal'

export function SliceAndAggChart({
  result,
  sliceData,
  onSelectAcc,
}: SliceAndAggChartProps): React.JSX.Element {
  const [mode, setMode] = useState<ChartMode>('slice')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const W = 680
  const H = 260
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

  const buildPolyline = (
    xs: number[],
    ys: number[],
    xMin: number,
    xMax: number,
    yMin: number,
    yMax: number,
  ): string =>
    xs.map((x, i) => `${xToPx(x, xMin, xMax).toFixed(1)},${yToPx(ys[i], yMin, yMax).toFixed(1)}`).join(' ')

  const activeSeries = mode === 'diagonal' ? sliceData.diagonal : sliceData.slice_x2
  const xMin = mode === 'diagonal' ? 1 : 0
  const xMax = 100

  const handleSvgPointer = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (mode === 'aggregation') return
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

  const aggCurve = result.methods.Mamdani
  const aggPath =
    aggCurve.curve_z.length > 0
      ? `M ${xToPx(0, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.05).toFixed(1)} ` +
        aggCurve.curve_z
          .map((z, i) => `L ${xToPx(z, 0, 100).toFixed(1)} ${yToPx(aggCurve.curve_mu[i], 0, 1.05).toFixed(1)}`)
          .join(' ') +
        ` L ${xToPx(100, 0, 100).toFixed(1)} ${yToPx(0, 0, 1.05).toFixed(1)} Z`
      : ''

  return (
    <section
      aria-labelledby="heading-live-chart"
      className="bg-panel border border-line rounded-panel p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 id="heading-live-chart" className="text-base font-semibold text-ink">
            {mode === 'slice'
              ? `Irisan Transisi 2D pada HP = ${result.inputs.hp}%`
              : mode === 'diagonal'
                ? 'Irisan Diagonal Simultan (X1 = X2, 1–100%)'
                : 'Kurva Agregasi Mamdani & Posisi Centroid'}
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Mode Grafik">
          {(
            [
              ['slice', 'Irisan HP Aktif'],
              ['aggregation', 'Agregasi Mamdani'],
              ['diagonal', 'Diagonal 1–100%'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              onClick={() => {
                setMode(key)
                setHoverIdx(null)
              }}
              className={`min-h-[36px] px-3 py-1 rounded-control text-xs font-medium border transition-colors ${
                mode === key
                  ? 'bg-accent text-accent-ink border-accent font-semibold'
                  : 'bg-recess text-ink-secondary border-line hover:bg-elevated hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-recess border border-line rounded-control p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto select-none cursor-crosshair"
          role="img"
          aria-label="Grafik respons indeks kesulitan Z"
          onPointerMove={handleSvgPointer}
          onPointerLeave={() => setHoverIdx(null)}
          onClick={handleSvgClick}
        >
          {mode === 'aggregation' ? (
            <>
              {[0, 0.25, 0.5, 0.75, 1.0].map((yv) => {
                const py = yToPx(yv, 0, 1.05)
                return (
                  <g key={yv}>
                    <line x1={padL} y1={py} x2={W - padR} y2={py} stroke="var(--border-line)" strokeDasharray="3 3" />
                    <text x={padL - 6} y={py + 3} textAnchor="end" fontSize="10" fill="var(--ink-muted)">
                      {yv.toFixed(2)}
                    </text>
                  </g>
                )
              })}
              {[0, 20, 40, 50, 60, 80, 100].map((xv) => {
                const px = xToPx(xv, 0, 100)
                return (
                  <text key={xv} x={px} y={H - 10} textAnchor="middle" fontSize="10" fill="var(--ink-muted)">
                    {xv}
                  </text>
                )
              })}

              {aggPath && (
                <path
                  d={aggPath}
                  fill="var(--method-mamdani)"
                  fillOpacity={0.22}
                  stroke="var(--method-mamdani)"
                  strokeWidth={2}
                />
              )}

              {METHOD_ORDER.map((mKey) => {
                const zVal = result.methods[mKey].z
                const px = xToPx(zVal, 0, 100)
                return (
                  <g key={mKey}>
                    <line
                      x1={px}
                      y1={padT}
                      x2={px}
                      y2={padT + plotH}
                      stroke={METHOD_META[mKey].cssVar}
                      strokeWidth={2.2}
                      strokeDasharray={METHOD_META[mKey].dashArray}
                    />
                    <circle cx={px} cy={padT + 8} r={4} fill={METHOD_META[mKey].cssVar} />
                  </g>
                )
              })}
            </>
          ) : (
            <>
              {[0, 25, 50, 75, 100].map((yv) => {
                const py = yToPx(yv, 0, 100)
                return (
                  <g key={yv}>
                    <line x1={padL} y1={py} x2={W - padR} y2={py} stroke="var(--border-line)" strokeDasharray="3 3" />
                    <text x={padL - 6} y={py + 3} textAnchor="end" fontSize="10" fill="var(--ink-muted)">
                      {yv}
                    </text>
                  </g>
                )
              })}

              {(mode === 'diagonal' ? [1, 20, 40, 60, 80, 100] : [0, 20, 40, 60, 80, 100]).map((xv) => {
                const px = xToPx(xv, xMin, xMax)
                return (
                  <text key={xv} x={px} y={H - 10} textAnchor="middle" fontSize="10" fill="var(--ink-muted)">
                    {xv}%
                  </text>
                )
              })}

              {METHOD_ORDER.map((mKey) => (
                <polyline
                  key={mKey}
                  fill="none"
                  stroke={METHOD_META[mKey].cssVar}
                  strokeWidth={2.3}
                  strokeDasharray={METHOD_META[mKey].dashArray}
                  points={buildPolyline(activeSeries.axis, activeSeries[mKey], xMin, xMax, 0, 100)}
                />
              ))}

              {mode === 'slice' && (
                <g>
                  <line
                    x1={xToPx(result.inputs.acc, 0, 100)}
                    y1={padT}
                    x2={xToPx(result.inputs.acc, 0, 100)}
                    y2={padT + plotH}
                    stroke="var(--ink-primary)"
                    strokeWidth={1.3}
                    strokeDasharray="2 2"
                  />
                  {METHOD_ORDER.map((mKey) => (
                    <circle
                      key={mKey}
                      cx={xToPx(result.inputs.acc, 0, 100)}
                      cy={yToPx(result.methods[mKey].z, 0, 100)}
                      r={4.5}
                      fill={METHOD_META[mKey].cssVar}
                      stroke="var(--bg-panel)"
                      strokeWidth={1.5}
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
                  stroke="var(--border-strong)"
                  strokeWidth={1}
                />
              )}
            </>
          )}
        </svg>
      </div>

      {/* Legend & Live Readout */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-4">
          {METHOD_ORDER.map((mKey) => (
            <span key={mKey} className="inline-flex items-center gap-1.5 text-ink-secondary">
              <span
                className="w-3 h-0.5 inline-block"
                style={{ backgroundColor: METHOD_META[mKey].cssVar }}
              />
              {METHOD_META[mKey].title}: {result.methods[mKey].z.toFixed(2)}
            </span>
          ))}
        </div>

        {mode !== 'aggregation' && hoverIdx !== null && activeSeries.axis[hoverIdx] !== undefined && (
          <span className="text-ink-muted">
            X={activeSeries.axis[hoverIdx]}% → M:{activeSeries.Mamdani[hoverIdx].toFixed(2)} | T:
            {activeSeries.Tsukamoto[hoverIdx].toFixed(2)} | S:{activeSeries.Sugeno[hoverIdx].toFixed(2)}
          </span>
        )}
      </div>
    </section>
  )
}
