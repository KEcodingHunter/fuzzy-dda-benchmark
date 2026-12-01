'use client'

import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import React, { useRef } from 'react'
import { FUZZY_BREAKPOINTS, QUICK_PRESETS } from '../constants'
import type { InferPointResponse, TelemetryInputState } from '../types'
import { AnimatedNumber } from './AnimatedNumber'

gsap.registerPlugin(useGSAP)

interface TelemetryControlsProps {
  input: TelemetryInputState
  result: InferPointResponse
  onChange: (next: Partial<TelemetryInputState>) => void
}

export function TelemetryControls({
  input,
  result,
  onChange,
}: TelemetryControlsProps): React.JSX.Element {
  const panelRef = useRef<HTMLElement | null>(null)
  const hpFillRef = useRef<HTMLDivElement | null>(null)
  const accFillRef = useRef<HTMLDivElement | null>(null)

  const hpRatio = Math.min(Math.max((input.hp - 1) / 99, 0), 1)
  const accRatio = Math.min(Math.max(input.acc / 100, 0), 1)

  useGSAP(
    () => {
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches

      const dur = prefersReduced ? 0 : 0.22
      if (hpFillRef.current) {
        gsap.to(hpFillRef.current, {
          scaleX: hpRatio,
          duration: dur,
          ease: 'power2.out',
          overwrite: 'auto',
        })
      }
      if (accFillRef.current) {
        gsap.to(accFillRef.current, {
          scaleX: accRatio,
          duration: dur,
          ease: 'power2.out',
          overwrite: 'auto',
        })
      }

      const muBars = panelRef.current?.querySelectorAll<HTMLElement>('[data-mu-bar]')
      muBars?.forEach((bar) => {
        const target = Number(bar.dataset.muVal ?? '0')
        gsap.to(bar, {
          scaleX: Math.min(Math.max(target, 0), 1),
          duration: prefersReduced ? 0 : 0.26,
          ease: 'power3.out',
          overwrite: 'auto',
        })
      })
    },
    { scope: panelRef, dependencies: [hpRatio, accRatio, result.fuzzification] },
  )

  const clampNum = (val: string, min: number, max: number, fallback: number): number => {
    const parsed = Number(val)
    if (!Number.isFinite(parsed)) return fallback
    return Math.min(Math.max(Math.round(parsed * 10) / 10, min), max)
  }

  const zVals = [
    result.methods.Mamdani.z,
    result.methods.Tsukamoto.z,
    result.methods.Sugeno.z,
  ]
  const methodSpread = Math.max(...zVals) - Math.min(...zVals)

  return (
    <section
      ref={panelRef}
      aria-labelledby="heading-telemetry-input"
      className="instrument-surface p-4 sm:p-5 space-y-5"
    >
      {/* Header & Base Damage */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="heading-telemetry-input" className="text-base font-bold text-ink">
            Telemetri Pemain
          </h2>
          <p className="text-xs text-ink-muted">
            Geser input atau pilih profil uji
          </p>
        </div>

        <div className="flex items-center gap-2 bg-recess border border-line rounded-control px-2.5 py-1">
          <label htmlFor="input-base-dmg" className="text-xs text-ink-secondary">
            Dmg Dasar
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
            className="w-16 min-h-[30px] px-1.5 bg-panel border border-line rounded text-right font-mono text-xs font-semibold text-ink tabular-nums focus:outline-none focus:border-accent"
          />
          <span className="text-[11px] font-mono text-ink-muted">HP</span>
        </div>
      </div>

      {/* X1: Sisa HP Pemain */}
      <div className="instrument-well p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="slider-hp" className="text-sm font-semibold text-ink">
            Sisa HP <span className="font-mono text-xs font-normal text-ink-muted">(X1)</span>
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Kurangi HP 1 persen"
              onClick={() => onChange({ hp: Math.max(1, Math.round((input.hp - 1) * 10) / 10) })}
              className="w-7 h-7 rounded bg-panel border border-line text-ink-secondary hover:text-ink hover:border-line-strong font-mono text-xs flex items-center justify-center"
            >
              -
            </button>
            <div className="flex items-center bg-panel border border-line rounded px-2 h-7">
              <input
                id="number-hp"
                aria-label="Angka Sisa HP Pemain"
                type="number"
                min={1}
                max={100}
                step={1}
                value={input.hp}
                onChange={(e) => onChange({ hp: clampNum(e.target.value, 1, 100, input.hp) })}
                className="w-12 bg-transparent text-right font-mono text-xs font-semibold text-ink tabular-nums focus:outline-none"
              />
              <span className="text-[11px] font-mono text-ink-muted ml-0.5">%</span>
            </div>
            <button
              type="button"
              aria-label="Tambah HP 1 persen"
              onClick={() => onChange({ hp: Math.min(100, Math.round((input.hp + 1) * 10) / 10) })}
              className="w-7 h-7 rounded bg-panel border border-line text-ink-secondary hover:text-ink hover:border-line-strong font-mono text-xs flex items-center justify-center"
            >
              +
            </button>
          </div>
        </div>

        {/* Custom Vernier Track + Native Range */}
        <div className="relative flex items-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 h-2.5 rounded-full bg-panel border border-line overflow-hidden"
          >
            <div
              ref={hpFillRef}
              className="h-full w-full origin-left will-change-transform"
              style={{
                transform: `scaleX(${hpRatio})`,
                backgroundImage:
                  'linear-gradient(90deg, var(--zone-hard) 0%, var(--zone-flow) 50%, var(--zone-easy) 100%)',
              }}
            />
          </div>
          <input
            id="slider-hp"
            type="range"
            min={1}
            max={100}
            step={0.5}
            value={input.hp}
            onChange={(e) => onChange({ hp: Number(e.target.value) })}
            className="vernier-input"
          />
        </div>

        {/* Fuzzy Breakpoint Scale */}
        <div className="relative h-3.5 text-[10px] font-mono text-ink-muted select-none" aria-hidden="true">
          <span className="absolute left-0">1</span>
          {FUZZY_BREAKPOINTS.map((bp) => (
            <span
              key={bp}
              className="absolute -translate-x-1/2"
              style={{ left: `${((bp - 1) / 99) * 100}%` }}
            >
              {bp}
            </span>
          ))}
          <span className="absolute right-0">100</span>
        </div>

        {/* Live Membership Pills */}
        <ul className="grid grid-cols-3 gap-2 pt-0.5" aria-label="Derajat keanggotaan HP">
          {(
            [
              ['Kritis', result.fuzzification.hp.Kritis, 'var(--zone-hard)'],
              ['Normal', result.fuzzification.hp.Normal, 'var(--zone-flow)'],
              ['Aman', result.fuzzification.hp.Aman, 'var(--zone-easy)'],
            ] as const
          ).map(([term, val, color]) => {
            const active = val > 0
            return (
              <li
                key={term}
                className={`relative overflow-hidden rounded-control border px-2.5 py-1.5 transition-colors ${
                  active
                    ? 'bg-panel border-line-strong text-ink'
                    : 'bg-panel/85 border-line text-ink-muted'
                }`}
              >
                <div className="flex items-baseline justify-between gap-1 text-xs">
                  <span className={active ? 'font-semibold' : 'font-normal'}>{term}</span>
                  <span className="font-mono tabular-nums text-[11px]">{val.toFixed(2)}</span>
                </div>
                <div className="mt-1.5 h-1 w-full rounded-full bg-recess overflow-hidden">
                  <div
                    data-mu-bar
                    data-mu-val={val}
                    className="h-full w-full origin-left will-change-transform"
                    style={{
                      transform: `scaleX(${val})`,
                      backgroundColor: color,
                    }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {/* X2: Akurasi Serangan */}
      <div className="instrument-well p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="slider-acc" className="text-sm font-semibold text-ink">
            Akurasi <span className="font-mono text-xs font-normal text-ink-muted">(X2)</span>
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Kurangi Akurasi 1 persen"
              onClick={() => onChange({ acc: Math.max(0, Math.round((input.acc - 1) * 10) / 10) })}
              className="w-7 h-7 rounded bg-panel border border-line text-ink-secondary hover:text-ink hover:border-line-strong font-mono text-xs flex items-center justify-center"
            >
              -
            </button>
            <div className="flex items-center bg-panel border border-line rounded px-2 h-7">
              <input
                id="number-acc"
                aria-label="Angka Akurasi Serangan"
                type="number"
                min={0}
                max={100}
                step={1}
                value={input.acc}
                onChange={(e) => onChange({ acc: clampNum(e.target.value, 0, 100, input.acc) })}
                className="w-12 bg-transparent text-right font-mono text-xs font-semibold text-ink tabular-nums focus:outline-none"
              />
              <span className="text-[11px] font-mono text-ink-muted ml-0.5">%</span>
            </div>
            <button
              type="button"
              aria-label="Tambah Akurasi 1 persen"
              onClick={() =>
                onChange({ acc: Math.min(100, Math.round((input.acc + 1) * 10) / 10) })
              }
              className="w-7 h-7 rounded bg-panel border border-line text-ink-secondary hover:text-ink hover:border-line-strong font-mono text-xs flex items-center justify-center"
            >
              +
            </button>
          </div>
        </div>

        {/* Custom Vernier Track + Native Range */}
        <div className="relative flex items-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 h-2.5 rounded-full bg-panel border border-line overflow-hidden"
          >
            <div
              ref={accFillRef}
              className="h-full w-full origin-left will-change-transform"
              style={{
                transform: `scaleX(${accRatio})`,
                backgroundImage:
                  'linear-gradient(90deg, var(--method-mamdani) 0%, var(--accent-action) 52%, var(--method-sugeno) 100%)',
              }}
            />
          </div>
          <input
            id="slider-acc"
            type="range"
            min={0}
            max={100}
            step={0.5}
            value={input.acc}
            onChange={(e) => onChange({ acc: Number(e.target.value) })}
            className="vernier-input"
          />
        </div>

        {/* Fuzzy Breakpoint Scale */}
        <div className="relative h-3.5 text-[10px] font-mono text-ink-muted select-none" aria-hidden="true">
          <span className="absolute left-0">0</span>
          {FUZZY_BREAKPOINTS.map((bp) => (
            <span
              key={bp}
              className="absolute -translate-x-1/2"
              style={{ left: `${bp}%` }}
            >
              {bp}
            </span>
          ))}
          <span className="absolute right-0">100</span>
        </div>

        {/* Live Membership Pills */}
        <ul className="grid grid-cols-3 gap-2 pt-0.5" aria-label="Derajat keanggotaan Akurasi">
          {(
            [
              ['Buruk', result.fuzzification.acc.Buruk, 'var(--method-mamdani)'],
              ['Cukup', result.fuzzification.acc.Cukup, 'var(--accent-action)'],
              ['Tajam', result.fuzzification.acc.Tajam, 'var(--method-sugeno)'],
            ] as const
          ).map(([term, val, color]) => {
            const active = val > 0
            return (
              <li
                key={term}
                className={`relative overflow-hidden rounded-control border px-2.5 py-1.5 transition-colors ${
                  active
                    ? 'bg-panel border-line-strong text-ink'
                    : 'bg-panel/85 border-line text-ink-muted'
                }`}
              >
                <div className="flex items-baseline justify-between gap-1 text-xs">
                  <span className={active ? 'font-semibold' : 'font-normal'}>{term}</span>
                  <span className="font-mono tabular-nums text-[11px]">{val.toFixed(2)}</span>
                </div>
                <div className="mt-1.5 h-1 w-full rounded-full bg-recess overflow-hidden">
                  <div
                    data-mu-bar
                    data-mu-val={val}
                    className="h-full w-full origin-left will-change-transform"
                    style={{
                      transform: `scaleX(${val})`,
                      backgroundColor: color,
                    }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {/* Quick Telemetry Presets */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-ink-secondary">Profil Cepat</span>
          <span className="font-mono text-[11px] text-ink-muted">HP / Acc</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {QUICK_PRESETS.map((preset) => {
            const isCurrent = input.hp === preset.hp && input.acc === preset.acc
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ hp: preset.hp, acc: preset.acc })}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-control border text-left flex items-center justify-between gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isCurrent
                    ? 'bg-accent-soft border-accent text-ink'
                    : 'bg-recess border-line text-ink-secondary hover:text-ink hover:border-line-strong'
                }`}
              >
                <span className={`text-xs truncate ${isCurrent ? 'font-semibold' : 'font-medium'}`}>
                  {preset.label}
                </span>
                <span className="font-mono text-[11px] text-ink-muted shrink-0 tabular-nums">
                  {preset.tag}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Compact Telemetry Diagnostic Strip */}
      <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-ink-secondary">
        <span>
          Aturan Aktif: <strong className="text-ink">{result.active_rule_count}/9</strong>
        </span>
        <span>
          Σα = <strong className="text-ink">{result.sum_alpha.toFixed(3)}</strong>
        </span>
        <span>
          Rentang ΔZ:{' '}
          <AnimatedNumber value={methodSpread} decimals={2} className="font-semibold text-ink" />
        </span>
      </div>
    </section>
  )
}
