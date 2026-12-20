// src/lib/naiveBayes.ts
// Klasifikasi Naive Bayes untuk atribut kategorikal sesuai materi
// "Klasifikasi dengan Naive Bayes" (Data Mining, pertemuan 5):
//
//   P(Ci | X) ~ P(Ci) * PRODUK_k P(Xk = xk | Ci)
//
// Data kategorikal -> probabilitas dihitung dari frekuensi (jenis Multinomial/kategorikal).
// laplace = 0 persis seperti contoh slide; laplace = 1 menghindari probabilitas nol.

export type Row = Record<string, string>

export interface NBModel {
  classKey: string
  features: string[]
  classes: string[]
  classCounts: Record<string, number>
  total: number
  values: Record<string, string[]> // nilai yang pernah muncul per fitur
  counts: Record<string, Record<string, Record<string, number>>> // fitur -> nilai -> kelas -> jumlah
  laplace: number
}

export function trainNB(rows: Row[], features: string[], classKey: string, laplace: number): NBModel {
  const classCounts: Record<string, number> = {}
  const classes: string[] = []
  const values: Record<string, string[]> = {}
  const counts: Record<string, Record<string, Record<string, number>>> = {}
  for (let f = 0; f < features.length; f++) {
    values[features[f]] = []
    counts[features[f]] = {}
  }
  for (let i = 0; i < rows.length; i++) {
    const c = rows[i][classKey]
    if (classCounts[c] === undefined) {
      classCounts[c] = 0
      classes.push(c)
    }
    classCounts[c]++
    for (let f = 0; f < features.length; f++) {
      const name = features[f]
      const v = rows[i][name]
      if (counts[name][v] === undefined) {
        counts[name][v] = {}
        values[name].push(v)
      }
      counts[name][v][c] = (counts[name][v][c] || 0) + 1
    }
  }
  return { classKey, features, classes, classCounts, total: rows.length, values, counts, laplace }
}

export function prior(model: NBModel, cls: string): number {
  return model.total > 0 ? model.classCounts[cls] / model.total : 0
}

export function countOf(model: NBModel, feature: string, value: string, cls: string): number {
  const byValue = model.counts[feature][value]
  return byValue ? byValue[cls] || 0 : 0
}

// P(fitur = nilai | kelas) = (jumlah + laplace) / (jumlah data kelas + laplace * banyak nilai)
export function likelihood(model: NBModel, feature: string, value: string, cls: string): number {
  const known = model.counts[feature][value] !== undefined
  const v = model.values[feature].length + (known ? 0 : 1)
  const denom = model.classCounts[cls] + model.laplace * v
  if (denom === 0) return 0
  return (countOf(model, feature, value, cls) + model.laplace) / denom
}

export interface LikelihoodTerm {
  feature: string
  value: string
  count: number
  classCount: number
  p: number
}

export interface ClassScore {
  cls: string
  prior: number
  terms: LikelihoodTerm[]
  likelihood: number // P(X | Ci)
  score: number // P(X | Ci) * P(Ci)
  posterior: number // dinormalkan agar jumlah semua kelas = 1
}

export interface NBPrediction {
  x: Row
  scores: ClassScore[]
  best: string
  allZero: boolean
}

export function predictNB(model: NBModel, x: Row): NBPrediction {
  const scores: ClassScore[] = []
  let sum = 0
  for (let c = 0; c < model.classes.length; c++) {
    const cls = model.classes[c]
    const terms: LikelihoodTerm[] = []
    let prod = 1
    for (let f = 0; f < model.features.length; f++) {
      const name = model.features[f]
      const p = likelihood(model, name, x[name], cls)
      terms.push({ feature: name, value: x[name], count: countOf(model, name, x[name], cls), classCount: model.classCounts[cls], p })
      prod *= p
    }
    const pr = prior(model, cls)
    const score = prod * pr
    sum += score
    scores.push({ cls, prior: pr, terms, likelihood: prod, score, posterior: 0 })
  }
  let best = 0
  for (let c = 0; c < scores.length; c++) {
    scores[c].posterior = sum > 0 ? scores[c].score / sum : 0
    if (scores[c].score > scores[best].score) best = c
  }
  return { x, scores, best: scores.length > 0 ? scores[best].cls : '', allZero: sum === 0 }
}

// Untuk kasus dua kelas: kelas positif dipilih bila posterior-nya >= ambang (0,5 = aturan MAP biasa).
export function classify(pred: NBPrediction, positive?: string, threshold?: number): string {
  if (positive && threshold !== undefined && pred.scores.length === 2 && !pred.allZero) {
    for (let i = 0; i < pred.scores.length; i++) {
      if (pred.scores[i].cls === positive) {
        if (pred.scores[i].posterior >= threshold) return positive
        for (let j = 0; j < pred.scores.length; j++) if (pred.scores[j].cls !== positive) return pred.scores[j].cls
      }
    }
  }
  return pred.best
}

// Pembagian data latih / uji secara acak dengan benih tetap (seperti train_test_split(random_state=0)).
export function splitRows<T>(rows: T[], testRatio: number, rand: () => number): { train: T[]; test: T[] } {
  const idx: number[] = []
  for (let i = 0; i < rows.length; i++) idx.push(i)
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const t = idx[i]
    idx[i] = idx[j]
    idx[j] = t
  }
  const nTest = Math.max(1, Math.round(rows.length * testRatio))
  const test: T[] = []
  const train: T[] = []
  for (let i = 0; i < idx.length; i++) (i < nTest ? test : train).push(rows[idx[i]])
  return { train, test }
}

export interface ClassMetrics {
  cls: string
  precision: number | null
  recall: number | null
  f1: number | null
  support: number
}

export interface Evaluation {
  classes: string[]
  matrix: number[][] // [aktual][prediksi]
  accuracy: number
  perClass: ClassMetrics[]
  n: number
}

export function evaluate(classes: string[], actual: string[], predicted: string[]): Evaluation {
  const k = classes.length
  const matrix: number[][] = []
  for (let i = 0; i < k; i++) matrix.push(new Array(k).fill(0))
  let correct = 0
  for (let i = 0; i < actual.length; i++) {
    const a = classes.indexOf(actual[i])
    const p = classes.indexOf(predicted[i])
    if (a < 0 || p < 0) continue
    matrix[a][p]++
    if (a === p) correct++
  }
  const perClass: ClassMetrics[] = []
  for (let c = 0; c < k; c++) {
    let tp = matrix[c][c]
    let predC = 0
    let actC = 0
    for (let j = 0; j < k; j++) {
      predC += matrix[j][c]
      actC += matrix[c][j]
    }
    const precision = predC > 0 ? tp / predC : null
    const recall = actC > 0 ? tp / actC : null
    const f1 = precision !== null && recall !== null && precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : null
    perClass.push({ cls: classes[c], precision, recall, f1, support: actC })
    tp = 0
  }
  return { classes, matrix, accuracy: actual.length > 0 ? correct / actual.length : 0, perClass, n: actual.length }
}
