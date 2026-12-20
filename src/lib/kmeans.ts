// src/lib/kmeans.ts
// K-Means clustering sesuai materi "Klastering dengan K-Means" (Data Mining, pertemuan 10).
//
// Langkah (slide 5):
//  1. tentukan k            2. bangkitkan k centroid awal
//  3. hitung jarak Euclidean setiap data ke setiap centroid
//  4. kelompokkan data ke centroid terdekat
//  5. hitung centroid baru = rata-rata anggota klaster
//  6. ulangi dari langkah 3 sampai tidak ada data yang pindah klaster

export function euclidean(a: number[], b: number[]): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) * (a[i] - b[i])
  return Math.sqrt(s)
}

// Pengacak dengan benih tetap supaya hasilnya selalu sama.
export function makeRandom(seed: number): () => number {
  let s = seed | 0
  return function () {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface KMeansIteration {
  iteration: number
  centroids: number[][] // centroid yang dipakai pada iterasi ini
  distances: number[][] // [klaster][data]
  assignment: number[] // indeks klaster tiap data
  moved: number // banyak data yang pindah klaster dibanding iterasi sebelumnya
}

export interface KMeansResult {
  k: number
  iterations: KMeansIteration[]
  centroids: number[][]
  assignment: number[]
  wcss: number
  converged: boolean
}

export type InitMethod = 'acak' | 'plusplus'

export function initCentroids(points: number[][], k: number, method: InitMethod, rand: () => number): number[][] {
  const n = points.length
  const chosen: number[] = []
  if (method === 'acak') {
    const pool: number[] = []
    for (let i = 0; i < n; i++) pool.push(i)
    for (let c = 0; c < k && pool.length > 0; c++) {
      const j = Math.floor(rand() * pool.length)
      chosen.push(pool[j])
      pool.splice(j, 1)
    }
  } else {
    chosen.push(Math.floor(rand() * n))
    while (chosen.length < k) {
      const d2: number[] = []
      let total = 0
      for (let i = 0; i < n; i++) {
        let best = Infinity
        for (let c = 0; c < chosen.length; c++) {
          const d = euclidean(points[i], points[chosen[c]])
          if (d < best) best = d
        }
        d2.push(best * best)
        total += best * best
      }
      if (total === 0) {
        // semua titik sama persis: ambil sembarang yang belum dipilih
        for (let i = 0; i < n && chosen.length < k; i++) if (chosen.indexOf(i) < 0) chosen.push(i)
        break
      }
      let r = rand() * total
      let pick = n - 1
      for (let i = 0; i < n; i++) {
        r -= d2[i]
        if (r <= 0) {
          pick = i
          break
        }
      }
      chosen.push(pick)
    }
  }
  return chosen.map((i) => points[i].slice())
}

export function wcssOf(points: number[][], centroids: number[][], assignment: number[]): number {
  let s = 0
  for (let i = 0; i < points.length; i++) {
    const d = euclidean(points[i], centroids[assignment[i]])
    s += d * d
  }
  return s
}

export function runKMeans(points: number[][], k: number, initial: number[][], maxIter: number = 100): KMeansResult {
  const n = points.length
  const dim = n > 0 ? points[0].length : 0
  let centroids = initial.map((c) => c.slice())
  const iterations: KMeansIteration[] = []
  let prev: number[] | null = null
  let converged = false
  for (let it = 1; it <= maxIter; it++) {
    const distances: number[][] = []
    for (let c = 0; c < k; c++) {
      const row: number[] = []
      for (let i = 0; i < n; i++) row.push(euclidean(points[i], centroids[c]))
      distances.push(row)
    }
    const assignment: number[] = []
    for (let i = 0; i < n; i++) {
      let best = 0
      for (let c = 1; c < k; c++) if (distances[c][i] < distances[best][i]) best = c
      assignment.push(best)
    }
    let moved = 0
    for (let i = 0; i < n; i++) if (prev === null || prev[i] !== assignment[i]) moved++
    iterations.push({ iteration: it, centroids: centroids.map((c) => c.slice()), distances, assignment, moved })
    if (prev !== null && moved === 0) {
      converged = true
      break
    }
    // centroid baru = rata-rata anggota (klaster kosong mempertahankan centroid lama)
    const next: number[][] = []
    for (let c = 0; c < k; c++) {
      const sum: number[] = new Array(dim).fill(0)
      let cnt = 0
      for (let i = 0; i < n; i++) {
        if (assignment[i] !== c) continue
        cnt++
        for (let d = 0; d < dim; d++) sum[d] += points[i][d]
      }
      next.push(cnt > 0 ? sum.map((v) => v / cnt) : centroids[c].slice())
    }
    centroids = next
    prev = assignment
  }
  const last = iterations[iterations.length - 1]
  return { k, iterations, centroids: last.centroids, assignment: last.assignment, wcss: wcssOf(points, last.centroids, last.assignment), converged }
}

// Menjalankan beberapa kali dengan titik awal berbeda lalu mengambil WCSS terkecil
// (slide 3: titik awal sangat berpengaruh; n_init = 10 pada contoh Python).
export function bestOfRuns(points: number[][], k: number, method: InitMethod, runs: number, seed: number): KMeansResult {
  const rand = makeRandom(seed)
  let best: KMeansResult | null = null
  for (let r = 0; r < runs; r++) {
    const res = runKMeans(points, k, initCentroids(points, k, method, rand))
    if (!best || res.wcss < best.wcss - 1e-9) best = res
  }
  return best as KMeansResult
}

// Standarisasi z-score (StandardScaler): (x - rata-rata) / simpangan baku populasi.
export interface Scaled {
  data: number[][]
  mean: number[]
  std: number[]
}

export function standardize(points: number[][]): Scaled {
  const n = points.length
  const dim = n > 0 ? points[0].length : 0
  const mean: number[] = new Array(dim).fill(0)
  const std: number[] = new Array(dim).fill(0)
  for (let i = 0; i < n; i++) for (let d = 0; d < dim; d++) mean[d] += points[i][d]
  for (let d = 0; d < dim; d++) mean[d] /= Math.max(n, 1)
  for (let i = 0; i < n; i++) for (let d = 0; d < dim; d++) std[d] += (points[i][d] - mean[d]) * (points[i][d] - mean[d])
  for (let d = 0; d < dim; d++) {
    std[d] = Math.sqrt(std[d] / Math.max(n, 1))
    if (std[d] === 0) std[d] = 1
  }
  const data = points.map((p) => p.map((v, d) => (v - mean[d]) / std[d]))
  return { data, mean, std }
}

// Rata-rata skor silhouette (-1 sampai 1; makin besar makin baik). Hanya untuk k >= 2.
export function silhouette(points: number[][], assignment: number[], k: number): number | null {
  const n = points.length
  if (k < 2 || n < 3) return null
  let total = 0
  for (let i = 0; i < n; i++) {
    const sum: number[] = new Array(k).fill(0)
    const cnt: number[] = new Array(k).fill(0)
    for (let j = 0; j < n; j++) {
      if (i === j) continue
      sum[assignment[j]] += euclidean(points[i], points[j])
      cnt[assignment[j]]++
    }
    const own = assignment[i]
    if (cnt[own] === 0) continue // klaster berisi satu data: s = 0
    const a = sum[own] / cnt[own]
    let b = Infinity
    for (let c = 0; c < k; c++) if (c !== own && cnt[c] > 0) b = Math.min(b, sum[c] / cnt[c])
    if (!isFinite(b)) continue
    total += (b - a) / Math.max(a, b)
  }
  return total / n
}

export interface KChoice {
  k: number
  wcss: number
  silhouette: number | null
}

// Elbow method: WCSS untuk k = 1..kmax (+ silhouette sebagai pembanding).
export function evaluateK(points: number[][], kmax: number, method: InitMethod, runs: number, seed: number): KChoice[] {
  const out: KChoice[] = []
  const top = Math.min(kmax, points.length)
  for (let k = 1; k <= top; k++) {
    const res = bestOfRuns(points, k, method, runs, seed + k)
    out.push({ k, wcss: res.wcss, silhouette: silhouette(points, res.assignment, k) })
  }
  return out
}

export function suggestK(choices: KChoice[]): number {
  let best = 2
  let bestS = -Infinity
  for (let i = 0; i < choices.length; i++) {
    const s = choices[i].silhouette
    if (choices[i].k >= 2 && s !== null && s > bestS) {
      bestS = s
      best = choices[i].k
    }
  }
  return best
}
