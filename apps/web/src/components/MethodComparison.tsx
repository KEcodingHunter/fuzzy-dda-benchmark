'use client'

import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import React, { useEffect, useRef } from 'react'
import { METHOD_META, METHOD_ORDER } from '../constants'
import type { DDAZone, InferPointResponse, MethodKey } from '../types'
import { AnimatedNumber } from './AnimatedNumber'

gsap.registerPlugin(useGSAP)

interface MethodComparisonProps {
  result: InferPointResponse
  focusedMethod: MethodKey | null
  onSelectMethod: (method: MethodKey) => void
}

function zoneChipStyle(zone: DDAZone): string {
  if (zone === 'Dipermudah') {
    return 'text-zone-easy border-zone-easy/35 bg-zone-easy/10'
  }
  if (zone === 'Seimbang') {
    return 'text-zone-flow border-zone-flow/35 bg-zone-flow/10'
  }
  return 'text-zone-hard border-zone-hard/35 bg-zone-hard/10'
}

export function MethodComparison({
  result,
  focusedMethod,
  onSelectMethod,
}: MethodComparisonProps): React.JSX.Element {
  const containerRef = useRef<HTMLElement | null>(null)
  const barRefs = useRef<Record<MethodKey, HTMLDivElement | null>>({
    Mamdani: null,
    Tsukamoto: null,
    Sugeno: null,
  })
  const quickBarsRef = useRef<Partial<Record<MethodKey, (val: number) => void>>>({})

  // Initialize persistent gsap.quickTo setters ONCE (zero tween teardown during mobile drag)
  useGSAP(
    () => {
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches

      METHOD_ORDER.forEach((key) => {
        const el = barRefs.current[key]
        if (!el) return
        if (prefersReduced) {
          quickBarsRef.current[key] = (v: number) => {
            el.style.transform = `scaleX(${v})`
          }
        } else {
          quickBarsRef.current[key] = gsap.quickTo(el, 'scaleX', {
            duration: 0.24,
            ease: 'power2.out',
          })
        }
      })
    },
    { scope: containerRef },
  )

  useEffect(() => {
    METHOD_ORDER.forEach((key) => {
      const ratio = Math.min(Math.max(result.methods[key].z / 100, 0), 1)
      quickBarsRef.current[key]?.(ratio)
    })
  }, [result.methods.Mamdani.z, result.methods.Tsukamoto.z, result.methods.Sugeno.z])

  return (
    <section
      ref={containerRef}
      aria-labelledby="heading-method-cards"
      className="instrument-surface overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2">
        <h2 id="heading-method-cards" className="text-sm font-bold text-ink">
          Output Indeks Kesulitan (Z)
        </h2>
        <span className="text-xs text-ink-muted">Klik metode untuk menyorot kurva</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line">
        {METHOD_ORDER.map((key) => {
          const meta = METHOD_META[key]
          const data = result.methods[key]
          const isFocused = focusedMethod === key
          const isDimmed = focusedMethod !== null && focusedMethod !== key

          const exactNote =
            key === 'Mamdani'
              ? `Eksak ${result.methods.Mamdani.z_exact.toFixed(4)} · Δ ${result.methods.Mamdani.discretization_error.toFixed(4)}`
              : `Rasional ${key === 'Tsukamoto' ? result.methods.Tsukamoto.fraction_str : result.methods.Sugeno.fraction_str}`

          return (
            <button
              key={key}
              type="button"
              aria-pressed={isFocused}
              onClick={() => onSelectMethod(key)}
              className={`p-4 text-left flex flex-col justify-between gap-3.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                isFocused
                  ? 'bg-elevated/75'
                  : isDimmed
                    ? 'opacity-65 hover:opacity-95'
                    : 'hover:bg-elevated/35'
              }`}
            >
              {/* Top Label & Zone Chip */}
              <div className="w-full space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.cssVar }}
                    />
                    <span className="text-sm font-bold text-ink truncate">{meta.shortName}</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-medium rounded border shrink-0 ${zoneChipStyle(data.zone)}`}
                  >
                    {data.zone}
                  </span>
                </div>

                {/* Hero Z Score & Multiplier */}
                <div className="flex items-baseline justify-between gap-2">
                  <AnimatedNumber
                    value={data.z}
                    decimals={2}
                    className="text-3xl font-display font-bold text-ink tracking-tight"
                  />
                  <span className="font-mono text-xs text-ink-secondary tabular-nums">
                    <AnimatedNumber value={data.multiplier} decimals={2} suffix="x" />
                  </span>
                </div>

                {/* Z Scale Bar [0 .. 45 .. 55 .. 100] */}
                <div className="space-y-1">
                  <div className="relative h-2 w-full rounded-full bg-recess border border-line overflow-hidden">
                    <div
                      ref={(node: HTMLDivElement | null) => {
                        barRefs.current[key] = node
                      }}
                      className="h-full w-full origin-left rounded-full"
                      style={{
                        transform: `scaleX(${Math.min(Math.max(data.z / 100, 0), 1)})`,
                        backgroundColor: meta.cssVar,
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-px bg-ink/30"
                      style={{ left: '45%' }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-px bg-ink/30"
                      style={{ left: '55%' }}
                    />
                  </div>
                </div>
              </div>

              {/* Damage & Exact Precision Footer */}
              <div className="w-full pt-2.5 border-t border-line/80 space-y-1 text-xs font-mono tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted font-sans">Damage Musuh</span>
                  <AnimatedNumber
                    value={data.enemy_damage}
                    decimals={2}
                    suffix=" HP"
                    className="font-semibold text-ink"
                  />
                </div>
                <div className="text-[11px] text-ink-muted truncate" title={exactNote}>
                  {exactNote}
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
