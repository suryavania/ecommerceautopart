// src/store/cartStore.ts
// Global state keranjang belanja menggunakan Zustand (no server needed)
// Jumlah barang di keranjang tidak bisa melebihi stok yang diketahui (product.stock).

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { CartItem, Product } from '@/types'

interface CartStore {
  items: CartItem[]
  // Tambah produk ke cart (atau tambah qty jika sudah ada). Mengembalikan false bila ditolak karena stok.
  addItem: (product: Product, quantity?: number) => boolean
  // Hapus satu item dari cart
  removeItem: (productId: number) => void
  // Update qty item tertentu (dibatasi stok)
  updateQuantity: (productId: number, quantity: number) => void
  // Perbarui stok dari server: { idProduk: stok }. Jumlah di keranjang dipangkas bila melebihi stok.
  syncStock: (stocks: Record<string, number>) => void
  // Kosongkan cart
  clearCart: () => void
  // Total item (untuk badge di navbar)
  totalItems: () => number
  // Total harga
  totalPrice: () => number
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (product, quantity = 1) => {
        if (product.stock <= 0) return false
        const existing = get().items.find((i) => i.product.id === product.id)
        const current = existing ? existing.quantity : 0
        if (current >= product.stock) return false
        const next = Math.min(current + quantity, product.stock)
        if (existing) {
          set({
            items: get().items.map((i) =>
              i.product.id === product.id ? { ...i, product, quantity: next } : i
            ),
          })
        } else {
          set({ items: [...get().items, { product, quantity: next }] })
        }
        return true
      },

      removeItem: (productId) => {
        set({ items: get().items.filter((i) => i.product.id !== productId) })
      },

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(productId)
          return
        }
        set({
          items: get().items.map((i) =>
            i.product.id === productId
              ? { ...i, quantity: i.product.stock > 0 ? Math.min(quantity, i.product.stock) : quantity }
              : i
          ),
        })
      },

      syncStock: (stocks) => {
        set({
          items: get().items.map((i) => {
            const s = stocks[String(i.product.id)]
            if (s === undefined) return i
            const product = { ...i.product, stock: s }
            return { product, quantity: s > 0 ? Math.min(i.quantity, s) : i.quantity }
          }),
        })
      },

      clearCart: () => set({ items: [] }),

      totalItems: () => get().items.reduce((sum, i) => sum + i.quantity, 0),

      totalPrice: () =>
        get().items.reduce((sum, i) => sum + i.product.price * i.quantity, 0),
    }),
    {
      name: 'autopart-cart', // Key di localStorage
    }
  )
)
