// src/lib/miningData.ts - mengambil data dari database untuk halaman analitik admin
import { prisma } from '@/lib/prisma'
import type { MiningOrder } from '@/lib/miningFeatures'

export async function loadMiningOrders(): Promise<MiningOrder[]> {
  const rows = await prisma.order.findMany({
    select: {
      id: true,
      userId: true,
      status: true,
      totalAmount: true,
      createdAt: true,
      paymentMethod: true,
      province: true,
      items: { select: { productId: true, quantity: true, price: true } },
    },
    orderBy: { id: 'asc' },
  })
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    status: String(r.status),
    totalAmount: r.totalAmount,
    createdAt: r.createdAt,
    paymentMethod: r.paymentMethod,
    province: r.province,
    items: r.items,
  }))
}

export async function loadProducts() {
  return prisma.product.findMany({ select: { id: true, name: true, category: true, stock: true, price: true }, orderBy: { name: 'asc' } })
}

export async function loadCustomers() {
  return prisma.user.findMany({ select: { id: true, name: true, email: true }, orderBy: { id: 'asc' } })
}
