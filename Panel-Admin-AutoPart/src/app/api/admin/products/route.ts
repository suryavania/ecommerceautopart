import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getAdminSession } from '@/lib/adminGuard'
import { apiError } from '@/lib/apiError'
import { coerceInput, getModelMeta } from '@/lib/adminModel'

// Tambah produk baru
export async function POST(req: NextRequest) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { fields } = getModelMeta('Product')
    const body = await req.json()
    const data = coerceInput(fields, body, 'create')
    const created = await prisma.product.create({
      data: data as Prisma.ProductUncheckedCreateInput,
    })
    revalidatePath('/', 'layout') // supaya beranda & halaman produk ikut diperbarui
    return NextResponse.json(JSON.parse(JSON.stringify(created)))
  } catch (e) {
    return apiError(e)
  }
}
