// @env browser
import type { ActiveTab, TelemetryInputState } from '../types'

export interface ParsedUrlState extends TelemetryInputState {
  tab: ActiveTab
  scrollToRules: boolean
}

const VALID_TABS: readonly ActiveTab[] = ['sandbox', 'surface', 'waves']

export function readUrlState(search: string): ParsedUrlState {
  const params = new URLSearchParams(search)
  const rawHp = Number(params.get('hp'))
  const rawAcc = Number(params.get('acc'))
  const rawDmg = Number(params.get('dmg'))
  const rawTab = params.get('tab')

  const hp = Number.isFinite(rawHp) && rawHp >= 1 && rawHp <= 100 ? Math.round(rawHp * 10) / 10 : 35
  const acc = Number.isFinite(rawAcc) && rawAcc >= 0 && rawAcc <= 100 ? Math.round(rawAcc * 10) / 10 : 68
  const baseDamage =
    Number.isFinite(rawDmg) && rawDmg >= 1 && rawDmg <= 500 ? Math.round(rawDmg) : 20

  // Preserve backward compatibility with legacy ?tab=rules links
  if (rawTab === 'rules') {
    return { hp, acc, baseDamage, tab: 'sandbox', scrollToRules: true }
  }

  const tab: ActiveTab =
    rawTab && (VALID_TABS as readonly string[]).includes(rawTab)
      ? (rawTab as ActiveTab)
      : 'sandbox'

  return { hp, acc, baseDamage, tab, scrollToRules: false }
}

export function buildShareUrl(state: TelemetryInputState, tab: ActiveTab): string {
  const params = new URLSearchParams()
  params.set('hp', String(state.hp))
  params.set('acc', String(state.acc))
  if (state.baseDamage !== 20) {
    params.set('dmg', String(state.baseDamage))
  }
  if (tab !== 'sandbox') {
    params.set('tab', tab)
  }
  const base = `${window.location.origin}${window.location.pathname}`
  return `${base}?${params.toString()}`
}
