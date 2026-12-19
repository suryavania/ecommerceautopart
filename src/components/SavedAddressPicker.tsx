'use client'
// src/components/SavedAddressPicker.tsx
// Dipakai di halaman checkout: memilih salah satu alamat tersimpan agar form pengiriman terisi otomatis.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { SavedAddress } from '@/components/AddressBook'

export interface ShippingFields {
  recipientName: string
  phone: string
  address: string
  city: string
  province: string
  postalCode: string
}

const BLANK: ShippingFields = { recipientName: '', phone: '', address: '', city: '', province: '', postalCode: '' }

function toShipping(a: SavedAddress): ShippingFields {
  return {
    recipientName: a.recipientName, phone: a.phone, address: a.address,
    city: a.city, province: a.province, postalCode: a.postalCode,
  }
}

function sameAs(a: SavedAddress, c: ShippingFields) {
  return a.recipientName === c.recipientName && a.phone === c.phone && a.address === c.address &&
    a.city === c.city && a.province === c.province && a.postalCode === c.postalCode
}

export default function SavedAddressPicker({
  current,
  onSelect,
}: {
  current: ShippingFields
  onSelect: (a: ShippingFields) => void
}) {
  const [items, setItems] = useState<SavedAddress[] | null>(null)
  const autoDone = useRef(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/addresses')
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => { if (!cancelled) setItems(Array.isArray(d.items) ? d.items : []) })
      .catch(() => { if (!cancelled) setItems([]) })
    return () => { cancelled = true }
  }, [])

  // Isi otomatis dengan alamat utama, hanya kalau form masih kosong (tidak menimpa ketikan pengguna).
  useEffect(() => {
    if (autoDone.current || !items || items.length === 0) return
    autoDone.current = true
    const empty = !current.phone && !current.address && !current.city && !current.postalCode
    if (!empty) return
    const def = items.find((a) => a.isDefault) || items[0]
    onSelect(toShipping(def))
  }, [items, current, onSelect])

  if (items === null) return <div className="h-16 rounded-xl bg-gray-100 animate-pulse mb-5" />

  if (items.length === 0) {
    return (
      <p className="text-xs text-gray-500 bg-gray-50 rounded-xl px-4 py-3 mb-5">
        Tips: simpan alamatmu sekali di{' '}
        <Link href="/profile/addresses" className="font-semibold text-red-600 underline">Profil &gt; Alamat Saya</Link>
        , lalu pilih saat checkout tanpa mengetik ulang.
      </p>
    )
  }

  const matched = items.find((a) => sameAs(a, current))

  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-bold text-gray-800">Pilih alamat tersimpan</p>
        <Link href="/profile/addresses" className="text-xs font-semibold text-red-600 hover:underline">Kelola alamat</Link>
      </div>
      <div className="space-y-2">
        {items.map((a) => {
          const selected = matched ? matched.id === a.id : false
          return (
            <button key={a.id} type="button" onClick={() => onSelect(toShipping(a))}
              className={`w-full text-left rounded-xl border-2 p-3 transition-colors ${selected ? 'border-red-500 bg-red-50' : 'border-gray-200 hover:border-gray-300'}`}>
              <span className="flex items-center gap-2">
                <span className="text-sm font-bold text-gray-900">{a.label}</span>
                {a.isDefault && <span className="text-[10px] font-bold bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full">Utama</span>}
              </span>
              <span className="block text-xs text-gray-700 mt-0.5">{a.recipientName} - {a.phone}</span>
              <span className="block text-xs text-gray-500">{a.address}, {a.city}, {a.province} {a.postalCode}</span>
            </button>
          )
        })}
        <button type="button" onClick={() => onSelect(BLANK)}
          className={`w-full text-left rounded-xl border-2 border-dashed p-3 text-sm font-semibold transition-colors ${!matched ? 'border-red-400 text-red-600' : 'border-gray-300 text-gray-600 hover:border-gray-400'}`}>
          + Isi alamat baru
        </button>
      </div>
      <p className="text-[11px] text-gray-400 mt-2">Alamat yang dipilih mengisi formulir di bawah. Kamu masih bisa mengubahnya untuk pesanan ini.</p>
    </div>
  )
}
