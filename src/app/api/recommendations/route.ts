// GET /api/recommendations?ids=1,2,3        -> rekomendasi berdasarkan isi keranjang
// GET /api/recommendations?orderId=12       -> rekomendasi berdasarkan pesanan milik user yang login
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { recommend } from '@/lib/association'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const limitRaw = parseInt(sp.get('limit') ?? '4', 10)
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 8) : 4

  let ids: number[] = []
  const orderIdRaw = sp.get('orderId')

  if (orderIdRaw) {
    const session = await getServerSession(authOptions)
    const email = session?.user?.email
    const orderId = Number(orderIdRaw)
    if (!email) return NextResponse.json({ items: [], message: 'Silakan login.' }, { status: 401 })
    if (!Number.isInteger(orderId) || orderId <= 0) return NextResponse.json({ items: [] }, { status: 400 })
    // Hanya pemilik pesanan yang boleh memakai orderId ini.
    const order = await prisma.order.findFirst({
      where: { id: orderId, user: { email } },
      select: { items: { select: { productId: true } } },
    })
    if (!order) return NextResponse.json({ items: [] }, { status: 404 })
    ids = order.items.map((i) => i.productId)
  } else {
    ids = (sp.get('ids') ?? '')
      .split(',')
      .map((s) => Number(s))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 50)
  }

  try {
    const items = await recommend(ids, limit)
    return NextResponse.json({ items })
  } catch (e) {
    console.error('recommendations error', e)
    return NextResponse.json({ items: [] }, { status: 500 })
  }
}
