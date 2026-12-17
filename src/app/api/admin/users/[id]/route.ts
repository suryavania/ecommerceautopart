import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getAdminSession } from '@/lib/adminGuard'
import { apiError } from '@/lib/apiError'

const VALID_ROLES = ['CUSTOMER', 'ADMIN']

// Ubah role pengguna
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getAdminSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = Number(params.id)
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
  }

  try {
    const { role } = await req.json()
    if (!VALID_ROLES.includes(role)) {
      return NextResponse.json({ error: 'Role tidak valid' }, { status: 400 })
    }
    const target = await prisma.user.findUnique({ where: { id } })
    if (!target) return NextResponse.json({ error: 'Pengguna tidak ditemukan' }, { status: 404 })
    if (target.email === session.user?.email) {
      return NextResponse.json({ error: 'Tidak bisa mengubah role akun sendiri' }, { status: 400 })
    }
    const updated = await prisma.user.update({
      where: { id },
      data: { role: role as Prisma.UserUpdateInput['role'] },
      select: { id: true, role: true },
    })
    return NextResponse.json(updated)
  } catch (e) {
    return apiError(e)
  }
}

// Hapus pengguna
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getAdminSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = Number(params.id)
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
  }

  try {
    const target = await prisma.user.findUnique({ where: { id } })
    if (!target) return NextResponse.json({ error: 'Pengguna tidak ditemukan' }, { status: 404 })
    if (target.email === session.user?.email) {
      return NextResponse.json({ error: 'Tidak bisa menghapus akun sendiri' }, { status: 400 })
    }
    await prisma.user.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return apiError(e)
  }
}
