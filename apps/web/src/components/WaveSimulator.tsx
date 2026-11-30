'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { METHOD_META, METHOD_ORDER } from '../constants'
import { downloadWaveCsv, fetchPythonSimulate, simulateWavesFallback } from '../lib/fuzzy-client'
import type { SimulateWavesResponse } from '../types'

interface WaveSimulatorProps {
  baseDamage: number
  onInspectStep: (hp: number, acc: number) => void
}

export function WaveSimulator({
  baseDamage,
  onInspectStep,
}: WaveSimulatorProps): React.JSX.Element {
  const [mode, setMode] = useState<'preset_8' | 'random_walk'>('preset_8')
  const [seed, setSeed] = useState<number>(42)
  const [data, setData] = useState<SimulateWavesResponse>(() =>
    simulateWavesFallback('preset_8', 42, 64, baseDamage),
  )
  const [loading, setLoading] = useState<boolean>(false)

  const runSimulation = useCallback(
    async (nextMode: 'preset_8' | 'random_walk', nextSeed: number) => {
      setLoading(true)
      const res = await fetchPythonSimulate(nextMode, nextSeed, 64, baseDamage)
      setData(res)
      setLoading(false)
    },
    [baseDamage],
  )

  useEffect(() => {
    runSimulation(mode, seed)
  }, [mode, seed, runSimulation])

  const W = 720
  const H = 240
  const padL = 42
  const padR = 16
  const padT = 16
  const padB = 30
  const pw = W - padL - padR
  const ph = H - padT - padB

  const n = Math.max(data.steps.length - 1, 1)
  const xPx = (i: number): number => padL + (i / n) * pw
  const yPx = (z: number): number => padT + ph - (z / 100) * ph

  const linePts = (vals: number[]): string =>
    vals.map((v, i) => `${xPx(i).toFixed(1)},${yPx(v).toFixed(1)}`).join(' ')

  return (
    <div className="space-y-5">
      <section
        aria-labelledby="heading-wave-sim"
        className="bg-panel border border-line rounded-panel p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 id="heading-wave-sim" className="text-base font-semibold text-ink">
            Simulasi Pertempuran Beruntun
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-control border border-line bg-recess p-0.5">
              <button
                type="button"
                onClick={() => setMode('preset_8')}
                className={`min-h-[36px] px-3 py-1 rounded text-xs font-medium ${
                  mode === 'preset_8'
                    ? 'bg-accent text-accent-ink font-semibold'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                8 Gelombang
              </button>
              <button
                type="button"
                onClick={() => setMode('random_walk')}
                className={`min-h-[36px] px-3 py-1 rounded text-xs font-medium ${
                  mode === 'random_walk'
                    ? 'bg-accent text-accent-ink font-semibold'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Lintasan 64 Tick
              </button>
            </div>

            {mode === 'random_walk' && (
              <button
                type="button"
                onClick={() => setSeed((s) => ((s * 17 + 31) % 9999) + 1)}
                className="min-h-[36px] px-3 py-1 bg-recess border border-line rounded-control text-xs font-medium text-ink hover:border-accent"
              >
                Acak Seed ({seed})
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadWaveCsv(data)}
              className="min-h-[36px] px-3 py-1 bg-recess border border-line rounded-control text-xs font-medium text-ink hover:border-accent"
            >
              Unduh CSV
            </button>
          </div>
        </div>

        {/* Trajectory Chart */}
        <div className="bg-recess border border-line rounded-control p-2">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Grafik lintasan Z per gelombang">
            {[0, 25, 50, 75, 100].map((yv) => (
              <g key={yv}>
                <line x1={padL} y1={yPx(yv)} x2={W - padR} y2={yPx(yv)} stroke="var(--border-line)" strokeDasharray="3 3" />
                <text x={padL - 6} y={yPx(yv) + 3} textAnchor="end" fontSize="10" fill="var(--ink-muted)">
                  {yv}
                </text>
              </g>
            ))}

            <polyline
              fill="none"
              stroke="var(--method-tsukamoto)"
              strokeWidth={2}
              strokeDasharray="6 4"
              points={linePts(data.steps.map((s) => s.z_tsukamoto))}
            />
            <polyline
              fill="none"
              stroke="var(--method-sugeno)"
              strokeWidth={2}
              strokeDasharray="8 3 2 3"
              points={linePts(data.steps.map((s) => s.z_sugeno))}
            />
            <polyline
              fill="none"
              stroke="var(--method-mamdani)"
              strokeWidth={2.4}
              points={linePts(data.steps.map((s) => s.z_mamdani))}
            />
          </svg>
        </div>

        {/* Summary Cards */}
        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 text-xs font-mono tabular-nums">
          {METHOD_ORDER.map((mKey) => {
            const sum = data.summary[mKey]
            return (
              <li key={mKey} className="bg-recess border border-line rounded-control p-3">
                <span className="font-sans font-semibold text-ink block mb-1">
                  {METHOD_META[mKey].title}
                </span>
                <div className="flex justify-between text-ink-secondary">
                  <span>Mean Z: {sum.mean_z.toFixed(2)}</span>
                  <span>Mean |ΔZ|: {sum.mean_abs_dz.toFixed(2)}</span>
                </div>
                <div className="text-ink-muted mt-0.5">
                  Lonjakan Maks |ΔZ|: {sum.max_abs_dz.toFixed(2)}
                </div>
              </li>
            )
          })}
        </ul>

        {loading && (
          <p className="text-xs text-ink-muted font-mono mt-2">Menyinkronkan simulasi…</p>
        )}
      </section>

      {/* Step Table */}
      <section
        aria-labelledby="heading-wave-table"
        className="bg-panel border border-line rounded-panel p-4 sm:p-5"
      >
        <h2 id="heading-wave-table" className="text-base font-semibold text-ink mb-3">
          Rincian Tahap ({data.count} Baris)
        </h2>
        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
          <table className="w-full border-collapse text-xs font-mono tabular-nums min-w-[580px]">
            <thead className="sticky top-0 bg-recess border-b border-line text-ink-muted">
              <tr>
                <th className="p-2 text-left font-sans">Tahap</th>
                <th className="p-2 text-right">HP</th>
                <th className="p-2 text-right">Acc</th>
                <th className="p-2 text-right text-mamdani">Z Mam (Dmg)</th>
                <th className="p-2 text-right text-tsukamoto">Z Tsu</th>
                <th className="p-2 text-right text-sugeno">Z Sug</th>
                <th className="p-2 text-right font-sans">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {data.steps.map((row) => (
                <tr key={row.step} className="border-b border-line hover:bg-elevated/50">
                  <td className="p-2 font-sans text-ink">{row.label}</td>
                  <td className="p-2 text-right">{row.hp.toFixed(0)}%</td>
                  <td className="p-2 text-right">{row.acc.toFixed(0)}%</td>
                  <td className="p-2 text-right font-semibold text-ink">
                    {row.z_mamdani.toFixed(2)} ({row.dmg_mamdani.toFixed(1)} HP)
                  </td>
                  <td className="p-2 text-right text-ink-secondary">{row.z_tsukamoto.toFixed(2)}</td>
                  <td className="p-2 text-right text-ink-secondary">{row.z_sugeno.toFixed(2)}</td>
                  <td className="p-2 text-right">
                    <button
                      type="button"
                      onClick={() => onInspectStep(row.hp, row.acc)}
                      className="min-h-[30px] px-2.5 py-1 rounded bg-recess border border-line font-sans text-xs text-ink hover:border-accent"
                    >
                      Uji
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
