// src/lib/apriori.ts
// Algoritma Apriori (market basket analysis) - sesuai materi Data Mining Pertemuan 13.
//  1. Hitung support tiap item (L1), buang yang di bawah minimum support.
//  2. Gabungkan itemset yang lolos menjadi k+1 item (L2, L3, ...), hitung support, buang lagi.
//  3. Dari itemset yang lolos, bentuk aturan X -> Y, hitung confidence, saring dengan minimum confidence.
//  4. Hitung lift.
// Fungsi di file ini murni (tanpa database) supaya mudah diuji.

export interface ItemsetStat {
  items: number[]
  count: number      // jumlah transaksi yang memuat itemset ini
  support: number    // count / total transaksi (0..1)
  frequent: boolean  // lolos minimum support?
}

export interface AprioriLevel {
  k: number
  itemsets: ItemsetStat[]
}

export interface AssociationRule {
  antecedent: number[]  // X (jika membeli)
  consequent: number[]  // Y (maka juga membeli)
  count: number         // jumlah transaksi yang memuat X dan Y
  support: number       // support(X u Y)
  confidence: number    // support(X u Y) / support(X)
  lift: number          // confidence / support(Y)
}

export interface AprioriResult {
  transactionCount: number
  minCount: number
  levels: AprioriLevel[]       // semua kandidat per level (untuk menampilkan proses)
  frequent: ItemsetStat[]      // semua itemset yang lolos (semua level)
  rules: AssociationRule[]
}

const keyOf = (items: number[]) => items.join(',')

function byCountThenItems(a: ItemsetStat, b: ItemsetStat) {
  if (b.count !== a.count) return b.count - a.count
  return keyOf(a.items).localeCompare(keyOf(b.items), undefined, { numeric: true })
}

// Gabungkan itemset (k-1) yang punya (k-2) item awal sama, lalu pangkas kandidat
// yang punya subset (k-1) tidak frequent.
function generateCandidates(prev: number[][], k: number): number[][] {
  const prevSet = new Set(prev.map(keyOf))
  const out: number[][] = []
  for (let i = 0; i < prev.length; i++) {
    for (let j = i + 1; j < prev.length; j++) {
      const a = prev[i]
      const b = prev[j]
      let samePrefix = true
      for (let x = 0; x < k - 2; x++) {
        if (a[x] !== b[x]) { samePrefix = false; break }
      }
      if (!samePrefix) break // prev sudah terurut, prefix berbeda berarti tidak ada lagi yang cocok
      const cand = [...a, b[k - 2]]
      let ok = true
      for (let drop = 0; drop < cand.length; drop++) {
        const sub = cand.filter((_, idx) => idx !== drop)
        if (!prevSet.has(keyOf(sub))) { ok = false; break }
      }
      if (ok) out.push(cand)
    }
  }
  return out
}

export function runApriori(
  rawTransactions: number[][],
  minSupport: number,
  minConfidence: number,
  maxItemsetSize = 4,
): AprioriResult {
  // Setiap transaksi = himpunan item unik (jumlah barang tidak dihitung, hanya ada/tidaknya).
  const transactions = rawTransactions
    .map((t) => Array.from(new Set(t)).sort((a, b) => a - b))
    .filter((t) => t.length > 0)
  const n = transactions.length

  const result: AprioriResult = { transactionCount: n, minCount: 0, levels: [], frequent: [], rules: [] }
  if (n === 0) return result

  const minCount = Math.max(1, Math.ceil(minSupport * n - 1e-9))
  result.minCount = minCount

  // ---- L1 ----
  const c1 = new Map<number, number>()
  for (const t of transactions) for (const item of t) c1.set(item, (c1.get(item) ?? 0) + 1)
  const level1: ItemsetStat[] = Array.from(c1.entries())
    .map(([item, count]) => ({ items: [item], count, support: count / n, frequent: count >= minCount }))
    .sort(byCountThenItems)
  result.levels.push({ k: 1, itemsets: level1 })

  const freqCount = new Map<string, number>() // semua itemset yang lolos -> count
  let frequentPrev: number[][] = []
  for (const s of level1) {
    if (s.frequent) {
      freqCount.set(keyOf(s.items), s.count)
      result.frequent.push(s)
      frequentPrev.push(s.items)
    }
  }
  frequentPrev.sort((a, b) => a[0] - b[0])

  // ---- L2, L3, ... ----
  const txSets = transactions.map((t) => new Set(t))
  for (let k = 2; k <= maxItemsetSize && frequentPrev.length >= 2; k++) {
    const candidates = generateCandidates(frequentPrev, k)
    if (candidates.length === 0) break

    const level: ItemsetStat[] = candidates.map((items) => {
      let count = 0
      for (const set of txSets) {
        let all = true
        for (const item of items) { if (!set.has(item)) { all = false; break } }
        if (all) count++
      }
      return { items, count, support: count / n, frequent: count >= minCount }
    })
    level.sort(byCountThenItems)
    result.levels.push({ k, itemsets: level })

    frequentPrev = []
    for (const s of level) {
      if (s.frequent) {
        freqCount.set(keyOf(s.items), s.count)
        result.frequent.push(s)
        frequentPrev.push(s.items)
      }
    }
    frequentPrev.sort((a, b) => {
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
      return 0
    })
  }

  // ---- Aturan asosiasi ----
  for (const set of result.frequent) {
    const items = set.items
    if (items.length < 2) continue
    const total = 1 << items.length
    for (let mask = 1; mask < total - 1; mask++) {
      const antecedent: number[] = []
      const consequent: number[] = []
      items.forEach((item, idx) => ((mask >> idx) & 1 ? antecedent : consequent).push(item))
      const countX = freqCount.get(keyOf(antecedent))
      const countY = freqCount.get(keyOf(consequent))
      if (!countX || !countY) continue // tidak mungkin terjadi, subset itemset frequent pasti frequent
      const confidence = set.count / countX
      if (confidence + 1e-9 < minConfidence) continue
      const lift = confidence / (countY / n)
      result.rules.push({ antecedent, consequent, count: set.count, support: set.support, confidence, lift })
    }
  }
  result.rules.sort((a, b) => b.lift - a.lift || b.confidence - a.confidence || b.support - a.support)

  return result
}
