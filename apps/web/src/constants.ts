import type { MethodKey } from './types'

export interface QuickPreset {
  id: string
  label: string
  tag: string
  hp: number
  acc: number
}

export const QUICK_PRESETS: readonly QuickPreset[] = [
  { id: 'kritis', label: 'Kritis', tag: '15 / 20', hp: 15, acc: 20 },
  { id: 'sampel', label: 'Sampel Uji', tag: '35 / 68', hp: 35, acc: 68 },
  { id: 'glass', label: 'Glass Cannon', tag: '18 / 85', hp: 18, acc: 85 },
  { id: 'flow', label: 'Seimbang', tag: '50 / 50', hp: 50, acc: 50 },
  { id: 'tank', label: 'Tank Bertahan', tag: '85 / 18', hp: 85, acc: 18 },
  { id: 'veteran', label: 'Dominan', tag: '90 / 92', hp: 90, acc: 92 },
] as const

export const METHOD_META: Record<
  MethodKey,
  {
    key: MethodKey
    title: string
    shortName: string
    shortFormula: string
    cssVar: string
    hexDark: string
    hexLight: string
    dashArray: string
  }
> = {
  Mamdani: {
    key: 'Mamdani',
    title: 'Fuzzy Mamdani',
    shortName: 'Mamdani',
    shortFormula: 'Agregasi MAX · Centroid 201 Titik',
    cssVar: 'var(--method-mamdani)',
    hexDark: '#4da8da',
    hexLight: '#0369a1',
    dashArray: 'none',
  },
  Tsukamoto: {
    key: 'Tsukamoto',
    title: 'Fuzzy Tsukamoto',
    shortName: 'Tsukamoto',
    shortFormula: 'Monoton Linier · Rata-Rata Terbobot',
    cssVar: 'var(--method-tsukamoto)',
    hexDark: '#e07a5f',
    hexLight: '#b84326',
    dashArray: '6 4',
  },
  Sugeno: {
    key: 'Sugeno',
    title: 'Fuzzy Sugeno Orde-Nol',
    shortName: 'Sugeno',
    shortFormula: 'Singleton [20, 50, 80] · Terbobot',
    cssVar: 'var(--method-sugeno)',
    hexDark: '#e2b447',
    hexLight: '#8a5a00',
    dashArray: '8 3 2 3',
  },
}

export const METHOD_ORDER: readonly MethodKey[] = ['Mamdani', 'Tsukamoto', 'Sugeno'] as const

export const FUZZY_BREAKPOINTS: readonly number[] = [20, 25, 40, 50, 60, 75, 80] as const
