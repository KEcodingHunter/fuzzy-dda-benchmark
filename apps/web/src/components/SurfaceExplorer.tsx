'use client'

import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { METHOD_META, METHOD_ORDER } from '../constants'
import type { MethodKey, PrecomputedSurfacePayload } from '../types'
import { SegmentedControl, type SegmentedOption } from './SegmentedControl'

gsap.registerPlugin(useGSAP)

interface SurfaceExplorerProps {
  currentHp: number
  currentAcc: number
  theme: 'dark' | 'light'
  onSelectPoint: (hp: number, acc: number) => void
}

type ViewMode = '3d' | '2d'

const VIEW_OPTIONS: ReadonlyArray<SegmentedOption<ViewMode>> = [
  { value: '3d', label: '3D Topografi', shortLabel: '3D' },
  { value: '2d', label: '2D Kontur', shortLabel: '2D' },
]

const METHOD_OPTIONS: ReadonlyArray<SegmentedOption<MethodKey>> = [
  { value: 'Mamdani', label: 'Mamdani', dotColor: 'var(--method-mamdani)' },
  { value: 'Tsukamoto', label: 'Tsukamoto', dotColor: 'var(--method-tsukamoto)' },
  { value: 'Sugeno', label: 'Sugeno', dotColor: 'var(--method-sugeno)' },
]

// Non-slop scientific Mineral-to-Ochre perceptual colormap (zero purple/neon)
const COLOR_STOPS: ReadonlyArray<[number, number, number]> = [
  [14, 34, 53],
  [27, 79, 101],
  [42, 133, 123],
  [196, 155, 69],
  [242, 212, 105],
]

function sampleColormapRgb(z: number, shade: number = 1): [number, number, number] {
  const t = Math.min(Math.max(z / 100, 0), 1)
  const scaled = t * (COLOR_STOPS.length - 1)
  const idx = Math.min(Math.floor(scaled), COLOR_STOPS.length - 2)
  const f = scaled - idx
  const c0 = COLOR_STOPS[idx]
  const c1 = COLOR_STOPS[idx + 1]
  const r = Math.min(255, Math.max(0, Math.round((c0[0] + (c1[0] - c0[0]) * f) * shade)))
  const g = Math.min(255, Math.max(0, Math.round((c0[1] + (c1[1] - c0[1]) * f) * shade)))
  const b = Math.min(255, Math.max(0, Math.round((c0[2] + (c1[2] - c0[2]) * f) * shade)))
  return [r, g, b]
}

function sampleBilinear(mat: number[][], hpNorm: number, accNorm: number): number {
  const fx = Math.min(Math.max(hpNorm * 99, 0), 99)
  const fy = Math.min(Math.max(accNorm * 100, 0), 100)
  const i0 = Math.min(Math.floor(fx), 98)
  const j0 = Math.min(Math.floor(fy), 99)
  const tx = fx - i0
  const ty = fy - j0
  const z00 = mat[i0][j0]
  const z10 = mat[i0 + 1][j0]
  const z01 = mat[i0][j0 + 1]
  const z11 = mat[i0 + 1][j0 + 1]
  return (
    z00 * (1 - tx) * (1 - ty) +
    z10 * tx * (1 - ty) +
    z01 * (1 - tx) * ty +
    z11 * tx * ty
  )
}

export function SurfaceExplorer({
  currentHp,
  currentAcc,
  theme,
  onSelectPoint,
}: SurfaceExplorerProps): React.JSX.Element {
  const [payload, setPayload] = useState<PrecomputedSurfacePayload | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('3d')
  const [method, setMethod] = useState<MethodKey>('Mamdani')
  const [hoverCoord, setHoverCoord] = useState<{ hp: number; acc: number } | null>(null)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const offscreenRef = useRef<HTMLCanvasElement | null>(null)

  // Mutable animation state driven at 60fps by GSAP without React state thrashing
  const camRef = useRef<{ az: number; el: number }>({ az: -132, el: 27 })
  const morphRef = useRef<{ from: MethodKey; to: MethodKey; t: number }>({
    from: 'Mamdani',
    to: 'Mamdani',
    t: 1,
  })
  const dragRef = useRef<{
    active: boolean
    startX: number
    startY: number
    az: number
    el: number
  }>({
    active: false,
    startX: 0,
    startY: 0,
    az: -132,
    el: 27,
  })

  useEffect(() => {
    let active = true
    fetch('/data/surface-100x101.json')
      .then((res) => {
        if (!res.ok) throw new Error('Gagal memuat data grid 100x101')
        return res.json() as Promise<PrecomputedSurfacePayload>
      })
      .then((json) => {
        if (active) setPayload(json)
      })
      .catch(() => {
        if (active) {
          setLoadError('Data permukaan 100×101 gagal dimuat. Muat ulang halaman untuk mencoba lagi.')
        }
      })
    return () => {
      active = false
    }
  }, [])

  const getBlendedZ = useCallback(
    (i: number, j: number): number => {
      if (!payload) return 50
      const { from, to, t } = morphRef.current
      if (t >= 0.999 || from === to) return payload.surfaces[to][i][j]
      const zA = payload.surfaces[from][i][j]
      const zB = payload.surfaces[to][i][j]
      return zA + (zB - zA) * t
    },
    [payload],
  )

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !payload) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1
    const cssW = canvas.clientWidth || 720
    const cssH = canvas.clientHeight || 430
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr)
      canvas.height = Math.round(cssH * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cssW, cssH)

    const isLight = theme === 'light'
    const textCol = isLight ? '#334155' : '#94a3b8'
    const gridCol = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(148, 163, 184, 0.16)'

    if (viewMode === '2d') {
      const padL = 62
      const padR = 24
      const padT = 20
      const padB = 48
      const pw = Math.max(120, cssW - padL - padR)
      const ph = Math.max(120, cssH - padT - padB)

      // Supersampled bilinear offscreen buffer (300 x 303)
      const bufW = 300
      const bufH = 303
      if (!offscreenRef.current) {
        offscreenRef.current = document.createElement('canvas')
      }
      const off = offscreenRef.current
      if (off.width !== bufW || off.height !== bufH) {
        off.width = bufW
        off.height = bufH
      }
      const octx = off.getContext('2d')
      if (octx) {
        const img = octx.createImageData(bufW, bufH)
        const data = img.data
        const { from, to, t } = morphRef.current
        const matA = payload.surfaces[from]
        const matB = payload.surfaces[to]
        let ptr = 0
        for (let py = 0; py < bufH; py++) {
          const accNorm = 1 - py / (bufH - 1)
          for (let px = 0; px < bufW; px++) {
            const hpNorm = px / (bufW - 1)
            const zVal =
              t >= 0.999 || from === to
                ? sampleBilinear(matB, hpNorm, accNorm)
                : sampleBilinear(matA, hpNorm, accNorm) * (1 - t) +
                  sampleBilinear(matB, hpNorm, accNorm) * t
            const [r, g, b] = sampleColormapRgb(zVal, 1)
            data[ptr++] = r
            data[ptr++] = g
            data[ptr++] = b
            data[ptr++] = 255
          }
        }
        octx.putImageData(img, 0, 0)
        ctx.imageSmoothingEnabled = true
        ctx.drawImage(off, padL, padT, pw, ph)
      }

      // Draw Marching-Squares Contour Isolines for Z = 45 & Z = 55 (Seimbang corridor)
      for (const [isoZ, dash] of [
        [45, [4, 3]],
        [55, []],
      ] as const) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)'
        ctx.lineWidth = 1.25
        ctx.setLineDash([...dash])
        ctx.beginPath()

        for (let i = 0; i < 99; i++) {
          const x0 = padL + (i / 99) * pw
          const x1 = padL + ((i + 1) / 99) * pw
          for (let j = 0; j < 100; j++) {
            const y0 = padT + ((100 - j) / 100) * ph
            const y1 = padT + ((100 - (j + 1)) / 100) * ph

            const v00 = getBlendedZ(i, j) - isoZ
            const v10 = getBlendedZ(i + 1, j) - isoZ
            const v11 = getBlendedZ(i + 1, j + 1) - isoZ
            const v01 = getBlendedZ(i, j + 1) - isoZ

            const pts: Array<[number, number]> = []
            if ((v00 >= 0) !== (v10 >= 0) && Math.abs(v10 - v00) > 1e-6) {
              const f = -v00 / (v10 - v00)
              pts.push([x0 + f * (x1 - x0), y0])
            }
            if ((v10 >= 0) !== (v11 >= 0) && Math.abs(v11 - v10) > 1e-6) {
              const f = -v10 / (v11 - v10)
              pts.push([x1, y0 + f * (y1 - y0)])
            }
            if ((v11 >= 0) !== (v01 >= 0) && Math.abs(v01 - v11) > 1e-6) {
              const f = -v11 / (v01 - v11)
              pts.push([x1 + f * (x0 - x1), y1])
            }
            if ((v01 >= 0) !== (v00 >= 0) && Math.abs(v00 - v01) > 1e-6) {
              const f = -v01 / (v00 - v01)
              pts.push([x0, y1 + f * (y0 - y1)])
            }

            if (pts.length >= 2) {
              ctx.moveTo(pts[0][0], pts[0][1])
              ctx.lineTo(pts[1][0], pts[1][1])
            }
          }
        }
        ctx.stroke()
      }
      ctx.setLineDash([])

      // Subtle calibration border & ticks
      ctx.strokeStyle = gridCol
      ctx.lineWidth = 1
      ctx.strokeRect(padL, padT, pw, ph)

      ctx.fillStyle = textCol
      ctx.font = '11px ui-monospace, monospace'
      ctx.textAlign = 'center'
      for (const hpTick of [1, 20, 40, 60, 80, 100]) {
        const x = padL + ((hpTick - 1) / 99) * pw
        ctx.fillText(`${hpTick}%`, x, padT + ph + 16)
      }
      ctx.fillText('Sisa HP Pemain (X1)', padL + pw * 0.5, cssH - 8)

      ctx.textAlign = 'right'
      for (const accTick of [0, 20, 40, 60, 80, 100]) {
        const y = padT + ((100 - accTick) / 100) * ph
        ctx.fillText(`${accTick}%`, padL - 8, y + 4)
      }
      ctx.save()
      ctx.translate(15, padT + ph * 0.5)
      ctx.rotate(-Math.PI / 2)
      ctx.textAlign = 'center'
      ctx.fillText('Akurasi (X2)', 0, 0)
      ctx.restore()

      // Hover Crosshair Guide
      if (hoverCoord) {
        const hx = padL + ((hoverCoord.hp - 1) / 99) * pw
        const hy = padT + ((100 - hoverCoord.acc) / 100) * ph
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'
        ctx.lineWidth = 1
        ctx.setLineDash([3, 3])
        ctx.beginPath()
        ctx.moveTo(hx, padT)
        ctx.lineTo(hx, padT + ph)
        ctx.moveTo(padL, hy)
        ctx.lineTo(padL + pw, hy)
        ctx.stroke()
        ctx.setLineDash([])
      }

      // Active Telemetry Reticle
      const cx = padL + ((Math.min(Math.max(currentHp, 1), 100) - 1) / 99) * pw
      const cy = padT + ((100 - Math.min(Math.max(currentAcc, 0), 100)) / 100) * ph
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#2bb5a0'
      ctx.beginPath()
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2)
      ctx.fill()
      return
    }

    // 3D Sculpted & Lambertian-Lit Rotatable Surface
    const radAz = (camRef.current.az * Math.PI) / 180
    const radEl = (camRef.current.el * Math.PI) / 180
    const cosA = Math.cos(radAz)
    const sinA = Math.sin(radAz)
    const cosE = Math.cos(radEl)
    const sinE = Math.sin(radEl)

    const scale = Math.min(cssW, cssH) * 0.365
    const centerX = cssW * 0.5
    const centerY = cssH * 0.525

    const project = (
      hp: number,
      acc: number,
      z: number,
    ): { x: number; y: number; depth: number } => {
      const nx = (hp - 50.5) / 50
      const ny = (acc - 50) / 50
      const nz = (z - 50) / 56
      const rx = nx * cosA - ny * sinA
      const ry = nx * sinA + ny * cosA
      const sx = centerX + rx * scale
      const sy = centerY + (ry * sinE - nz * cosE) * scale
      const depth = ry * cosE + nz * sinE
      return { x: sx, y: sy, depth }
    }

    // Base Z=0 calibration floor grid
    ctx.strokeStyle = gridCol
    ctx.lineWidth = 1
    for (const v of [1, 20, 40, 60, 80, 100]) {
      const p0 = project(v, 0, 0)
      const p1 = project(v, 100, 0)
      ctx.beginPath()
      ctx.moveTo(p0.x, p0.y)
      ctx.lineTo(p1.x, p1.y)
      ctx.stroke()
    }
    for (const v of [0, 20, 40, 60, 80, 100]) {
      const p0 = project(1, v, 0)
      const p1 = project(100, v, 0)
      ctx.beginPath()
      ctx.moveTo(p0.x, p0.y)
      ctx.lineTo(p1.x, p1.y)
      ctx.stroke()
    }

    // Vertical Z-axis reference post at back corner
    const zBot = project(1, 0, 0)
    const zTop = project(1, 0, 100)
    ctx.beginPath()
    ctx.moveTo(zBot.x, zBot.y)
    ctx.lineTo(zTop.x, zTop.y)
    ctx.stroke()

    const rowIdx: number[] = []
    for (let r = 0; r < 99; r += 2) rowIdx.push(r)
    if (rowIdx[rowIdx.length - 1] !== 99) rowIdx.push(99)

    const colIdx: number[] = []
    for (let c = 0; c < 100; c += 2) colIdx.push(c)
    if (colIdx[colIdx.length - 1] !== 100) colIdx.push(100)

    interface LitQuad {
      pts: Array<{ x: number; y: number }>
      depth: number
      fill: string
    }
    const quads: LitQuad[] = []

    // Key directional light vector (normalized)
    const lx = -0.42
    const ly = -0.38
    const lz = 0.824

    for (let ri = 0; ri < rowIdx.length - 1; ri++) {
      const i0 = rowIdx[ri]
      const i1 = rowIdx[ri + 1]
      const dx = Math.max(1, i1 - i0)
      for (let ci = 0; ci < colIdx.length - 1; ci++) {
        const j0 = colIdx[ci]
        const j1 = colIdx[ci + 1]
        const dy = Math.max(1, j1 - j0)

        const z00 = getBlendedZ(i0, j0)
        const z10 = getBlendedZ(i1, j0)
        const z11 = getBlendedZ(i1, j1)
        const z01 = getBlendedZ(i0, j1)

        // Surface slope & Lambertian shading
        const dzdx = ((z10 - z00 + (z11 - z01)) * 0.5) / dx
        const dzdy = ((z01 - z00 + (z11 - z10)) * 0.5) / dy
        const nx = -dzdx * 0.65
        const ny = -dzdy * 0.65
        const nz = 1
        const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
        const dot = Math.max(0, (nx * lx + ny * ly + nz * lz) * invLen)
        const shade = 0.74 + 0.36 * dot

        const zMean = (z00 + z10 + z11 + z01) * 0.25
        const [r, g, b] = sampleColormapRgb(zMean, shade)

        const p00 = project(i0 + 1, j0, z00)
        const p10 = project(i1 + 1, j0, z10)
        const p11 = project(i1 + 1, j1, z11)
        const p01 = project(i0 + 1, j1, z01)

        quads.push({
          pts: [p00, p10, p11, p01],
          depth: (p00.depth + p10.depth + p11.depth + p01.depth) * 0.25,
          fill: `rgba(${r},${g},${b},0.96)`,
        })
      }
    }

    // Add sculpted translucent pedestal walls along the 4 perimeter edges down to Z=0
    const skirtFill = isLight ? 'rgba(51, 65, 85, 0.14)' : 'rgba(18, 28, 42, 0.52)'
    for (let ri = 0; ri < rowIdx.length - 1; ri++) {
      const i0 = rowIdx[ri]
      const i1 = rowIdx[ri + 1]
      for (const edgeJ of [0, 100]) {
        const z0 = getBlendedZ(i0, edgeJ)
        const z1 = getBlendedZ(i1, edgeJ)
        const pTop0 = project(i0 + 1, edgeJ, z0)
        const pTop1 = project(i1 + 1, edgeJ, z1)
        const pBot1 = project(i1 + 1, edgeJ, 0)
        const pBot0 = project(i0 + 1, edgeJ, 0)
        quads.push({
          pts: [pTop0, pTop1, pBot1, pBot0],
          depth: (pTop0.depth + pTop1.depth + pBot1.depth + pBot0.depth) * 0.25 - 0.004,
          fill: skirtFill,
        })
      }
    }
    for (let ci = 0; ci < colIdx.length - 1; ci++) {
      const j0 = colIdx[ci]
      const j1 = colIdx[ci + 1]
      for (const edgeI of [0, 99]) {
        const z0 = getBlendedZ(edgeI, j0)
        const z1 = getBlendedZ(edgeI, j1)
        const pTop0 = project(edgeI + 1, j0, z0)
        const pTop1 = project(edgeI + 1, j1, z1)
        const pBot1 = project(edgeI + 1, j1, 0)
        const pBot0 = project(edgeI + 1, j0, 0)
        quads.push({
          pts: [pTop0, pTop1, pBot1, pBot0],
          depth: (pTop0.depth + pTop1.depth + pBot1.depth + pBot0.depth) * 0.25 - 0.004,
          fill: skirtFill,
        })
      }
    }

    quads.sort((a, b) => a.depth - b.depth)

    ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(7, 10, 15, 0.34)'
    ctx.lineWidth = 0.55
    for (const q of quads) {
      ctx.fillStyle = q.fill
      ctx.beginPath()
      ctx.moveTo(q.pts[0].x, q.pts[0].y)
      ctx.lineTo(q.pts[1].x, q.pts[1].y)
      ctx.lineTo(q.pts[2].x, q.pts[2].y)
      ctx.lineTo(q.pts[3].x, q.pts[3].y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }

    // Active User Coordinate Stem & Beacon on 3D Surface
    const rIdx = Math.min(Math.max(Math.round(currentHp) - 1, 0), 99)
    const cIdx = Math.min(Math.max(Math.round(currentAcc), 0), 100)
    const activeZ = getBlendedZ(rIdx, cIdx)
    const pin = project(currentHp, currentAcc, activeZ)
    const pinFloor = project(currentHp, currentAcc, 0)

    ctx.strokeStyle = '#2bb5a0'
    ctx.lineWidth = 1.8
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(pinFloor.x, pinFloor.y)
    ctx.lineTo(pin.x, pin.y)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.fillStyle = '#2bb5a0'
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(pin.x, pin.y, 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()

    // Clamped Axis Labels (never clipped at any orbit angle)
    const clampX = (x: number): number => Math.min(Math.max(x, 12), cssW - 64)
    const clampY = (y: number): number => Math.min(Math.max(y, 16), cssH - 10)
    ctx.fillStyle = textCol
    ctx.font = '11px ui-monospace, monospace'
    ctx.textAlign = 'left'
    const lblHp = project(100, 0, 0)
    const lblAcc = project(1, 100, 0)
    const lblZ = project(1, 0, 100)
    ctx.fillText('HP 100%', clampX(lblHp.x - 18), clampY(lblHp.y + 15))
    ctx.fillText('Acc 100%', clampX(lblAcc.x - 22), clampY(lblAcc.y + 15))
    ctx.fillText('Z=100', clampX(lblZ.x - 18), clampY(lblZ.y - 8))
  }, [currentAcc, currentHp, getBlendedZ, hoverCoord, payload, theme, viewMode])

  useEffect(() => {
    renderCanvas()
    const onResize = (): void => renderCanvas()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [renderCanvas])

  // GSAP Context-Safe Handlers for Surface Height Morphing & Smooth Camera Orbit
  const { contextSafe } = useGSAP(() => {}, { scope: rootRef })

  const handleMethodSwitch = contextSafe((nextMethod: MethodKey) => {
    if (nextMethod === method) return
    const prevMethod = morphRef.current.to
    setMethod(nextMethod)

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    gsap.killTweensOf(morphRef.current)
    if (prefersReduced) {
      morphRef.current = { from: nextMethod, to: nextMethod, t: 1 }
      renderCanvas()
      return
    }

    morphRef.current = { from: prevMethod, to: nextMethod, t: 0 }
    gsap.to(morphRef.current, {
      t: 1,
      duration: 0.56,
      ease: 'expo.out',
      onUpdate: renderCanvas,
    })
  })

  const tweenCameraPreset = contextSafe((nextAz: number, nextEl: number) => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    gsap.killTweensOf(camRef.current)
    if (prefersReduced) {
      camRef.current.az = nextAz
      camRef.current.el = nextEl
      renderCanvas()
      return
    }

    gsap.to(camRef.current, {
      az: nextAz,
      el: nextEl,
      duration: 0.68,
      ease: 'power3.out',
      onUpdate: renderCanvas,
    })
  })

  // GSAP Zone Distribution Bars Entrance
  useGSAP(
    () => {
      if (!payload) return
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (prefersReduced) return

      gsap.fromTo(
        '[data-zone-seg]',
        { scaleX: 0 },
        { scaleX: 1, duration: 0.55, stagger: 0.04, ease: 'expo.out', clearProps: 'transform' },
      )
    },
    { scope: rootRef, dependencies: [ Boolean(payload) ] },
  )

  const map2DCoords = (
    e: React.PointerEvent<HTMLCanvasElement>,
  ): { hp: number; acc: number } | null => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const padL = 62
    const padR = 24
    const padT = 20
    const padB = 48
    const pw = rect.width - padL - padR
    const ph = rect.height - padT - padB
    const rx = (e.clientX - rect.left - padL) / pw
    const ry = 1 - (e.clientY - rect.top - padT) / ph
    if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return null
    return {
      hp: Math.min(Math.max(Math.round(1 + rx * 99), 1), 100),
      acc: Math.min(Math.max(Math.round(ry * 100), 0), 100),
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (viewMode === '2d') {
      const pt = map2DCoords(e)
      if (pt) onSelectPoint(pt.hp, pt.acc)
      return
    }
    gsap.killTweensOf(camRef.current)
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      az: camRef.current.az,
      el: camRef.current.el,
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (viewMode === '2d') {
      setHoverCoord(map2DCoords(e))
      return
    }
    if (!dragRef.current.active) return
    const dx = e.clientX - dragRef.current.startX
    const dy = e.clientY - dragRef.current.startY
    camRef.current.az = dragRef.current.az + dx * 0.55
    camRef.current.el = Math.min(Math.max(dragRef.current.el + dy * 0.4, 8), 82)
    renderCanvas()
  }

  const handlePointerUp = (): void => {
    dragRef.current.active = false
  }

  if (loadError) {
    return (
      <div className="instrument-surface p-6 text-sm text-zone-hard">
        {loadError}
      </div>
    )
  }

  if (!payload) {
    return (
      <div className="instrument-surface p-6 flex items-center gap-3 text-sm text-ink-secondary font-mono">
        <span className="w-2.5 h-2.5 rounded-full bg-accent animate-pulse" />
        Memuat matriks permukaan kontrol 100×101 (10.100 titik)…
      </div>
    )
  }

  const inspectHp = hoverCoord ? hoverCoord.hp : Math.round(currentHp)
  const inspectAcc = hoverCoord ? hoverCoord.acc : Math.round(currentAcc)
  const rI = Math.min(Math.max(inspectHp - 1, 0), 99)
  const cI = Math.min(Math.max(inspectAcc, 0), 100)

  return (
    <div ref={rootRef} className="space-y-6">
      {/* Main 3D Topographic & 2D Contour Surface Explorer */}
      <section
        aria-labelledby="heading-surface-explorer"
        className="instrument-surface p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 id="heading-surface-explorer" className="text-base font-bold text-ink">
              Peta Permukaan Kontrol 100×101
            </h2>
            <p className="text-xs text-ink-muted">
              {viewMode === '3d'
                ? 'Geser kanvas untuk memutar sudut 3D · Ganti metode untuk melihat transisi topografi'
                : 'Garis putih menandai koridor Seimbang (Z = 45 & 55) · Klik titik untuk membuka di Studio'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-[210px]">
              <SegmentedControl
                options={VIEW_OPTIONS}
                value={viewMode}
                onChange={setViewMode}
                ariaLabel="Mode tampilan permukaan"
                size="sm"
                variant="accent"
              />
            </div>

            <div className="w-[290px]">
              <SegmentedControl
                options={METHOD_OPTIONS}
                value={method}
                onChange={handleMethodSwitch}
                ariaLabel="Pilih metode permukaan"
                size="sm"
                variant="surface"
              />
            </div>
          </div>
        </div>

        {/* Interactive Canvas Well */}
        <div className="relative instrument-well calibration-grid overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => {
              handlePointerUp()
              setHoverCoord(null)
            }}
            className={`w-full h-[360px] sm:h-[440px] block ${
              viewMode === '3d' ? 'touch-none cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
            }`}
          />

          {viewMode === '3d' && (
            <div className="absolute top-3 right-3 flex flex-wrap gap-1.5">
              {(
                [
                  ['Isometrik', -132, 27],
                  ['Atas', -90, 80],
                  ['Profil HP', -90, 14],
                  ['Profil Acc', -180, 14],
                ] as const
              ).map(([lbl, az, el]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => tweenCameraPreset(az, el)}
                  className="min-h-[32px] px-2.5 py-1 bg-panel/88 backdrop-blur border border-line rounded-control text-xs font-medium text-ink-secondary hover:text-ink hover:border-line-strong transition-colors"
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Coordinate Telemetry & Perceptual Colormap Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
          <div className="flex flex-wrap items-center gap-3 text-ink-secondary">
            <span className="px-2 py-0.5 rounded bg-recess border border-line text-ink font-semibold">
              HP {inspectHp}% · Acc {inspectAcc}%
            </span>
            <span>
              M: <strong className="text-ink">{payload.surfaces.Mamdani[rI][cI].toFixed(2)}</strong>
            </span>
            <span>
              T:{' '}
              <strong className="text-ink">{payload.surfaces.Tsukamoto[rI][cI].toFixed(2)}</strong>
            </span>
            <span>
              S: <strong className="text-ink">{payload.surfaces.Sugeno[rI][cI].toFixed(2)}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 text-ink-muted">
            <span>Z=0</span>
            <span
              className="w-32 h-2.5 rounded-full border border-line inline-block"
              style={{
                background:
                  'linear-gradient(90deg, rgb(14,34,53) 0%, rgb(27,79,101) 25%, rgb(42,133,123) 50%, rgb(196,155,69) 75%, rgb(242,212,105) 100%)',
              }}
            />
            <span>Z=100</span>
          </div>
        </div>
      </section>

      {/* Population & Smoothness Comparison Cards (10,100 Points / 19,999 Transitions) */}
      <section aria-labelledby="heading-grid-stats" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="heading-grid-stats" className="text-base font-bold text-ink">
            Karakteristik Populasi (10.100 Titik) & Kehalusan (19.999 Transisi)
          </h2>
          <span className="text-xs font-mono text-ink-muted tabular-nums">
            HP [1..100]% × Akurasi [0..100]%
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {METHOD_ORDER.map((mKey) => {
            const st = payload.stats[mKey]
            const meta = METHOD_META[mKey]
            return (
              <div key={mKey} className="instrument-surface p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: meta.cssVar }}
                    />
                    <h3 className="text-sm font-bold text-ink">{meta.title}</h3>
                  </span>
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    Mean {st.mean_z.toFixed(2)}
                  </span>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                  <div className="instrument-well px-2.5 py-2">
                    <span className="text-[11px] text-ink-muted block">Mean |ΔZ|</span>
                    <span className="font-semibold text-ink">
                      {st.smoothness.mean_gradient.toFixed(4)}
                    </span>
                  </div>
                  <div className="instrument-well px-2.5 py-2">
                    <span className="text-[11px] text-ink-muted block">Lonjakan Maks</span>
                    <span className="font-semibold text-ink">
                      {st.smoothness.max_step_jump.toFixed(3)}
                    </span>
                  </div>
                  <div className="instrument-well px-2.5 py-2">
                    <span className="text-[11px] text-ink-muted block">Halus ≤1.0</span>
                    <span className="font-semibold text-ink">
                      {st.smoothness.smooth_le1_pct.toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* Zone Distribution Bar */}
                <div className="space-y-1.5">
                  <div className="flex h-2 w-full rounded-full overflow-hidden bg-recess border border-line">
                    <div
                      data-zone-seg
                      className="bg-zone-easy origin-left"
                      style={{ width: `${st.zones.easy_pct}%` }}
                      title={`Dipermudah: ${st.zones.easy_pct}%`}
                    />
                    <div
                      data-zone-seg
                      className="bg-zone-flow origin-left"
                      style={{ width: `${st.zones.flow_pct}%` }}
                      title={`Seimbang: ${st.zones.flow_pct}%`}
                    />
                    <div
                      data-zone-seg
                      className="bg-zone-hard origin-left"
                      style={{ width: `${st.zones.hard_pct}%` }}
                      title={`Dipersulit: ${st.zones.hard_pct}%`}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono tabular-nums text-ink-muted">
                    <span className="text-zone-easy">Mudah {st.zones.easy_pct}%</span>
                    <span className="text-zone-flow">Seimbang {st.zones.flow_pct}%</span>
                    <span className="text-zone-hard">Sulit {st.zones.hard_pct}%</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 15 Curated Player Scenarios Grid */}
      <section aria-labelledby="heading-scenarios-list" className="instrument-surface p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="heading-scenarios-list" className="text-base font-bold text-ink">
            15 Profil Skenario Pemain
          </h2>
          <span className="text-xs text-ink-muted">Klik kartu untuk menguji koordinat di Studio</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {payload.scenarios.map((sc) => {
            const isActive = Math.round(currentHp) === sc.hp && Math.round(currentAcc) === sc.acc
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectPoint(sc.hp, sc.acc)}
                className={`p-3 rounded-card border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isActive
                    ? 'bg-accent-soft border-accent'
                    : 'bg-recess border-line hover:border-line-strong hover:bg-elevated/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-ink truncate">
                    <span className="font-mono text-ink-muted mr-1.5">{sc.id}</span>
                    {sc.label}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-panel border border-line font-mono text-[11px] text-ink-secondary tabular-nums shrink-0">
                    {sc.hp}/{sc.acc}%
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-ink-muted">
                  <span>
                    M <strong className="text-ink">{sc.z_mamdani.toFixed(1)}</strong>
                  </span>
                  <span>
                    T <strong className="text-ink-secondary">{sc.z_tsukamoto.toFixed(1)}</strong>
                  </span>
                  <span>
                    S <strong className="text-ink-secondary">{sc.z_sugeno.toFixed(1)}</strong>
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
