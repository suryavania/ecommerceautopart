// src/lib/miningFeatures.ts
// Mengubah data pesanan menjadi fitur RFM untuk K-Means Clustering.
// Murni (tanpa database) supaya mudah diuji.

export interface MiningItem {
  productId: number
  quantity: number
  price: number
}

export interface MiningOrder {
  id: number
  userId: number
  status: string
  totalAmount: number
  createdAt: Date
  paymentMethod: string
  province: string
  items: MiningItem[]
}

export const DAY_MS = 86400000
const WIB_MS = 7 * 3600 * 1000

// ------------------------------------------------------------ K-Means (RFM)

export interface RfmRow {
  userId: number
  recency: number // hari sejak pesanan terakhir
  frequency: number // jumlah pesanan
  monetary: number // total belanja (Rp)
}

export function buildRfm(orders: MiningOrder[], now: Date): RfmRow[] {
  const today = Math.floor((now.getTime() + WIB_MS) / DAY_MS)
  const by: Record<number, { last: number; n: number; sum: number }> = {}
  for (let i = 0; i < orders.length; i++) {
    const o = orders[i]
    if (o.status === 'CANCELLED') continue
    const day = Math.floor((o.createdAt.getTime() + WIB_MS) / DAY_MS)
    const e = by[o.userId] || (by[o.userId] = { last: -Infinity, n: 0, sum: 0 })
    if (day > e.last) e.last = day
    e.n++
    e.sum += o.totalAmount
  }
  const out: RfmRow[] = []
  for (const key in by) {
    const e = by[key]
    out.push({ userId: Number(key), recency: Math.max(0, today - e.last), frequency: e.n, monetary: e.sum })
  }
  out.sort((a, b) => a.userId - b.userId)
  return out
}

export interface ClusterName {
  name: string
  action: string
  tone: 'green' | 'blue' | 'amber' | 'red' | 'gray'
}

// Memberi nama klaster dari rata-rata RFM aslinya: skor = z(F) + z(M) - z(R).
export function nameClusters(means: number[][]): ClusterName[] {
  const k = means.length
  if (k === 1) return [{ name: 'Semua pelanggan', action: 'Belum ada pembeda. Coba jumlah klaster lebih dari 1.', tone: 'gray' }]
  const dim = 3
  const mu: number[] = [0, 0, 0]
  const sd: number[] = [0, 0, 0]
  for (let d = 0; d < dim; d++) {
    for (let c = 0; c < k; c++) mu[d] += means[c][d]
    mu[d] /= k
    for (let c = 0; c < k; c++) sd[d] += (means[c][d] - mu[d]) * (means[c][d] - mu[d])
    sd[d] = Math.sqrt(sd[d] / k) || 1
  }
  const score: number[] = []
  for (let c = 0; c < k; c++) {
    score.push((means[c][1] - mu[1]) / sd[1] + (means[c][2] - mu[2]) / sd[2] - (means[c][0] - mu[0]) / sd[0])
  }
  const order: number[] = []
  for (let c = 0; c < k; c++) order.push(c)
  order.sort((a, b) => score[b] - score[a])
  const out: ClusterName[] = new Array(k)
  for (let r = 0; r < k; r++) {
    const c = order[r]
    if (r === 0) out[c] = { name: 'Pelanggan Setia', action: 'Pertahankan: beri prioritas layanan, voucher loyalitas, atau akses awal produk baru.', tone: 'green' }
    else if (r === k - 1) out[c] = { name: 'Pelanggan Pasif', action: 'Aktifkan kembali: kirim pengingat servis berkala dan promo khusus agar mau belanja lagi.', tone: 'red' }
    else out[c] = { name: k === 3 ? 'Pelanggan Potensial' : 'Pelanggan Potensial ' + r, action: 'Dorong naik: tawarkan paket bundling dan rekomendasi produk (hasil analisis asosiasi).', tone: r % 2 === 1 ? 'blue' : 'amber' }
  }
  return out
}
