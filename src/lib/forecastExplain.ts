// src/lib/forecastExplain.ts
// Membuat "hitung manual" langkah demi langkah (gaya Bab 3 modul) dari data asli, untuk ditampilkan di halaman admin.
import { buildWindows, euclid, fitOLS, knnNeighbors, optimizeAlpha, sesLevels } from '@/lib/forecasting'
import type { ForecastConfig, ModelKey } from '@/lib/forecasting'
import { fmt } from '@/lib/miningFormat'

export interface ManualCalc {
  key: ModelKey
  title: string
  formula: string
  lines: string[]
  result: number | null
  note?: string
}

function list(values: number[], d: number): string {
  return values.map((v) => fmt(v, d)).join(' + ')
}

function dec(y: number[]): number {
  let max = 0
  for (let i = 0; i < y.length; i++) if (Math.abs(y[i]) > max) max = Math.abs(y[i])
  return max >= 1000 ? 0 : max >= 100 ? 1 : 2
}

// Hitung manual ramalan periode berikutnya (t+1) dengan seluruh data y.
export function manualCalcs(y: number[], cfg: ForecastConfig): ManualCalc[] {
  const n = y.length
  const d = dec(y)
  const out: ManualCalc[] = []

  out.push({
    key: 'naive',
    title: 'Naive',
    formula: 'y^(t+1) = y(t)',
    lines: ['Ramalan periode berikutnya sama dengan nilai terakhir: y(' + n + ') = ' + fmt(y[n - 1], d)],
    result: y[n - 1],
  })

  if (cfg.m >= 1 && n >= cfg.m) {
    out.push({
      key: 'snaive',
      title: 'Seasonal Naive (m = ' + cfg.m + ')',
      formula: 'y^(t+1) = y(t+1-m)',
      lines: ['Periode berikutnya = ' + (n + 1) + '. Nilai pada musim yang sama = periode ' + (n + 1 - cfg.m) + ': y(' + (n + 1 - cfg.m) + ') = ' + fmt(y[n - cfg.m], d)],
      result: y[n - cfg.m],
    })
  }

  if (cfg.k >= 1 && n >= cfg.k) {
    const last = y.slice(n - cfg.k)
    let s = 0
    for (let i = 0; i < last.length; i++) s += last[i]
    out.push({
      key: 'ma',
      title: 'Moving Average (k = ' + cfg.k + ')',
      formula: 'y^(t+1) = (y(t) + y(t-1) + ... + y(t-k+1)) / k',
      lines: [
        'Ambil ' + cfg.k + ' nilai terakhir: ' + last.map((v) => fmt(v, d)).join(', '),
        'y^ = (' + list(last, d) + ') / ' + cfg.k + ' = ' + fmt(s, d) + ' / ' + cfg.k + ' = ' + fmt(s / cfg.k, 2),
      ],
      result: s / cfg.k,
      note: 'Pada data yang menanjak, moving average cenderung tertinggal karena ikut menghitung nilai-nilai lama.',
    })
  }

  if (n >= 2) {
    const alpha = cfg.alpha === null ? optimizeAlpha(y) : cfg.alpha
    const lv = sesLevels(y, alpha)
    const from = Math.max(1, n - 4)
    const lines: string[] = ['Level awal = data pertama: l(1) = y(1) = ' + fmt(y[0], d), 'alpha = ' + fmt(alpha, 2) + (cfg.alpha === null ? ' (dicari otomatis agar galat terkecil)' : '')]
    if (from > 1) lines.push('... (level dihitung berantai dari periode 2 sampai ' + (from) + ')')
    for (let t = from; t < n; t++) {
      const idx = t // indeks nol: periode t+1
      lines.push('l(' + (idx + 1) + ') = ' + fmt(alpha, 2) + ' x ' + fmt(y[idx], d) + ' + ' + fmt(1 - alpha, 2) + ' x ' + fmt(lv[idx - 1], 2) + ' = ' + fmt(lv[idx], 2))
    }
    lines.push('Ramalan periode ' + (n + 1) + ' = level terakhir = ' + fmt(lv[n - 1], 2))
    out.push({ key: 'ses', title: 'Simple Exponential Smoothing', formula: 'l(t) = alpha x y(t) + (1 - alpha) x l(t-1) ;  y^(t+1) = l(t)', lines, result: lv[n - 1] })
  }

  const w = cfg.window
  const win = buildWindows(y, w, 1)
  if (win.X.length >= 2) {
    const q = y.slice(n - w)
    const Ys = win.Y.map((r) => r[0])
    const nb = knnNeighbors(win.X, Ys, q, cfg.K)
    const lines: string[] = [
      'Window terakhir (masukan untuk periode ' + (n + 1) + ') = [' + q.map((v) => fmt(v, d)).join(', ') + ']',
      'Dari ' + win.X.length + ' baris latih, dicari ' + nb.length + ' window paling mirip (jarak Euclidean):',
    ]
    let sum = 0
    for (let i = 0; i < nb.length; i++) {
      const b = nb[i]
      const terms = q.slice(0, 3).map((v, j) => '(' + fmt(v, d) + ' - ' + fmt(b.features[j], d) + ')^2').join(' + ') + (w > 3 ? ' + ...' : '')
      lines.push('#' + (i + 1) + ' baris ' + (b.index + 1) + ': d = sqrt(' + terms + ') = ' + fmt(b.dist, 2) + ' ; target = ' + fmt(b.target, d))
      sum += b.target
    }
    lines.push('y^ = rata-rata target tetangga = (' + list(nb.map((b) => b.target), d) + ') / ' + nb.length + ' = ' + fmt(sum / nb.length, 2))
    out.push({
      key: 'knn',
      title: 'KNN Regressor + lag (K = ' + cfg.K + ', window = ' + w + ')',
      formula: 'd(x, xi) = sqrt(SUM (xj - xij)^2) ;  y^ = (1/K) x SUM yi (tetangga terdekat)',
      lines,
      result: sum / nb.length,
      note: 'KNN meramal dengan rata-rata target data latih, sehingga tidak pernah melebihi nilai target terbesar pada data latih. Pada data yang terus naik, ramalannya cenderung meremehkan.',
    })
  }

  if (win.X.length >= w + 2) {
    const coef = fitOLS(win.X, win.Y.map((r) => r[0]))
    if (coef) {
      const q = y.slice(n - w)
      let s = coef[0]
      const parts: string[] = [fmt(coef[0], 2)]
      for (let j = 0; j < w; j++) {
        s += coef[j + 1] * q[j]
        if (j < 4) parts.push(fmt(coef[j + 1], 4) + ' x ' + fmt(q[j], d))
      }
      if (w > 4) parts.push('...')
      out.push({
        key: 'linlag',
        title: 'Regresi Linier + lag (window = ' + w + ')',
        formula: 'y^(t) = b0 + b1 y(t-1) + b2 y(t-2) + ... + bp y(t-p)   (koefisien dengan kuadrat terkecil)',
        lines: [
          'Dari ' + win.X.length + ' baris latih diperoleh b0 = ' + fmt(coef[0], 2) + (w <= 4 ? ', ' + coef.slice(1).map((c, j) => 'b' + (j + 1) + ' = ' + fmt(c, 4)).join(', ') : ' dan ' + w + ' koefisien lag'),
          'Window terakhir: [' + q.map((v) => fmt(v, d)).join(', ') + ']',
          'y^ = ' + parts.join(' + ') + ' = ' + fmt(s, 2),
        ],
        result: s,
        note: 'Regresi linier punya persamaan garis sehingga dapat melampaui rentang data latih (mengekstrapolasi tren), berbeda dengan KNN.',
      })
    }
  }

  if (n >= 3) {
    const t: number[][] = []
    for (let i = 0; i < n; i++) t.push([i + 1])
    const coef = fitOLS(t, y)
    if (coef) {
      out.push({
        key: 'lintime',
        title: 'Regresi terhadap waktu (tren linier)',
        formula: 'y^ = a + b t',
        lines: ['a = ' + fmt(coef[0], 2) + ' ; b = ' + fmt(coef[1], 3) + ' (pertambahan per periode)', 'Periode ' + (n + 1) + ': y^ = ' + fmt(coef[0], 2) + ' + ' + fmt(coef[1], 3) + ' x ' + (n + 1) + ' = ' + fmt(coef[0] + coef[1] * (n + 1), 2)],
        result: coef[0] + coef[1] * (n + 1),
        note: 'Menangkap tren lurus, tetapi tidak menangkap musiman.',
      })
    }
  }
  return out
}

export { euclid }
