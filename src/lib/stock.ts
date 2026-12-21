// src/lib/stock.ts
// Pengelolaan stok barang: stok berkurang saat pesanan dibuat, kembali saat pesanan dibatalkan.
// Semua fungsi menerima "tx" (transaksi Prisma) supaya pengurangan stok dan pembuatan pesanan
// berhasil atau gagal bersama-sama (tidak ada stok yang "hilang" bila terjadi error).

export class StockError extends Error {
  productId: number
  constructor(message: string, productId: number) {
    super(message)
    this.name = 'StockError'
    this.productId = productId
    Object.setPrototypeOf(this, StockError.prototype)
  }
}

export interface StockItem {
  productId: number
  quantity: number
}

// Menggabungkan item yang produknya sama (mis. dua baris produk yang sama) menjadi satu.
export function mergeItems(items: StockItem[]): StockItem[] {
  const map: Record<number, number> = {}
  const order: number[] = []
  for (let i = 0; i < items.length; i++) {
    const id = items[i].productId
    if (map[id] === undefined) {
      map[id] = 0
      order.push(id)
    }
    map[id] += items[i].quantity
  }
  return order.map((id) => ({ productId: id, quantity: map[id] }))
}

// Label stok untuk tampilan toko.
export function stockLabel(stock: number): { text: string; tone: 'habis' | 'tipis' | 'ada' } {
  if (stock <= 0) return { text: 'Stok Habis', tone: 'habis' }
  if (stock <= 5) return { text: 'Tersisa ' + stock, tone: 'tipis' }
  if (stock <= 10) return { text: 'Stok terbatas', tone: 'tipis' }
  return { text: 'Stok tersedia', tone: 'ada' }
}

// Bentuk minimal transaksi yang dipakai (agar tidak bergantung pada tipe Prisma tertentu).
interface Tx {
  product: {
    findUnique: (args: any) => Promise<any>
    updateMany: (args: any) => Promise<{ count: number }>
    update: (args: any) => Promise<any>
  }
}

// Mengurangi stok. Pengecekan "stok >= jumlah" dan pengurangan dilakukan dalam SATU perintah SQL,
// sehingga dua pembeli yang membeli barang terakhir secara bersamaan tidak bisa sama-sama berhasil.
export async function reserveStock(tx: Tx, items: StockItem[]): Promise<void> {
  const merged = mergeItems(items)
  for (let i = 0; i < merged.length; i++) {
    const it = merged[i]
    const res = await tx.product.updateMany({
      where: { id: it.productId, stock: { gte: it.quantity } },
      data: { stock: { decrement: it.quantity } },
    })
    if (res.count === 0) {
      const p = await tx.product.findUnique({ where: { id: it.productId }, select: { name: true, stock: true } })
      if (!p) throw new StockError('Produk tidak ditemukan', it.productId)
      if (p.stock <= 0) throw new StockError('Maaf, "' + p.name + '" sudah habis', it.productId)
      throw new StockError('Stok "' + p.name + '" hanya tersisa ' + p.stock + ' (diminta ' + it.quantity + ')', it.productId)
    }
  }
}

// Mengembalikan stok (pesanan dibatalkan).
export async function restoreStock(tx: Tx, items: StockItem[]): Promise<void> {
  const merged = mergeItems(items)
  for (let i = 0; i < merged.length; i++) {
    await tx.product.update({
      where: { id: merged[i].productId },
      data: { stock: { increment: merged[i].quantity } },
    })
  }
}

interface OrderTx extends Tx {
  order: {
    findUnique: (args: any) => Promise<any>
    update: (args: any) => Promise<any>
  }
}

// Mengubah status pesanan sekaligus menyesuaikan stok, dalam satu transaksi:
//  - menjadi CANCELLED  -> stok dikembalikan (hanya jika stok pesanan itu memang pernah dikurangi)
//  - keluar dari CANCELLED -> stok dikurangi lagi (dicek dulu; gagal bila stok tidak cukup)
// Pesanan lama (stockDeducted = null) tidak menyentuh stok sama sekali.
export async function changeOrderStatus(tx: OrderTx, orderId: number, status: string): Promise<{ id: number; status: string } | null> {
  const cur = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } })
  if (!cur) return null

  let flag: boolean | null = cur.stockDeducted === undefined ? null : cur.stockDeducted
  const items: StockItem[] = cur.items.map((i: any) => ({ productId: i.productId, quantity: i.quantity }))

  if (status === 'CANCELLED' && cur.status !== 'CANCELLED') {
    if (flag === true) {
      await restoreStock(tx, items)
      flag = false
    }
  } else if (cur.status === 'CANCELLED' && status !== 'CANCELLED') {
    if (flag === false) {
      await reserveStock(tx, items)
      flag = true
    }
  }

  const updated = await tx.order.update({
    where: { id: orderId },
    data: { status, stockDeducted: flag, paidAt: status === 'PAID' ? new Date() : undefined },
  })
  return { id: updated.id, status: updated.status }
}
