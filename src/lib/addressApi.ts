// src/lib/addressApi.ts - bantuan untuk API alamat: pengguna yang login + validasi isian
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { PROVINCES } from '@/lib/provinces'

export const MAX_ADDRESSES = 10

// Pengguna yang sedang login (dicari lewat email), atau null.
export async function getSessionUser(): Promise<{ id: number; email: string } | null> {
  const session = await getServerSession(authOptions)
  const email = session?.user?.email
  if (!email) return null
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } })
  return user ? { id: user.id, email: user.email } : null
}

export interface AddressInput {
  label?: string
  recipientName?: string
  phone?: string
  address?: string
  city?: string
  province?: string
  postalCode?: string
  isDefault?: boolean
}

export type ParseResult = { ok: true; data: AddressInput } | { ok: false; error: string }

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

// Memeriksa isian alamat. partial = true untuk PATCH (hanya isian yang dikirim yang diperiksa).
export function parseAddress(body: unknown, partial = false): ParseResult {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Data tidak valid.' }
  const b = body as Record<string, unknown>
  const out: AddressInput = {}
  const need = (k: string) => !partial || b[k] !== undefined

  if (need('label')) {
    const v = str(b.label) || 'Rumah'
    if (v.length > 30) return { ok: false, error: 'Label alamat maksimal 30 karakter.' }
    out.label = v
  }
  if (need('recipientName')) {
    const v = str(b.recipientName)
    if (v.length < 2 || v.length > 100) return { ok: false, error: 'Nama penerima harus 2-100 karakter.' }
    out.recipientName = v
  }
  if (need('phone')) {
    const v = str(b.phone).replace(/[\s\-().]/g, '')
    if (!/^\+?[0-9]{8,15}$/.test(v)) return { ok: false, error: 'Nomor telepon tidak valid (8-15 angka).' }
    out.phone = v
  }
  if (need('address')) {
    const v = str(b.address)
    if (v.length < 5 || v.length > 500) return { ok: false, error: 'Alamat lengkap harus 5-500 karakter.' }
    out.address = v
  }
  if (need('city')) {
    const v = str(b.city)
    if (v.length < 2 || v.length > 100) return { ok: false, error: 'Kota/kabupaten harus 2-100 karakter.' }
    out.city = v
  }
  if (need('province')) {
    const v = str(b.province)
    if (PROVINCES.indexOf(v) === -1) return { ok: false, error: 'Pilih provinsi dari daftar.' }
    out.province = v
  }
  if (need('postalCode')) {
    const v = str(b.postalCode)
    if (!/^[0-9]{5}$/.test(v)) return { ok: false, error: 'Kode pos harus 5 angka.' }
    out.postalCode = v
  }
  if (b.isDefault !== undefined) {
    if (typeof b.isDefault !== 'boolean') return { ok: false, error: 'Nilai alamat utama tidak valid.' }
    out.isDefault = b.isDefault
  }
  return { ok: true, data: out }
}
