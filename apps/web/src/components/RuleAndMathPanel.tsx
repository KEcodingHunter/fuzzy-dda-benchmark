'use client'

import React from 'react'
import type { InferPointResponse, RuleTraceItem } from '../types'

interface RuleAndMathPanelProps {
  result: InferPointResponse
}

const HP_TERMS: ReadonlyArray<'Kritis' | 'Normal' | 'Aman'> = ['Kritis', 'Normal', 'Aman']
const ACC_TERMS: ReadonlyArray<'Buruk' | 'Cukup' | 'Tajam'> = ['Buruk', 'Cukup', 'Tajam']

function outBadgeColor(label: RuleTraceItem['then_z']): string {
  if (label === 'Dipermudah') return 'text-zone-easy'
  if (label === 'Seimbang') return 'text-zone-flow'
  return 'text-zone-hard'
}

export function RuleAndMathPanel({ result }: RuleAndMathPanelProps): React.JSX.Element {
  const ruleMap = new Map<string, RuleTraceItem>()
  for (const r of result.rules) {
    ruleMap.set(`${r.if_hp}-${r.and_acc}`, r)
  }

  const activeRules = result.rules.filter((r) => r.active)

  return (
    <div className="space-y-5">
      {/* 3x3 Visual Rule Matrix */}
      <section
        aria-labelledby="heading-rule-matrix"
        className="bg-panel border border-line rounded-panel p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 id="heading-rule-matrix" className="text-base font-semibold text-ink">
            Matriks 9 Aturan Fuzzy (Implikasi MIN)
          </h2>
          <span className="text-xs font-mono text-ink-secondary tabular-nums">
            Aktif: {result.active_rule_count}/9 · Σα = {result.sum_alpha.toFixed(4)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs min-w-[520px]">
            <thead>
              <tr>
                <th className="p-2 text-left text-ink-muted font-medium border border-line bg-recess">
                  HP \ Akurasi
                </th>
                {ACC_TERMS.map((accTerm) => (
                  <th
                    key={accTerm}
                    className="p-2 text-left text-ink font-semibold border border-line bg-recess font-mono tabular-nums"
                  >
                    {accTerm} (μ={result.fuzzification.acc[accTerm].toFixed(2)})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {HP_TERMS.map((hpTerm) => (
                <tr key={hpTerm}>
                  <th className="p-2 text-left text-ink font-semibold border border-line bg-recess font-mono tabular-nums">
                    {hpTerm}
                    <span className="block text-ink-muted font-normal">
                      μ={result.fuzzification.hp[hpTerm].toFixed(2)}
                    </span>
                  </th>
                  {ACC_TERMS.map((accTerm) => {
                    const cell = ruleMap.get(`${hpTerm}-${accTerm}`)
                    if (!cell) return <td key={accTerm} className="border border-line" />
                    return (
                      <td
                        key={accTerm}
                        className={`p-3 border align-top transition-colors ${
                          cell.active
                            ? 'bg-elevated border-accent'
                            : 'bg-panel border-line opacity-60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-mono font-bold text-ink">{cell.id}</span>
                          <span className={`font-semibold ${outBadgeColor(cell.then_z)}`}>
                            {cell.then_z}
                          </span>
                        </div>
                        <div className="font-mono tabular-nums text-ink-secondary flex justify-between">
                          <span>α = {cell.alpha.toFixed(4)}</span>
                          <span>{cell.weight_pct.toFixed(1)}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full bg-recess rounded overflow-hidden">
                          <div
                            className="h-full bg-accent transition-all duration-150"
                            style={{ width: `${Math.min(cell.weight_pct, 100)}%` }}
                          />
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Dynamic Defuzzification Breakdown */}
      <section
        aria-labelledby="heading-defuzz-breakdown"
        className="bg-panel border border-line rounded-panel p-4 sm:p-5"
      >
        <h2 id="heading-defuzz-breakdown" className="text-base font-semibold text-ink mb-4">
          Substitusi Defuzzifikasi (HP = {result.inputs.hp}%, Akurasi = {result.inputs.acc}%)
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 font-mono text-xs tabular-nums">
          {/* Mamdani */}
          <div className="bg-recess border border-line rounded-control p-3.5 space-y-2">
            <h3 className="text-sm font-sans font-semibold text-mamdani">Fuzzy Mamdani</h3>
            <div className="text-ink-muted">
              Potong MAX: Mudah={result.methods.Mamdani.max_clipping.Dipermudah.toFixed(2)}, Seimbang=
              {result.methods.Mamdani.max_clipping.Seimbang.toFixed(2)}, Sulit=
              {result.methods.Mamdani.max_clipping.Dipersulit.toFixed(2)}
            </div>
            <div className="pt-2 border-t border-line space-y-1 text-ink-secondary">
              <div className="flex justify-between">
                <span>Σ(z · μ)</span>
                <span>{result.methods.Mamdani.numerator.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span>Σ μ(z)</span>
                <span>{result.methods.Mamdani.denominator.toFixed(4)}</span>
              </div>
              <div className="flex justify-between font-bold text-ink">
                <span>Z Centroid (201 ttk)</span>
                <span>{result.methods.Mamdani.z.toFixed(4)}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Z Kalkulus Eksak</span>
                <span>{result.methods.Mamdani.z_exact.toFixed(4)}</span>
              </div>
            </div>
          </div>

          {/* Tsukamoto */}
          <div className="bg-recess border border-line rounded-control p-3.5 space-y-2">
            <h3 className="text-sm font-sans font-semibold text-tsukamoto">Fuzzy Tsukamoto</h3>
            <ul className="space-y-1 text-ink-muted">
              {activeRules.map((r) => (
                <li key={r.id} className="flex justify-between">
                  <span>
                    {r.id}: α={r.alpha.toFixed(2)} × z={r.tsukamoto_z.toFixed(1)}
                  </span>
                  <span>{r.tsukamoto_prod.toFixed(3)}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2 border-t border-line space-y-1 text-ink-secondary">
              <div className="flex justify-between">
                <span>Σ(α · z) / Σα</span>
                <span>
                  {result.methods.Tsukamoto.numerator.toFixed(3)} / {result.sum_alpha.toFixed(3)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-ink">
                <span>Z Terbobot</span>
                <span>{result.methods.Tsukamoto.z.toFixed(4)}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Pecahan Rasional</span>
                <span>{result.methods.Tsukamoto.fraction_str}</span>
              </div>
            </div>
          </div>

          {/* Sugeno */}
          <div className="bg-recess border border-line rounded-control p-3.5 space-y-2">
            <h3 className="text-sm font-sans font-semibold text-sugeno">Fuzzy Sugeno Orde-Nol</h3>
            <ul className="space-y-1 text-ink-muted">
              {activeRules.map((r) => (
                <li key={r.id} className="flex justify-between">
                  <span>
                    {r.id}: α={r.alpha.toFixed(2)} × k={r.sugeno_k.toFixed(0)}
                  </span>
                  <span>{r.sugeno_prod.toFixed(3)}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2 border-t border-line space-y-1 text-ink-secondary">
              <div className="flex justify-between">
                <span>Σ(α · k) / Σα</span>
                <span>
                  {result.methods.Sugeno.numerator.toFixed(3)} / {result.sum_alpha.toFixed(3)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-ink">
                <span>Z Singleton</span>
                <span>{result.methods.Sugeno.z.toFixed(4)}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Pecahan Rasional</span>
                <span>{result.methods.Sugeno.fraction_str}</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
