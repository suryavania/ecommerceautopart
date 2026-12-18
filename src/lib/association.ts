// src/lib/association.ts
// Sisi server: ambil transaksi dari database, jalankan Apriori, dan susun rekomendasi.

import { prisma } from '@/lib/prisma'
import { runApriori, AssociationRule } from '@/lib/apriori'

// Nilai awal untuk halaman admin (bisa diubah lewat form di halaman).
export const DEFAULT_MIN_SUPPORT = 0.03
export const DEFAULT_MIN_CONFIDENCE = 0.3

// Nilai untuk rekomendasi ke pelanggan.
const REC_MIN_SUPPORT = 0.02
const REC_MIN_CONFIDENCE = 0.25
const CACHE_MS = 60_000

// Satu transaksi = satu pesanan (kecuali yang dibatalkan), isinya daftar produk unik.
export async function loadTransactions(): Promise<number[][]> {
  const rows = await prisma.orderItem.findMany({
    where: { order: { status: { not: 'CANCELLED' } } },
    select: { orderId: true, productId: true },
  })
  const byOrder = new Map<number, number[]>()
  for (const r of rows) {
    const list = byOrder.get(r.orderId)
    if (list) list.push(r.productId)
    else byOrder.set(r.orderId, [r.productId])
  }
  return Array.from(byOrder.values())
}

let cache: { at: number; rules: AssociationRule[]; popular: number[] } | null = null

async function getRecommendationModel() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache
  const transactions = await loadTransactions()
  const { rules } = runApriori(transactions, REC_MIN_SUPPORT, REC_MIN_CONFIDENCE, 3)

  const counts = new Map<number, number>()
  for (const t of transactions) for (const id of Array.from(new Set(t))) counts.set(id, (counts.get(id) ?? 0) + 1)
  const popular = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([id]) => id)

  cache = { at: Date.now(), rules, popular }
  return cache
}

export interface RecommendationItem {
  product: {
    id: number; name: string; slug: string; category: string; description: string
    price: number; image: string; stock: number; createdAt: Date; updatedAt: Date
  }
  kind: 'rule' | 'popular'
  confidence: number | null
  lift: number | null
  basedOn: string[]   // nama produk di keranjang yang menjadi dasar rekomendasi
}

// Rekomendasi untuk daftar produk (isi keranjang atau isi pesanan).
export async function recommend(productIds: number[], limit = 4): Promise<RecommendationItem[]> {
  const inCart = new Set(productIds)
  const model = await getRecommendationModel()

  // Pilih aturan yang X-nya seluruhnya ada di keranjang dan Y-nya belum ada di keranjang.
  const bestForProduct = new Map<number, { confidence: number; lift: number; antecedent: number[] }>()
  for (const rule of model.rules) {
    if (rule.lift <= 1) continue
    if (!rule.antecedent.every((id) => inCart.has(id))) continue
    if (rule.consequent.some((id) => inCart.has(id))) continue
    for (const target of rule.consequent) {
      const cur = bestForProduct.get(target)
      if (!cur || rule.confidence > cur.confidence || (rule.confidence === cur.confidence && rule.lift > cur.lift)) {
        bestForProduct.set(target, { confidence: rule.confidence, lift: rule.lift, antecedent: rule.antecedent })
      }
    }
  }

  const ruleOrder = Array.from(bestForProduct.entries())
    .sort((a, b) => b[1].confidence - a[1].confidence || b[1].lift - a[1].lift)
    .map(([id]) => id)

  // Cadangan kalau aturan kurang: produk terlaris yang belum ada di keranjang.
  const fillOrder = model.popular.filter((id) => !inCart.has(id) && !bestForProduct.has(id))

  const wantedIds = Array.from(new Set([...ruleOrder, ...fillOrder])).slice(0, limit + 8)
  const nameIds = new Set<number>()
  bestForProduct.forEach((v) => v.antecedent.forEach((id) => nameIds.add(id)))

  let products = await prisma.product.findMany({
    where: { id: { in: Array.from(new Set([...wantedIds, ...Array.from(nameIds)])) } },
  })

  // Kalau belum ada data transaksi sama sekali, tampilkan beberapa produk saja.
  if (wantedIds.length === 0) {
    products = await prisma.product.findMany({
      where: { stock: { gt: 0 }, id: { notIn: productIds.length ? productIds : [0] } },
      take: limit,
      orderBy: { id: 'asc' },
    })
    return products.map((product) => ({ product, kind: 'popular', confidence: null, lift: null, basedOn: [] }))
  }

  const byId = new Map(products.map((p) => [p.id, p]))
  const out: RecommendationItem[] = []
  for (const id of wantedIds) {
    if (out.length >= limit) break
    const product = byId.get(id)
    if (!product || product.stock <= 0) continue
    const rule = bestForProduct.get(id)
    if (rule) {
      out.push({
        product,
        kind: 'rule',
        confidence: rule.confidence,
        lift: rule.lift,
        basedOn: rule.antecedent.map((a) => byId.get(a)?.name).filter((x): x is string => !!x),
      })
    } else {
      out.push({ product, kind: 'popular', confidence: null, lift: null, basedOn: [] })
    }
  }
  return out
}
