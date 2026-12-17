import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getAdminSession } from '@/lib/adminGuard'
import { apiError } from '@/lib/apiError'
import { coerceInput, getModelMeta, parseId } from '@/lib/adminModel'

// Ubah produk
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { fields, idType } = getModelMeta('Product')
    const id = parseId(idType, params.id)
    const body = await req.json()
    const data = coerceInput(fields, body, 'update')
    const updated = await prisma.product.update({
      where: { id } as Prisma.ProductWhereUniqueInput,
      data: data as Prisma.ProductUncheckedUpdateInput,
    })
    revalidatePath('/', 'layout')
    return NextResponse.json(JSON.parse(JSON.stringify(updated)))
  } catch (e) {
    return apiError(e)
  }
}

// Hapus produk
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { idType } = getModelMeta('Product')
    const id = parseId(idType, params.id)
    await prisma.product.delete({ where: { id } as Prisma.ProductWhereUniqueInput })
    revalidatePath('/', 'layout')
    return NextResponse.json({ ok: true })
  } catch (e) {
    return apiError(e)
  }
}
