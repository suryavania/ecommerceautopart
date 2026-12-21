'use client'
// src/components/Recommendations.tsx
// Kotak "Pelanggan lain juga membeli" - dipakai di halaman checkout dan setelah pesanan dibuat.
//  <Recommendations productIds={[1,2]} />   -> berdasarkan isi keranjang
//  <Recommendations orderId={12} />         -> berdasarkan pesanan yang baru dibuat
import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useCartStore } from '@/store/cartStore'
import { formatRupiah } from '@/lib/utils'

interface Rec {
  product: { id: number; name: string; slug: string; category: string; price: number; image: string; stock: number }
  kind: 'rule' | 'popular'
  confidence: number | null
  lift: number | null
  basedOn: string[]
}

interface Props {
  productIds?: number[]
  orderId?: number | null
  title?: string
  subtitle?: string
}

export default function Recommendations({
  productIds,
  orderId,
  title = 'Pelanggan lain juga membeli',
  subtitle = 'Rekomendasi dari pola pembelian pelanggan lain (analisis asosiasi).',
}: Props) {
  const addItem = useCartStore((s) => s.addItem)
  const [items, setItems] = useState<Rec[]>([])
  const [loading, setLoading] = useState(true)
  const [added, setAdded] = useState<number[]>([])

  const idsKey = productIds ? productIds.join(',') : ''

  useEffect(() => {
    let cancelled = false
    const qs = orderId ? `orderId=${orderId}` : `ids=${idsKey}`
    setLoading(true)
    fetch(`/api/recommendations?${qs}&limit=4`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => { if (!cancelled) setItems(Array.isArray(d.items) ? d.items : []) })
      .catch(() => { if (!cancelled) setItems([]) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [idsKey, orderId])

  if (!loading && items.length === 0) return null

  const handleAdd = (rec: Rec) => {
    // Data produk dari API berisi semua kolom produk, sama seperti yang dipakai keranjang.
    if (rec.product.stock <= 0) return
    if (addItem(rec.product as unknown as Parameters<typeof addItem>[0])) {
      setAdded((a) => (a.includes(rec.product.id) ? a : [...a, rec.product.id]))
    }
  }

  return (
    <section className="mt-10">
      <h2 className="text-lg font-black text-gray-900">{title}</h2>
      <p className="text-sm text-gray-500 mb-4">{subtitle}</p>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-56 rounded-2xl bg-gray-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {items.map((rec) => {
            const p = rec.product
            const isAdded = added.includes(p.id)
            return (
              <div key={p.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 flex flex-col">
                <Link href={`/products/${p.slug}`} className="block">
                  <div className="relative aspect-square bg-gray-50 rounded-xl overflow-hidden">
                    <Image src={p.image} alt={p.name} fill sizes="(max-width: 1024px) 50vw, 200px" className="object-contain p-3" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-gray-800 line-clamp-2 min-h-[2.5rem]">{p.name}</p>
                </Link>
                <p className="text-sm font-black text-red-600 mt-1">{formatRupiah(p.price)}</p>

                {rec.kind === 'rule' && rec.confidence !== null ? (
                  <p className="text-[11px] leading-snug text-gray-500 mt-1">
                    {Math.round(rec.confidence * 100)}% pembeli{' '}
                    <span className="font-semibold text-gray-700">{rec.basedOn.join(' + ')}</span> juga membeli ini
                  </p>
                ) : (
                  <p className="text-[11px] leading-snug text-gray-500 mt-1">Produk terlaris</p>
                )}

                <button
                  type="button"
                  onClick={() => handleAdd(rec)}
                  disabled={isAdded || p.stock <= 0}
                  className={`mt-3 w-full text-xs font-bold py-2 rounded-lg transition-colors ${
                    p.stock <= 0 ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : isAdded ? 'bg-green-50 text-green-700' : 'bg-red-600 text-white hover:bg-red-700'
                  }`}
                >
                  {p.stock <= 0 ? 'Stok habis' : isAdded ? 'Masuk keranjang' : '+ Keranjang'}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
