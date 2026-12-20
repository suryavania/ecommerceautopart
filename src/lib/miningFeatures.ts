// src/lib/miningFeatures.ts
// Mengubah data pesanan menjadi fitur untuk Forecasting, K-Means (RFM) dan Naive Bayes.
// Murni (tanpa database) supaya mudah diuji.
import type { Row } from '@/lib/naiveBayes'
import type { Scale } from '@/lib/forecasting'
import { buildSeries, periodIndex } from '@/lib/forecasting'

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

// ------------------------------------------------------------ Forecasting

export type Measure = 'unit' | 'omzet' | 'pesanan'

export function orderEvents(orders: MiningOrder[], measure: Measure, productId: number | null): { date: Date; value: number }[] {
  const out: { date: Date; value: number }[] = []
  for (let i = 0; i < orders.length; i++) {
    const o = orders[i]
    if (o.status === 'CANCELLED') continue
    if (measure === 'pesanan' && productId === null) {
      out.push({ date: o.createdAt, value: 1 })
      continue
    }
    let v = 0
    let hit = false
    for (let j = 0; j < o.items.length; j++) {
      const it = o.items[j]
      if (productId !== null && it.productId !== productId) continue
      hit = true
      v += measure === 'unit' ? it.quantity : measure === 'omzet' ? it.price * it.quantity : 1
    }
    if (hit) out.push({ date: o.createdAt, value: measure === 'pesanan' ? 1 : v })
  }
  return out
}

// Unit terjual per minggu untuk setiap produk (periode berjalan tidak ikut), panjang sama untuk semua produk.
export function weeklyUnitsByProduct(orders: MiningOrder[], now: Date): { startIndex: number; length: number; byProduct: Record<number, number[]> } {
  const cur = periodIndex(now, 'mingguan')
  let min = Infinity
  for (let i = 0; i < orders.length; i++) {
    if (orders[i].status === 'CANCELLED') continue
    const idx = periodIndex(orders[i].createdAt, 'mingguan')
    if (idx < cur && idx < min) min = idx
  }
  if (!isFinite(min)) return { startIndex: cur, length: 0, byProduct: {} }
  const length = cur - min
  const byProduct: Record<number, number[]> = {}
  for (let i = 0; i < orders.length; i++) {
    const o = orders[i]
    if (o.status === 'CANCELLED') continue
    const idx = periodIndex(o.createdAt, 'mingguan')
    if (idx >= cur) continue
    for (let j = 0; j < o.items.length; j++) {
      const it = o.items[j]
      if (!byProduct[it.productId]) byProduct[it.productId] = new Array(length).fill(0)
      byProduct[it.productId][idx - min] += it.quantity
    }
  }
  return { startIndex: min, length, byProduct }
}

export { buildSeries }
export type { Scale }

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

// ------------------------------------------------------------ Naive Bayes

export const NB_FEATURES = ['Pembayaran', 'Wilayah', 'Nilai belanja', 'Jumlah item']
export const NB_CLASS = 'Hasil'
export const NB_POSITIVE = 'Batal'
export const NB_NEGATIVE = 'Berhasil'

const PAY_LABEL: Record<string, string> = { bca: 'Transfer BCA', mandiri: 'Transfer Mandiri', bni: 'Transfer BNI', qris: 'QRIS', cod: 'COD' }
const JAWA_LAIN = ['DKI Jakarta', 'Jawa Barat', 'Jawa Timur', 'DI Yogyakarta', 'Banten']

export function payLabel(id: string): string {
  return PAY_LABEL[id] || id
}

export function regionOf(province: string): string {
  if (province === 'Jawa Tengah') return 'Jawa Tengah'
  return JAWA_LAIN.indexOf(province) >= 0 ? 'Jawa (luar Jateng)' : 'Luar Jawa'
}

export function valueBucket(total: number): string {
  if (total < 150000) return 'Kecil (< Rp150 rb)'
  if (total < 500000) return 'Sedang (Rp150-500 rb)'
  return 'Besar (>= Rp500 rb)'
}

export function itemBucket(n: number): string {
  return n <= 1 ? '1 item' : n === 2 ? '2 item' : '3+ item'
}

export function orderFeatures(o: MiningOrder): Row {
  return {
    'Pembayaran': payLabel(o.paymentMethod),
    'Wilayah': regionOf(o.province),
    'Nilai belanja': valueBucket(o.totalAmount),
    'Jumlah item': itemBucket(o.items.length),
  }
}

// Pesanan yang hasilnya sudah jelas: batal, atau sudah dibayar/diproses/dikirim/selesai.
export function labelledOrders(orders: MiningOrder[]): { order: MiningOrder; row: Row }[] {
  const out: { order: MiningOrder; row: Row }[] = []
  for (let i = 0; i < orders.length; i++) {
    const o = orders[i]
    if (o.status === 'PENDING') continue
    const row = orderFeatures(o)
    row[NB_CLASS] = o.status === 'CANCELLED' ? NB_POSITIVE : NB_NEGATIVE
    out.push({ order: o, row })
  }
  return out
}
