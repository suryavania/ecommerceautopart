// GET  /api/addresses  -> daftar alamat milik pengguna yang login (alamat utama di paling atas)
// POST /api/addresses  -> tambah alamat baru
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, parseAddress, MAX_ADDRESSES } from '@/lib/addressApi'

export const dynamic = 'force-dynamic'

export async function GET() {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ items: [], error: 'Silakan login.' }, { status: 401 })
  try {
    const items = await prisma.address.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    })
    return NextResponse.json({ items })
  } catch (e) {
    console.error('addresses GET', e)
    return NextResponse.json({ items: [], error: 'Gagal memuat alamat.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'Silakan login.' }, { status: 401 })

  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 }) }
  const parsed = parseAddress(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const data = parsed.data

  try {
    const count = await prisma.address.count({ where: { userId: user.id } })
    if (count >= MAX_ADDRESSES) {
      return NextResponse.json({ error: `Maksimal ${MAX_ADDRESSES} alamat tersimpan.` }, { status: 400 })
    }
    // Alamat pertama otomatis menjadi alamat utama.
    const makeDefault = data.isDefault === true || count === 0
    const created = await prisma.$transaction(async (tx) => {
      if (makeDefault) await tx.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } })
      return tx.address.create({
        data: {
          userId: user.id,
          label: data.label ?? 'Rumah',
          recipientName: data.recipientName ?? '',
          phone: data.phone ?? '',
          address: data.address ?? '',
          city: data.city ?? '',
          province: data.province ?? '',
          postalCode: data.postalCode ?? '',
          isDefault: makeDefault,
        },
      })
    })
    return NextResponse.json(created, { status: 201 })
  } catch (e) {
    console.error('addresses POST', e)
    return NextResponse.json({ error: 'Gagal menyimpan alamat.' }, { status: 500 })
  }
}
