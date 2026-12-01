'use client'

import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import React, { useRef } from 'react'

gsap.registerPlugin(useGSAP)

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  shortLabel?: string
  dotColor?: string
}

interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>
  value: T
  onChange: (next: T) => void
  ariaLabel: string
  size?: 'sm' | 'md'
  variant?: 'accent' | 'surface'
  className?: string
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'sm',
  variant = 'accent',
  className = '',
}: SegmentedControlProps<T>): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const thumbRef = useRef<HTMLSpanElement | null>(null)
  const mountedRef = useRef<boolean>(false)

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value),
  )

  useGSAP(
    () => {
      const thumb = thumbRef.current
      if (!thumb) return

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches

      if (!mountedRef.current || prefersReduced) {
        mountedRef.current = true
        gsap.set(thumb, { xPercent: activeIndex * 100 })
        return
      }

      gsap.to(thumb, {
        xPercent: activeIndex * 100,
        duration: 0.36,
        ease: 'expo.out',
        overwrite: 'auto',
      })
    },
    { scope: containerRef, dependencies: [activeIndex] },
  )

  const heightCls = size === 'md' ? 'min-h-[40px] text-xs sm:text-sm' : 'min-h-[34px] text-xs'
  const thumbTone =
    variant === 'accent'
      ? 'bg-accent border border-accent/80 shadow-sm'
      : 'bg-elevated border border-line-strong shadow-sm'

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative grid p-1 rounded-control bg-recess border border-line select-none ${className}`}
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-1 rounded-[6px] will-change-transform ${thumbTone}`}
        style={{
          width: `calc((100% - 8px) / ${options.length})`,
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />

      {options.map((opt) => {
        const selected = opt.value === value
        const activeText =
          variant === 'accent' ? 'text-accent-ink font-semibold' : 'text-ink font-semibold'

        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 px-2.5 sm:px-3.5 py-1 rounded-[6px] inline-flex items-center justify-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${heightCls} ${
              selected ? activeText : 'text-ink-secondary hover:text-ink font-medium'
            }`}
          >
            {opt.dotColor && (
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: opt.dotColor }}
              />
            )}
            <span className="truncate whitespace-nowrap">
              {opt.shortLabel ? (
                <>
                  <span className="sm:hidden">{opt.shortLabel}</span>
                  <span className="hidden sm:inline">{opt.label}</span>
                </>
              ) : (
                opt.label
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
