// src/app/profile/addresses/page.tsx - Alamat Saya (buku alamat pelanggan)
'use client'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import AddressBook from '@/components/AddressBook'

export default function AddressesPage() {
  const { data: session, status } = useSession()

  if (status === 'loading') {
    return <div className="max-w-3xl mx-auto px-4 py-10"><div className="h-40 rounded-2xl bg-gray-100 animate-pulse" /></div>
  }

  if (!session) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center text-center px-4">
        <h1 className="text-xl font-bold text-gray-700 mb-2">Login Diperlukan</h1>
        <p className="text-sm text-gray-500 mb-4">Silakan masuk untuk mengelola alamatmu.</p>
        <Link href="/login?callbackUrl=/profile/addresses" className="bg-red-600 text-white font-bold px-8 py-3 rounded-xl hover:bg-red-700 transition-colors">
          Masuk Sekarang
        </Link>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link href="/profile" className="text-xs font-semibold text-gray-500 hover:text-gray-900">&larr; Profil</Link>
      <h1 className="text-2xl font-black text-gray-900 mt-1">Alamat Saya</h1>
      <p className="text-sm text-gray-500 mt-1 mb-6">
        Simpan alamat pengirimanmu sekali di sini. Saat checkout, tinggal pilih tanpa mengisi ulang.
      </p>
      <AddressBook defaultName={session.user?.name ?? ''} />
    </div>
  )
}
