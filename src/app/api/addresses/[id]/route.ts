// PATCH  /api/addresses/:id  -> ubah alamat (atau jadikan alamat utama)
// DELETE /api/addresses/:id  -> hapus alamat
// Hanya pemilik alamat yang boleh mengubah/menghapus.
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSessionUser, parseAddress } from '@/lib/addressApi'

export const dynamic = 'force-dynamic'

function parseId(raw: string): number | null {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'Silakan login.' }, { status: 401 })
  const id = parseId(params.id)
  if (!id) return NextResponse.json({ error: 'ID tidak valid.' }, { status: 400 })

  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 }) }
  const parsed = parseAddress(body, true)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const data = parsed.data

  try {
    const existing = await prisma.address.findFirst({ where: { id, userId: user.id } })
    if (!existing) return NextResponse.json({ error: 'Alamat tidak ditemukan.' }, { status: 404 })

    // Alamat utama tidak bisa dimatikan langsung: jadikan alamat lain sebagai utama.
    if (existing.isDefault && data.isDefault === false) delete data.isDefault

    const updated = await prisma.$transaction(async (tx) => {
      if (data.isDefault === true) {
        await tx.address.updateMany({ where: { userId: user.id, id: { not: id } }, data: { isDefault: false } })
      }
      return tx.address.update({ where: { id }, data })
    })
    return NextResponse.json(updated)
  } catch (e) {
    console.error('addresses PATCH', e)
    return NextResponse.json({ error: 'Gagal mengubah alamat.' }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'Silakan login.' }, { status: 401 })
  const id = parseId(params.id)
  if (!id) return NextResponse.json({ error: 'ID tidak valid.' }, { status: 400 })

  try {
    const existing = await prisma.address.findFirst({ where: { id, userId: user.id } })
    if (!existing) return NextResponse.json({ error: 'Alamat tidak ditemukan.' }, { status: 404 })

    await prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id } })
      if (existing.isDefault) {
        // Alamat utama dihapus: alamat terbaru yang tersisa menjadi alamat utama.
        const next = await tx.address.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } })
        if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } })
      }
    })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('addresses DELETE', e)
    return NextResponse.json({ error: 'Gagal menghapus alamat.' }, { status: 500 })
  }
}
