'use client'

import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import React, { useRef } from 'react'

gsap.registerPlugin(useGSAP)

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
  duration = 0.34,
  className = '',
}: AnimatedNumberProps): React.JSX.Element {
  const spanRef = useRef<HTMLSpanElement | null>(null)
  const tweenValRef = useRef<{ current: number }>({ current: value })
  const isFirstRender = useRef<boolean>(true)

  useGSAP(
    () => {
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

      if (prefersReduced) {
        tweenValRef.current.current = value
        el.textContent = formatText(value)
        return
      }

      gsap.to(tweenValRef.current, {
        current: value,
        duration,
        ease: 'power3.out',
        overwrite: 'auto',
        onUpdate: () => {
          if (spanRef.current) {
            spanRef.current.textContent = formatText(tweenValRef.current.current)
          }
        },
      })
    },
    { dependencies: [value, decimals, prefix, suffix, duration] },
  )

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {`${prefix}${value.toFixed(decimals)}${suffix}`}
    </span>
  )
}
