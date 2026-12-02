'use client'

import gsap from 'gsap'
import React, { useEffect, useRef } from 'react'

interface AnimatedNumberProps {
  value: number
  decimals?: number
  prefix?: string
  suffix?: string
  duration?: number
  className?: string
}

export function AnimatedNumber({
  value,
  decimals = 2,
  prefix = '',
  suffix = '',
  duration = 0.22,
  className = '',
}: AnimatedNumberProps): React.JSX.Element {
  const spanRef = useRef<HTMLSpanElement | null>(null)
  const tweenValRef = useRef<{ current: number }>({ current: value })
  const tweenRef = useRef<ReturnType<typeof gsap.to> | null>(null)
  const isFirstRender = useRef<boolean>(true)

  useEffect(() => {
    const el = spanRef.current
    if (!el) return

    const formatText = (num: number): string => `${prefix}${num.toFixed(decimals)}${suffix}`

    if (isFirstRender.current) {
      isFirstRender.current = false
      tweenValRef.current.current = value
      el.textContent = formatText(value)
      return
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (prefersReduced || Math.abs(tweenValRef.current.current - value) < 1e-6) {
      tweenRef.current?.kill()
      tweenValRef.current.current = value
      el.textContent = formatText(value)
      return
    }

    tweenRef.current = gsap.to(tweenValRef.current, {
      current: value,
      duration,
      ease: 'power2.out',
      overwrite: true,
      onUpdate: () => {
        if (spanRef.current) {
          spanRef.current.textContent = formatText(tweenValRef.current.current)
        }
      },
    })
  }, [value, decimals, prefix, suffix, duration])

  useEffect(() => {
    return () => {
      tweenRef.current?.kill()
    }
  }, [])

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {`${prefix}${value.toFixed(decimals)}${suffix}`}
    </span>
  )
}
