'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { METHOD_META, METHOD_ORDER } from '../constants'
import type { MethodKey, PrecomputedSurfacePayload } from '../types'

interface SurfaceExplorerProps {
  currentHp: number
  currentAcc: number
  onSelectPoint: (hp: number, acc: number) => void
}

type ViewMode = '3d' | '2d'

function cividisColor(z: number, alpha: number = 1): string {
  const t = Math.min(Math.max(z / 100, 0), 1)
  // Perceptually uniform 5-stop Cividis-inspired ramp (no purple/violet)
  const stops: ReadonlyArray<[number, number, number]> = [
    [13, 32, 64],
    [43, 86, 118],
    [110, 128, 118],
    [196, 169, 74],
    [253, 231, 56],
  ]
  const scaled = t * (stops.length - 1)
  const idx = Math.min(Math.floor(scaled), stops.length - 2)
  const f = scaled - idx
  const c0 = stops[idx]
  const c1 = stops[idx + 1]
  const r = Math.round(c0[0] + (c1[0] - c0[0]) * f)
  const g = Math.round(c0[1] + (c1[1] - c0[1]) * f)
  const b = Math.round(c0[2] + (c1[2] - c0[2]) * f)
  return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`
}

export function SurfaceExplorer({
  currentHp,
  currentAcc,
  onSelectPoint,
}: SurfaceExplorerProps): React.JSX.Element {
  const [payload, setPayload] = useState<PrecomputedSurfacePayload | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('3d')
  const [method, setMethod] = useState<MethodKey>('Mamdani')
  const [azimuth, setAzimuth] = useState<number>(-132)
  const [elevation, setElevation] = useState<number>(26)
  const [hoverCoord, setHoverCoord] = useState<{ hp: number; acc: number } | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; az: number; el: number }>({
    active: false,
    startX: 0,
    startY: 0,
    az: -132,
    el: 26,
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
          setLoadError('Data permukaan 100x101 gagal dimuat. Muat ulang halaman untuk mencoba lagi.')
        }
      })
    return () => {
      active = false
    }
  }, [])

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !payload) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1
    const cssW = canvas.clientWidth || 680
    const cssH = canvas.clientHeight || 400
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr)
      canvas.height = Math.round(cssH * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cssW, cssH)

    const mat = payload.surfaces[method]
    const isLight =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-theme') === 'light'
    const textCol = isLight ? '#334155' : '#94a3b8'
    const gridCol = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(148,163,184,0.18)'

    if (viewMode === '2d') {
      const padL = 48
      const padR = 22
      const padT = 18
      const padB = 38
      const pw = Math.max(100, cssW - padL - padR)
      const ph = Math.max(100, cssH - padT - padB)
      const cellW = pw / 100
      const cellH = ph / 101

      for (let i = 0; i < 100; i++) {
        for (let j = 0; j < 101; j++) {
          const z = mat[i][j]
          ctx.fillStyle = cividisColor(z)
          const x = padL + i * cellW
          const y = padT + (100 - j) * cellH
          ctx.fillRect(x, y, Math.ceil(cellW + 0.5), Math.ceil(cellH + 0.5))
        }
      }

      ctx.strokeStyle = gridCol
      ctx.lineWidth = 1
      ctx.strokeRect(padL, padT, pw, ph)

      ctx.fillStyle = textCol
      ctx.font = '11px ui-monospace, monospace'
      ctx.textAlign = 'center'
      for (const hpTick of [1, 20, 40, 60, 80, 100]) {
        const x = padL + ((hpTick - 1) / 99) * pw
        ctx.fillText(`${hpTick}%`, x, cssH - 14)
      }
      ctx.textAlign = 'right'
      for (const accTick of [0, 20, 40, 60, 80, 100]) {
        const y = padT + ((100 - accTick) / 100) * ph
        ctx.fillText(`${accTick}%`, padL - 6, y + 4)
      }

      // Active point crosshair
      const cx = padL + ((Math.min(Math.max(currentHp, 1), 100) - 1) / 99) * pw
      const cy = padT + ((100 - Math.min(Math.max(currentAcc, 0), 100)) / 100) * ph
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(cx, cy, 6, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#0ea5e9'
      ctx.beginPath()
      ctx.arc(cx, cy, 3, 0, Math.PI * 2)
      ctx.fill()
      return
    }

    // 3D Rotatable Surface Projection (Painter's Algorithm on 2% grid = 50x51 quads)
    const radAz = (azimuth * Math.PI) / 180
    const radEl = (elevation * Math.PI) / 180
    const cosA = Math.cos(radAz)
    const sinA = Math.sin(radAz)
    const cosE = Math.cos(radEl)
    const sinE = Math.sin(radEl)

    const scale = Math.min(cssW, cssH) * 0.42
    const centerX = cssW * 0.5
    const centerY = cssH * 0.56

    const project = (hp: number, acc: number, z: number): { x: number; y: number; depth: number } => {
      const nx = (hp - 50.5) / 50
      const ny = (acc - 50) / 50
      const nz = (z - 50) / 55
      const rx = nx * cosA - ny * sinA
      const ry = nx * sinA + ny * cosA
      const sx = centerX + rx * scale
      const sy = centerY + (ry * sinE - nz * cosE) * scale
      const depth = ry * cosE + nz * sinE
      return { x: sx, y: sy, depth }
    }

    // Draw subtle 3D base floor grid
    ctx.strokeStyle = gridCol
    ctx.lineWidth = 1
    for (const v of [1, 25, 50, 75, 100]) {
      const p0 = project(v, 0, 0)
      const p1 = project(v, 100, 0)
      ctx.beginPath()
      ctx.moveTo(p0.x, p0.y)
      ctx.lineTo(p1.x, p1.y)
      ctx.stroke()
    }
    for (const v of [0, 25, 50, 75, 100]) {
      const p0 = project(1, v, 0)
      const p1 = project(100, v, 0)
      ctx.beginPath()
      ctx.moveTo(p0.x, p0.y)
      ctx.lineTo(p1.x, p1.y)
      ctx.stroke()
    }

    const rowIdx: number[] = []
    for (let r = 0; r < 99; r += 2) rowIdx.push(r)
    if (rowIdx[rowIdx.length - 1] !== 99) rowIdx.push(99)

    const colIdx: number[] = []
    for (let c = 0; c < 100; c += 2) colIdx.push(c)
    if (colIdx[colIdx.length - 1] !== 100) colIdx.push(100)

    interface Quad {
      pts: Array<{ x: number; y: number }>
      depth: number
      zMean: number
    }
    const quads: Quad[] = []

    for (let ri = 0; ri < rowIdx.length - 1; ri++) {
      const i0 = rowIdx[ri]
      const i1 = rowIdx[ri + 1]
      for (let ci = 0; ci < colIdx.length - 1; ci++) {
        const j0 = colIdx[ci]
        const j1 = colIdx[ci + 1]
        const z00 = mat[i0][j0]
        const z10 = mat[i1][j0]
        const z11 = mat[i1][j1]
        const z01 = mat[i0][j1]

        const p00 = project(i0 + 1, j0, z00)
        const p10 = project(i1 + 1, j0, z10)
        const p11 = project(i1 + 1, j1, z11)
        const p01 = project(i0 + 1, j1, z01)

        quads.push({
          pts: [p00, p10, p11, p01],
          depth: (p00.depth + p10.depth + p11.depth + p01.depth) * 0.25,
          zMean: (z00 + z10 + z11 + z01) * 0.25,
        })
      }
    }

    quads.sort((a, b) => a.depth - b.depth)

    ctx.strokeStyle = 'rgba(8, 12, 18, 0.28)'
    ctx.lineWidth = 0.55
    for (const q of quads) {
      ctx.fillStyle = cividisColor(q.zMean, 0.96)
      ctx.beginPath()
      ctx.moveTo(q.pts[0].x, q.pts[0].y)
      ctx.lineTo(q.pts[1].x, q.pts[1].y)
      ctx.lineTo(q.pts[2].x, q.pts[2].y)
      ctx.lineTo(q.pts[3].x, q.pts[3].y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }

    // Active user telemetry pin on 3D surface
    const rIdx = Math.min(Math.max(Math.round(currentHp) - 1, 0), 99)
    const cIdx = Math.min(Math.max(Math.round(currentAcc), 0), 100)
    const activeZ = mat[rIdx][cIdx]
    const pin = project(currentHp, currentAcc, activeZ)
    const pinFloor = project(currentHp, currentAcc, 0)

    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 1.6
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(pinFloor.x, pinFloor.y)
    ctx.lineTo(pin.x, pin.y)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.fillStyle = '#10b981'
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(pin.x, pin.y, 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()

    // Axis corner labels
    ctx.fillStyle = textCol
    ctx.font = '11px ui-monospace, monospace'
    const lblHp = project(100, 0, 0)
    const lblAcc = project(1, 100, 0)
    const lblZ = project(1, 0, 100)
    ctx.fillText('HP 100%', lblHp.x - 18, lblHp.y + 14)
    ctx.fillText('Acc 100%', lblAcc.x - 20, lblAcc.y + 14)
    ctx.fillText('Z=100', lblZ.x - 16, lblZ.y - 8)
  }, [azimuth, currentAcc, currentHp, elevation, method, payload, viewMode])

  useEffect(() => {
    renderCanvas()
    const onResize = (): void => renderCanvas()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [renderCanvas])

  const map2DCoords = (e: React.PointerEvent<HTMLCanvasElement>): { hp: number; acc: number } | null => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const padL = 48
    const padR = 22
    const padT = 18
    const padB = 38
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
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      az: azimuth,
      el: elevation,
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
    setAzimuth(dragRef.current.az + dx * 0.55)
    setElevation(Math.min(Math.max(dragRef.current.el + dy * 0.4, 8), 82))
  }

  const handlePointerUp = (): void => {
    dragRef.current.active = false
  }

  if (loadError) {
    return (
      <div className="bg-panel border border-line rounded-panel p-6 text-sm text-zone-hard">
        {loadError}
      </div>
    )
  }

  if (!payload) {
    return (
      <div className="bg-panel border border-line rounded-panel p-6 text-sm text-ink-muted font-mono">
        Memuat permukaan kontrol 100×101 (10.100 titik)…
      </div>
    )
  }

  const inspectHp = hoverCoord ? hoverCoord.hp : Math.round(currentHp)
  const inspectAcc = hoverCoord ? hoverCoord.acc : Math.round(currentAcc)
  const rI = Math.min(Math.max(inspectHp - 1, 0), 99)
  const cI = Math.min(Math.max(inspectAcc, 0), 100)

  return (
    <div className="space-y-5">
      {/* Main 2D & 3D Interactive Explorer */}
      <section
        aria-labelledby="heading-surface-explorer"
        className="bg-panel border border-line rounded-panel p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 id="heading-surface-explorer" className="text-base font-semibold text-ink">
              Peta Permukaan Kontrol 100×101 (10.100 Titik)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {viewMode === '3d'
                ? 'Geser layar/mouse untuk memutar sudut 3D.'
                : 'Klik titik mana pun pada peta 2D untuk menguji koordinat tersebut.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Dual View Toggle: 3D & 2D */}
            <div className="inline-flex rounded-control border border-line bg-recess p-0.5">
              {(
                [
                  ['3d', '3D Permukaan'],
                  ['2d', '2D Heatmap'],
                ] as const
              ).map(([vKey, vLabel]) => (
                <button
                  key={vKey}
                  type="button"
                  onClick={() => setViewMode(vKey)}
                  className={`min-h-[36px] px-3 py-1 rounded text-xs font-medium transition-colors ${
                    viewMode === vKey
                      ? 'bg-accent text-accent-ink font-semibold'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {vLabel}
                </button>
              ))}
            </div>

            {/* Method Selector */}
            <div className="inline-flex rounded-control border border-line bg-recess p-0.5">
              {METHOD_ORDER.map((mKey) => (
                <button
                  key={mKey}
                  type="button"
                  onClick={() => setMethod(mKey)}
                  className={`min-h-[36px] px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    method === mKey
                      ? 'bg-elevated text-ink font-semibold border border-line-strong'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {mKey}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="relative bg-recess border border-line rounded-control overflow-hidden">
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
            className={`w-full h-[340px] sm:h-[420px] block ${
              viewMode === '3d' ? 'touch-none cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
            }`}
          />

          {viewMode === '3d' && (
            <div className="absolute top-2.5 right-2.5 flex gap-1.5">
              {(
                [
                  ['Isometrik', -132, 26],
                  ['Atas', -90, 78],
                  ['Depan', -160, 14],
                ] as const
              ).map(([lbl, az, el]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => {
                    setAzimuth(az)
                    setElevation(el)
                  }}
                  className="min-h-[32px] px-2.5 py-1 bg-panel/90 border border-line rounded text-xs text-ink-secondary hover:text-ink"
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Coordinate Readout & Color Scale */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
          <div className="text-ink-secondary">
            HP={inspectHp}% · Acc={inspectAcc}% → M:{payload.surfaces.Mamdani[rI][cI].toFixed(2)} | T:
            {payload.surfaces.Tsukamoto[rI][cI].toFixed(2)} | S:{payload.surfaces.Sugeno[rI][cI].toFixed(2)}
          </div>
          <div className="flex items-center gap-2 text-ink-muted">
            <span>Z=0</span>
            <span
              className="w-28 h-2.5 rounded border border-line inline-block"
              style={{
                background:
                  'linear-gradient(90deg, rgb(13,32,64) 0%, rgb(43,86,118) 25%, rgb(110,128,118) 50%, rgb(196,169,74) 75%, rgb(253,231,56) 100%)',
              }}
            />
            <span>Z=100</span>
          </div>
        </div>
      </section>

      {/* Smoothness & Zone Distribution Table (10,100 pts / 19,999 transitions) */}
      <section
        aria-labelledby="heading-grid-stats"
        className="bg-panel border border-line rounded-panel p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 id="heading-grid-stats" className="text-base font-semibold text-ink">
            Statistik Populasi 10.100 Titik & Kehalusan (19.999 Transisi)
          </h2>
          <span className="text-xs font-mono text-ink-muted">
            HP [1..100]% × Akurasi [0..100]%
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs font-mono tabular-nums min-w-[620px]">
            <thead>
              <tr className="bg-recess text-ink-muted border-b border-line">
                <th className="p-2.5 text-left font-sans font-semibold">Metode</th>
                <th className="p-2.5 text-right">Mean Z</th>
                <th className="p-2.5 text-right">Median</th>
                <th className="p-2.5 text-right">Mean |ΔZ|</th>
                <th className="p-2.5 text-right">Max Jump</th>
                <th className="p-2.5 text-right">Std |ΔZ|</th>
                <th className="p-2.5 text-left font-sans font-semibold">Distribusi Zona DDA</th>
              </tr>
            </thead>
            <tbody>
              {METHOD_ORDER.map((mKey) => {
                const st = payload.stats[mKey]
                return (
                  <tr key={mKey} className="border-b border-line">
                    <td className="p-2.5 font-sans font-semibold text-ink">
                      {METHOD_META[mKey].title}
                    </td>
                    <td className="p-2.5 text-right text-ink">{st.mean_z.toFixed(2)}</td>
                    <td className="p-2.5 text-right text-ink-secondary">{st.median_z.toFixed(2)}</td>
                    <td className="p-2.5 text-right font-semibold text-ink">
                      {st.smoothness.mean_gradient.toFixed(4)}
                    </td>
                    <td className="p-2.5 text-right text-ink">
                      {st.smoothness.max_step_jump.toFixed(4)}
                    </td>
                    <td className="p-2.5 text-right text-ink-secondary">
                      {st.smoothness.std_gradient.toFixed(4)}
                    </td>
                    <td className="p-2.5 min-w-[200px]">
                      <div className="flex h-2 w-full rounded overflow-hidden bg-recess">
                        <div
                          className="bg-zone-easy"
                          style={{ width: `${st.zones.easy_pct}%` }}
                          title={`Dipermudah: ${st.zones.easy_pct}%`}
                        />
                        <div
                          className="bg-zone-flow"
                          style={{ width: `${st.zones.flow_pct}%` }}
                          title={`Seimbang: ${st.zones.flow_pct}%`}
                        />
                        <div
                          className="bg-zone-hard"
                          style={{ width: `${st.zones.hard_pct}%` }}
                          title={`Dipersulit: ${st.zones.hard_pct}%`}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-ink-muted mt-1">
                        <span>Mdh {st.zones.easy_pct}%</span>
                        <span>Smb {st.zones.flow_pct}%</span>
                        <span>Slt {st.zones.hard_pct}%</span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 15 Curated Scenarios Quick Table */}
      <section
        aria-labelledby="heading-scenarios-list"
        className="bg-panel border border-line rounded-panel p-4 sm:p-5"
      >
        <h2 id="heading-scenarios-list" className="text-base font-semibold text-ink mb-3">
          15 Profil Skenario Pemain
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs font-mono tabular-nums min-w-[560px]">
            <thead>
              <tr className="bg-recess text-ink-muted border-b border-line">
                <th className="p-2 text-left">ID</th>
                <th className="p-2 text-left font-sans">Profil</th>
                <th className="p-2 text-right">HP</th>
                <th className="p-2 text-right">Acc</th>
                <th className="p-2 text-right text-mamdani">Mamdani</th>
                <th className="p-2 text-right text-tsukamoto">Tsukamoto</th>
                <th className="p-2 text-right text-sugeno">Sugeno</th>
                <th className="p-2 text-right font-sans">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {payload.scenarios.map((sc) => (
                <tr key={sc.id} className="border-b border-line hover:bg-elevated/50">
                  <td className="p-2 font-semibold text-ink">{sc.id}</td>
                  <td className="p-2 font-sans text-ink-secondary">{sc.label}</td>
                  <td className="p-2 text-right">{sc.hp}%</td>
                  <td className="p-2 text-right">{sc.acc}%</td>
                  <td className="p-2 text-right font-semibold text-ink">{sc.z_mamdani.toFixed(2)}</td>
                  <td className="p-2 text-right text-ink-secondary">{sc.z_tsukamoto.toFixed(2)}</td>
                  <td className="p-2 text-right text-ink-secondary">{sc.z_sugeno.toFixed(2)}</td>
                  <td className="p-2 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectPoint(sc.hp, sc.acc)}
                      className="min-h-[30px] px-2.5 py-1 rounded bg-recess border border-line font-sans text-xs text-ink hover:border-accent"
                    >
                      Gunakan
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
