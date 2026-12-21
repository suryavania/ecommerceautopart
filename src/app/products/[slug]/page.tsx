// src/app/products/[slug]/page.tsx - Halaman detail produk

'use client'
import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useParams, useRouter } from 'next/navigation'
import { ShoppingCartIcon, CheckBadgeIcon, TruckIcon, ShieldCheckIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useCartStore } from '@/store/cartStore'
import { formatRupiah } from '@/lib/utils'
import { FREE_SHIPPING_MIN } from '@/lib/shipping'
import { Product } from '@/types'
import Recommendations from '@/components/Recommendations'

export default function ProductDetailPage() {
  const params = useParams()
  const router = useRouter()
  const slug = params.slug as string
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)
  const addItem = useCartStore((s) => s.addItem)
  const inCart = useCartStore((s) => {
    const it = s.items.find((i) => product && i.product.id === product.id)
    return it ? it.quantity : 0
  })

  useEffect(() => {
    fetch(`/api/products/${slug}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { setProduct(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [slug])

  if (loading) return (
    <div className="flex items-center justify-center min-h-96">
      <div className="w-8 h-8 border-4 border-red-600 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  if (!product) return (
    <div className="text-center py-20">
      <p className="font-semibold text-gray-800 text-lg">Produk tidak ditemukan</p>
      <Link href="/products" className="text-red-600 underline text-sm mt-2 block">Kembali ke katalog</Link>
    </div>
  )

  const soldOut = product.stock <= 0
  const low = !soldOut && product.stock <= 10
  const room = Math.max(0, product.stock - inCart) // sisa yang masih boleh ditambahkan
  const maxed = !soldOut && room === 0
  const qtyShown = Math.min(qty, Math.max(room, 1))

  const putInCart = () => addItem(product, qtyShown)

  const handleAddToCart = () => {
    if (soldOut || maxed) return
    if (putInCart()) {
      setAdded(true)
      setTimeout(() => setAdded(false), 2000)
      setQty(1)
    }
  }

  const handleBuyNow = () => {
    if (soldOut) return
    if (!maxed) putInCart()
    router.push('/checkout')
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-gray-500 mb-5 flex-wrap">
        <Link href="/" className="hover:text-red-600">Beranda</Link>
        <ChevronRightIcon className="h-3 w-3" />
        <Link href="/products" className="hover:text-red-600">Produk</Link>
        <ChevronRightIcon className="h-3 w-3" />
        <Link href={`/products?category=${encodeURIComponent(product.category)}`} className="hover:text-red-600">{product.category}</Link>
        <ChevronRightIcon className="h-3 w-3" />
        <span className="text-gray-800 font-medium line-clamp-1">{product.name}</span>
      </nav>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-2">
          <div className="bg-gray-50 flex items-center justify-center p-12 min-h-80 relative">
            <Image src={product.image} alt={product.name} width={360} height={360} className={`object-contain max-h-80 ${soldOut ? 'opacity-40 grayscale' : ''}`} />
            {soldOut && (
              <span className="absolute bg-gray-900/85 text-white text-sm font-bold tracking-wide px-6 py-2 rounded-full">STOK HABIS</span>
            )}
          </div>

          <div className="p-8 lg:p-10 flex flex-col">
            <span className="inline-block bg-red-50 text-red-700 text-xs font-bold px-3 py-1 rounded-full w-fit mb-3">
              {product.category}
            </span>

            <h1 className="text-2xl lg:text-3xl font-black text-gray-900 leading-tight mb-4">{product.name}</h1>

            <p className="text-gray-600 text-sm leading-relaxed mb-6">{product.description}</p>

            <div className="rounded-2xl border border-gray-100 bg-gray-50 p-5 mb-6">
              <p className="text-3xl font-black text-gray-900 tabular-nums">{formatRupiah(product.price)}</p>
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                {soldOut ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 bg-gray-200 px-3 py-1 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-500" /> Stok habis
                  </span>
                ) : low ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-100 px-3 py-1 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Segera habis, tersisa {product.stock} pcs
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-green-700 bg-green-100 px-3 py-1 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500" /> Tersedia, {product.stock} pcs
                  </span>
                )}
                {inCart > 0 && !soldOut && (
                  <span className="text-xs text-gray-500">{inCart} sudah ada di keranjang</span>
                )}
              </div>
            </div>

            {!soldOut && (
              <div className="flex items-center gap-4 mb-6">
                <span className="text-sm font-semibold text-gray-700">Jumlah</span>
                <div className="flex items-center border-2 border-gray-200 rounded-xl overflow-hidden">
                  <button
                    onClick={() => setQty(q => Math.max(1, q - 1))}
                    disabled={maxed || qtyShown <= 1}
                    aria-label="Kurangi jumlah"
                    className="px-4 py-2.5 text-gray-600 hover:bg-gray-100 font-bold text-lg disabled:text-gray-300 disabled:hover:bg-transparent"
                  >&minus;</button>
                  <span className="px-5 py-2.5 font-bold text-gray-900 min-w-[3rem] text-center tabular-nums">{maxed ? 0 : qtyShown}</span>
                  <button
                    onClick={() => setQty(q => Math.min(room, q + 1))}
                    disabled={maxed || qtyShown >= room}
                    aria-label="Tambah jumlah"
                    className="px-4 py-2.5 text-gray-600 hover:bg-gray-100 font-bold text-lg disabled:text-gray-300 disabled:hover:bg-transparent"
                  >+</button>
                </div>
                {!maxed && qtyShown >= room && <span className="text-xs text-amber-600 font-medium">Sudah batas stok</span>}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={handleAddToCart}
                disabled={soldOut || maxed}
                className={`flex-1 flex items-center justify-center gap-2 py-4 rounded-xl font-bold transition-all ${
                  soldOut || maxed ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : added ? 'bg-green-500 text-white' : 'bg-red-600 text-white hover:bg-red-700 active:scale-95'
                }`}
              >
                <ShoppingCartIcon className="h-5 w-5" />
                {soldOut ? 'Stok Habis' : maxed ? 'Semua stok sudah di keranjang' : added ? 'Ditambahkan!' : 'Tambah ke Keranjang'}
              </button>
              <button
                onClick={handleBuyNow}
                disabled={soldOut}
                className={`flex-1 flex items-center justify-center gap-2 py-4 rounded-xl font-bold border-2 transition-colors text-center ${
                  soldOut ? 'border-gray-200 text-gray-300 cursor-not-allowed' : 'border-red-600 text-red-600 hover:bg-red-50'
                }`}
              >
                Beli Langsung
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { icon: CheckBadgeIcon, text: 'Produk 100% original' },
                { icon: TruckIcon,      text: `Gratis ongkir > ${formatRupiah(FREE_SHIPPING_MIN)}` },
                { icon: ShieldCheckIcon, text: 'Garansi toko' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-2 bg-gray-50 rounded-xl p-3">
                  <Icon className="h-5 w-5 text-green-600 flex-shrink-0" />
                  <span className="text-xs font-medium text-gray-700">{text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <Recommendations productIds={[product.id]} title="Sering dibeli bersama produk ini" subtitle="Pelanggan yang membeli produk ini juga membeli:" />
    </div>
  )
}
