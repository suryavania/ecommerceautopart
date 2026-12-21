import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAdminSession } from '@/lib/adminGuard'
import { apiError } from '@/lib/apiError'
import { StockError, changeOrderStatus } from '@/lib/stock'

const VALID_STATUSES = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const id = Number(params.id)
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
  }

  try {
    const { status } = await req.json()
    if (VALID_STATUSES.indexOf(status) < 0) {
      return NextResponse.json({ error: 'Status tidak valid' }, { status: 400 })
    }

    // Perubahan status dan perubahan stok dilakukan dalam satu transaksi.
    const result = await prisma.$transaction((tx) => changeOrderStatus(tx, id, status))
    if (!result) return NextResponse.json({ error: 'Pesanan tidak ditemukan' }, { status: 404 })
    return NextResponse.json(result)
  } catch (e) {
    if (e instanceof StockError) {
      return NextResponse.json({ error: 'Tidak bisa mengaktifkan kembali pesanan: ' + e.message }, { status: 409 })
    }
    return apiError(e)
  }
}
