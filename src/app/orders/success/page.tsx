// src/app/orders/success/page.tsx - Pesanan berhasil + rekomendasi produk (analisis asosiasi)

'use client'
import { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CheckCircleIcon } from '@heroicons/react/24/solid'
import Recommendations from '@/components/Recommendations'

function SuccessContent() {
  const sp = useSearchParams()
  const orderIdRaw = sp.get('orderId')
  const orderId = orderIdRaw && /^\d+$/.test(orderIdRaw) ? Number(orderIdRaw) : null

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-md mx-auto text-center bg-white rounded-3xl shadow-xl border border-gray-100 p-10">
        <CheckCircleIcon className="h-20 w-20 text-green-500 mx-auto mb-4" />
        <h1 className="text-2xl font-black text-gray-900 mb-2">Pesanan Berhasil!</h1>
        <p className="text-gray-500 text-sm mb-6">
          Terima kasih. Lanjutkan ke halaman instruksi pembayaran untuk menyelesaikan pesananmu.
        </p>
        {orderId ? (
          <Link
            href={`/orders/${orderId}`}
            className="inline-block bg-red-600 hover:bg-red-700 text-white font-bold px-8 py-3 rounded-xl transition-colors"
          >
            Lihat Instruksi Pembayaran
          </Link>
        ) : (
          <Link
            href="/orders"
            className="inline-block bg-red-600 hover:bg-red-700 text-white font-bold px-8 py-3 rounded-xl transition-colors"
          >
            Lihat Pesanan Saya
          </Link>
        )}
      </div>

      {orderId && (
        <Recommendations
          orderId={orderId}
          title="Lengkapi perawatan mobilmu"
          subtitle="Pelanggan yang membeli produk seperti pesananmu juga membeli ini."
        />
      )}
    </div>
  )
}

export default function OrderSuccessPage() {
  return <Suspense><SuccessContent /></Suspense>
}
