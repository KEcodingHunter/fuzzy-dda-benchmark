'use client'

import React from 'react'
import { METHOD_META, METHOD_ORDER } from '../constants'
import type { DDAZone, InferPointResponse } from '../types'

interface MethodComparisonProps {
  result: InferPointResponse
}

function zoneBadgeClass(zone: DDAZone): string {
  if (zone === 'Dipermudah') return 'text-zone-easy border-zone-easy/40 bg-zone-easy/10'
  if (zone === 'Seimbang') return 'text-zone-flow border-zone-flow/40 bg-zone-flow/10'
  return 'text-zone-hard border-zone-hard/40 bg-zone-hard/10'
}

function methodBorderTopClass(key: 'Mamdani' | 'Tsukamoto' | 'Sugeno'): string {
  if (key === 'Mamdani') return 'border-t-mamdani'
  if (key === 'Tsukamoto') return 'border-t-tsukamoto'
  return 'border-t-sugeno'
}

function methodTextClass(key: 'Mamdani' | 'Tsukamoto' | 'Sugeno'): string {
  if (key === 'Mamdani') return 'text-mamdani'
  if (key === 'Tsukamoto') return 'text-tsukamoto'
  return 'text-sugeno'
}

export function MethodComparison({ result }: MethodComparisonProps): React.JSX.Element {
  return (
    <section aria-labelledby="heading-method-cards">
      <h2 id="heading-method-cards" className="sr-only">
        Perbandingan Hasil Tiga Metode Fuzzy
      </h2>
      <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {METHOD_ORDER.map((key) => {
          const meta = METHOD_META[key]
          const data = result.methods[key]
          const exactLabel =
            key === 'Mamdani'
              ? `Kalkulus Eksak: ${result.methods.Mamdani.z_exact.toFixed(4)} (Δ ${result.methods.Mamdani.discretization_error.toFixed(4)})`
              : `Pecahan Eksak: ${key === 'Tsukamoto' ? result.methods.Tsukamoto.fraction_str : result.methods.Sugeno.fraction_str}`

          return (
            <li
              key={key}
              className={`bg-panel border border-line border-t-[3px] ${methodBorderTopClass(key)} rounded-panel p-4 flex flex-col justify-between gap-3`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className={`text-sm font-semibold ${methodTextClass(key)}`}>
                      {meta.title}
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">{meta.shortFormula}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-xs font-medium rounded border shrink-0 ${zoneBadgeClass(data.zone)}`}
                  >
                    {data.zone}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-xs text-ink-muted block">Indeks Kesulitan Z</span>
                    <span className="text-3xl font-bold font-mono text-ink tabular-nums">
                      {data.z.toFixed(4)}
                    </span>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-xs text-ink-muted block">Multiplier</span>
                    <span className="text-base font-semibold text-ink">
                      {data.multiplier.toFixed(4)}x
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-line flex flex-col gap-1.5 text-xs font-mono tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Damage Musuh</span>
                  <span className="font-semibold text-ink">{data.enemy_damage.toFixed(2)} HP</span>
                </div>
                <div className="px-2.5 py-1.5 bg-recess border border-line rounded text-ink-secondary truncate">
                  {exactLabel}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
