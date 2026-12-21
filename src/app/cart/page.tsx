// src/app/cart/page.tsx - Halaman Keranjang Belanja

'use client'
import Image from 'next/image'
import Link from 'next/link'
import { TrashIcon, ShoppingBagIcon, ExclamationTriangleIcon, TruckIcon } from '@heroicons/react/24/outline'
import { useCartStore } from '@/store/cartStore'
import { formatRupiah } from '@/lib/utils'
import { calcShipping, FREE_SHIPPING_MIN } from '@/lib/shipping'
import { stockProblems, useStockSync } from '@/lib/useStockSync'
import Recommendations from '@/components/Recommendations'

export default function CartPage() {
  const { items, removeItem, updateQuantity, totalPrice } = useCartStore()
  useStockSync()

  const problems = stockProblems(items)
  const soldOutItems = items.filter((i) => i.product.stock <= 0)
  const subtotal = totalPrice()
  const ongkir   = calcShipping(subtotal)
  const total    = subtotal + ongkir
  const progress = Math.min(100, Math.round((subtotal / FREE_SHIPPING_MIN) * 100))

  if (items.length === 0) return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 py-20">
      <div className="w-24 h-24 rounded-full bg-gray-100 flex items-center justify-center mb-5">
        <ShoppingBagIcon className="h-12 w-12 text-gray-300" />
      </div>
      <h2 className="text-xl font-bold text-gray-800 mb-2">Keranjang belanja kosong</h2>
      <p className="text-sm text-gray-500 mb-6">Yuk, mulai tambahkan produk ke keranjang kamu.</p>
      <Link href="/products" className="bg-red-600 text-white font-bold px-8 py-3 rounded-xl hover:bg-red-700 transition-colors">
        Mulai Belanja
      </Link>
    </div>
  )

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-black text-gray-900 mb-6">Keranjang Belanja <span className="text-gray-400 font-bold">({items.length} produk)</span></h1>

      {soldOutItems.length > 0 && (
        <div role="alert" className="mb-5 flex gap-3 bg-red-50 border border-red-200 text-red-800 rounded-2xl p-4 text-sm">
          <ExclamationTriangleIcon className="h-5 w-5 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Ada produk yang stoknya habis</p>
            <p className="mt-0.5">{soldOutItems.map((i) => i.product.name).join(', ')}. Hapus dari keranjang untuk melanjutkan ke checkout.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {items.map(({ product, quantity }) => {
            const soldOut = product.stock <= 0
            const atMax = !soldOut && quantity >= product.stock
            return (
              <div key={product.id} className={`bg-white rounded-2xl border shadow-sm p-4 flex gap-4 ${soldOut ? 'border-red-200' : 'border-gray-100'}`}>
                <div className="w-20 h-20 bg-gray-50 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden">
                  <Image src={product.image} alt={product.name} width={80} height={80} className={`object-contain p-1 ${soldOut ? 'opacity-40 grayscale' : ''}`} />
                </div>

                <div className="flex-1 min-w-0">
                  <Link href={`/products/${product.slug}`} className="font-semibold text-gray-900 text-sm hover:text-red-600 line-clamp-2 leading-snug">
                    {product.name}
                  </Link>
                  <span className="text-xs text-gray-500">{product.category}</span>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <p className="text-gray-900 font-black tabular-nums">{formatRupiah(product.price)}</p>
                    {soldOut && <span className="text-[11px] font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded-full">Stok habis</span>}
                    {!soldOut && product.stock <= 10 && <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">Sisa {product.stock}</span>}
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center border-2 border-gray-200 rounded-lg overflow-hidden">
                      <button onClick={() => updateQuantity(product.id, quantity - 1)} aria-label="Kurangi jumlah" className="px-3 py-1.5 text-gray-600 hover:bg-gray-100 font-bold">&minus;</button>
                      <span className="px-4 py-1.5 font-bold text-sm text-gray-900 min-w-[2.5rem] text-center tabular-nums">{quantity}</span>
                      <button
                        onClick={() => updateQuantity(product.id, quantity + 1)}
                        disabled={soldOut || atMax}
                        aria-label="Tambah jumlah"
                        className="px-3 py-1.5 text-gray-600 hover:bg-gray-100 font-bold disabled:text-gray-300 disabled:hover:bg-transparent"
                      >+</button>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-black text-gray-900 text-sm tabular-nums">{formatRupiah(product.price * quantity)}</span>
                      <button onClick={() => removeItem(product.id)} aria-label="Hapus dari keranjang" className="text-gray-400 hover:text-red-500 transition-colors p-1.5 rounded-lg hover:bg-red-50">
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {atMax && <p className="text-[11px] text-amber-600 mt-2 font-medium">Jumlah sudah mencapai batas stok ({product.stock}).</p>}
                </div>
              </div>
            )
          })}
        </div>

        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sticky top-24">
            <h2 className="font-black text-gray-900 text-lg mb-5">Ringkasan Pesanan</h2>

            <div className="space-y-3 text-sm mb-5">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal ({items.reduce((s, i) => s + i.quantity, 0)} item)</span>
                <span className="font-semibold text-gray-900 tabular-nums">{formatRupiah(subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Ongkos Kirim</span>
                <span className={`font-semibold tabular-nums ${ongkir === 0 ? 'text-green-600' : 'text-gray-900'}`}>
                  {ongkir === 0 ? 'GRATIS' : formatRupiah(ongkir)}
                </span>
              </div>
              <div className="rounded-xl bg-gray-50 p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-gray-700">
                  <TruckIcon className={`h-4 w-4 ${ongkir === 0 ? 'text-green-600' : 'text-gray-400'}`} />
                  {ongkir === 0 ? 'Kamu mendapat gratis ongkir.' : `Tambah ${formatRupiah(FREE_SHIPPING_MIN - subtotal)} lagi untuk gratis ongkir`}
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-gray-200 overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${ongkir === 0 ? 'bg-green-500' : 'bg-red-500'}`} style={{ width: progress + '%' }} />
                </div>
              </div>
            </div>

            <div className="border-t border-gray-100 pt-4 flex justify-between items-center mb-5">
              <span className="font-black text-gray-900">Total</span>
              <span className="font-black text-xl text-red-600 tabular-nums">{formatRupiah(total)}</span>
            </div>

            {problems.length > 0 ? (
              <span className="block w-full bg-gray-200 text-gray-500 font-bold py-4 rounded-xl text-center cursor-not-allowed">
                Periksa stok produk di atas
              </span>
            ) : (
              <Link href="/checkout" className="block w-full bg-red-600 hover:bg-red-700 text-white font-bold py-4 rounded-xl text-center transition-colors">
                Lanjut ke Checkout &rarr;
              </Link>
            )}

            <Link href="/products" className="block w-full text-center text-sm text-gray-500 hover:text-red-600 mt-3 py-2 transition-colors">
              &larr; Lanjut Belanja
            </Link>
          </div>
        </div>
      </div>
      <Recommendations productIds={items.map((i) => i.product.id)} />
    </div>
  )
}
