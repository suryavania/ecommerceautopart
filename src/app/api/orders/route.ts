import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { StockError, mergeItems, reserveStock } from '@/lib/stock'
import { calcShipping } from '@/lib/shipping'

const PAYMENT_IDS = ['bca', 'mandiri', 'bni', 'qris', 'cod']
const MAX_LINES = 50
const MAX_QTY = 99

function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized.' }, { status: 401 })

  try {
    const body = await request.json()
    const rawItems = Array.isArray(body?.items) ? body.items : []
    if (rawItems.length === 0) return NextResponse.json({ message: 'Tidak ada item pesanan.' }, { status: 400 })
    if (rawItems.length > MAX_LINES) return NextResponse.json({ message: 'Terlalu banyak item dalam satu pesanan.' }, { status: 400 })

    const lines = []
    for (let i = 0; i < rawItems.length; i++) {
      const productId = Number(rawItems[i]?.productId)
      const quantity = Number(rawItems[i]?.quantity)
      if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) {
        return NextResponse.json({ message: 'Data item pesanan tidak valid.' }, { status: 400 })
      }
      lines.push({ productId, quantity })
    }
    const items = mergeItems(lines)

    const paymentMethod = text(body.paymentMethod, 30)
    if (PAYMENT_IDS.indexOf(paymentMethod) < 0) return NextResponse.json({ message: 'Metode pembayaran tidak valid.' }, { status: 400 })

    const recipientName = text(body.recipientName, 100)
    const phone = text(body.phone, 30)
    const address = text(body.address, 500)
    const city = text(body.city, 100)
    const province = text(body.province, 100)
    const postalCode = text(body.postalCode, 10)
    if (!recipientName || !phone || !address || !city || !province || !postalCode) {
      return NextResponse.json({ message: 'Data pengiriman belum lengkap.' }, { status: 400 })
    }

    const order = await prisma.$transaction(async (tx) => {
      // Harga selalu diambil dari database, bukan dari browser.
      const products = await tx.product.findMany({ where: { id: { in: items.map((i) => i.productId) } }, select: { id: true, price: true } })
      const priceById: Record<number, number> = {}
      products.forEach((p) => { priceById[p.id] = p.price })
      for (let i = 0; i < items.length; i++) {
        if (priceById[items[i].productId] === undefined) throw new StockError('Ada produk di keranjang yang sudah tidak tersedia.', items[i].productId)
      }

      await reserveStock(tx, items) // gagal bila stok kurang -> seluruh transaksi dibatalkan

      const subtotal = items.reduce((s, i) => s + priceById[i.productId] * i.quantity, 0)
      return tx.order.create({
        data: {
          userId: parseInt(session.user.id),
          totalAmount: subtotal + calcShipping(subtotal),
          paymentMethod,
          recipientName, phone, address, city, province, postalCode,
          status: 'PENDING',
          stockDeducted: true,
          items: { create: items.map((i) => ({ productId: i.productId, quantity: i.quantity, price: priceById[i.productId] })) },
        },
      })
    })
    return NextResponse.json({ message: 'Pesanan berhasil dibuat.', orderId: order.id }, { status: 201 })
  } catch (e) {
    if (e instanceof StockError) {
      return NextResponse.json({ message: e.message, code: 'STOCK', productId: e.productId }, { status: 409 })
    }
    console.error(e)
    return NextResponse.json({ message: 'Terjadi kesalahan server.' }, { status: 500 })
  }
}
