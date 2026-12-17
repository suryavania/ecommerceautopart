import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { InputError } from '@/lib/adminModel'

// Mengubah error menjadi respons JSON yang ramah untuk ditampilkan di layar admin.
export function apiError(e: unknown) {
  if (e instanceof InputError) {
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2025') {
      return NextResponse.json({ error: 'Data tidak ditemukan' }, { status: 404 })
    }
    if (e.code === 'P2003') {
      return NextResponse.json(
        { error: 'Data ini masih dipakai data lain (misalnya sudah ada di pesanan), jadi tidak bisa dihapus.' },
        { status: 409 }
      )
    }
    if (e.code === 'P2002') {
      return NextResponse.json({ error: 'Nilai yang sama sudah ada (harus unik).' }, { status: 409 })
    }
  }
  if (e instanceof Prisma.PrismaClientValidationError) {
    return NextResponse.json({ error: 'Data yang dikirim tidak sesuai dengan tabel.' }, { status: 400 })
  }
  console.error(e)
  return NextResponse.json({ error: 'Terjadi kesalahan di server' }, { status: 500 })
}
