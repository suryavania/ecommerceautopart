// src/components/AddToCartButton.tsx - Tombol tambah ke keranjang (client)

'use client'
import { useState } from 'react'
import { ShoppingCartIcon, CheckIcon } from '@heroicons/react/24/solid'
import { useCartStore } from '@/store/cartStore'
import { Product } from '@/types'

interface Props {
  product: Product
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

export default function AddToCartButton({ product, className = '', size = 'md' }: Props) {
  const addItem = useCartStore(s => s.addItem)
  const inCart = useCartStore((s) => {
    const it = s.items.find((i) => i.product.id === product.id)
    return it ? it.quantity : 0
  })
  const [added, setAdded] = useState(false)

  const soldOut = product.stock <= 0
  const maxed = !soldOut && inCart >= product.stock

  const handleClick = () => {
    if (soldOut || maxed) return
    if (addItem(product)) {
      setAdded(true)
      setTimeout(() => setAdded(false), 1500)
    }
  }

  const sizeClasses = {
    sm: 'px-3 py-2 text-xs gap-1.5',
    md: 'px-4 py-2.5 text-sm gap-2',
    lg: 'px-6 py-3.5 text-base gap-2',
  }[size]

  const disabled = soldOut || maxed
  return (
    <button
      onClick={handleClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center font-bold rounded-xl transition-all duration-200 active:scale-95
        ${disabled ? 'bg-gray-100 text-gray-400 cursor-not-allowed active:scale-100' : added ? 'bg-green-500 text-white' : 'bg-red-600 hover:bg-red-700 text-white'}
        ${sizeClasses} ${className}`}
    >
      {added ? <CheckIcon className="h-4 w-4" /> : <ShoppingCartIcon className="h-4 w-4" />}
      {soldOut ? 'Stok Habis' : maxed ? 'Maksimal di keranjang' : added ? 'Ditambahkan!' : 'Keranjang'}
    </button>
  )
}
