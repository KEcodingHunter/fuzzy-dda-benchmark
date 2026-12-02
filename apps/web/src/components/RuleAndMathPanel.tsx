'use client'

import gsap from 'gsap'
import React, { useEffect, useRef, useState } from 'react'
import type { InferPointResponse, MethodKey, RuleTraceItem } from '../types'
import { SegmentedControl, type SegmentedOption } from './SegmentedControl'

interface RuleAndMathPanelProps {
  result: InferPointResponse
}

const HP_TERMS: ReadonlyArray<'Kritis' | 'Normal' | 'Aman'> = ['Kritis', 'Normal', 'Aman']
const ACC_TERMS: ReadonlyArray<'Buruk' | 'Cukup' | 'Tajam'> = ['Buruk', 'Cukup', 'Tajam']

const PROOF_TABS: ReadonlyArray<SegmentedOption<MethodKey>> = [
  { value: 'Mamdani', label: 'Mamdani', dotColor: 'var(--method-mamdani)' },
  { value: 'Tsukamoto', label: 'Tsukamoto', dotColor: 'var(--method-tsukamoto)' },
  { value: 'Sugeno', label: 'Sugeno', dotColor: 'var(--method-sugeno)' },
]

function consequentColor(label: RuleTraceItem['then_z']): {
  text: string
  bar: string
} {
  if (label === 'Dipermudah') {
    return { text: 'text-zone-easy', bar: 'var(--zone-easy)' }
  }
  if (label === 'Seimbang') {
    return { text: 'text-zone-flow', bar: 'var(--zone-flow)' }
  }
  return { text: 'text-zone-hard', bar: 'var(--zone-hard)' }
}

export function RuleAndMathPanel({ result }: RuleAndMathPanelProps): React.JSX.Element {
  const [proofMethod, setProofMethod] = useState<MethodKey>('Mamdani')
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null)

  const panelRef = useRef<HTMLDivElement | null>(null)
  const prevActiveIdsRef = useRef<Set<string>>(
    new Set(result.rules.filter((r) => r.active).map((r) => r.id)),
  )

  const ruleMap = new Map<string, RuleTraceItem>()
  for (const r of result.rules) {
    ruleMap.set(`${r.if_hp}-${r.and_acc}`, r)
  }

  const activeRules = result.rules.filter((r) => r.active)
  const inspectedRule =
    result.rules.find((r) => r.id === selectedRuleId) ?? activeRules[0] ?? result.rules[0]

  // Persistent GSAP firing bar updates without per-drag ctx.revert() teardown
  useEffect(() => {
    const root = panelRef.current
    if (!root) return

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const nextActiveSet = new Set<string>()
    for (const r of result.rules) {
      if (r.active) nextActiveSet.add(r.id)

      const bar = root.querySelector<HTMLElement>(`[data-rule-bar="${r.id}"]`)
      if (bar) {
        const target = Math.min(Math.max(r.weight_pct / 100, 0), 1)
        if (prefersReduced) {
          bar.style.transform = `scaleX(${target})`
        } else {
          gsap.to(bar, {
            scaleX: target,
            duration: 0.22,
            ease: 'power2.out',
            overwrite: 'auto',
          })
        }
      }

      if (!prefersReduced && r.active && !prevActiveIdsRef.current.has(r.id)) {
        const cell = root.querySelector<HTMLElement>(`[data-rule-cell="${r.id}"]`)
        if (cell) {
          gsap.fromTo(
            cell,
            { scale: 0.98 },
            { scale: 1, duration: 0.22, ease: 'power2.out', clearProps: 'transform', overwrite: 'auto' },
          )
        }
      }
    }

    prevActiveIdsRef.current = nextActiveSet
  }, [result.rules])

  return (
    <div ref={panelRef} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left 7 Cols: Interactive 3x3 Rule Firing Matrix */}
      <section
        aria-labelledby="heading-rule-matrix"
        className="xl:col-span-7 instrument-surface p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="heading-rule-matrix" className="text-base font-bold text-ink">
              Matriks 9 Aturan Fuzzy (Implikasi MIN)
            </h2>
            <p className="text-xs text-ink-muted">
              α = min(μ_HP, μ_Akurasi) · Klik sel aturan untuk melihat substitusi
            </p>
          </div>
          <span className="px-2.5 py-1 rounded bg-recess border border-line text-xs font-mono text-ink-secondary tabular-nums">
            Aktif {result.active_rule_count}/9 · Σα {result.sum_alpha.toFixed(4)}
          </span>
        </div>

        {/* Column Headers & 3x3 Rule Grid (safe horizontal scroll on narrow 375px phones) */}
        <div className="overflow-x-auto -mx-1 px-1 pb-1">
          <div className="min-w-[460px] space-y-2">
            <div className="grid grid-cols-12 gap-2 items-end text-xs font-mono tabular-nums">
              <div className="col-span-3 text-[11px] text-ink-muted px-2 py-1">HP \ Akurasi</div>
              {ACC_TERMS.map((accTerm) => {
                const mu = result.fuzzification.acc[accTerm]
                return (
                  <div
                    key={accTerm}
                    className={`col-span-3 px-2.5 py-1.5 rounded-control border text-center ${
                      mu > 0
                        ? 'bg-recess border-line-strong text-ink font-semibold'
                        : 'bg-recess/80 border-line text-ink-muted'
                    }`}
                  >
                    <span className="font-sans block text-xs">{accTerm}</span>
                    <span className="text-[11px]">μ={mu.toFixed(2)}</span>
                  </div>
                )
              })}
            </div>

            {/* 3 Rows (HP) x 3 Rule Pads */}
            {HP_TERMS.map((hpTerm) => {
              const muHp = result.fuzzification.hp[hpTerm]
              return (
                <div key={hpTerm} className="grid grid-cols-12 gap-2 items-stretch">
                  {/* Row Header */}
                  <div
                    className={`col-span-3 px-2.5 py-2 rounded-control border flex flex-col justify-center font-mono tabular-nums ${
                      muHp > 0
                        ? 'bg-recess border-line-strong text-ink font-semibold'
                        : 'bg-recess/80 border-line text-ink-muted'
                    }`}
                  >
                    <span className="font-sans text-xs">{hpTerm}</span>
                    <span className="text-[11px]">μ={muHp.toFixed(2)}</span>
                  </div>

                  {/* 3 Rule Cells */}
                  {ACC_TERMS.map((accTerm) => {
                    const cell = ruleMap.get(`${hpTerm}-${accTerm}`)
                    if (!cell) return <div key={accTerm} className="col-span-3" />
                    const colors = consequentColor(cell.then_z)
                    const isSelected = inspectedRule?.id === cell.id

                    return (
                      <button
                        key={cell.id}
                        type="button"
                        data-rule-cell={cell.id}
                        onClick={() => setSelectedRuleId(cell.id)}
                        className={`col-span-3 p-2.5 rounded-control border text-left flex flex-col justify-between gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          cell.active
                            ? isSelected
                              ? 'bg-elevated border-accent shadow-sm'
                              : 'bg-elevated/85 border-line-strong hover:border-accent/70'
                            : isSelected
                              ? 'bg-recess border-line-strong text-ink-secondary'
                              : 'bg-recess/80 border-line text-ink-muted hover:border-line-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-xs font-bold text-ink">{cell.id}</span>
                          <span className={`text-[11px] font-semibold truncate ${colors.text}`}>
                            {cell.then_z}
                          </span>
                        </div>

                        <div className="font-mono text-[11px] tabular-nums flex items-baseline justify-between gap-1 text-ink-secondary">
                          <span>α {cell.alpha.toFixed(2)}</span>
                          <span className="text-ink-muted">{cell.weight_pct.toFixed(0)}%</span>
                        </div>

                        <div className="h-1.5 w-full rounded-full bg-canvas/70 overflow-hidden">
                          <div
                            data-rule-bar={cell.id}
                            className="h-full w-full origin-left rounded-full"
                            style={{
                              transform: `scaleX(${Math.min(cell.weight_pct / 100, 1)})`,
                              backgroundColor: colors.bar,
                            }}
                          />
                        </div>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>

        {/* Selected Rule Micro-Inspector */}
        {inspectedRule && (
          <div className="instrument-well px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <span className="text-ink">
              <strong>{inspectedRule.id}</strong>: IF HP {inspectedRule.if_hp} (
              {inspectedRule.mu_hp.toFixed(2)}) AND Acc {inspectedRule.and_acc} (
              {inspectedRule.mu_acc.toFixed(2)}) → <strong>{inspectedRule.then_z}</strong>
            </span>
            <span className="text-ink-secondary">
              α = {inspectedRule.alpha.toFixed(4)} · z_Tsu = {inspectedRule.tsukamoto_z.toFixed(2)} ·
              k_Sug = {inspectedRule.sugeno_k}
            </span>
          </div>
        )}
      </section>

      {/* Right 5 Cols: Live Defuzzification Substitution Ledger */}
      <section
        aria-labelledby="heading-defuzz-breakdown"
        className="xl:col-span-5 instrument-surface p-4 sm:p-5 space-y-4"
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 id="heading-defuzz-breakdown" className="text-base font-bold text-ink">
              Substitusi Defuzzifikasi
            </h2>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              ({result.inputs.hp}%, {result.inputs.acc}%)
            </span>
          </div>

          <SegmentedControl
            options={PROOF_TABS}
            value={proofMethod}
            onChange={setProofMethod}
            ariaLabel="Pilih rincian rumus metode"
            size="sm"
            variant="surface"
          />
        </div>

        {proofMethod === 'Mamdani' && (
          <div className="instrument-well p-4 space-y-3 font-mono text-xs tabular-nums">
            <div className="space-y-1.5">
              <span className="font-sans text-xs font-semibold text-ink-secondary block">
                1. Pemotongan Himpunan Output (Agregasi MAX)
              </span>
              <div className="grid grid-cols-3 gap-2 pt-0.5">
                {(
                  [
                    ['Mudah', result.methods.Mamdani.max_clipping.Dipermudah],
                    ['Seimbang', result.methods.Mamdani.max_clipping.Seimbang],
                    ['Sulit', result.methods.Mamdani.max_clipping.Dipersulit],
                  ] as const
                ).map(([lbl, val]) => (
                  <div key={lbl} className="bg-panel border border-line rounded px-2.5 py-1.5">
                    <span className="text-ink-muted block text-[11px]">{lbl}</span>
                    <span className="text-ink font-semibold">{val.toFixed(4)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2.5 border-t border-line space-y-1.5 text-ink-secondary">
              <span className="font-sans text-xs font-semibold text-ink-secondary block">
                2. Centroid Diskrit (201 Titik, Δz = 0.5) vs Kalkulus Eksak
              </span>
              <div className="flex justify-between">
                <span>Σ(z · μ_agg(z))</span>
                <span className="text-ink">{result.methods.Mamdani.numerator.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span>Σ μ_agg(z)</span>
                <span className="text-ink">{result.methods.Mamdani.denominator.toFixed(4)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-line font-bold text-mamdani text-sm">
                <span>Z Centroid</span>
                <span>{result.methods.Mamdani.z.toFixed(4)}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Integral Piecewise Eksak</span>
                <span>{result.methods.Mamdani.z_exact.toFixed(4)}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Galat Diskretisasi |ΔZ|</span>
                <span>{result.methods.Mamdani.discretization_error.toFixed(4)}</span>
              </div>
            </div>
          </div>
        )}

        {proofMethod === 'Tsukamoto' && (
          <div className="instrument-well p-4 space-y-3 font-mono text-xs tabular-nums">
            <div className="space-y-1.5">
              <span className="font-sans text-xs font-semibold text-ink-secondary block">
                1. Inversi Monoton Linier per Aturan Aktif
              </span>
              <ul className="space-y-1.5">
                {activeRules.map((r) => (
                  <li
                    key={r.id}
                    className="bg-panel border border-line rounded px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <span className="text-ink-secondary">
                      <strong className="text-ink">{r.id}</strong>: α={r.alpha.toFixed(3)} × z=
                      {r.tsukamoto_z.toFixed(2)}
                    </span>
                    <span className="font-semibold text-ink">{r.tsukamoto_prod.toFixed(4)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2.5 border-t border-line space-y-1.5 text-ink-secondary">
              <span className="font-sans text-xs font-semibold text-ink-secondary block">
                2. Rata-Rata Terbobot & Pecahan Rasional Eksak
              </span>
              <div className="flex justify-between">
                <span>Σ(α_i · z_i)</span>
                <span className="text-ink">{result.methods.Tsukamoto.numerator.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span>Σ α_i</span>
                <span className="text-ink">{result.sum_alpha.toFixed(4)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-line font-bold text-tsukamoto text-sm">
                <span>Z Terbobot</span>
                <span>{result.methods.Tsukamoto.z.toFixed(4)}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Pecahan Rasional (p/q)</span>
                <span className="text-ink">{result.methods.Tsukamoto.fraction_str}</span>
              </div>
            </div>
          </div>
        )}

        {proofMethod === 'Sugeno' && (
          <div className="instrument-well p-4 space-y-3 font-mono text-xs tabular-nums">
            <div className="space-y-1.5">
              <span className="font-sans text-xs font-semibold text-ink-secondary block">
                1. Evaluasi Konstanta Singleton k ∈ [20, 50, 80]
              </span>
              <ul className="space-y-1.5">
                {activeRules.map((r) => (
                  <li
                    key={r.id}
                    className="bg-panel border border-line rounded px-2.5 py-1.5 flex items-center justify-between gap-2"
                  >
                    <span className="text-ink-secondary">
                      <strong className="text-ink">{r.id}</strong>: α={r.alpha.toFixed(3)} × k=
                      {r.sugeno_k}
                    </span>
                    <span className="font-semibold text-ink">{r.sugeno_prod.toFixed(4)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2.5 border-t border-line space-y-1.5 text-ink-secondary">
              <span className="font-sans text-xs font-semibold text-ink-secondary block">
                2. Rata-Rata Terbobot & Pecahan Rasional Eksak
              </span>
              <div className="flex justify-between">
                <span>Σ(α_i · k_i)</span>
                <span className="text-ink">{result.methods.Sugeno.numerator.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span>Σ α_i</span>
                <span className="text-ink">{result.sum_alpha.toFixed(4)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-line font-bold text-sugeno text-sm">
                <span>Z Singleton</span>
                <span>{result.methods.Sugeno.z.toFixed(4)}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Pecahan Rasional (p/q)</span>
                <span className="text-ink">{result.methods.Sugeno.fraction_str}</span>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
