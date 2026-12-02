import type {
  DDAZone,
  InferPointResponse,
  RuleTraceItem,
  SimulateWavesResponse,
  SliceResponse,
  WaveStepRecord,
} from '../types'

interface Rational {
  n: bigint
  d: bigint
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a
  let y = b < 0n ? -b : b
  while (y !== 0n) {
    const t = x % y
    x = y
    y = t
  }
  return x === 0n ? 1n : x
}

function makeRat(n: bigint, d: bigint = 1n): Rational {
  if (d < 0n) {
    n = -n
    d = -d
  }
  const g = gcd(n, d)
  return { n: n / g, d: d / g }
}

function addRat(a: Rational, b: Rational): Rational {
  return makeRat(a.n * b.d + b.n * a.d, a.d * b.d)
}

function subRat(a: Rational, b: Rational): Rational {
  return makeRat(a.n * b.d - b.n * a.d, a.d * b.d)
}

function mulRat(a: Rational, b: Rational): Rational {
  return makeRat(a.n * b.n, a.d * b.d)
}

function divRat(a: Rational, b: Rational): Rational {
  return makeRat(a.n * b.d, a.d * b.n)
}

function minRat(a: Rational, b: Rational): Rational {
  return a.n * b.d <= b.n * a.d ? a : b
}

function floatToRat(val: number): Rational {
  const scaled = BigInt(Math.round(val * 10000))
  return makeRat(scaled, 10000n)
}

function leftShoulder(x: number): number {
  if (x <= 20) return 1
  if (x >= 40) return 0
  return (40 - x) / 20
}

function triangular(x: number): number {
  if (x <= 25 || x >= 75) return 0
  if (x <= 50) return (x - 25) / 25
  return (75 - x) / 25
}

function rightShoulder(x: number): number {
  if (x <= 60) return 0
  if (x >= 80) return 1
  return (x - 60) / 20
}

function fuzzifyRat(x: Rational): [Rational, Rational, Rational] {
  const r20 = makeRat(20n)
  const r25 = makeRat(25n)
  const r40 = makeRat(40n)
  const r50 = makeRat(50n)
  const r60 = makeRat(60n)
  const r75 = makeRat(75n)
  const r80 = makeRat(80n)

  let left = makeRat(0n)
  if (x.n <= 20n * x.d) left = makeRat(1n)
  else if (x.n < 40n * x.d) left = divRat(subRat(r40, x), r20)

  let mid = makeRat(0n)
  if (x.n > 25n * x.d && x.n <= 50n * x.d) mid = divRat(subRat(x, r25), r25)
  else if (x.n > 50n * x.d && x.n < 75n * x.d) mid = divRat(subRat(r75, x), r25)

  let right = makeRat(0n)
  if (x.n >= 80n * x.d) right = makeRat(1n)
  else if (x.n > 60n * x.d) right = divRat(subRat(x, r60), r20)

  return [left, mid, right]
}

const RULE_DEFS: ReadonlyArray<{
  id: string
  if_hp: 'Kritis' | 'Normal' | 'Aman'
  and_acc: 'Buruk' | 'Cukup' | 'Tajam'
  then_z: 'Dipermudah' | 'Seimbang' | 'Dipersulit'
  hpIdx: 0 | 1 | 2
  accIdx: 0 | 1 | 2
}> = [
  { id: 'R1', if_hp: 'Kritis', and_acc: 'Buruk', then_z: 'Dipermudah', hpIdx: 0, accIdx: 0 },
  { id: 'R2', if_hp: 'Kritis', and_acc: 'Cukup', then_z: 'Dipermudah', hpIdx: 0, accIdx: 1 },
  { id: 'R3', if_hp: 'Kritis', and_acc: 'Tajam', then_z: 'Seimbang', hpIdx: 0, accIdx: 2 },
  { id: 'R4', if_hp: 'Normal', and_acc: 'Buruk', then_z: 'Dipermudah', hpIdx: 1, accIdx: 0 },
  { id: 'R5', if_hp: 'Normal', and_acc: 'Cukup', then_z: 'Seimbang', hpIdx: 1, accIdx: 1 },
  { id: 'R6', if_hp: 'Normal', and_acc: 'Tajam', then_z: 'Dipersulit', hpIdx: 1, accIdx: 2 },
  { id: 'R7', if_hp: 'Aman', and_acc: 'Buruk', then_z: 'Seimbang', hpIdx: 2, accIdx: 0 },
  { id: 'R8', if_hp: 'Aman', and_acc: 'Cukup', then_z: 'Dipersulit', hpIdx: 2, accIdx: 1 },
  { id: 'R9', if_hp: 'Aman', and_acc: 'Tajam', then_z: 'Dipersulit', hpIdx: 2, accIdx: 2 },
]

function classifyZone(z: number): DDAZone {
  if (z < 45) return 'Dipermudah'
  if (z <= 55) return 'Seimbang'
  return 'Dipersulit'
}

function roundTo(val: number, digits: number): number {
  const f = 10 ** digits
  return Math.round(val * f) / f
}

function computeExactMamdaniCalculus(
  aD: number,
  aS: number,
  aP: number,
): { zExact: number; area: number; moment: number } {
  const rawPts = [
    0,
    20,
    25,
    40,
    50,
    60,
    75,
    80,
    100,
    100 / 3,
    200 / 3,
    40 - 20 * aD,
    40 - 20 * aS,
    25 + 25 * aS,
    25 + 25 * aD,
    75 - 25 * aS,
    75 - 25 * aP,
    60 + 20 * aP,
    60 + 20 * aS,
  ]
  const unique = Array.from(
    new Set(rawPts.filter((p) => p >= 0 && p <= 100).map((p) => Number(p.toFixed(9)))),
  ).sort((a, b) => a - b)

  const evalAgg = (z: number): number => {
    const cD = Math.min(aD, leftShoulder(z))
    const cS = Math.min(aS, triangular(z))
    const cP = Math.min(aP, rightShoulder(z))
    return Math.max(cD, cS, cP)
  }

  let area = 0
  let moment = 0
  for (let i = 0; i < unique.length - 1; i++) {
    const z0 = unique[i]
    const z1 = unique[i + 1]
    const zm = 0.5 * (z0 + z1)
    for (const [za, zb] of [
      [z0, zm],
      [zm, z1],
    ]) {
      const d = zb - za
      if (d <= 1e-12) continue
      const ya = evalAgg(za)
      const yb = evalAgg(zb)
      area += (d * (ya + yb)) / 2
      moment += (d * (ya * (2 * za + zb) + yb * (za + 2 * zb))) / 6
    }
  }
  return {
    zExact: area > 0 ? moment / area : 50,
    area,
    moment,
  }
}

export function evaluatePointInstant(
  hpRaw: number,
  accRaw: number,
  baseDamageRaw: number = 20,
): InferPointResponse {
  const hp = Math.min(Math.max(hpRaw, 1), 100)
  const acc = Math.min(Math.max(accRaw, 0), 100)
  const baseDamage = Math.min(Math.max(baseDamageRaw, 1), 500)

  const muHp = {
    Kritis: leftShoulder(hp),
    Normal: triangular(hp),
    Aman: rightShoulder(hp),
  }
  const muAcc = {
    Buruk: leftShoulder(acc),
    Cukup: triangular(acc),
    Tajam: rightShoulder(acc),
  }

  const maxClip = { Dipermudah: 0, Seimbang: 0, Dipersulit: 0 }
  let sumAlpha = 0
  let tsuNum = 0
  let sugNum = 0

  const draftRules = RULE_DEFS.map((def) => {
    const m1 = muHp[def.if_hp]
    const m2 = muAcc[def.and_acc]
    const alpha = Math.min(m1, m2)
    sumAlpha += alpha
    if (alpha > maxClip[def.then_z]) {
      maxClip[def.then_z] = alpha
    }

    const tsuZ =
      def.then_z === 'Dipermudah'
        ? 50 - 50 * alpha
        : def.then_z === 'Seimbang'
          ? 25 + 50 * alpha
          : 50 + 50 * alpha
    const sugK = def.then_z === 'Dipermudah' ? 20 : def.then_z === 'Seimbang' ? 50 : 80

    const tsuProd = alpha * tsuZ
    const sugProd = alpha * sugK
    tsuNum += tsuProd
    sugNum += sugProd

    return {
      id: def.id,
      if_hp: def.if_hp,
      and_acc: def.and_acc,
      then_z: def.then_z,
      mu_hp: roundTo(m1, 4),
      mu_acc: roundTo(m2, 4),
      alpha: roundTo(alpha, 4),
      weight_pct: 0,
      active: alpha > 0,
      tsukamoto_z: roundTo(tsuZ, 4),
      tsukamoto_prod: roundTo(tsuProd, 4),
      sugeno_k: sugK,
      sugeno_prod: roundTo(sugProd, 4),
    }
  })

  const rules: RuleTraceItem[] = draftRules.map((r) => ({
    ...r,
    weight_pct: sumAlpha > 0 ? roundTo((r.alpha / sumAlpha) * 100, 2) : 0,
  }))

  let mamNum = 0
  let mamDen = 0
  const curveZ: number[] = []
  const curveMu: number[] = []
  for (let k = 0; k <= 200; k++) {
    const z = k * 0.5
    const mu = Math.max(
      Math.min(maxClip.Dipermudah, leftShoulder(z)),
      Math.min(maxClip.Seimbang, triangular(z)),
      Math.min(maxClip.Dipersulit, rightShoulder(z)),
    )
    mamNum += z * mu
    mamDen += mu
    if (k % 2 === 0) {
      curveZ.push(z)
      curveMu.push(roundTo(mu, 4))
    }
  }

  const zMam = mamDen > 0 ? mamNum / mamDen : 50
  const zTsu = sumAlpha > 0 ? tsuNum / sumAlpha : 50
  const zSug = sumAlpha > 0 ? sugNum / sumAlpha : 50

  const exactCalc = computeExactMamdaniCalculus(
    maxClip.Dipermudah,
    maxClip.Seimbang,
    maxClip.Dipersulit,
  )

  const hpRat = fuzzifyRat(floatToRat(hp))
  const accRat = fuzzifyRat(floatToRat(acc))
  let tsuRatNum = makeRat(0n)
  let sugRatNum = makeRat(0n)
  let ratDen = makeRat(0n)

  for (const def of RULE_DEFS) {
    const aR = minRat(hpRat[def.hpIdx], accRat[def.accIdx])
    if (aR.n > 0n) {
      const zR =
        def.then_z === 'Dipermudah'
          ? subRat(makeRat(50n), mulRat(makeRat(50n), aR))
          : def.then_z === 'Seimbang'
            ? addRat(makeRat(25n), mulRat(makeRat(50n), aR))
            : addRat(makeRat(50n), mulRat(makeRat(50n), aR))
      const kR =
        def.then_z === 'Dipermudah'
          ? makeRat(20n)
          : def.then_z === 'Seimbang'
            ? makeRat(50n)
            : makeRat(80n)
      tsuRatNum = addRat(tsuRatNum, mulRat(aR, zR))
      sugRatNum = addRat(sugRatNum, mulRat(aR, kR))
      ratDen = addRat(ratDen, aR)
    }
  }

  const tsuFrac = ratDen.n > 0n ? divRat(tsuRatNum, ratDen) : makeRat(50n)
  const sugFrac = ratDen.n > 0n ? divRat(sugRatNum, ratDen) : makeRat(50n)

  const multMam = 0.5 + zMam / 100
  const multTsu = 0.5 + zTsu / 100
  const multSug = 0.5 + zSug / 100

  return {
    inputs: {
      hp: roundTo(hp, 2),
      acc: roundTo(acc, 2),
      base_damage: roundTo(baseDamage, 2),
    },
    fuzzification: {
      hp: {
        Kritis: roundTo(muHp.Kritis, 4),
        Normal: roundTo(muHp.Normal, 4),
        Aman: roundTo(muHp.Aman, 4),
      },
      acc: {
        Buruk: roundTo(muAcc.Buruk, 4),
        Cukup: roundTo(muAcc.Cukup, 4),
        Tajam: roundTo(muAcc.Tajam, 4),
      },
    },
    rules,
    active_rule_count: rules.filter((r) => r.active).length,
    sum_alpha: roundTo(sumAlpha, 4),
    methods: {
      Mamdani: {
        name: 'Fuzzy Mamdani',
        z: roundTo(zMam, 4),
        multiplier: roundTo(multMam, 4),
        enemy_damage: roundTo(baseDamage * multMam, 2),
        zone: classifyZone(zMam),
        numerator: roundTo(mamNum, 4),
        denominator: roundTo(mamDen, 4),
        z_exact: roundTo(exactCalc.zExact, 4),
        exact_area: roundTo(exactCalc.area, 4),
        exact_moment: roundTo(exactCalc.moment, 4),
        discretization_error: roundTo(Math.abs(zMam - exactCalc.zExact), 4),
        max_clipping: {
          Dipermudah: roundTo(maxClip.Dipermudah, 4),
          Seimbang: roundTo(maxClip.Seimbang, 4),
          Dipersulit: roundTo(maxClip.Dipersulit, 4),
        },
        curve_z: curveZ,
        curve_mu: curveMu,
        latency_us: 0,
      },
      Tsukamoto: {
        name: 'Fuzzy Tsukamoto',
        z: roundTo(zTsu, 4),
        multiplier: roundTo(multTsu, 4),
        enemy_damage: roundTo(baseDamage * multTsu, 2),
        zone: classifyZone(zTsu),
        numerator: roundTo(tsuNum, 4),
        denominator: roundTo(sumAlpha, 4),
        fraction_str: `${tsuFrac.n.toString()}/${tsuFrac.d.toString()}`,
        latency_us: 0,
      },
      Sugeno: {
        name: 'Fuzzy Sugeno Orde-Nol',
        z: roundTo(zSug, 4),
        multiplier: roundTo(multSug, 4),
        enemy_damage: roundTo(baseDamage * multSug, 2),
        zone: classifyZone(zSug),
        numerator: roundTo(sugNum, 4),
        denominator: roundTo(sumAlpha, 4),
        fraction_str: `${sugFrac.n.toString()}/${sugFrac.d.toString()}`,
        latency_us: 0,
      },
    },
    source: 'local-engine',
  }
}

// Precomputed 201-point output membership lookup tables (Δz = 0.5) for zero-allocation fast evaluation
const Z_GRID_LEN = 201
const Z_VALS = new Float64Array(Z_GRID_LEN)
const LS_GRID = new Float64Array(Z_GRID_LEN)
const TRI_GRID = new Float64Array(Z_GRID_LEN)
const RS_GRID = new Float64Array(Z_GRID_LEN)
for (let k = 0; k < Z_GRID_LEN; k++) {
  const z = k * 0.5
  Z_VALS[k] = z
  LS_GRID[k] = leftShoulder(z)
  TRI_GRID[k] = triangular(z)
  RS_GRID[k] = rightShoulder(z)
}

export function inferQuickTriplet(hpRaw: number, accRaw: number): {
  mamdani: number
  tsukamoto: number
  sugeno: number
} {
  const hp = Math.min(Math.max(hpRaw, 1), 100)
  const acc = Math.min(Math.max(accRaw, 0), 100)

  const h0 = leftShoulder(hp)
  const h1 = triangular(hp)
  const h2 = rightShoulder(hp)

  const a0 = leftShoulder(acc)
  const a1 = triangular(acc)
  const a2 = rightShoulder(acc)

  // Inline 9-rule MIN inference (zero object allocations)
  const r1 = h0 < a0 ? h0 : a0 // Dipermudah
  const r2 = h0 < a1 ? h0 : a1 // Dipermudah
  const r3 = h0 < a2 ? h0 : a2 // Seimbang
  const r4 = h1 < a0 ? h1 : a0 // Dipermudah
  const r5 = h1 < a1 ? h1 : a1 // Seimbang
  const r6 = h1 < a2 ? h1 : a2 // Dipersulit
  const r7 = h2 < a0 ? h2 : a0 // Seimbang
  const r8 = h2 < a1 ? h2 : a1 // Dipersulit
  const r9 = h2 < a2 ? h2 : a2 // Dipersulit

  const sumAlpha = r1 + r2 + r3 + r4 + r5 + r6 + r7 + r8 + r9
  if (sumAlpha <= 0) {
    return { mamdani: 50, tsukamoto: 50, sugeno: 50 }
  }

  // Tsukamoto weighted average
  const tsuNum =
    r1 * (50 - 50 * r1) +
    r2 * (50 - 50 * r2) +
    r3 * (25 + 50 * r3) +
    r4 * (50 - 50 * r4) +
    r5 * (25 + 50 * r5) +
    r6 * (50 + 50 * r6) +
    r7 * (25 + 50 * r7) +
    r8 * (50 + 50 * r8) +
    r9 * (50 + 50 * r9)

  // Sugeno Zero-Order weighted average (k = 20, 50, 80)
  const sugNum =
    (r1 + r2 + r4) * 20 +
    (r3 + r5 + r7) * 50 +
    (r6 + r8 + r9) * 80

  // Mamdani MAX clipping + 201-point centroid via precomputed LUT
  let cEasy = r1
  if (r2 > cEasy) cEasy = r2
  if (r4 > cEasy) cEasy = r4

  let cFlow = r3
  if (r5 > cFlow) cFlow = r5
  if (r7 > cFlow) cFlow = r7

  let cHard = r6
  if (r8 > cHard) cHard = r8
  if (r9 > cHard) cHard = r9

  let mamNum = 0
  let mamDen = 0
  for (let k = 0; k < Z_GRID_LEN; k++) {
    const m0 = cEasy < LS_GRID[k] ? cEasy : LS_GRID[k]
    const m1 = cFlow < TRI_GRID[k] ? cFlow : TRI_GRID[k]
    const m2 = cHard < RS_GRID[k] ? cHard : RS_GRID[k]
    let mu = m0 > m1 ? m0 : m1
    if (m2 > mu) mu = m2
    mamNum += Z_VALS[k] * mu
    mamDen += mu
  }

  return {
    mamdani: roundTo(mamDen > 0 ? mamNum / mamDen : 50, 4),
    tsukamoto: roundTo(tsuNum / sumAlpha, 4),
    sugeno: roundTo(sugNum / sumAlpha, 4),
  }
}

let cachedDiagonalSeries: SliceResponse['diagonal'] | null = null

function getDiagonalSeries(): SliceResponse['diagonal'] {
  if (cachedDiagonalSeries) return cachedDiagonalSeries
  const dAxis: number[] = []
  const dM: number[] = []
  const dT: number[] = []
  const dS: number[] = []
  for (let v = 1; v <= 100; v++) {
    dAxis.push(v)
    const r = inferQuickTriplet(v, v)
    dM.push(r.mamdani)
    dT.push(r.tsukamoto)
    dS.push(r.sugeno)
  }
  cachedDiagonalSeries = { axis: dAxis, Mamdani: dM, Tsukamoto: dT, Sugeno: dS }
  return cachedDiagonalSeries
}

export function evaluateSliceInstant(hpFixed: number): SliceResponse {
  const hp = Math.min(Math.max(hpFixed, 1), 100)
  const x2Axis: number[] = []
  const sM: number[] = []
  const sT: number[] = []
  const sS: number[] = []
  for (let x2 = 0; x2 <= 100; x2++) {
    x2Axis.push(x2)
    const r = inferQuickTriplet(hp, x2)
    sM.push(r.mamdani)
    sT.push(r.tsukamoto)
    sS.push(r.sugeno)
  }

  return {
    hp_fixed: roundTo(hp, 2),
    slice_x2: { axis: x2Axis, Mamdani: sM, Tsukamoto: sT, Sugeno: sS },
    diagonal: getDiagonalSeries(),
  }
}

const DEFAULT_WAVES: ReadonlyArray<[string, number, number]> = [
  ['Wave 1 · Pembuka', 90, 70],
  ['Wave 2 · Penyergapan', 42, 62],
  ['Wave 3 · Tekanan Bos', 35, 68],
  ['Wave 4 · Kritis', 16, 34],
  ['Wave 5 · Pemulihan', 55, 48],
  ['Wave 6 · Ritme Stabil', 64, 74],
  ['Wave 7 · Serangan Balik', 78, 88],
  ['Wave 8 · Dominasi Akhir', 88, 92],
]

export function simulateWavesFallback(
  mode: 'preset_8' | 'random_walk',
  seed: number = 42,
  ticks: number = 64,
  baseDamage: number = 20,
): SimulateWavesResponse {
  const rawSteps: Array<[string, number, number]> = []
  if (mode === 'preset_8') {
    for (const w of DEFAULT_WAVES) rawSteps.push([w[0], w[1], w[2]])
  } else {
    let s = (seed >>> 0) || 42
    const nextRand = (): number => {
      s = (1664525 * s + 1013904223) >>> 0
      return s / 4294967296
    }
    const q = Math.max(4, Math.floor(ticks / 4))
    const phases: Array<[number, number, string, number, number, number, number]> = [
      [0, q, 'Adaptasi', 12, 55, 15, 55],
      [q, 2 * q, 'Flow', 40, 72, 42, 72],
      [2 * q, 3 * q, 'Boss Fight', 6, 40, 32, 86],
      [3 * q, ticks, 'Dominasi', 65, 100, 65, 100],
    ]
    let ch = 28
    let ca = 24
    for (const [si, ei, pName, hLo, hHi, aLo, aHi] of phases) {
      const span = Math.max(1, ei - si)
      for (let i = 0; i < span; i++) {
        const prog = i / Math.max(1, span - 1)
        const gh = 0.5 * (hLo + hHi) + 0.38 * (hHi - hLo) * Math.sin(2 * Math.PI * prog)
        const ga = 0.5 * (aLo + aHi) + 0.38 * (aHi - aLo) * Math.cos(2 * Math.PI * prog)
        const dh = Math.min(Math.max(0.32 * (gh - ch) + (nextRand() * 8.4 - 4.2), -5), 5)
        const da = Math.min(Math.max(0.32 * (ga - ca) + (nextRand() * 8.4 - 4.2), -5), 5)
        ch = roundTo(Math.min(Math.max(ch + dh, hLo), hHi), 2)
        ca = roundTo(Math.min(Math.max(ca + da, aLo), aHi), 2)
        rawSteps.push([`T${si + i + 1} · ${pName}`, ch, ca])
      }
    }
  }

  const steps: WaveStepRecord[] = []
  const mArr: number[] = []
  const tArr: number[] = []
  const sArr: number[] = []

  rawSteps.forEach(([label, hp, acc], idx) => {
    const r = inferQuickTriplet(hp, acc)
    const dm = idx > 0 ? roundTo(r.mamdani - mArr[idx - 1], 4) : 0
    const dt = idx > 0 ? roundTo(r.tsukamoto - tArr[idx - 1], 4) : 0
    const ds = idx > 0 ? roundTo(r.sugeno - sArr[idx - 1], 4) : 0
    mArr.push(r.mamdani)
    tArr.push(r.tsukamoto)
    sArr.push(r.sugeno)
    steps.push({
      step: idx + 1,
      label,
      hp,
      acc,
      z_mamdani: r.mamdani,
      z_tsukamoto: r.tsukamoto,
      z_sugeno: r.sugeno,
      dz_mamdani: dm,
      dz_tsukamoto: dt,
      dz_sugeno: ds,
      dmg_mamdani: roundTo(baseDamage * (0.5 + r.mamdani / 100), 2),
      dmg_tsukamoto: roundTo(baseDamage * (0.5 + r.tsukamoto / 100), 2),
      dmg_sugeno: roundTo(baseDamage * (0.5 + r.sugeno / 100), 2),
    })
  })

  const summarize = (arr: number[]) => {
    const sum = arr.reduce((a, b) => a + b, 0)
    const diffs = arr.slice(1).map((v, i) => Math.abs(v - arr[i]))
    const meanDiff = diffs.length > 0 ? diffs.reduce((a, b) => a + b, 0) / diffs.length : 0
    const maxDiff = diffs.length > 0 ? Math.max(...diffs) : 0
    return {
      mean_z: roundTo(sum / arr.length, 4),
      min_z: roundTo(Math.min(...arr), 4),
      max_z: roundTo(Math.max(...arr), 4),
      mean_abs_dz: roundTo(meanDiff, 4),
      max_abs_dz: roundTo(maxDiff, 4),
    }
  }

  return {
    mode,
    count: steps.length,
    base_damage: baseDamage,
    steps,
    summary: {
      Mamdani: summarize(mArr),
      Tsukamoto: summarize(tArr),
      Sugeno: summarize(sArr),
    },
    source: 'local-engine',
  }
}

export async function fetchPythonInfer(
  hp: number,
  acc: number,
  baseDamage: number,
  signal?: AbortSignal,
): Promise<InferPointResponse | null> {
  try {
    const res = await fetch('/api/infer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hp, acc, base_damage: baseDamage }),
      signal,
    })
    if (!res.ok) return null
    const data = (await res.json()) as InferPointResponse
    return { ...data, source: 'python-api' }
  } catch {
    return null
  }
}

export async function fetchPythonSimulate(
  mode: 'preset_8' | 'random_walk',
  seed: number,
  ticks: number,
  baseDamage: number,
): Promise<SimulateWavesResponse> {
  try {
    const res = await fetch('/api/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, seed, ticks, base_damage: baseDamage }),
    })
    if (res.ok) {
      const data = (await res.json()) as SimulateWavesResponse
      return { ...data, source: 'python-api' }
    }
  } catch {
    // Fallback cleanly when offline
  }
  return simulateWavesFallback(mode, seed, ticks, baseDamage)
}

// @env browser
export function downloadWaveCsv(data: SimulateWavesResponse): void {
  const header = [
    'Step',
    'Label',
    'HP_X1',
    'Akurasi_X2',
    'Z_Mamdani',
    'Z_Tsukamoto',
    'Z_Sugeno',
    'dZ_Mamdani',
    'dZ_Tsukamoto',
    'dZ_Sugeno',
    'Dmg_Mamdani',
    'Dmg_Tsukamoto',
    'Dmg_Sugeno',
  ]
  const lines = [header.join(',')]
  for (const r of data.steps) {
    lines.push(
      [
        r.step,
        `"${r.label.replace(/"/g, '""')}"`,
        r.hp.toFixed(2),
        r.acc.toFixed(2),
        r.z_mamdani.toFixed(4),
        r.z_tsukamoto.toFixed(4),
        r.z_sugeno.toFixed(4),
        r.dz_mamdani.toFixed(4),
        r.dz_tsukamoto.toFixed(4),
        r.dz_sugeno.toFixed(4),
        r.dmg_mamdani.toFixed(2),
        r.dmg_tsukamoto.toFixed(2),
        r.dmg_sugeno.toFixed(2),
      ].join(','),
    )
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `fuzzy-dda-${data.mode}-${data.count}steps.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
