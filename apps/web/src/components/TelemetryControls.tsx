'use client'

import React from 'react'
import { QUICK_PRESETS } from '../constants'
import type { FuzzificationValues, TelemetryInputState } from '../types'

interface TelemetryControlsProps {
  input: TelemetryInputState
  fuzzification: FuzzificationValues
  onChange: (next: Partial<TelemetryInputState>) => void
}

export function TelemetryControls({
  input,
  fuzzification,
  onChange,
}: TelemetryControlsProps): React.JSX.Element {
  const clampNum = (val: string, min: number, max: number, fallback: number): number => {
    const parsed = Number(val)
    if (!Number.isFinite(parsed)) return fallback
    return Math.min(Math.max(Math.round(parsed * 10) / 10, min), max)
  }

  return (
    <section
      aria-labelledby="heading-telemetry-input"
      className="bg-panel border border-line rounded-panel p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 id="heading-telemetry-input" className="text-base font-semibold text-ink">
          Input Telemetri Pemain
        </h2>
        <div className="flex items-center gap-2">
          <label htmlFor="input-base-dmg" className="text-xs text-ink-muted">
            Damage Dasar (HP)
          </label>
          <input
            id="input-base-dmg"
            type="number"
            min={1}
            max={500}
            step={1}
            value={input.baseDamage}
            onChange={(e) =>
              onChange({ baseDamage: clampNum(e.target.value, 1, 500, input.baseDamage) })
            }
            className="w-20 min-h-[38px] px-2.5 py-1 bg-recess border border-line rounded-control text-right font-mono text-sm text-ink tabular-nums focus:outline-none focus:border-accent"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Input X1: HP */}
        <div className="bg-recess border border-line rounded-control p-3.5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="slider-hp" className="text-sm font-medium text-ink">
              Sisa HP Pemain (<span className="font-mono">X1</span>)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="number-hp"
                aria-label="Angka Sisa HP Pemain"
                type="number"
                min={1}
                max={100}
                step={1}
                value={input.hp}
                onChange={(e) => onChange({ hp: clampNum(e.target.value, 1, 100, input.hp) })}
                className="w-16 min-h-[36px] px-2 bg-panel border border-line rounded-control text-right font-mono text-sm font-semibold text-ink tabular-nums focus:outline-none focus:border-accent"
              />
              <span className="text-xs font-mono text-ink-muted">%</span>
            </div>
          </div>

          <input
            id="slider-hp"
            type="range"
            min={1}
            max={100}
            step={0.5}
            value={input.hp}
            onChange={(e) => onChange({ hp: Number(e.target.value) })}
            className="telemetry-slider"
          />

          <ul className="grid grid-cols-3 gap-1.5 mt-1 text-xs font-mono tabular-nums" aria-label="Derajat keanggotaan HP">
            {(
              [
                ['Kritis', fuzzification.hp.Kritis],
                ['Normal', fuzzification.hp.Normal],
                ['Aman', fuzzification.hp.Aman],
              ] as const
            ).map(([term, val]) => (
              <li
                key={term}
                className={`px-2 py-1 rounded border text-center ${
                  val > 0
                    ? 'bg-elevated border-line-strong text-ink font-medium'
                    : 'bg-panel border-line text-ink-muted'
                }`}
              >
                {term}: {val.toFixed(2)}
              </li>
            ))}
          </ul>
        </div>

        {/* Input X2: Akurasi */}
        <div className="bg-recess border border-line rounded-control p-3.5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="slider-acc" className="text-sm font-medium text-ink">
              Akurasi Serangan (<span className="font-mono">X2</span>)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="number-acc"
                aria-label="Angka Akurasi Serangan"
                type="number"
                min={0}
                max={100}
                step={1}
                value={input.acc}
                onChange={(e) => onChange({ acc: clampNum(e.target.value, 0, 100, input.acc) })}
                className="w-16 min-h-[36px] px-2 bg-panel border border-line rounded-control text-right font-mono text-sm font-semibold text-ink tabular-nums focus:outline-none focus:border-accent"
              />
              <span className="text-xs font-mono text-ink-muted">%</span>
            </div>
          </div>

          <input
            id="slider-acc"
            type="range"
            min={0}
            max={100}
            step={0.5}
            value={input.acc}
            onChange={(e) => onChange({ acc: Number(e.target.value) })}
            className="telemetry-slider"
          />

          <ul className="grid grid-cols-3 gap-1.5 mt-1 text-xs font-mono tabular-nums" aria-label="Derajat keanggotaan Akurasi">
            {(
              [
                ['Buruk', fuzzification.acc.Buruk],
                ['Cukup', fuzzification.acc.Cukup],
                ['Tajam', fuzzification.acc.Tajam],
              ] as const
            ).map(([term, val]) => (
              <li
                key={term}
                className={`px-2 py-1 rounded border text-center ${
                  val > 0
                    ? 'bg-elevated border-line-strong text-ink font-medium'
                    : 'bg-panel border-line text-ink-muted'
                }`}
              >
                {term}: {val.toFixed(2)}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Preset Chips */}
      <div className="mt-4 pt-3 border-t border-line flex items-center gap-2 overflow-x-auto pb-1">
        <span className="text-xs text-ink-muted shrink-0">Preset:</span>
        {QUICK_PRESETS.map((preset) => {
          const isCurrent = input.hp === preset.hp && input.acc === preset.acc
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange({ hp: preset.hp, acc: preset.acc })}
              className={`min-h-[38px] px-3 py-1.5 rounded-control text-xs font-medium shrink-0 border transition-colors ${
                isCurrent
                  ? 'bg-accent text-accent-ink border-accent font-semibold'
                  : 'bg-recess text-ink-secondary border-line hover:bg-elevated hover:text-ink'
              }`}
            >
              {preset.label}
            </button>
          )
        })}
      </div>
    </section>
  )
}
