'use client'
import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { ShoppingCartIcon, CheckIcon } from '@heroicons/react/24/solid'
import { Product } from '@/types'
import { useCartStore } from '@/store/cartStore'
import { formatRupiah } from '@/lib/utils'

export default function ProductCard({ product }: { product: Product }) {
  const addItem = useCartStore((s) => s.addItem)
  const inCart = useCartStore((s) => {
    const it = s.items.find((i) => i.product.id === product.id)
    return it ? it.quantity : 0
  })
  const [added, setAdded] = useState(false)

  const soldOut = product.stock <= 0
  const low = !soldOut && product.stock <= 10
  const maxed = !soldOut && inCart >= product.stock // semua stok sudah ada di keranjang

  const handleAddToCart = () => {
    if (soldOut || maxed) return
    if (addItem(product)) {
      setAdded(true)
      setTimeout(() => setAdded(false), 1500)
    }
  }

  let label = 'Keranjang'
  if (soldOut) label = 'Habis'
  else if (maxed) label = 'Maks.'
  else if (added) label = 'Masuk'

  return (
    <div className={`group relative bg-white rounded-2xl border border-gray-100 overflow-hidden flex flex-col transition-all duration-300 ${soldOut ? '' : 'hover:shadow-lg hover:-translate-y-0.5 hover:border-red-100'}`}>
      <Link href={`/products/${product.slug}`} className="block relative h-48 bg-gray-50 overflow-hidden flex-shrink-0">
        <Image
          src={product.image}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"
          className={`object-contain p-5 transition-transform duration-300 ${soldOut ? 'opacity-40 grayscale' : 'group-hover:scale-105'}`}
        />
        <span className="absolute top-2.5 left-2.5 bg-white/90 backdrop-blur text-gray-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-gray-100">
          {product.category}
        </span>
        {low && (
          <span className="absolute top-2.5 right-2.5 bg-amber-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full">
            Sisa {product.stock}
          </span>
        )}
        {soldOut && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="bg-gray-900/85 text-white text-xs font-bold tracking-wide px-4 py-1.5 rounded-full">STOK HABIS</span>
          </span>
        )}
      </Link>

      <div className="p-4 flex flex-col flex-1">
        <Link href={`/products/${product.slug}`} className="block">
          <h3 className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2 hover:text-red-600 transition-colors min-h-[2.5rem]">
            {product.name}
          </h3>
        </Link>

        <p className="text-xs text-gray-500 line-clamp-2 mt-1.5 leading-relaxed flex-1">{product.description}</p>

        <div className="flex items-end justify-between gap-2 mt-4">
          <div className="min-w-0">
            <p className={`text-base font-black tabular-nums ${soldOut ? 'text-gray-400' : 'text-gray-900'}`}>{formatRupiah(product.price)}</p>
            <p className={`text-[11px] mt-0.5 flex items-center gap-1 font-medium ${soldOut ? 'text-gray-400' : low ? 'text-amber-600' : 'text-green-600'}`}>
              <span className={`inline-block w-1.5 h-1.5 rounded-full ${soldOut ? 'bg-gray-300' : low ? 'bg-amber-500' : 'bg-green-500'}`} />
              {soldOut ? 'Tidak tersedia' : low ? 'Stok terbatas' : 'Tersedia'}
            </p>
          </div>
          <button
            onClick={handleAddToCart}
            disabled={soldOut || maxed}
            aria-label={soldOut ? 'Stok habis' : 'Tambah ke keranjang'}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all duration-200 flex-shrink-0 ${
              soldOut || maxed
                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                : added
                ? 'bg-green-500 text-white scale-95'
                : 'bg-red-600 text-white hover:bg-red-700 active:scale-95'
            }`}
          >
            {added ? <CheckIcon className="h-3.5 w-3.5" /> : <ShoppingCartIcon className="h-3.5 w-3.5" />}
            {label}
          </button>
        </div>
      </div>
    </div>
  )
}
