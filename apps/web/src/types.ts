export type MethodKey = 'Mamdani' | 'Tsukamoto' | 'Sugeno'

export type DDAZone = 'Dipermudah' | 'Seimbang' | 'Dipersulit'

export type ActiveTab = 'sandbox' | 'surface' | 'rules' | 'waves'

export interface TelemetryInputState {
  hp: number
  acc: number
  baseDamage: number
}

export interface FuzzificationValues {
  hp: {
    Kritis: number
    Normal: number
    Aman: number
  }
  acc: {
    Buruk: number
    Cukup: number
    Tajam: number
  }
}

export interface RuleTraceItem {
  id: string
  if_hp: 'Kritis' | 'Normal' | 'Aman'
  and_acc: 'Buruk' | 'Cukup' | 'Tajam'
  then_z: 'Dipermudah' | 'Seimbang' | 'Dipersulit'
  mu_hp: number
  mu_acc: number
  alpha: number
  weight_pct: number
  active: boolean
  tsukamoto_z: number
  tsukamoto_prod: number
  sugeno_k: number
  sugeno_prod: number
}

export interface MamdaniMethodOutput {
  name: string
  z: number
  multiplier: number
  enemy_damage: number
  zone: DDAZone
  numerator: number
  denominator: number
  z_exact: number
  exact_area: number
  exact_moment: number
  discretization_error: number
  max_clipping: {
    Dipermudah: number
    Seimbang: number
    Dipersulit: number
  }
  curve_z: number[]
  curve_mu: number[]
  latency_us: number
}

export interface WeightedMethodOutput {
  name: string
  z: number
  multiplier: number
  enemy_damage: number
  zone: DDAZone
  numerator: number
  denominator: number
  fraction_str: string
  latency_us: number
}

export interface InferPointResponse {
  inputs: {
    hp: number
    acc: number
    base_damage: number
  }
  fuzzification: FuzzificationValues
  rules: RuleTraceItem[]
  active_rule_count: number
  sum_alpha: number
  methods: {
    Mamdani: MamdaniMethodOutput
    Tsukamoto: WeightedMethodOutput
    Sugeno: WeightedMethodOutput
  }
  source?: 'python-api' | 'local-engine'
}

export interface SliceSeries {
  axis: number[]
  Mamdani: number[]
  Tsukamoto: number[]
  Sugeno: number[]
}

export interface SliceResponse {
  hp_fixed: number
  slice_x2: SliceSeries
  diagonal: SliceSeries
}

export interface WaveStepRecord {
  step: number
  label: string
  hp: number
  acc: number
  z_mamdani: number
  z_tsukamoto: number
  z_sugeno: number
  dz_mamdani: number
  dz_tsukamoto: number
  dz_sugeno: number
  dmg_mamdani: number
  dmg_tsukamoto: number
  dmg_sugeno: number
}

export interface SequenceMethodSummary {
  mean_z: number
  min_z: number
  max_z: number
  mean_abs_dz: number
  max_abs_dz: number
}

export interface SimulateWavesResponse {
  mode: 'preset_8' | 'random_walk' | 'custom'
  count: number
  base_damage: number
  steps: WaveStepRecord[]
  summary: Record<MethodKey, SequenceMethodSummary>
  source?: 'python-api' | 'local-engine'
}

export interface MethodGridStats {
  name: string
  mean_z: number
  median_z: number
  q1_z: number
  q3_z: number
  min_z: number
  max_z: number
  std_z: number
  mean_dmg: number
  zones: {
    easy_count: number
    easy_pct: number
    flow_count: number
    flow_pct: number
    hard_count: number
    hard_pct: number
  }
  smoothness: {
    transitions_total: number
    transitions_x1: number
    transitions_x2: number
    mean_grad_x1: number
    mean_grad_x2: number
    mean_gradient: number
    max_step_jump: number
    std_gradient: number
    smooth_le1_pct: number
    spike_gt3_pct: number
  }
}

export interface ScenarioPresetRow {
  id: string
  label: string
  hp: number
  acc: number
  z_mamdani: number
  z_tsukamoto: number
  z_sugeno: number
  dmg_mamdani: number
  dmg_tsukamoto: number
  dmg_sugeno: number
}

export interface PrecomputedSurfacePayload {
  grid: {
    rows: number
    cols: number
    points: number
    transitions: number
    hp_min: number
    hp_max: number
    acc_min: number
    acc_max: number
  }
  stats: Record<MethodKey, MethodGridStats>
  surfaces: Record<MethodKey, number[][]>
  scenarios: ScenarioPresetRow[]
}
