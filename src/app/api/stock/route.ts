// GET /api/stock?ids=1,2,3  ->  { "1": 12, "2": 0, "3": 5 }
// Dipakai keranjang dan checkout untuk memeriksa stok terbaru (isi keranjang di browser bisa sudah usang).
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get('ids') || ''
  const ids: number[] = []
  raw.split(',').forEach((s) => {
    const n = Number(s)
    if (Number.isInteger(n) && n > 0 && ids.indexOf(n) < 0 && ids.length < 100) ids.push(n)
  })
  if (ids.length === 0) return NextResponse.json({})

  const products = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, stock: true } })
  const out: Record<string, number> = {}
  products.forEach((p) => { out[String(p.id)] = p.stock })
  return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } })
}
