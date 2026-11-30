import type { MethodKey } from './types'

export interface QuickPreset {
  id: string
  label: string
  hp: number
  acc: number
}

export const QUICK_PRESETS: readonly QuickPreset[] = [
  { id: 'kritis', label: 'Kritis (15 / 20)', hp: 15, acc: 20 },
  { id: 'sampel', label: 'Sampel Uji (35 / 68)', hp: 35, acc: 68 },
  { id: 'glass', label: 'Glass Cannon (18 / 85)', hp: 18, acc: 85 },
  { id: 'flow', label: 'Seimbang (50 / 50)', hp: 50, acc: 50 },
  { id: 'tank', label: 'Tank (85 / 18)', hp: 85, acc: 18 },
  { id: 'veteran', label: 'Dominan (90 / 92)', hp: 90, acc: 92 },
] as const

export const METHOD_META: Record<
  MethodKey,
  {
    key: MethodKey
    title: string
    shortFormula: string
    cssVar: string
    hexDark: string
    dashArray: string
  }
> = {
  Mamdani: {
    key: 'Mamdani',
    title: 'Fuzzy Mamdani',
    shortFormula: 'MAX-MIN · Centroid 201 Titik',
    cssVar: 'var(--method-mamdani)',
    hexDark: '#38bdf8',
    dashArray: 'none',
  },
  Tsukamoto: {
    key: 'Tsukamoto',
    title: 'Fuzzy Tsukamoto',
    shortFormula: 'Monoton Linier · Rata-Rata Terbobot',
    cssVar: 'var(--method-tsukamoto)',
    hexDark: '#f472b6',
    dashArray: '6 4',
  },
  Sugeno: {
    key: 'Sugeno',
    title: 'Fuzzy Sugeno Orde-Nol',
    shortFormula: 'Singleton [20, 50, 80] · Terbobot',
    cssVar: 'var(--method-sugeno)',
    hexDark: '#fbbf24',
    dashArray: '8 3 2 3',
  },
}

export const METHOD_ORDER: readonly MethodKey[] = ['Mamdani', 'Tsukamoto', 'Sugeno'] as const
