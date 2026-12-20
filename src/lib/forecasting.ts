// src/lib/forecasting.ts
// Forecasting deret waktu sesuai "Modul Forecasting" (Penambangan Data).
// Fungsi di sini murni (tanpa database) supaya mudah diuji terhadap contoh di modul.
//
// Model: Naive, Seasonal Naive, Moving Average, Simple Exponential Smoothing,
//        KNN Regressor + lag, Regresi Linier + lag (recursive & direct), Regresi terhadap waktu.
// Evaluasi: MAE, MSE, RMSE, MAPE, R2, split kronologis, walk-forward validation.

export type ModelKey = 'naive' | 'snaive' | 'ma' | 'ses' | 'knn' | 'linlag' | 'linlagdirect' | 'lintime'

export interface ForecastConfig {
  m: number // panjang satu musim
  k: number // jendela moving average
  alpha: number | null // null = dicari otomatis (meminimalkan galat)
  K: number // jumlah tetangga KNN
  window: number // n_in: panjang window input (jumlah lag)
}

export interface Metrics {
  mae: number
  mse: number
  rmse: number
  mape: number | null // null bila ada nilai aktual 0 (MAPE tidak terdefinisi)
  r2: number | null
  n: number
}

export interface ModelInfo {
  key: ModelKey
  name: string
  kind: string
  short: string
}

export const MODEL_INFO: ModelInfo[] = [
  { key: 'naive', name: 'Naive', kind: 'Baseline', short: 'Ramalan = nilai terakhir.' },
  { key: 'snaive', name: 'Seasonal Naive', kind: 'Baseline', short: 'Ramalan = nilai pada musim yang sama sebelumnya.' },
  { key: 'ma', name: 'Moving Average', kind: 'Statistik sederhana', short: 'Rata-rata k nilai terakhir.' },
  { key: 'ses', name: 'Simple Exponential Smoothing', kind: 'Statistik sederhana', short: 'Rata-rata berbobot; data baru berbobot lebih besar.' },
  { key: 'knn', name: 'KNN Regressor + lag', kind: 'Pemelajaran mesin', short: 'Mencari pola window yang serupa di masa lalu.' },
  { key: 'linlag', name: 'Regresi Linier + lag (recursive)', kind: 'Pemelajaran mesin', short: 'Garis regresi dari nilai-nilai lag; ramalan diulang.' },
  { key: 'linlagdirect', name: 'Regresi Linier + lag (direct)', kind: 'Pemelajaran mesin', short: 'Satu model regresi untuk tiap langkah ke depan.' },
  { key: 'lintime', name: 'Regresi terhadap waktu (tren linier)', kind: 'Statistik sederhana', short: 'Garis tren: y = a + b t.' },
]

export function modelName(key: ModelKey): string {
  for (let i = 0; i < MODEL_INFO.length; i++) if (MODEL_INFO[i].key === key) return MODEL_INFO[i].name
  return key
}

// ---------------------------------------------------------------- metrik

export function computeMetrics(actual: number[], pred: number[]): Metrics {
  const n = Math.min(actual.length, pred.length)
  let abs = 0
  let sq = 0
  let pct = 0
  let hasZero = false
  let sum = 0
  for (let i = 0; i < n; i++) {
    const e = actual[i] - pred[i]
    abs += Math.abs(e)
    sq += e * e
    sum += actual[i]
    if (actual[i] === 0) hasZero = true
    else pct += Math.abs(e / actual[i])
  }
  const mean = n > 0 ? sum / n : 0
  let sst = 0
  for (let i = 0; i < n; i++) sst += (actual[i] - mean) * (actual[i] - mean)
  const mse = n > 0 ? sq / n : 0
  return {
    mae: n > 0 ? abs / n : 0,
    mse,
    rmse: Math.sqrt(mse),
    mape: n > 0 && !hasZero ? (pct / n) * 100 : null,
    r2: sst === 0 ? null : 1 - sq / sst,
    n,
  }
}

// ---------------------------------------------------------------- aljabar linier

// Menyelesaikan A x = b dengan eliminasi Gauss (pivot sebagian). null bila singular.
function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M: number[][] = []
  for (let i = 0; i < n; i++) M.push(A[i].slice().concat([b[i]]))
  for (let c = 0; c < n; c++) {
    let piv = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r
    if (Math.abs(M[piv][c]) < 1e-12) return null
    const tmp = M[c]
    M[c] = M[piv]
    M[piv] = tmp
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c]
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j]
    }
  }
  const x: number[] = new Array(n)
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n]
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]
    x[i] = s / M[i][i]
  }
  return x
}

// Regresi linier berganda (kuadrat terkecil). Hasil: [b0, b1, ..., bp].
export function fitOLS(X: number[][], y: number[]): number[] | null {
  const n = X.length
  if (n === 0) return null
  const p = X[0].length
  const xm: number[] = new Array(p).fill(0)
  let ym = 0
  for (let i = 0; i < n; i++) {
    ym += y[i]
    for (let j = 0; j < p; j++) xm[j] += X[i][j]
  }
  ym /= n
  for (let j = 0; j < p; j++) xm[j] /= n
  const A: number[][] = []
  for (let j = 0; j < p; j++) A.push(new Array(p).fill(0))
  const r: number[] = new Array(p).fill(0)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < p; j++) {
      const dj = X[i][j] - xm[j]
      r[j] += dj * (y[i] - ym)
      for (let l = 0; l < p; l++) A[j][l] += dj * (X[i][l] - xm[l])
    }
  }
  let tr = 0
  for (let j = 0; j < p; j++) tr += A[j][j]
  const ridge = (tr / Math.max(p, 1)) * 1e-9 + 1e-12 // hanya agar tidak singular pada data konstan
  for (let j = 0; j < p; j++) A[j][j] += ridge
  const w = solveLinear(A, r)
  if (!w) return null
  let b0 = ym
  for (let j = 0; j < p; j++) b0 -= w[j] * xm[j]
  return [b0].concat(w)
}

function applyOLS(coef: number[], x: number[]): number {
  let s = coef[0]
  for (let j = 0; j < x.length; j++) s += coef[j + 1] * x[j]
  return s
}

// ---------------------------------------------------------------- window (Bab 4)

export interface Windows {
  X: number[][]
  Y: number[][]
}

// N_sampel = N - n_in - n_out + 1
export function buildWindows(y: number[], nIn: number, nOut: number): Windows {
  const X: number[][] = []
  const Y: number[][] = []
  for (let i = 0; i + nIn + nOut <= y.length; i++) {
    X.push(y.slice(i, i + nIn))
    Y.push(y.slice(i + nIn, i + nIn + nOut))
  }
  return { X, Y }
}

export function sampleCount(n: number, nIn: number, nOut: number): number {
  return Math.max(0, n - nIn - nOut + 1)
}

// ---------------------------------------------------------------- model dasar

export function euclid(a: number[], b: number[]): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) * (a[i] - b[i])
  return Math.sqrt(s)
}

export function sesLevels(y: number[], alpha: number): number[] {
  const out: number[] = []
  for (let i = 0; i < y.length; i++) out.push(i === 0 ? y[0] : alpha * y[i] + (1 - alpha) * out[i - 1])
  return out
}

// Mencari alpha dengan jumlah kuadrat galat satu-langkah terkecil (kisi 0,01 sampai 1).
export function optimizeAlpha(y: number[]): number {
  let best = 1
  let bestSse = Infinity
  for (let a = 1; a <= 100; a++) {
    const alpha = a / 100
    let level = y[0]
    let sse = 0
    for (let i = 1; i < y.length; i++) {
      const e = y[i] - level
      sse += e * e
      level = alpha * y[i] + (1 - alpha) * level
    }
    if (sse < bestSse - 1e-12) {
      bestSse = sse
      best = alpha
    }
  }
  return best
}

export interface Neighbor {
  index: number
  dist: number
  target: number
  features: number[]
}

export function knnNeighbors(X: number[][], Y: number[], q: number[], K: number): Neighbor[] {
  const all: Neighbor[] = []
  for (let i = 0; i < X.length; i++) all.push({ index: i, dist: euclid(q, X[i]), target: Y[i], features: X[i] })
  all.sort((a, b) => (a.dist === b.dist ? a.index - b.index : a.dist - b.dist))
  return all.slice(0, Math.max(1, Math.min(K, all.length)))
}

export interface Predictor {
  predict: (history: number[]) => number
  note: string
}

// Membuat prediktor satu-langkah dari data latih. null bila data latih terlalu pendek.
export function makePredictor(key: ModelKey, train: number[], cfg: ForecastConfig): Predictor | null {
  const n = train.length
  if (n < 2) return null
  switch (key) {
    case 'naive':
      return { predict: (h) => h[h.length - 1], note: '' }
    case 'snaive': {
      if (cfg.m < 1 || n < cfg.m) return null
      const m = cfg.m
      return { predict: (h) => h[h.length - m], note: 'm = ' + m }
    }
    case 'ma': {
      if (cfg.k < 1 || n < cfg.k) return null
      const k = cfg.k
      return {
        predict: (h) => {
          let s = 0
          for (let i = h.length - k; i < h.length; i++) s += h[i]
          return s / k
        },
        note: 'k = ' + k,
      }
    }
    case 'ses': {
      const alpha = cfg.alpha === null ? optimizeAlpha(train) : cfg.alpha
      return {
        predict: (h) => {
          let level = h[0]
          for (let i = 1; i < h.length; i++) level = alpha * h[i] + (1 - alpha) * level
          return level
        },
        note: 'alpha = ' + alpha.toFixed(2),
      }
    }
    case 'knn': {
      const w = cfg.window
      const win = buildWindows(train, w, 1)
      if (win.X.length < 1) return null
      const Xs = win.X
      const Ys = win.Y.map((r) => r[0])
      return {
        predict: (h) => {
          const nb = knnNeighbors(Xs, Ys, h.slice(h.length - w), cfg.K)
          let s = 0
          for (let i = 0; i < nb.length; i++) s += nb[i].target
          return s / nb.length
        },
        note: 'K = ' + cfg.K + ', window = ' + w,
      }
    }
    case 'linlag': {
      const w = cfg.window
      const win = buildWindows(train, w, 1)
      if (win.X.length < w + 2) return null
      const coef = fitOLS(win.X, win.Y.map((r) => r[0]))
      if (!coef) return null
      return {
        predict: (h) => applyOLS(coef, h.slice(h.length - w)),
        note: 'window = ' + w,
      }
    }
    case 'lintime': {
      const t: number[][] = []
      for (let i = 0; i < n; i++) t.push([i + 1])
      const coef = fitOLS(t, train)
      if (!coef) return null
      return {
        predict: (h) => coef[0] + coef[1] * (h.length + 1),
        note: 'a = ' + coef[0].toFixed(2) + ', b = ' + coef[1].toFixed(2),
      }
    }
    default:
      return null
  }
}

// Ramalan beberapa langkah dengan strategi recursive: ramalan dimasukkan lagi sebagai input.
export function forecastRecursive(p: Predictor, train: number[], h: number): number[] {
  const hist = train.slice()
  const out: number[] = []
  for (let i = 0; i < h; i++) {
    const v = p.predict(hist)
    out.push(v)
    hist.push(v)
  }
  return out
}

// Strategi direct: satu model regresi untuk setiap langkah ke depan (tanpa memakai ramalan sebagai input).
export function forecastDirectLinear(train: number[], h: number, nIn: number): number[] | null {
  const out: number[] = []
  const last = train.slice(train.length - nIn)
  if (last.length < nIn) return null
  for (let s = 1; s <= h; s++) {
    const win = buildWindows(train, nIn, s)
    if (win.X.length < nIn + 2) return null
    const coef = fitOLS(win.X, win.Y.map((r) => r[s - 1]))
    if (!coef) return null
    out.push(applyOLS(coef, last))
  }
  return out
}

export function forecastWith(key: ModelKey, train: number[], h: number, cfg: ForecastConfig): { values: number[]; note: string } | null {
  if (key === 'linlagdirect') {
    const v = forecastDirectLinear(train, h, cfg.window)
    return v ? { values: v, note: 'window = ' + cfg.window + ', ' + h + ' model' } : null
  }
  const p = makePredictor(key, train, cfg)
  if (!p) return null
  if (key === 'ma') {
    // Moving average meramal datar ke depan (rata-rata k nilai terakhir data latih), seperti pada Tabel 5.2 modul.
    const v = p.predict(train)
    const flat: number[] = []
    for (let i = 0; i < h; i++) flat.push(v)
    return { values: flat, note: p.note }
  }
  return { values: forecastRecursive(p, train, h), note: p.note }
}

// ---------------------------------------------------------------- evaluasi

export interface ModelResult {
  key: ModelKey
  name: string
  kind: string
  note: string
  forecast: number[]
  metrics: Metrics
}

export function evaluateModels(train: number[], test: number[], cfg: ForecastConfig, keys: ModelKey[]): ModelResult[] {
  const out: ModelResult[] = []
  for (let i = 0; i < keys.length; i++) {
    const f = forecastWith(keys[i], train, test.length, cfg)
    if (!f) continue
    let kind = ''
    for (let j = 0; j < MODEL_INFO.length; j++) if (MODEL_INFO[j].key === keys[i]) kind = MODEL_INFO[j].kind
    out.push({
      key: keys[i],
      name: modelName(keys[i]),
      kind,
      note: f.note,
      forecast: f.values,
      metrics: computeMetrics(test, f.values),
    })
  }
  return out
}

export const ALL_MODELS: ModelKey[] = ['naive', 'snaive', 'ma', 'ses', 'knn', 'linlag', 'linlagdirect', 'lintime']

export interface WalkForwardRow {
  key: ModelKey
  name: string
  folds: number
  mae: number
  rmse: number
  mape: number | null
  r2: number | null
}

// Walk-forward validation (expanding window): data uji selalu tepat setelah data latih.
export function walkForward(y: number[], nSplits: number, testSize: number, cfg: ForecastConfig, keys: ModelKey[]): { rows: WalkForwardRow[]; foldStarts: number[] } {
  const foldStarts: number[] = []
  const first = y.length - nSplits * testSize
  for (let s = 0; s < nSplits; s++) foldStarts.push(first + s * testSize)
  const rows: WalkForwardRow[] = []
  for (let ki = 0; ki < keys.length; ki++) {
    let folds = 0
    let mae = 0
    let rmse = 0
    let mape = 0
    let r2 = 0
    let mapeOk = true
    let r2Ok = true
    for (let s = 0; s < foldStarts.length; s++) {
      const st = foldStarts[s]
      if (st < 4) continue
      const train = y.slice(0, st)
      const test = y.slice(st, st + testSize)
      const res = evaluateModels(train, test, cfg, [keys[ki]])
      if (res.length === 0) continue
      const m = res[0].metrics
      folds++
      mae += m.mae
      rmse += m.rmse
      if (m.mape === null) mapeOk = false
      else mape += m.mape
      if (m.r2 === null) r2Ok = false
      else r2 += m.r2
    }
    if (folds > 0) {
      rows.push({
        key: keys[ki],
        name: modelName(keys[ki]),
        folds,
        mae: mae / folds,
        rmse: rmse / folds,
        mape: mapeOk ? mape / folds : null,
        r2: r2Ok ? r2 / folds : null,
      })
    }
  }
  return { rows, foldStarts }
}

// ---------------------------------------------------------------- dekomposisi (Bab 2)

export interface Decomposition {
  m: number
  kind: 'multiplicative' | 'additive'
  trend: (number | null)[]
  seasonal: number[] // indeks musiman per fase 0..m-1 (relatif terhadap awal deret)
  residual: (number | null)[]
}

// Dekomposisi klasik: tren = rata-rata bergerak terpusat, musiman = rata-rata rasio (atau selisih) per fase.
export function decompose(y: number[], m: number, kind: 'multiplicative' | 'additive'): Decomposition | null {
  const n = y.length
  if (m < 2 || n < 2 * m) return null
  const trend: (number | null)[] = new Array(n).fill(null)
  const half = Math.floor(m / 2)
  for (let t = half; t < n - half; t++) {
    let s = 0
    if (m % 2 === 1) {
      for (let j = -half; j <= half; j++) s += y[t + j]
      trend[t] = s / m
    } else {
      for (let j = -half; j <= half; j++) {
        const w = j === -half || j === half ? 0.5 : 1
        s += w * y[t + j]
      }
      trend[t] = s / m
    }
  }
  const sums: number[] = new Array(m).fill(0)
  const cnt: number[] = new Array(m).fill(0)
  for (let t = 0; t < n; t++) {
    const tr = trend[t]
    if (tr === null) continue
    if (kind === 'multiplicative' && tr === 0) continue
    sums[t % m] += kind === 'multiplicative' ? y[t] / (tr as number) : y[t] - (tr as number)
    cnt[t % m]++
  }
  const seasonal: number[] = []
  for (let i = 0; i < m; i++) seasonal.push(cnt[i] > 0 ? sums[i] / cnt[i] : kind === 'multiplicative' ? 1 : 0)
  let avg = 0
  for (let i = 0; i < m; i++) avg += seasonal[i]
  avg /= m
  for (let i = 0; i < m; i++) seasonal[i] = kind === 'multiplicative' ? (avg === 0 ? 1 : seasonal[i] / avg) : seasonal[i] - avg
  const residual: (number | null)[] = new Array(n).fill(null)
  for (let t = 0; t < n; t++) {
    const tr = trend[t]
    if (tr === null) continue
    residual[t] = kind === 'multiplicative' ? y[t] / ((tr as number) * seasonal[t % m]) : y[t] - (tr as number) - seasonal[t % m]
  }
  return { m, kind, trend, seasonal, residual }
}

// Kemiringan garis tren (satuan per periode) dan rata-rata deret.
export function trendSlope(y: number[]): { a: number; b: number; mean: number } {
  const t: number[][] = []
  for (let i = 0; i < y.length; i++) t.push([i + 1])
  const coef = y.length >= 2 ? fitOLS(t, y) : null
  let mean = 0
  for (let i = 0; i < y.length; i++) mean += y[i]
  mean = y.length > 0 ? mean / y.length : 0
  return { a: coef ? coef[0] : mean, b: coef ? coef[1] : 0, mean }
}

// ---------------------------------------------------------------- deret dari kejadian

export type Scale = 'harian' | 'mingguan' | 'bulanan'
const WIB_MS = 7 * 3600 * 1000
const DAY_MS = 86400000

function wibDays(d: Date): number {
  return Math.floor((d.getTime() + WIB_MS) / DAY_MS)
}

// Nomor periode (Asia/Jakarta). Minggu dimulai hari Senin.
export function periodIndex(d: Date, scale: Scale): number {
  const days = wibDays(d)
  if (scale === 'harian') return days
  if (scale === 'mingguan') return Math.floor((days + 3) / 7)
  const x = new Date(d.getTime() + WIB_MS)
  return x.getUTCFullYear() * 12 + x.getUTCMonth()
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

export function periodStartDate(idx: number, scale: Scale): Date {
  if (scale === 'harian') return new Date(idx * DAY_MS)
  if (scale === 'mingguan') return new Date((idx * 7 - 3) * DAY_MS)
  return new Date(Date.UTC(Math.floor(idx / 12), idx % 12, 1))
}

export function periodLabel(idx: number, scale: Scale): string {
  const d = periodStartDate(idx, scale)
  if (scale === 'bulanan') return BULAN[d.getUTCMonth()] + ' ' + d.getUTCFullYear()
  return d.getUTCDate() + ' ' + BULAN[d.getUTCMonth()] + (scale === 'mingguan' ? '' : ' ' + HARI[d.getUTCDay()])
}

export function dayName(idx: number): string {
  return HARI[new Date(idx * DAY_MS).getUTCDay()]
}

export interface SeriesData {
  scale: Scale
  startIndex: number
  values: number[]
  labels: string[]
}

// Mengelompokkan kejadian per periode. Periode berjalan (belum lengkap) tidak ikut.
export function buildSeries(events: { date: Date; value: number }[], scale: Scale, now: Date): SeriesData {
  const cur = periodIndex(now, scale)
  const map: Record<string, number> = {}
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < events.length; i++) {
    const idx = periodIndex(events[i].date, scale)
    if (idx >= cur) continue
    map[idx] = (map[idx] || 0) + events[i].value
    if (idx < min) min = idx
    if (idx > max) max = idx
  }
  if (!isFinite(min)) return { scale, startIndex: cur, values: [], labels: [] }
  const last = cur - 1
  const values: number[] = []
  const labels: string[] = []
  for (let idx = min; idx <= last; idx++) {
    values.push(map[idx] || 0)
    labels.push(periodLabel(idx, scale))
  }
  return { scale, startIndex: min, values, labels }
}

// ---------------------------------------------------------------- perencanaan stok

export type StockStatus = 'Habis' | 'Kritis' | 'Segera restok' | 'Aman' | 'Tanpa data'

export interface StockPlan {
  model: string
  weekly: number[] // ramalan permintaan per minggu
  demandLead: number
  demandHorizon: number
  avgWeekly: number
  coverWeeks: number | null // stok cukup untuk berapa minggu
  status: StockStatus
  reorderQty: number
}

const STOCK_CANDIDATES: ModelKey[] = ['naive', 'ma', 'ses', 'linlag', 'lintime']

// Memilih model terbaik pada data uji terakhir, melatih ulang dengan seluruh data, lalu meramal ke depan.
export function planStock(weekly: number[], stock: number, horizon: number, leadWeeks: number, cfg: ForecastConfig): StockPlan {
  const n = weekly.length
  let total = 0
  for (let i = 0; i < n; i++) total += weekly[i]
  if (n < 6 || total === 0) {
    return { model: '-', weekly: [], demandLead: 0, demandHorizon: 0, avgWeekly: 0, coverWeeks: null, status: stock <= 0 ? 'Habis' : 'Tanpa data', reorderQty: 0 }
  }
  const testLen = Math.max(2, Math.min(Math.floor(n / 4), horizon))
  const train = weekly.slice(0, n - testLen)
  const test = weekly.slice(n - testLen)
  const local: ForecastConfig = { m: cfg.m, k: Math.min(cfg.k, Math.max(2, train.length - 1)), alpha: cfg.alpha, K: cfg.K, window: Math.min(cfg.window, Math.max(2, Math.floor(train.length / 3))) }
  const res = evaluateModels(train, test, local, STOCK_CANDIDATES)
  let best: ModelResult | null = null
  for (let i = 0; i < res.length; i++) if (!best || res[i].metrics.rmse < best.metrics.rmse) best = res[i]
  const key: ModelKey = best ? best.key : 'ma'
  const f = forecastWith(key, weekly, horizon, local) || forecastWith('ma', weekly, horizon, local)
  const values: number[] = []
  if (f) for (let i = 0; i < f.values.length; i++) values.push(Math.max(0, f.values[i]))
  let demandHorizon = 0
  let demandLead = 0
  for (let i = 0; i < values.length; i++) {
    demandHorizon += values[i]
    if (i < leadWeeks) demandLead += values[i]
  }
  const avgWeekly = values.length > 0 ? demandHorizon / values.length : 0
  const cover = avgWeekly > 0 ? stock / avgWeekly : null
  let status: StockStatus
  if (stock <= 0) status = 'Habis'
  else if (stock < demandLead) status = 'Kritis'
  else if (stock < demandHorizon) status = 'Segera restok'
  else status = 'Aman'
  const safety = 0.2 * demandHorizon
  const reorderQty = Math.max(0, Math.ceil(demandHorizon + safety - stock))
  return { model: modelName(key), weekly: values, demandLead, demandHorizon, avgWeekly, coverWeeks: cover, status, reorderQty }
}
